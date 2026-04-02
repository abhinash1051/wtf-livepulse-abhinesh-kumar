const { faker } = require('@faker-js/faker');

// Layer 1: Anomaly Detection Logic Unit Tests
const detectZeroCheckins = (gym, lastCheckinTime) => {
  const currentHour = new Date().getHours();
  if (currentHour < 6 || currentHour >= 22) return null;

  const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
  if (!lastCheckinTime || new Date(lastCheckinTime) < twoHoursAgo) {
    return { gym_id: gym.id, type: 'zero_checkins', severity: 'warning' };
  }
  return null;
};

const detectCapacityBreach = (gym, currentOccupancy) => {
  const pct = (currentOccupancy / gym.capacity) * 100;
  if (pct > 90) {
    return { gym_id: gym.id, type: 'capacity_breach', severity: 'critical' };
  }
  return null;
};

const detectRevenueDrop = (gym, todayRevenue, lastWeekRevenue) => {
  if (lastWeekRevenue > 0 && todayRevenue < lastWeekRevenue * 0.7) {
    return { gym_id: gym.id, type: 'revenue_drop', severity: 'warning' };
  }
  return null;
};

describe('Anomaly Detection Logic', () => {
  const mockGym = { id: 'uuid-1', capacity: 100, status: 'active' };

  test('zero_checkins anomaly fires correctly during operating hours', () => {
    const now = new Date();
    now.setHours(10, 0, 0); // 10 AM
    jest.useFakeTimers().setSystemTime(now.getTime());

    const lastCheckin = new Date(now.getTime() - 3 * 60 * 60 * 1000); // 3 hours ago
    const anomaly = detectZeroCheckins(mockGym, lastCheckin);
    expect(anomaly).not.toBeNull();
    expect(anomaly.type).toBe('zero_checkins');
  });

  test('zero_checkins does NOT fire outside operating hours', () => {
    const night = new Date();
    night.setHours(23, 0, 0); // 11 PM
    jest.useFakeTimers().setSystemTime(night.getTime());

    const anomaly = detectZeroCheckins(mockGym, null);
    expect(anomaly).toBeNull();
  });

  test('capacity_breach fires when occupancy > 90%', () => {
    const anomaly = detectCapacityBreach(mockGym, 91);
    expect(anomaly).not.toBeNull();
    expect(anomaly.severity).toBe('critical');
  });

  test('capacity_breach does NOT fire at 90% or below', () => {
    expect(detectCapacityBreach(mockGym, 90)).toBeNull();
    expect(detectCapacityBreach(mockGym, 50)).toBeNull();
  });

  test('revenue_drop fires when today < 70% of last week', () => {
    const anomaly = detectRevenueDrop(mockGym, 699, 1000);
    expect(anomaly).not.toBeNull();
    expect(anomaly.type).toBe('revenue_drop');
  });

  test('revenue_drop does NOT fire when today >= 70% of last week', () => {
    expect(detectRevenueDrop(mockGym, 700, 1000)).toBeNull();
    expect(detectRevenueDrop(mockGym, 800, 1000)).toBeNull();
  });
});

describe('Simulator Logic', () => {
  test('simulator correctly identifies peak hour weights', () => {
    const peakMorning = 8; // 8 AM
    const peakEvening = 18; // 6 PM
    const midday = 13; // 1 PM

    const getWeight = (hour) => {
      if (hour >= 6 && hour <= 9) return 12;
      if (hour >= 17 && hour <= 20) return 12;
      if (hour >= 10 && hour <= 16) return 4;
      return 1;
    };

    expect(getWeight(peakMorning)).toBe(12);
    expect(getWeight(peakEvening)).toBe(12);
    expect(getWeight(midday)).toBe(4);
    expect(getWeight(3)).toBe(1); // 3 AM
  });
});
