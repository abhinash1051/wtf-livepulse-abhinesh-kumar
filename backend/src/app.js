require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const WebSocket = require('ws');
const pool = require('./db/pool');
const { startJobs } = require('./jobs');
const simulatorService = require('./services/simulatorService');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Middleware
app.use(cors());
app.use(express.json());

// WebSocket broadcast helper
wss.broadcast = function broadcast(data) {
  wss.clients.forEach(function each(client) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(data));
    }
  });
};

// Start background jobs
startJobs(wss);

// Routes
const gymRoutes = require('./routes/gyms');
const analyticsRoutes = require('./routes/analytics');
const anomalyRoutes = require('./routes/anomalies');

app.use('/api/gyms', gymRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/anomalies', anomalyRoutes);

// Simulator Control (6.1 Backend API Specification)
// POST /api/simulator/start
app.post('/api/simulator/start', (req, res) => {
  const { speed = 1 } = req.body;
  const validSpeeds = [1, 5, 10];
  const finalSpeed = validSpeeds.includes(speed) ? speed : 1;

  simulatorService.setSpeed(finalSpeed);
  simulatorService.start();

  res.json({ status: 'running', speed: finalSpeed });
});

// POST /api/simulator/stop
app.post('/api/simulator/stop', (req, res) => {
  simulatorService.pause();
  res.json({ status: 'paused' });
});

// POST /api/simulator/reset
app.post('/api/simulator/reset', async (req, res) => {
  try {
    simulatorService.pause();
    // Clears all open check-ins as per requirement
    await pool.query('UPDATE checkins SET checked_out = NOW() WHERE checked_out IS NULL');
    res.json({ status: 'reset' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/simulator/status
app.get('/api/simulator/status', (req, res) => {
  res.json({ isRunning: simulatorService.isRunning, speed: simulatorService.speedMultiplier });
});

// WebSocket connection handling
wss.on('connection', (ws) => {
  console.log('Client connected to WebSocket');

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);
      console.log('received:', data);
    } catch (e) {
      console.log('received non-json:', message);
    }
  });

  ws.on('close', () => {
    console.log('Client disconnected from WebSocket');
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Server is listening on port ${PORT}`);
});

module.exports = { app, server, wss, pool };
