const { faker } = require('@faker-js/faker');
const pool = require('../pool');
const fs = require('fs');
const path = require('path');

async function seed() {
  const client = await pool.connect();
  try {
    console.log('Starting seed process with UUID schema...');

    // 1. Reset Schema (Careful: this will drop everything)
    await client.query('DROP MATERIALIZED VIEW IF EXISTS gym_hourly_stats CASCADE');
    await client.query('DROP TABLE IF EXISTS anomalies CASCADE');
    await client.query('DROP TABLE IF EXISTS payments CASCADE');
    await client.query('DROP TABLE IF EXISTS checkins CASCADE');
    await client.query('DROP TABLE IF EXISTS members CASCADE');
    await client.query('DROP TABLE IF EXISTS gyms CASCADE');

    // 2. Run migrations (initial schema)
    const migrationPath = path.join(__dirname, '../migrations/001_initial.sql');
    const migrationSql = fs.readFileSync(migrationPath, 'utf8');
    await client.query(migrationSql);
    console.log('Schema recreated.');

    // 3. Seed Gyms (10 locations)
    const gyms = [];
    const cities = ['Mumbai', 'Delhi', 'Bangalore', 'Hyderabad', 'Ahmedabad', 'Chennai', 'Kolkata', 'Surat', 'Pune', 'Jaipur'];

    for (let i = 0; i < 10; i++) {
      const city = cities[i];
      const res = await client.query(
        'INSERT INTO gyms (name, city, address, capacity) VALUES ($1, $2, $3, $4) RETURNING id',
        [`WTF Gym ${city}`, city, faker.location.streetAddress(), faker.number.int({ min: 80, max: 300 })]
      );
      gyms.push(res.rows[0].id);
    }
    console.log('10 Gyms seeded.');

    // 4. Seed Members (5000 members)
    const members = [];
    const planTypes = ['monthly', 'quarterly', 'annual'];
    const planPrices = { 'monthly': 1999, 'quarterly': 4999, 'annual': 14999 };
    const planDurations = { 'monthly': 30, 'quarterly': 90, 'annual': 365 };

    console.log('Seeding 5000 members...');
    for (let i = 0; i < 5000; i++) {
      const gymId = faker.helpers.arrayElement(gyms);
      const planType = faker.helpers.arrayElement(planTypes);
      const joinedAt = faker.date.past({ years: 1 });
      const planExpiresAt = new Date(joinedAt);
      planExpiresAt.setDate(planExpiresAt.getDate() + planDurations[planType]);

      const res = await client.query(
        'INSERT INTO members (name, email, phone, gym_id, plan_type, joined_at, plan_expires_at) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, gym_id, plan_type',
        [faker.person.fullName(), faker.internet.email(), faker.phone.number(), gymId, planType, joinedAt, planExpiresAt]
      );
      members.push(res.rows[0]);
    }
    console.log('5000 Members seeded.');

    // 5. Seed Historical Data (90 days of check-ins and payments)
    console.log('Seeding 90 days of historical data...');
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

    for (let day = 0; day < 90; day++) {
      const currentDate = new Date(ninetyDaysAgo);
      currentDate.setDate(currentDate.getDate() + day);

      // Random Payments each day
      const dailyPaymentsCount = faker.number.int({ min: 100, max: 200 });
      for (let p = 0; p < dailyPaymentsCount; p++) {
        const member = faker.helpers.arrayElement(members);
        await client.query(
          'INSERT INTO payments (member_id, gym_id, amount, plan_type, paid_at) VALUES ($1, $2, $3, $4, $5)',
          [member.id, member.gym_id, planPrices[member.plan_type], member.plan_type, currentDate]
        );
      }

      // Check-ins each day for each gym
      for (const gymId of gyms) {
        const checkInCount = faker.number.int({ min: 250, max: 350 });
        const gymMembers = members.filter(m => m.gym_id === gymId);

        for (let c = 0; c < checkInCount; c++) {
          const hour = faker.helpers.weightedArrayElement([
            { weight: 12, value: faker.number.int({ min: 6, max: 9 }) },   // Peak morning
            { weight: 12, value: faker.number.int({ min: 17, max: 20 }) }, // Peak evening
            { weight: 4, value: faker.number.int({ min: 10, max: 16 }) },  // Midday
            { weight: 1, value: faker.number.int({ min: 21, max: 22 }) }   // Night
          ]);

          const checkedIn = new Date(currentDate);
          checkedIn.setHours(hour, faker.number.int({ min: 0, max: 59 }));

          const duration = faker.number.int({ min: 45, max: 90 });
          const checkedOut = new Date(checkedIn);
          checkedOut.setMinutes(checkedOut.getMinutes() + duration);

          const member = faker.helpers.arrayElement(gymMembers);
          if (member) {
            await client.query(
              'INSERT INTO checkins (member_id, gym_id, checked_in, checked_out) VALUES ($1, $2, $3, $4)',
              [member.id, gymId, checkedIn, checkedOut]
            );
            // Update member's last check-in
            await client.query('UPDATE members SET last_checkin_at = $1 WHERE id = $2', [checkedIn, member.id]);
          }
        }
      }
      if (day % 10 === 0) console.log(`Processed ${day} days...`);
    }

    // Refresh Materialized View
    await client.query('REFRESH MATERIALIZED VIEW gym_hourly_stats');
    console.log('Materialized view refreshed.');

    console.log('Seeding complete successfully!');
  } catch (err) {
    console.error('Error during seeding:', err);
  } finally {
    client.release();
    process.exit();
  }
}

seed();
