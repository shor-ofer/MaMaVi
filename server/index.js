require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const { WebSocketServer } = require('ws');
const { handleConnection } = require('./ws/handler');
const { flushAll } = require('./services/roomManager');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3000;

// API: get service account email for sharing instructions
const config = require('./config');
app.get('/api/service-account', (req, res) => {
  const email = config.google.credentials?.client_email || '';
  res.json({ email });
});

// Serve static files (no cache for JS/CSS during development)
app.use(express.static(path.join(__dirname, '..', 'client'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.js') || filePath.endsWith('.css') || filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
  }
}));

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'client', 'index.html'));
});

// WebSocket server
const wss = new WebSocketServer({ server });
wss.on('connection', handleConnection);

// Graceful shutdown — flush all rooms to Google Sheets
async function shutdown() {
  console.log('Shutting down — flushing all rooms...');
  try {
    await flushAll();
  } catch (err) {
    console.error('Shutdown flush error:', err.message);
  }
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, () => {
  console.log(`MaMaVi server running on http://localhost:${PORT}`);
});
