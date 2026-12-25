require('dotenv').config();
const app = require('./app');
const { connectDB, disconnectDB } = require('./config/db');
const { seedDemoData } = require('./config/seed');

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  await connectDB();

  if (process.env.SEED_DEMO === 'true') {
    await seedDemoData();
  }

  const server = app.listen(PORT, () => {
    console.log(`Inventory Manager API listening on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
