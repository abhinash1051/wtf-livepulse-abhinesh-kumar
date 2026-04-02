const express = require('express');
const router = express.Router();
const pool = require('../db/pool');

// GET /api/gyms
// List all gym locations with current occupancy and today's revenue
router.get('/', async (req, res) => {
  try {
    const gymsRes = await pool.query(`
      SELECT 
        g.id, g.name, g.city, g.capacity, g.status,
        (SELECT COUNT(*) FROM checkins ci WHERE ci.gym_id = g.id AND ci.checked_out IS NULL) as current_occupancy,
        (SELECT COALESCE(SUM(amount), 0) FROM payments p WHERE p.gym_id = g.id AND p.paid_at::date = CURRENT_DATE) as today_revenue
      FROM gyms g
      ORDER BY g.name
    `);
    res.json(gymsRes.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/gyms/:id/live
// Live snapshot for a single gym: occupancy, revenue today, recent events, active anomalies
router.get('/:id/live', async (req, res) => {
  const start = Date.now();
  try {
    const gymId = req.params.id;
    
    // Using Promise.all for parallel fetching to meet < 5ms requirement
    const [gymInfo, occupancy, revenue, recentEvents, activeAnomalies] = await Promise.all([
      pool.query('SELECT id, name, city, capacity, status FROM gyms WHERE id = $1', [gymId]),
      pool.query('SELECT COUNT(*) FROM checkins WHERE gym_id = $1 AND checked_out IS NULL', [gymId]),
      pool.query('SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE gym_id = $1 AND paid_at::date = CURRENT_DATE', [gymId]),
      pool.query(`
        SELECT 'check-in' as type, m.name as member_name, ci.checked_in as timestamp
        FROM checkins ci
        JOIN members m ON ci.member_id = m.id
        WHERE ci.gym_id = $1
        ORDER BY ci.checked_in DESC
        LIMIT 5
      `, [gymId]),
      pool.query('SELECT id, type, severity, message, detected_at FROM anomalies WHERE gym_id = $1 AND resolved = FALSE', [gymId])
    ]);

    if (gymInfo.rows.length === 0) return res.status(404).json({ error: 'Gym not found' });

    const response = {
      ...gymInfo.rows[0],
      current_occupancy: parseInt(occupancy.rows[0].count),
      today_revenue: parseFloat(revenue.rows[0].total),
      recent_events: recentEvents.rows,
      active_anomalies: activeAnomalies.rows,
      server_time_ms: Date.now() - start
    };

    res.json(response);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// S-06: Get aggregated totals across all gyms
router.get('/totals', async (req, res) => {
  try {
    const [occupancyRes, revenueRes, anomaliesRes] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM checkins WHERE checked_out IS NULL'),
      pool.query('SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE paid_at::date = CURRENT_DATE'),
      pool.query("SELECT COUNT(*) FROM anomalies WHERE resolved = FALSE")
    ]);
    
    res.json({
      totalOccupancy: parseInt(occupancyRes.rows[0].count),
      totalRevenue: parseFloat(revenueRes.rows[0].total),
      activeAnomalies: parseInt(anomaliesRes.rows[0].count)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// M-05: Get recent activity across all gyms
router.get('/activity', async (req, res) => {
  try {
    const checkIns = await pool.query(`
      SELECT 'check-in' as type, m.name as member_name, g.name as gym_name, ci.checked_in as timestamp
      FROM checkins ci
      JOIN members m ON ci.member_id = m.id
      JOIN gyms g ON ci.gym_id = g.id
      ORDER BY ci.checked_in DESC
      LIMIT 20
    `);
    res.json(checkIns.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
