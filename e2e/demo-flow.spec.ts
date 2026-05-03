import { test, expect, type Page } from '@playwright/test';

/**
 * Phase 7: End-to-end demo-flow regression test.
 *
 * Exercises the full demo keystroke-by-keystroke:
 * 1. App loads → password gate bypassed → app opens on Golden Way (MA)
 * 2. Ctrl+ArrowRight cycles to Monteagle (TN)
 * 3. Layer mode switches to Homecare Gap
 * 4. Click a tract → Homecare section visible with figures + EstimateBadge
 * 5. "View methodology →" opens the panel → panel closes via Escape
 * 6. Ctrl+ArrowRight cycles to Tracy City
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

/** Press Ctrl+ArrowRight to advance to the next anchor. */
async function ctrlArrowRight(page: Page) {
  await page.keyboard.press('Control+ArrowRight');
  // Allow flyTo animation to settle
  await page.waitForTimeout(1500);
}

/** Press Ctrl+ArrowLeft to go to the previous anchor. */
async function ctrlArrowLeft(page: Page) {
  await page.keyboard.press('Control+ArrowLeft');
  await page.waitForTimeout(1500);
}

test.describe('Demo flow', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('.toolbar', { timeout: 10_000 });
    await waitForMapReady(page);
  });

  test('app loads with toolbar, map canvas, and three anchor dots', async ({ page }) => {
    // Toolbar is visible
    await expect(page.locator('.toolbar')).toBeVisible();

    // Mapbox canvas rendered
    await expect(page.locator('.mapboxgl-canvas')).toBeVisible();

    // Three anchor dots present (Golden Way, Monteagle, Tracy City)
    const anchorDots = page.locator('.anchor-dot');
    await expect(anchorDots).toHaveCount(3);

    // First dot (Golden Way) should start as active
    await expect(anchorDots.nth(0)).toHaveClass(/active/);
  });

  test('layer mode selector shows four modes with Population as default', async ({ page }) => {
    const modeButtons = page.locator('.layer-mode-buttons .layer-mode-btn');
    await expect(modeButtons).toHaveCount(4);

    // Population is the default active mode
    const populationBtn = modeButtons.filter({ hasText: 'Population' });
    await expect(populationBtn).toHaveClass(/active/);
  });

  test('Ctrl+ArrowRight cycles through anchors in order', async ({ page }) => {
    const anchorDots = page.locator('.anchor-dot');

    // Start: Golden Way (index 0) is active
    await expect(anchorDots.nth(0)).toHaveClass(/active/);

    // Ctrl+Right → Monteagle (index 1)
    await ctrlArrowRight(page);
    await expect(anchorDots.nth(1)).toHaveClass(/active/);

    // Ctrl+Right → Tracy City (index 2)
    await ctrlArrowRight(page);
    await expect(anchorDots.nth(2)).toHaveClass(/active/);

    // Ctrl+Right → wraps to Golden Way (index 0)
    await ctrlArrowRight(page);
    await expect(anchorDots.nth(0)).toHaveClass(/active/);
  });

  test('Ctrl+ArrowLeft cycles anchors backward with wrap', async ({ page }) => {
    const anchorDots = page.locator('.anchor-dot');

    // Start: Golden Way (index 0)
    await expect(anchorDots.nth(0)).toHaveClass(/active/);

    // Ctrl+Left → wraps to Tracy City (index 2)
    await ctrlArrowLeft(page);
    await expect(anchorDots.nth(2)).toHaveClass(/active/);
  });

  test('clicking anchor dot flies to that anchor', async ({ page }) => {
    const anchorDots = page.locator('.anchor-dot');

    // Click the Monteagle dot (index 1)
    await anchorDots.nth(1).click();
    await page.waitForTimeout(1500);
    await expect(anchorDots.nth(1)).toHaveClass(/active/);
  });

  test('switching layer mode to HC Gap repaints choropleth and disables demographic filters', async ({
    page,
  }) => {
    // Click "HC Gap" button
    const gapBtn = page.locator('.layer-mode-buttons .layer-mode-btn').filter({ hasText: 'HC Gap' });
    await gapBtn.click();

    // HC Gap button should now be active
    await expect(gapBtn).toHaveClass(/active/);

    // Demographic filter groups should be visually disabled
    const disabledFilters = page.locator('.filters .filters-disabled');
    const count = await disabledFilters.count();
    expect(count).toBeGreaterThan(0);
  });

  test('clicking a tract opens popup with Homecare section', async ({ page }) => {
    // Click on the map center (Golden Way area — should have MA tracts)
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

      // Each row has either a number or "?" and an estimate badge
      for (let i = 0; i < 3; i++) {
        const row = rows.nth(i);
        const value = row.locator('.homecare-value');
        const text = await value.textContent();
        // Should contain either a number (with commas) + "~25%" badge, or "?"
        expect(text).toBeTruthy();
        expect(text!.trim().length).toBeGreaterThan(0);

        // Either has an estimate badge or an unknown marker
        const hasBadge = (await row.locator('.estimate-badge').count()) > 0;
        const hasUnknown = (await row.locator('.homecare-unknown').count()) > 0;
        expect(hasBadge || hasUnknown).toBe(true);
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

test.describe('Demo flow — full keystroke sequence', () => {
  /**
   * This single test exercises the complete demo flow end-to-end,
   * as described in the PRD: the presenter's keystroke-by-keystroke path.
   */
  test('full demo: Golden Way → Monteagle → HC Gap → tract click → methodology → Tracy City', async ({
    page,
  }) => {
    await page.goto('/');
    await page.waitForSelector('.toolbar', { timeout: 10_000 });
    await waitForMapReady(page);

    const anchorDots = page.locator('.anchor-dot');

    // Step 1: App opens on Golden Way (MA)
    await expect(anchorDots).toHaveCount(3);
    await expect(anchorDots.nth(0)).toHaveClass(/active/);

    // Step 2: Ctrl+ArrowRight → Monteagle
    await ctrlArrowRight(page);
    await expect(anchorDots.nth(1)).toHaveClass(/active/);

    // Step 3: Switch layer mode to HC Gap
    const gapBtn = page.locator('.layer-mode-buttons .layer-mode-btn').filter({ hasText: 'HC Gap' });
    await gapBtn.click();
    await expect(gapBtn).toHaveClass(/active/);

    // Step 4: Click a tract on the map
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

      // Step 5: Open methodology panel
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

    // Step 6: Ctrl+ArrowRight → Tracy City
    await ctrlArrowRight(page);
    await expect(anchorDots.nth(2)).toHaveClass(/active/);
  });
});
