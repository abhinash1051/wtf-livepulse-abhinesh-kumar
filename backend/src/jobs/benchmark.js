const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://wtf:wtf_secret@localhost:5432/wtf_livepulse'
});

async function bench() {
  try {
    const gymRes = await pool.query('SELECT id FROM gyms LIMIT 1');
    if (gymRes.rows.length === 0) {
      console.error('No gyms found. Please seed the database first.');
      process.exit(1);
    }
    const gymId = gymRes.rows[0].id;
    const benchmarkDir = path.join(__dirname, '../../../benchmarks');
    if (!fs.existsSync(benchmarkDir)) fs.mkdirSync(benchmarkDir);

    const queries = {
      Q1_LiveOccupancy: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) SELECT COUNT(*) FROM checkins WHERE gym_id = '${gymId}' AND checked_out IS NULL;`,
      Q2_TodaysRevenue: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) SELECT SUM(amount) FROM payments WHERE gym_id = '${gymId}' AND paid_at >= CURRENT_DATE;`,
      Q3_ChurnRisk: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) SELECT id, name, last_checkin_at FROM members WHERE status='active' AND last_checkin_at < NOW() - INTERVAL '45 days';`,
      Q4_PeakHourHeatmap: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) SELECT * FROM gym_hourly_stats WHERE gym_id = '${gymId}';`,
      Q5_CrossGymRevenue: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) SELECT gym_id, SUM(amount) FROM payments WHERE paid_at >= NOW() - INTERVAL '30 days' GROUP BY gym_id ORDER BY SUM(amount) DESC;`,
      Q6_ActiveAnomalies: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) SELECT * FROM anomalies WHERE resolved = FALSE ORDER BY detected_at DESC;`
    };

    for (const [name, q] of Object.entries(queries)) {
      console.log(`Running benchmark for ${name}...`);
      const res = await pool.query(q);
      const plan = res.rows.map(r => r['QUERY PLAN']).join('\n');
      fs.writeFileSync(path.join(benchmarkDir, `${name}.txt`), plan);
    }

    console.log('Benchmarks completed. Files saved in /benchmarks');
  } catch (err) {
    console.error('Benchmark error:', err);
  } finally {
    await pool.end();
  }
}

bench();
