const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const express = require('express');
const uuid = require('uuid');
const { WebSocketServer, WebSocket } = require('ws');
const { closeDatabase, connectToDatabase, getDatabase } = require('./database');
const app = express();

const authCookieName = 'token';
let leaderboardWss;
const leaderboardSubscriptions = new WeakMap();

const suits = ['♠', '♥', '♦', '♣'];
const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function createCard(suit, value, faceUp = false) {
  const rank = ranks[value - 1];
  return { id: `${rank}${suit}`, suit, rank, value, faceUp };
}

function shuffle(cards) {
  const shuffled = [...cards];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function generateRandomDeal() {
  const deck = shuffle(suits.flatMap((suit) =>
    ranks.map((_, index) => createCard(suit, index + 1)),
  ));
  const tableau = Array.from({ length: 7 }, (_, column) => {
    const pile = deck.splice(0, column + 1);
    pile[pile.length - 1].faceUp = true;
    return pile;
  });

  return {
    stock: deck,
    waste: [],
    foundations: suits.map(() => []),
    tableau,
  };
}

const port = process.argv.length > 2 ? process.argv[2] : 4000;

app.use(express.json());

app.use(cookieParser());

app.use(express.static('public'));

var apiRouter = express.Router();
app.use(`/api`, apiRouter);

apiRouter.get('/deal/today', async (req, res) => {
  const dailyDeals = getDatabase().collection('dailyDeals');
  const date = new Date().toISOString().slice(0, 10);
  let deal = await dailyDeals.findOne({ date });

  if (!deal) {
    try {
      await dailyDeals.insertOne({ date, board: generateRandomDeal() });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
    deal = await dailyDeals.findOne({ date });
  }

  res.send({ date: deal.date, board: deal.board });
});

apiRouter.get('/stats/me', async (req, res) => {
  const user = await findUserByToken(req.cookies[authCookieName]);
  if (!user) {
    res.status(401).send({ msg: 'Unauthorized' });
    return;
  }

  const games = getDatabase().collection('games');
  const [bestTime, fewestMoves, recentGames] = await Promise.all([
    games.findOne(
      { userId: user._id, 'fastestTime.time': { $type: 'number' } },
      { sort: { 'fastestTime.time': 1 }, projection: { _id: 0, 'fastestTime.time': 1 } },
    ),
    games.findOne(
      { userId: user._id, 'fewestMoves.moves': { $type: 'number' } },
      { sort: { 'fewestMoves.moves': 1 }, projection: { _id: 0, 'fewestMoves.moves': 1 } },
    ),
    games.find({ userId: user._id })
      .sort({ lastPlayedAt: -1 })
      .limit(5)
      .toArray(),
  ]);

  res.send({
    bestTime: bestTime?.fastestTime?.time ?? null,
    fewestMoves: fewestMoves?.fewestMoves?.moves ?? null,
    recentGames: recentGames.map((game) => ({
      date: game.date,
      success: game.success,
      fewestMoves: game.fewestMoves,
      fastestTime: game.fastestTime,
      completedAt: (game.lastPlayedAt ?? game.startedAt).toISOString(),
    })),
  });
});

apiRouter.post('/games', async (req, res) => {
  const user = await findUserByToken(req.cookies[authCookieName]);
  if (!user) {
    res.status(401).send({ msg: 'Unauthorized' });
    return;
  }

  const { date, success, moves, time } = req.body ?? {};
  const parsedDate = typeof date === 'string' ? Date.parse(`${date}T00:00:00Z`) : NaN;
  const validDate = typeof date === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(date)
    && Number.isFinite(parsedDate)
    && new Date(parsedDate).toISOString().slice(0, 10) === date;
  if (!validDate || typeof success !== 'boolean'
    || (success && (!Number.isInteger(moves) || moves < 0
      || !Number.isInteger(time) || time < 0))) {
    res.status(400).send({ msg: 'A valid date and game result are required.' });
    return;
  }

  const now = new Date();
  const filter = { userId: user._id, date };
  const update = [{
    $set: {
      userId: user._id,
      date,
      startedAt: { $ifNull: ['$startedAt', now] },
      lastPlayedAt: now,
      success: success ? true : { $ifNull: ['$success', false] },
      completedAt: success ? now : { $ifNull: ['$completedAt', null] },
      fewestMoves: success
        ? {
          $cond: [
            {
              $or: [
                { $eq: [{ $ifNull: ['$fewestMoves.moves', null] }, null] },
                { $lt: [moves, '$fewestMoves.moves'] },
              ],
            },
            { moves, time },
            { $ifNull: ['$fewestMoves', null] },
          ],
        }
        : { $ifNull: ['$fewestMoves', null] },
      fastestTime: success
        ? {
          $cond: [
            {
              $or: [
                { $eq: [{ $ifNull: ['$fastestTime.time', null] }, null] },
                { $lt: [time, '$fastestTime.time'] },
              ],
            },
            { moves, time },
            { $ifNull: ['$fastestTime', null] },
          ],
        }
        : { $ifNull: ['$fastestTime', null] },
    },
  }];
  const games = getDatabase().collection('games');

  try {
    await games.updateOne(filter, update, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
    await games.updateOne(filter, update);
  }

  const game = await games.findOne(filter, { projection: { _id: 0, userId: 0 } });
  res.send({
    ...game,
    completedAt: (game.lastPlayedAt ?? game.startedAt).toISOString(),
  });

  if (success && date === getCurrentDate()) {
    publishLeaderboardUpdates(date);
  }
});

apiRouter.post('/auth/create', async (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!username || !password) {
    res.status(400).send({ msg: 'Username and password are required.' });
    return;
  }

  try {
    const user = await createUser(username, password);
    setAuthCookie(res, user.token);
    res.send({ username: user.username });
  } catch (error) {
    if (error.code !== 11000) throw error;
    res.status(409).send({ msg: 'Existing user' });
  }
});

apiRouter.post('/auth/login', async (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!username || !password) {
    res.status(400).send({ msg: 'Username and password are required.' });
    return;
  }

  const user = await getDatabase().collection('users').findOne({ username });
  if (user && await bcrypt.compare(password, user.password)) {
    const token = uuid.v4();
    await getDatabase().collection('users').updateOne(
      { _id: user._id },
      { $set: { token } },
    );
    setAuthCookie(res, token);
    res.send({ username: user.username });
    return;
  }
  res.status(401).send({ msg: 'Unauthorized' });
});

apiRouter.get('/auth/me', async (req, res) => {
  const user = await findUserByToken(req.cookies[authCookieName]);
  if (!user) {
    res.status(401).send({ msg: 'Unauthorized' });
    return;
  }

  res.send({ username: user.username });
});

apiRouter.delete('/auth/logout', async (req, res) => {
  const token = req.cookies[authCookieName];
  if (token) {
    await getDatabase().collection('users').updateOne(
      { token },
      { $unset: { token: '' } },
    );
  }
  res.clearCookie(authCookieName);
  res.status(204).end();
});

async function createUser(username, password) {
  const passwordHash = await bcrypt.hash(password, 10);
  const user = {
    username,
    password: passwordHash,
    token: uuid.v4(),
    createdAt: new Date(),
  };
  await getDatabase().collection('users').insertOne(user);
  return user;
}

function setAuthCookie(res, token) {
  res.cookie(authCookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });
}

