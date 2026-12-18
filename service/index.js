const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const express = require('express');
const uuid = require('uuid');
const app = express();

const authCookieName = 'token';

let users = [];

class DailyEntry {
  constructor(date) {
    this.date = date;
    this.success = false;
    this.fewestMoves = null;
    this.fastestTime = null;
    this.completedAt = new Date().toISOString();
  }
}

class DailyDeal {
  constructor(date, board) {
    this.date = date;
    this.board = board;
  }
}

const dailyDeals = new Map();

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

function getCurrentDayDeal() {
  const date = new Date().toISOString().slice(0, 10);
  if (!dailyDeals.has(date)) {
    dailyDeals.set(date, new DailyDeal(date, generateRandomDeal()));
  }
  return dailyDeals.get(date);
}

const port = process.argv.length > 2 ? process.argv[2] : 4000;

app.use(express.json());

app.use(cookieParser());

app.use(express.static('public'));

var apiRouter = express.Router();
app.use(`/api`, apiRouter);

apiRouter.get('/deal/today', (req, res) => {
  res.send(getCurrentDayDeal());
});

apiRouter.get('/stats/me', async (req, res) => {
  const user = await findUser('token', req.cookies[authCookieName]);
  if (!user) {
    res.status(401).send({ msg: 'Unauthorized' });
    return;
  }

  const completedGames = user.games.filter((game) => game.success);
  const recentGames = [...user.games]
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
    .slice(0, 5);

  res.send({
    bestTime: completedGames.some((game) => game.fastestTime)
      ? Math.min(...completedGames
        .filter((game) => game.fastestTime)
        .map((game) => game.fastestTime.time))
      : null,
    fewestMoves: completedGames.some((game) => game.fewestMoves)
      ? Math.min(...completedGames
        .filter((game) => game.fewestMoves)
        .map((game) => game.fewestMoves.moves))
      : null,
    recentGames,
  });
});

apiRouter.post('/games', async (req, res) => {
  const user = await findUser('token', req.cookies[authCookieName]);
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

  let game = user.games.find((entry) => entry.date === date);
  if (!game) {
    game = new DailyEntry(date);
    user.games.push(game);
  }

  if (success) {
    game.success = true;
    if (!game.fewestMoves || moves < game.fewestMoves.moves) {
      game.fewestMoves = { moves, time };
    }
    if (!game.fastestTime || time < game.fastestTime.time) {
      game.fastestTime = { moves, time };
    }
    game.completedAt = new Date().toISOString();
  }

  res.send(game);
});

apiRouter.post('/auth/create', async (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!username || !password) {
    res.status(400).send({ msg: 'Username and password are required.' });
    return;
  }

  if (await findUser('username', username)) {
    res.status(409).send({ msg: 'Existing user' });
  } else {
    const user = await createUser(username, password);

    setAuthCookie(res, user.token);
    res.send({ username: user.username });
  }
});

apiRouter.post('/auth/login', async (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!username || !password) {
    res.status(400).send({ msg: 'Username and password are required.' });
    return;
  }

  const user = await findUser('username', username);
  if (user && await bcrypt.compare(password, user.password)) {
    user.token = uuid.v4();
    setAuthCookie(res, user.token);
    res.send({ username: user.username });
    return;
  }
  res.status(401).send({ msg: 'Unauthorized' });
});

apiRouter.get('/auth/me', async (req, res) => {
  const user = await findUser('token', req.cookies[authCookieName]);
  if (!user) {
    res.status(401).send({ msg: 'Unauthorized' });
    return;
  }

  res.send({ username: user.username });
});

apiRouter.delete('/auth/logout', async (req, res) => {
  const user = await findUser('token', req.cookies[authCookieName]);
  if (user) {
    delete user.token;
  }
  res.clearCookie(authCookieName);
  res.status(204).end();
});

const verifyAuth = async (req, res, next) => {
  const user = await findUser('token', req.cookies[authCookieName]);
  if (user) {
    next();
  } else {
    res.status(401).send({ msg: 'Unauthorized' });
  }
};

async function createUser(username, password) {
  const passwordHash = await bcrypt.hash(password, 10);

  const user = {
    username: username,
    password: passwordHash,
    token: uuid.v4(),
    games: [],
  };
  users.push(user);

  return user;
}

function setAuthCookie(res, token) {
  res.cookie(authCookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });
}

async function findUser(field, value) {
  if (!value) return null;

  return users.find((u) => u[field] === value);
}

app.listen(port, () => {
  console.log(`Listening on port ${port}`);
});