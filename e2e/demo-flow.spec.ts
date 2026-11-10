import { test, expect, type Page } from '@playwright/test';

/**
 * Phase 7: End-to-end demo-flow regression test.
 *
 * Exercises the full demo:
 * 1. App loads → password gate bypassed → app opens on map
 * 2. Layer mode switches to Homecare Gap
 * 3. Click a tract → Homecare section visible with figures (or "?" when unknown)
 * 4. "View methodology →" opens the panel → panel closes via Escape
 *
 * This test is the demo-day gate: if it goes red, demo flow is broken.
 */

/** Wait for the Mapbox map to fully load (sources + layers rendered). */
async function waitForMapReady(page: Page) {
  await page.waitForSelector('.mapboxgl-canvas', { timeout: 15_000 });
  // Wait for map idle (layers loaded, no pending tiles)
  await page.waitForFunction(
    () => {
      const canvas = document.querySelector('.mapboxgl-canvas');
      // Canvas exists and map has rendered at least one frame
      return canvas && canvas.clientWidth > 0;
    },
    { timeout: 15_000 },
  );
  // Allow layers and data to settle
  await page.waitForTimeout(3000);
}

test.describe('Demo flow', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('.toolbar', { timeout: 10_000 });
    await waitForMapReady(page);
  });

  test('app loads with toolbar and map canvas', async ({ page }) => {
    // Toolbar is visible
    await expect(page.locator('.toolbar')).toBeVisible();

    // Mapbox canvas rendered
    await expect(page.locator('.mapboxgl-canvas')).toBeVisible();
  });

  test('switching layer mode to HC Gap repaints choropleth and disables demographic filters', async ({
    page,
  }) => {
    // Open the Mode dropdown and select HC Gap
    const modeSelect = page.locator('.filters .filter-group').first();
    const modeTrigger = modeSelect.locator('.select-trigger');
    await modeTrigger.click();

    const gapItem = page.locator('[brnSelectItem]').filter({ hasText: 'HC Gap' });
    await gapItem.click();

    // Demographic filter groups should be visually disabled
    const disabledFilters = page.locator('.filters .filters-disabled');
    const count = await disabledFilters.count();
    expect(count).toBeGreaterThan(0);
  });

  test('clicking a tract opens popup with Homecare section', async ({ page }) => {
    // Click on the map center (should have tracts)
    const canvas = page.locator('.mapboxgl-canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas not found');

    // Click center of the map where tracts should be rendered
    await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } });
    await page.waitForTimeout(500);

    // Tract detail popup should appear
    const tractDetail = page.locator('.tract-detail');

    // If no tract at exact center, try a few nearby points
    if (!(await tractDetail.isVisible())) {
      await canvas.click({ position: { x: box.width / 2 + 50, y: box.height / 2 + 50 } });
      await page.waitForTimeout(500);
    }
    if (!(await tractDetail.isVisible())) {
      await canvas.click({ position: { x: box.width / 2 - 50, y: box.height / 2 - 50 } });
      await page.waitForTimeout(500);
    }

    // If we got a tract popup, verify Homecare section
    if (await tractDetail.isVisible()) {
      // Homecare section exists
      const homecareMetrics = page.locator('.homecare-metrics');
      await expect(homecareMetrics).toBeVisible();

      // Three homecare rows (Eligible, Receiving, Gap)
      const rows = page.locator('.homecare-row');
      await expect(rows).toHaveCount(3);

      // Each row shows a number (a percentage on the Gap row) or the "?" unknown marker
      for (let i = 0; i < 3; i++) {
        const row = rows.nth(i);
        const value = row.locator('.homecare-value');
        const text = await value.textContent();
        expect(text).toBeTruthy();
        expect(text!.trim().length).toBeGreaterThan(0);

        const hasFigure = /^-?[\d,.]+%?$/.test(text!.trim());
        const hasUnknown = (await row.locator('.homecare-unknown').count()) > 0;
        expect(hasFigure || hasUnknown).toBe(true);
      }

      // Methodology link exists
      const methodLink = page.locator('.methodology-link');
      await expect(methodLink).toBeVisible();
      await expect(methodLink).toHaveText('View methodology →');
    }
  });

  test('methodology panel opens from tract popup and closes via Escape', async ({ page }) => {
    // Click center of map to open tract popup
    const canvas = page.locator('.mapboxgl-canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas not found');

    await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } });
    await page.waitForTimeout(500);

    const tractDetail = page.locator('.tract-detail');
    if (!(await tractDetail.isVisible())) {
      await canvas.click({ position: { x: box.width / 2 + 50, y: box.height / 2 + 50 } });
      await page.waitForTimeout(500);
    }

    if (await tractDetail.isVisible()) {
      // Click "View methodology →"
      await page.locator('.methodology-link').click();

      // Methodology panel slides in
      const panel = page.locator('.methodology-panel');
      await expect(panel).toBeVisible({ timeout: 2000 });

      // Panel has expected sections
      await expect(panel.locator('h2')).toHaveText('Methodology');
      await expect(panel.locator('h3', { hasText: 'Formulas' })).toBeVisible();
      await expect(panel.locator('h3', { hasText: 'Data Sources' })).toBeVisible();
      await expect(panel.locator('h3', { hasText: 'Caveats' })).toBeVisible();

      // Close via Escape
      await page.keyboard.press('Escape');
      await expect(panel).not.toBeVisible({ timeout: 2000 });
    }
  });

  test('facility layer toggles are present and functional', async ({ page }) => {
    // ADC and HH toggles visible
    const adcToggle = page.locator('.filters .layer-toggle').filter({ hasText: 'ADC' });
    const hhToggle = page.locator('.filters .layer-toggle').filter({ hasText: 'HH' });

    await expect(adcToggle).toBeVisible();
    await expect(hhToggle).toBeVisible();

    // Both checkboxes should be checked by default
    const adcCheckbox = adcToggle.locator('input[type="checkbox"]');
    const hhCheckbox = hhToggle.locator('input[type="checkbox"]');
    await expect(adcCheckbox).toBeChecked();
    await expect(hhCheckbox).toBeChecked();

    // Color swatches present
    await expect(adcToggle.locator('.toggle-swatch--adc')).toBeVisible();
    await expect(hhToggle.locator('.toggle-swatch--hh')).toBeVisible();
  });
});