async function findUserByToken(token) {
  if (!token) return null;
  return getDatabase().collection('users').findOne({ token });
}

function getCurrentDate() {
  return new Date().toISOString().slice(0, 10);
}

function getCookieValue(header, name) {
  const cookie = header?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  if (!cookie) return null;
  return decodeURIComponent(cookie.slice(name.length + 1));
}

function sendWebSocketMessage(socket, message) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

async function getLeaderboard(metric, date, user) {
  const scorePath = metric === 'moves' ? 'fewestMoves.moves' : 'fastestTime.time';
  const games = getDatabase().collection('games');
  const topGames = await games.find({
    date,
    success: true,
    [scorePath]: { $type: 'number' },
  })
    .sort({ [scorePath]: 1, userId: 1 })
    .limit(5)
    .toArray();

  const usernames = await getDatabase().collection('users')
    .find({ _id: { $in: topGames.map((game) => game.userId) } })
    .project({ username: 1 })
    .toArray();
  const usernameById = new Map(usernames.map((entry) => [entry._id.toString(), entry.username]));
  const entries = await Promise.all(topGames.map(async (game) => {
    const score = metric === 'moves' ? game.fewestMoves.moves : game.fastestTime.time;
    const betterScores = await games.countDocuments({
      date,
      success: true,
      [scorePath]: { $lt: score },
    });
    return {
      rank: betterScores + 1,
      username: usernameById.get(game.userId.toString()) ?? 'Unknown player',
      score,
    };
  }));

  let userEntry = null;
  if (user) {
    const ownGame = await games.findOne({
      userId: user._id,
      date,
      success: true,
      [scorePath]: { $type: 'number' },
    });
    const alreadyInTopFive = ownGame && topGames.some((game) =>
      game.userId.toString() === user._id.toString(),
    );

    if (ownGame && !alreadyInTopFive) {
      const score = metric === 'moves'
        ? ownGame.fewestMoves.moves
        : ownGame.fastestTime.time;
      const betterScores = await games.countDocuments({
        date,
        success: true,
        [scorePath]: { $lt: score },
      });
      userEntry = {
        rank: betterScores + 1,
        username: user.username,
        score,
      };
    }
  }

  return { type: 'leaderboard', metric, date, entries, userEntry };
}

