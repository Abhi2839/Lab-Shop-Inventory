const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const itemRoutes = require('./routes/itemRoutes');
const checkoutRoutes = require('./routes/checkoutRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(',') : true,
  })
);
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/items', itemRoutes);
app.use('/api/checkouts', checkoutRoutes);
app.use('/api/dashboard', dashboardRoutes);

app.use('/api', notFoundHandler);

const clientDistDir = path.resolve(__dirname, '..', 'client', 'dist');
const clientIndexPath = path.join(clientDistDir, 'index.html');

if (process.env.NODE_ENV !== 'test' && fs.existsSync(clientIndexPath)) {
  app.use(express.static(clientDistDir));
  app.get('*', (req, res) => {
    res.sendFile(clientIndexPath);
  });
} else {
  app.get('/', (req, res) => {
    res.json({
      name: 'Shop & Lab Inventory Manager API',
      status: 'ok',
      health: '/api/health',
      frontendDevUrl: 'http://localhost:5173',
      hint: 'Run "npm run dev:client" for the React dev server or "npm run build:client" to serve the UI from this server.',
    });
  });
}

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
