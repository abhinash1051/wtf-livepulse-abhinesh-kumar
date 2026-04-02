const express = require('express');
const router = express.Router();
const pool = require('../db/pool');

// GET /api/anomalies
// List all active (unresolved) anomalies across all gyms, newest first
// Query params: gym_id (optional), severity (optional)
router.get('/', async (req, res) => {
  try {
    const { gym_id, severity } = req.query;
    let query = `
      SELECT a.*, g.name as gym_name
      FROM anomalies a
      JOIN gyms g ON a.gym_id = g.id
      WHERE a.resolved = FALSE
    `;
    const params = [];

    if (gym_id) {
      params.push(gym_id);
      query += ` AND a.gym_id = $${params.length}`;
    }
    if (severity) {
      params.push(severity);
      query += ` AND a.severity = $${params.length}`;
    }

    query += ` ORDER BY a.detected_at DESC`;

    const anomaliesRes = await pool.query(query, params);
    res.json(anomaliesRes.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/anomalies/:id/dismiss
// Dismiss a warning-level anomaly. Sets dismissed = true.
// Critical anomalies cannot be dismissed.
router.patch('/:id/dismiss', async (req, res) => {
  try {
    const anomalyId = req.params.id;
    
    // Check if anomaly is critical
    const checkRes = await pool.query('SELECT severity FROM anomalies WHERE id = $1', [anomalyId]);
    if (checkRes.rows.length === 0) return res.status(404).json({ error: 'Anomaly not found' });
    
    if (checkRes.rows[0].severity === 'critical') {
      return res.status(403).json({ error: 'Critical anomalies cannot be dismissed.' });
    }

    const resUpdate = await pool.query(
      "UPDATE anomalies SET dismissed = TRUE WHERE id = $1 RETURNING *",
      [anomalyId]
    );
    res.json(resUpdate.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
