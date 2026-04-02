const request = require('supertest');
const { app, server, pool } = require('../../src/app');

// Mock pool query to avoid real DB connection for integration tests
// Or use a test database if available
jest.mock('../../src/db/pool', () => ({
  query: jest.fn()
}));

const poolMock = require('../../src/db/pool');

describe('REST API Endpoints', () => {
  afterAll(async () => {
    await server.close();
  });

  test('GET /api/gyms returns correct structure', async () => {
    poolMock.query.mockResolvedValueOnce({
      rows: [
        { id: 'uuid-1', name: 'WTF Gym Mumbai', city: 'Mumbai', capacity: 100, current_occupancy: 45, today_revenue: 5000, status: 'active' }
      ]
    });

    const res = await request(app).get('/api/gyms');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0]).toHaveProperty('current_occupancy');
    expect(res.body[0]).toHaveProperty('today_revenue');
  });

  test('GET /api/gyms/:id/live returns all required fields', async () => {
    const gymId = 'uuid-1';
    poolMock.query
      .mockResolvedValueOnce({ rows: [{ id: gymId, name: 'WTF Gym Mumbai', capacity: 100 }] }) // gymInfo
      .mockResolvedValueOnce({ rows: [{ count: '45' }] }) // occupancy
      .mockResolvedValueOnce({ rows: [{ total: '5000' }] }) // revenue
      .mockResolvedValueOnce({ rows: [] }) // recentEvents
      .mockResolvedValueOnce({ rows: [] }); // activeAnomalies

    const res = await request(app).get(`/api/gyms/${gymId}/live`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('current_occupancy');
    expect(res.body).toHaveProperty('today_revenue');
    expect(res.body).toHaveProperty('recent_events');
    expect(res.body).toHaveProperty('active_anomalies');
  });

  test('PATCH /api/anomalies/:id/dismiss returns 403 when anomaly is critical', async () => {
    const anomalyId = 'uuid-1';
    poolMock.query.mockResolvedValueOnce({ rows: [{ severity: 'critical' }] });

    const res = await request(app).patch(`/api/anomalies/${anomalyId}/dismiss`);
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('Critical anomalies cannot be dismissed.');
  });

  test('POST /api/simulator/start returns status running', async () => {
    const res = await request(app).post('/api/simulator/start').send({ speed: 5 });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('running');
    expect(res.body.speed).toBe(5);
  });

  test('GET /api/gyms/:id/live returns 404 for non-existent gym', async () => {
    poolMock.query.mockResolvedValueOnce({ rows: [] }); // gymInfo
    const res = await request(app).get('/api/gyms/non-existent-id/live');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Gym not found');
  });
});
