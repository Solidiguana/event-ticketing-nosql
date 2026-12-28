// Opens the connection. The address comes from the environment, never from the code.
const { MongoClient } = require("mongodb");

async function withDatabase(work) {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set. Copy .env.example to .env and fill it in.");
  const client = new MongoClient(uri);
  try {
    return await work(client.db(), client);   // the database name is part of the URI
  } finally {
    await client.close();
  }
}

module.exports = { withDatabase };
