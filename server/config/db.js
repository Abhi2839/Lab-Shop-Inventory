const mongoose = require('mongoose');

let memoryServer = null;

/**
 * Connect Mongoose to a MongoDB URI or an optional in-memory MongoDB server.
 */
async function connectDB(uri) {
  let targetUri =
    uri ||
    process.env.MONGODB_URI ||
    process.env.MONGO_URL ||
    'mongodb://localhost:27017/inventory_manager';

  if (!uri && process.env.USE_IN_MEMORY_DB === 'true') {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    targetUri = memoryServer.getUri();
    console.log(`Started in-memory MongoDB at ${targetUri}`);
  }

  const hasRemoteUri = Boolean(uri || process.env.MONGODB_URI || process.env.MONGO_URL);
  const connectOptions = {
    serverSelectionTimeoutMS: Number(process.env.MONGO_TIMEOUT_MS) || (hasRemoteUri ? 15000 : 5000),
    ...(process.env.MONGO_DB_NAME ? { dbName: process.env.MONGO_DB_NAME } : {}),
  };

  await mongoose.connect(targetUri, connectOptions).catch((err) => {
    if (!uri && process.env.USE_IN_MEMORY_DB !== 'true') {
      console.error(
        `Could not connect to MongoDB at ${targetUri}. Ensure MongoDB is running or use "npm run dev:server:memory".`
      );
    }
    throw err;
  });
  return mongoose.connection;
}

/**
 * Close the active Mongoose connection and stop any in-memory MongoDB instance.
 */
async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = {
  connectDB,
  disconnectDB,
};
