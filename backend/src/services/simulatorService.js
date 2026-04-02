const pool = require('../db/pool');
const { faker } = require('@faker-js/faker');

class SimulatorService {
  constructor() {
    this.isRunning = false;
    this.speedMultiplier = 1;
    this.intervalId = null;
    this.wss = null;
  }

  setWss(wss) {
    this.wss = wss;
  }

  async start() {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log('Simulation engine started.');
    this.run();
  }

  pause() {
    this.isRunning = false;
    if (this.intervalId) {
      clearTimeout(this.intervalId);
      this.intervalId = null;
    }
    console.log('Simulation engine paused.');
  }

  setSpeed(multiplier) {
    this.speedMultiplier = multiplier;
    console.log(`Simulation speed set to ${multiplier}x.`);
  }

  async run() {
    if (!this.isRunning) return;

    try {
      await this.generateEvent();
    } catch (err) {
      console.error('Error generating simulation event:', err);
    }

    const delay = (2000 / this.speedMultiplier);
    this.intervalId = setTimeout(() => this.run(), delay);
  }

  async generateEvent() {
    const gymsRes = await pool.query('SELECT id, name, capacity FROM gyms');
    const gyms = gymsRes.rows;
    if (gyms.length === 0) return;

    const gym = faker.helpers.arrayElement(gyms);
    
    // Weighted logic: more check-ins than check-outs to simulate building occupancy
    const eventType = faker.helpers.weightedArrayElement([
      { weight: 60, value: 'CHECKIN_EVENT' },
      { weight: 30, value: 'CHECKOUT_EVENT' },
      { weight: 10, value: 'PAYMENT_EVENT' }
    ]);

    if (eventType === 'CHECKIN_EVENT') {
      const membersRes = await pool.query('SELECT id, name FROM members WHERE gym_id = $1 LIMIT 1 OFFSET floor(random() * 100)', [gym.id]);
      const member = membersRes.rows[0];

      if (member) {
        const res = await pool.query(
          'INSERT INTO checkins (member_id, gym_id, checked_in) VALUES ($1, $2, NOW()) RETURNING id, checked_in',
          [member.id, gym.id]
        );
        await pool.query('UPDATE members SET last_checkin_at = NOW() WHERE id = $1', [member.id]);
        
        const occupancyRes = await pool.query('SELECT COUNT(*) FROM checkins WHERE gym_id = $1 AND checked_out IS NULL', [gym.id]);
        const currentOccupancy = parseInt(occupancyRes.rows[0].count);

        this.broadcast({
          type: "CHECKIN_EVENT",
          gym_id: gym.id,
          member_name: member.name,
          timestamp: res.rows[0].checked_in,
          current_occupancy: currentOccupancy,
          capacity_pct: (currentOccupancy / gym.capacity) * 100
        });
      }
    } else if (eventType === 'CHECKOUT_EVENT') {
      const activeCheckInRes = await pool.query(
        'SELECT ci.id, m.name FROM checkins ci JOIN members m ON ci.member_id = m.id WHERE ci.gym_id = $1 AND ci.checked_out IS NULL LIMIT 1',
        [gym.id]
      );
      const checkIn = activeCheckInRes.rows[0];

      if (checkIn) {
        const res = await pool.query(
          'UPDATE checkins SET checked_out = NOW() WHERE id = $1 RETURNING checked_out',
          [checkIn.id]
        );
        
        const occupancyRes = await pool.query('SELECT COUNT(*) FROM checkins WHERE gym_id = $1 AND checked_out IS NULL', [gym.id]);
        const currentOccupancy = parseInt(occupancyRes.rows[0].count);

        this.broadcast({
          type: "CHECKOUT_EVENT",
          gym_id: gym.id,
          member_name: checkIn.name,
          timestamp: res.rows[0].checked_out,
          current_occupancy: currentOccupancy,
          capacity_pct: (currentOccupancy / gym.capacity) * 100
        });
      }
    } else if (eventType === 'PAYMENT_EVENT') {
      const membersRes = await pool.query('SELECT id, name, plan_type FROM members WHERE gym_id = $1 LIMIT 1 OFFSET floor(random() * 100)', [gym.id]);
      const member = membersRes.rows[0];
      const planPrices = { 'monthly': 1999, 'quarterly': 4999, 'annual': 14999 };

      if (member) {
        const amount = planPrices[member.plan_type];
        await pool.query(
          'INSERT INTO payments (member_id, gym_id, amount, plan_type, payment_type, paid_at) VALUES ($1, $2, $3, $4, $5, NOW())',
          [member.id, gym.id, amount, member.plan_type, 'renewal']
        );

        const todayTotalRes = await pool.query('SELECT SUM(amount) FROM payments WHERE gym_id = $1 AND paid_at::date = CURRENT_DATE', [gym.id]);

        this.broadcast({
          type: "PAYMENT_EVENT",
          gym_id: gym.id,
          amount: amount,
          plan_type: member.plan_type,
          member_name: member.name,
          today_total: parseFloat(todayTotalRes.rows[0].sum)
        });
      }
    }
  }

  broadcast(payload) {
    if (this.wss) {
      this.wss.broadcast(payload);
    }
  }
}

module.exports = new SimulatorService();
