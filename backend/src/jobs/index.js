const simulatorService = require('../services/simulatorService');
const anomalyService = require('../services/anomalyService');

function startJobs(wss) {
  // Set WebSocket server in services
  simulatorService.setWss(wss);
  anomalyService.setWss(wss);

  // Start Simulation Engine (initially paused or started?)
  // Let's start it by default
  simulatorService.start();

  // Run Anomaly Detection Engine every 30 seconds
  setInterval(() => {
    anomalyService.runDetection();
  }, 30000);

  // Run first detection immediately
  anomalyService.runDetection();
}

module.exports = { startJobs };
