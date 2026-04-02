const pool = require('../db/pool');

class AnomalyService {
  constructor() {
    this.wss = null;
  }

  setWss(wss) {
    this.wss = wss;
  }

  async runDetection() {
    console.log('Running anomaly detection job...');
    try {
      await this.checkZeroCheckins();
      await this.checkCapacityBreach();
      await this.checkRevenueDrop();
      await this.autoResolveAnomalies();
    } catch (err) {
      console.error('Error running anomaly detection:', err);
    }
  }

  async checkZeroCheckins() {
    const currentHour = new Date().getHours();
    if (currentHour < 6 || currentHour >= 22) return;

    const gymsRes = await pool.query(`
      SELECT g.id, g.name FROM gyms g
      WHERE g.status = 'active'
      AND NOT EXISTS (
        SELECT 1 FROM checkins ci
        WHERE ci.gym_id = g.id
        AND ci.checked_in > NOW() - INTERVAL '2 hours'
      )
    `);

    for (const gym of gymsRes.rows) {
      const existingAnomaly = await pool.query(
        "SELECT id FROM anomalies WHERE gym_id = $1 AND type = 'zero_checkins' AND resolved = FALSE",
        [gym.id]
      );

      if (existingAnomaly.rows.length === 0) {
        const res = await pool.query(
          "INSERT INTO anomalies (gym_id, type, severity, message) VALUES ($1, 'zero_checkins', 'warning', $2) RETURNING *",
          [gym.id, `No check-ins recorded for ${gym.name} in the last 2 hours.`]
        );
        this.broadcastAnomaly('ANOMALY_DETECTED', {
          anomaly_id: res.rows[0].id,
          gym_id: gym.id,
          gym_name: gym.name,
          anomaly_type: 'zero_checkins',
          severity: 'warning',
          message: res.rows[0].message
        });
      }
    }
  }

  async checkCapacityBreach() {
    const gymsRes = await pool.query(`
      SELECT g.id, g.name, g.capacity, 
      (SELECT COUNT(*) FROM checkins ci WHERE ci.gym_id = g.id AND ci.checked_out IS NULL) as current_occupancy
      FROM gyms g
    `);

    for (const gym of gymsRes.rows) {
      const occupancyPercent = (gym.current_occupancy / gym.capacity) * 100;
      if (occupancyPercent > 90) {
        const existingAnomaly = await pool.query(
          "SELECT id FROM anomalies WHERE gym_id = $1 AND type = 'capacity_breach' AND resolved = FALSE",
          [gym.id]
        );

        if (existingAnomaly.rows.length === 0) {
          const res = await pool.query(
            "INSERT INTO anomalies (gym_id, type, severity, message) VALUES ($1, 'capacity_breach', 'critical', $2) RETURNING *",
            [gym.id, `Capacity breach at ${gym.name}: ${Math.round(occupancyPercent)}% occupancy.`]
          );
          this.broadcastAnomaly('ANOMALY_DETECTED', {
            anomaly_id: res.rows[0].id,
            gym_id: gym.id,
            gym_name: gym.name,
            anomaly_type: 'capacity_breach',
            severity: 'critical',
            message: res.rows[0].message
          });
        }
      }
    }
  }

  async checkRevenueDrop() {
    const gymsRes = await pool.query('SELECT id, name FROM gyms');
    for (const gym of gymsRes.rows) {
      const todayRevenueRes = await pool.query(
        "SELECT SUM(amount) as total FROM payments WHERE gym_id = $1 AND paid_at::date = CURRENT_DATE",
        [gym.id]
      );
      const lastWeekRevenueRes = await pool.query(
        "SELECT SUM(amount) as total FROM payments WHERE gym_id = $1 AND paid_at::date = CURRENT_DATE - INTERVAL '7 days'",
        [gym.id]
      );

      const todayRevenue = parseFloat(todayRevenueRes.rows[0]?.total || 0);
      const lastWeekRevenue = parseFloat(lastWeekRevenueRes.rows[0]?.total || 0);

      if (lastWeekRevenue > 0 && todayRevenue < lastWeekRevenue * 0.7) {
        const existingAnomaly = await pool.query(
          "SELECT id FROM anomalies WHERE gym_id = $1 AND type = 'revenue_drop' AND resolved = FALSE",
          [gym.id]
        );

        if (existingAnomaly.rows.length === 0) {
          const res = await pool.query(
            "INSERT INTO anomalies (gym_id, type, severity, message) VALUES ($1, 'revenue_drop', 'warning', $2) RETURNING *",
            [gym.id, `Revenue drop detected at ${gym.name}: 30%+ below last week.`]
          );
          this.broadcastAnomaly('ANOMALY_DETECTED', {
            anomaly_id: res.rows[0].id,
            gym_id: gym.id,
            gym_name: gym.name,
            anomaly_type: 'revenue_drop',
            severity: 'warning',
            message: res.rows[0].message
          });
        }
      }
    }
  }

  async autoResolveAnomalies() {
    // Zero Check-ins auto-resolve
    const zeroResolves = await pool.query(`
      UPDATE anomalies SET resolved = TRUE, resolved_at = NOW()
      WHERE type = 'zero_checkins' AND resolved = FALSE
      AND EXISTS (
        SELECT 1 FROM checkins ci
        WHERE ci.gym_id = anomalies.gym_id
        AND ci.checked_in > anomalies.detected_at
      )
      RETURNING id, gym_id, resolved_at
    `);
    zeroResolves.rows.forEach(r => this.broadcastAnomaly('ANOMALY_RESOLVED', { anomaly_id: r.id, gym_id: r.gym_id, resolved_at: r.resolved_at }));

    // Capacity Breach auto-resolve
    const gymsRes = await pool.query(`
      SELECT g.id, g.capacity, 
      (SELECT COUNT(*) FROM checkins ci WHERE ci.gym_id = g.id AND ci.checked_out IS NULL) as current_occupancy
      FROM gyms g
    `);

    for (const gym of gymsRes.rows) {
      const occupancyPercent = (gym.current_occupancy / gym.capacity) * 100;
      if (occupancyPercent < 85) {
        const capacityResolves = await pool.query(
          "UPDATE anomalies SET resolved = TRUE, resolved_at = NOW() WHERE gym_id = $1 AND type = 'capacity_breach' AND resolved = FALSE RETURNING id, gym_id, resolved_at",
          [gym.id]
        );
        capacityResolves.rows.forEach(r => this.broadcastAnomaly('ANOMALY_RESOLVED', { anomaly_id: r.id, gym_id: r.gym_id, resolved_at: r.resolved_at }));
      }
    }
  }

  broadcastAnomaly(type, data) {
    if (this.wss) {
      this.wss.broadcast({ type, ...data });
    }
  }
}

module.exports = new AnomalyService();
