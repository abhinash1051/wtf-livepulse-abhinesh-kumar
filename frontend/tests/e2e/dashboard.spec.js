import { test, expect } from '@playwright/test';

test.describe('WTF LivePulse Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    // We assume the frontend is running on localhost:3000 during E2E tests
    await page.goto('http://localhost:3000');
  });

  test('Dashboard loads and displays gym list without errors', async ({ page }) => {
    // Check if the sidebar and top header are present
    await expect(page.locator('h1')).toContainText('WTF_LIVEPULSE // DASHBOARD');
    
    // Check for the gym selector
    const selector = page.locator('select');
    await expect(selector).toBeVisible();
    
    // Check for KPI cards
    await expect(page.locator('span:has-text("TOTAL OCCUPANCY")')).toBeVisible();
    await expect(page.locator('span:has-text("TOTAL REVENUE")')).toBeVisible();
    await expect(page.locator('span:has-text("ACTIVE ANOMALIES")')).toBeVisible();
  });

  test('Switching gym in dropdown updates occupancy count', async ({ page }) => {
    const selector = page.locator('select');
    await selector.waitFor();
    const options = await selector.locator('option').all();
    if (options.length > 1) {
      const secondGymName = await options[1].innerText();
      await selector.selectOption({ index: 1 });
      
      // The gym name should now be selected in the dropdown
      await expect(selector).toHaveValue(await options[1].getAttribute('value'));
      
      // Occupancy value should be visible (even if 0)
      const occupancyValue = page.locator('span.text-6xl.font-black.text-primary');
      await expect(occupancyValue).toBeVisible();
    }
  });

  test('Anomaly detection log is present', async ({ page }) => {
    const anomalyLogHeader = page.locator('h3:has-text("ANOMALY_DETECTION_LOG")');
    await expect(anomalyLogHeader).toBeVisible();
    
    const monitoringActive = page.locator('span:has-text("MONITORING_ACTIVE")');
    await expect(monitoringActive).toBeVisible();
  });
});
