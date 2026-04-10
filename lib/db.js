const { MongoClient } = require('mongodb');

const uri = process.env.MONGO_URI;
const dbName = process.env.DB_NAME || 'placeiq';
let clientPromise;

async function getDb() {
  if (!uri) {
    throw new Error('MONGO_URI is required');
  }
  if (!clientPromise) {
    const client = new MongoClient(uri, { maxPoolSize: 10 });
    clientPromise = client.connect();
    // cache on global to allow reuse across hot reloads in dev
    global._placeiqClientPromise = clientPromise;
  }
  const client = await clientPromise;
  return client.db(dbName);
}

module.exports = { getDb };
