const { MongoClient } = require('mongodb');
const config = require('./dbConfig.json');

const username = encodeURIComponent(config.userName);
const password = encodeURIComponent(config.password);
const uri = `mongodb+srv://${username}:${password}@${config.hostname}`;
const client = new MongoClient(uri);

let database;

async function connectToDatabase() {
  await client.connect();
  database = client.db('solitaireDaily');
  return database;
}

function getDatabase() {
  if (!database) {
    throw new Error('MongoDB has not been connected.');
  }
  return database;
}

async function closeDatabase() {
  database = undefined;
  await client.close();
}

module.exports = { closeDatabase, connectToDatabase, getDatabase };
