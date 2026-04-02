const express = require('express');
const router = express.Router();
const pool = require('../db/pool');

// GET /api/gyms/:id/analytics
// Returns peak hours heatmap, revenue by plan type, churn risk members, new/renewal ratio
router.get('/:id/analytics', async (req, res) => {
  try {
    const gymId = req.params.id;
    const { dateRange = '30d' } = req.query;
    
    // Map dateRange to SQL interval
    const intervalMap = {
      '7d': "INTERVAL '7 days'",
      '30d': "INTERVAL '30 days'",
      '90d': "INTERVAL '90 days'"
    };
    const interval = intervalMap[dateRange] || intervalMap['30d'];

    const [peakHours, revenueBreakdown, churnRisk, membershipRatio] = await Promise.all([
      // A-01: Peak hours from materialized view (always last 7 days as per MV definition)
      pool.query('SELECT day_of_week, hour_of_day, checkin_count FROM gym_hourly_stats WHERE gym_id = $1', [gymId]),
      
      // A-02: Revenue by plan type
      pool.query(`
        SELECT plan_type, SUM(amount) as revenue
        FROM payments
        WHERE gym_id = $1 AND paid_at > NOW() - ${interval}
        GROUP BY plan_type
      `, [gymId]),
      
      // A-03: Churn risk (active members only via partial index)
      pool.query(`
        SELECT name, last_checkin_at as last_check_in,
        CASE 
          WHEN (NOW() - last_checkin_at) > INTERVAL '60 days' THEN 'CRITICAL'
          ELSE 'HIGH'
        END as risk_level
        FROM members
        WHERE gym_id = $1 AND status = 'active'
        AND (last_checkin_at < NOW() - INTERVAL '45 days' OR last_checkin_at IS NULL)
      `, [gymId]),
      
      // A-04: New vs Renewal ratio
      pool.query(`
        SELECT 
          (SELECT COUNT(*) FROM members WHERE gym_id = $1 AND joined_at > NOW() - ${interval} AND member_type = 'new') as new_joiners,
          (SELECT COUNT(*) FROM members WHERE gym_id = $1 AND joined_at > NOW() - ${interval} AND member_type = 'renewal') as renewals
      `, [gymId])
    ]);

    res.json({
      peak_hours: peakHours.rows,
      revenue_breakdown: revenueBreakdown.rows,
      churn_risk: churnRisk.rows,
      membership_ratio: membershipRatio.rows[0]
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/analytics/cross-gym
// Revenue comparison across all gyms for last 30 days, sorted descending
// Must complete < 2ms via proper indexing
router.get('/cross-gym', async (req, res) => {
  const start = Date.now();
  try {
    const comparisonRes = await pool.query(`
      SELECT 
        g.id as gym_id, 
        g.name as gym_name, 
        COALESCE(SUM(p.amount), 0) as total_revenue,
        RANK() OVER (ORDER BY COALESCE(SUM(p.amount), 0) DESC) as rank
      FROM gyms g
      LEFT JOIN payments p ON g.id = p.gym_id AND p.paid_at > NOW() - INTERVAL '30 days'
      GROUP BY g.id, g.name
      ORDER BY total_revenue DESC
    `);
    
    const response = {
      data: comparisonRes.rows,
      server_time_ms: Date.now() - start
    };
    res.json(response);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