async function publishLeaderboardUpdates(date) {
  if (!leaderboardWss || date !== getCurrentDate()) return;

  await Promise.all([...leaderboardWss.clients].map(async (socket) => {
    const subscription = leaderboardSubscriptions.get(socket);
    if (!subscription || socket.readyState !== WebSocket.OPEN) return;

    try {
      const message = await getLeaderboard(subscription.metric, date, subscription.user);
      sendWebSocketMessage(socket, message);
    } catch (error) {
      console.error('Could not update a leaderboard WebSocket:', error);
    }
  }));
}

app.use((error, req, res, next) => {
  console.error('Request failed:', error);
  if (res.headersSent) {
    next(error);
    return;
  }
  res.status(500).send({ msg: 'The service could not complete the request.' });
});

async function startService() {
  const database = await connectToDatabase();
  await Promise.all([
    database.collection('users').createIndex({ username: 1 }, { unique: true }),
    database.collection('users').createIndex({ token: 1 }, { unique: true, sparse: true }),
    database.collection('games').createIndex({ userId: 1, date: 1 }, { unique: true }),
    database.collection('games').createIndex({ userId: 1, lastPlayedAt: -1 }),
    database.collection('games').createIndex({ date: 1, success: 1, 'fewestMoves.moves': 1 }),
    database.collection('games').createIndex({ date: 1, success: 1, 'fastestTime.time': 1 }),
    database.collection('dailyDeals').createIndex({ date: 1 }, { unique: true }),
  ]);

  const server = app.listen(port, () => {
    console.log(`Listening on port ${port}`);
  });
  leaderboardWss = new WebSocketServer({ server, path: '/ws/leaderboard' });

  leaderboardWss.on('connection', (socket, request) => {
    socket.on('message', async (rawMessage) => {
      let payload;
      try {
        payload = JSON.parse(rawMessage.toString());
      } catch {
        sendWebSocketMessage(socket, { type: 'error', message: 'Invalid WebSocket request.' });
        return;
      }

      if (payload?.type !== 'getLeaderboard'
        || !['moves', 'time'].includes(payload.metric)) {
        sendWebSocketMessage(socket, {
          type: 'error',
          message: 'Unsupported leaderboard request.',
        });
        return;
      }

      try {
        const token = getCookieValue(request.headers.cookie, authCookieName);
        const user = await findUserByToken(token);
        const date = getCurrentDate();
        leaderboardSubscriptions.set(socket, { metric: payload.metric, user });
        const message = await getLeaderboard(payload.metric, date, user);
        sendWebSocketMessage(socket, message);
      } catch (error) {
        console.error('Could not load a leaderboard WebSocket:', error);
        sendWebSocketMessage(socket, {
          type: 'error',
          message: 'Could not load the leaderboard.',
        });
      }
    });

    socket.on('close', () => leaderboardSubscriptions.delete(socket));
    socket.on('error', (error) => {
      console.error('Leaderboard WebSocket error:', error);
    });
  });
  leaderboardWss.on('error', (error) => {
    console.error('Leaderboard WebSocket server error:', error);
  });

  async function shutdown() {
    for (const socket of leaderboardWss.clients) {
      socket.close(1001, 'Server shutting down');
    }
    leaderboardWss.close();
    server.close(async (error) => {
      if (error) {
        console.error('Could not stop the HTTP server cleanly:', error);
      }
      try {
        await closeDatabase();
      } catch (closeError) {
        console.error('Could not close the MongoDB connection cleanly:', closeError);
        process.exitCode = 1;
      }
    });
  }

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

startService().catch(async (error) => {
  console.error('Could not start the service:', error);
  try {
    await closeDatabase();
  } catch (closeError) {
    console.error('Could not close MongoDB after startup failure:', closeError);
  }
  process.exitCode = 1;
});