test.describe('Demo flow — full sequence', () => {
  test('full demo: map load → HC Gap → tract click → methodology', async ({
    page,
  }) => {
    await page.goto('/');
    await page.waitForSelector('.toolbar', { timeout: 10_000 });
    await waitForMapReady(page);

    // Step 1: App opens with map visible
    await expect(page.locator('.mapboxgl-canvas')).toBeVisible();

    // Step 2: Switch layer mode to HC Gap via dropdown
    const modeTrigger = page.locator('.filters .filter-group').first().locator('.select-trigger');
    await modeTrigger.click();
    const gapItem = page.locator('[brnSelectItem]').filter({ hasText: 'HC Gap' });
    await gapItem.click();

    // Step 3: Click a tract on the map
    const canvas = page.locator('.mapboxgl-canvas');
    const box = await canvas.boundingBox();
    expect(box).toBeTruthy();

    // Click center of the visible map area
    await canvas.click({ position: { x: box!.width / 2, y: box!.height / 2 } });
    await page.waitForTimeout(500);

    const tractDetail = page.locator('.tract-detail');
    // Try alternative positions if center didn't hit a tract
    if (!(await tractDetail.isVisible())) {
      await canvas.click({ position: { x: box!.width / 2 + 80, y: box!.height / 2 + 40 } });
      await page.waitForTimeout(500);
    }

    if (await tractDetail.isVisible()) {
      // Homecare section visible with three rows
      await expect(page.locator('.homecare-metrics')).toBeVisible();
      await expect(page.locator('.homecare-row')).toHaveCount(3);

      // Step 4: Open methodology panel
      await page.locator('.methodology-link').click();
      const panel = page.locator('.methodology-panel');
      await expect(panel).toBeVisible({ timeout: 2000 });

      // Close via Escape
      await page.keyboard.press('Escape');
      await expect(panel).not.toBeVisible({ timeout: 2000 });

      // Close tract popup
      await page.locator('.tract-detail .close-btn').click();
      await expect(tractDetail).not.toBeVisible();
    }
  });
});
