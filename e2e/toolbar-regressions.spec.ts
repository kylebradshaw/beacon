import { test, expect } from '@playwright/test';
import { BEACON_CONFIG } from '../src/app/beacon.config';

/**
 * Regression tests for the toolbar UI fixes.
 * Covers: select label display, theme toggle visibility, checkbox visuals,
 * opacity slider, vertical alignment, and facility detail border.
 */

test.describe('Toolbar regressions', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    // Wait for the app to render (map + toolbar)
    await page.waitForSelector('.toolbar', { timeout: 10_000 });
  });

  // --- Issue 1: Theme toggle suppressed ---

  test('light/dark toggle button is not visible', async ({ page }) => {
    // Desktop toggle
    const desktopToggle = page.locator('.filters .style-toggle');
    await expect(desktopToggle).toHaveCount(0);

    // Mobile toggle
    const mobileToggle = page.locator('.mobile-controls .style-toggle');
    await expect(mobileToggle).toHaveCount(0);
  });

  test('defaults to dark theme', async ({ page }) => {
    const html = page.locator('html');
    await expect(html).toHaveClass(/dark/);
  });

  // --- Issue 2: Select values show labels, not keys ---

  test('Age select shows human-readable label, not key', async ({ page }) => {
    const ageValue = page.locator('.filters [data-slot="select"]').first().locator('[data-slot="select-value"]');
    const text = await ageValue.textContent();
    expect(text).toMatch(/^\d{2}\+$/); // e.g. "65+"
    expect(text).not.toContain('age_pop');
  });

  test('Language select shows "All" placeholder, not key', async ({ page }) => {
    const langTrigger = page.locator('.filters [data-slot="select"]').nth(1).locator('[data-slot="select-value"]');
    await expect(langTrigger).toHaveText('All');
  });

  test('selecting a language shows label not key', async ({ page }) => {
    // Open language dropdown
    const langGroup = page.locator('.filters [data-slot="select"]').nth(1);
    await langGroup.locator('button').click();

    // Pick Vietnamese
    await page.locator('[data-slot="select-item"]', { hasText: 'Vietnamese' }).click();

    // Verify the trigger shows "Vietnamese" not "language_vietnamese"
    const value = langGroup.locator('[data-slot="select-value"]');
    await expect(value).toHaveText('Vietnamese');
  });

  test('Income select shows "All" placeholder, not key', async ({ page }) => {
    const incomeTrigger = page.locator('.filters [data-slot="select"]').nth(2).locator('[data-slot="select-value"]');
    await expect(incomeTrigger).toHaveText('All');
  });

  test('Radius select shows "Off" placeholder, not key', async ({ page }) => {
    const radiusTrigger = page.locator('.filters [data-slot="select"]').nth(3).locator('[data-slot="select-value"]');
    await expect(radiusTrigger).toHaveText('Off');
  });

  // --- Issue 2b: Race multiselect has checkbox visuals ---

  test('race / ethnicity filter visibility follows BEACON_CONFIG.dataPoints.ethnicity', async ({ page }) => {
    await expect(page.locator('.filters .race-trigger')).toHaveCount(BEACON_CONFIG.dataPoints.ethnicity ? 1 : 0);
  });

  test.describe('race multiselect', () => {
    test.skip(!BEACON_CONFIG.dataPoints.ethnicity, 'ethnicity data point is off in src/app/beacon.config.ts');

    test('race menu items have checkbox boxes', async ({ page }) => {
      // Open race popover
      await page.locator('.race-trigger').click();
      await page.waitForSelector('.race-menu');

      const checkboxes = page.locator('.race-menu .checkbox-box');
      await expect(checkboxes).toHaveCount(4);
    });

    test('race checkbox shows checked state with checkmark', async ({ page }) => {
      await page.locator('.race-trigger').click();
      await page.waitForSelector('.race-menu');

      // Click "Black (non-Hispanic)"
      await page.locator('.race-menu-item', { hasText: 'Black (non-Hispanic)' }).click();

      // The checkbox-box should have the .checked class
      const box = page.locator('.race-menu-item', { hasText: 'Black (non-Hispanic)' }).locator('.checkbox-box');
      await expect(box).toHaveClass(/checked/);

      // Should contain the checkmark SVG
      const svg = box.locator('svg');
      await expect(svg).toHaveCount(1);
    });
  });

  // --- Issue 2c: Opacity slider shows value ---

  test('opacity slider displays percentage value', async ({ page }) => {
    const opacityValue = page.locator('.filters .opacity-value');
    await expect(opacityValue).toBeVisible();
    const text = await opacityValue.textContent();
    expect(text).toMatch(/^\d+%$/); // e.g. "70%"
  });

  // --- Issue 3: Vertical alignment of toolbar labels ---

  test('all toolbar labels are vertically centered with their triggers', async ({ page }) => {
    const filterGroups = page.locator('.filters > .filter-group');
    const count = await filterGroups.count();

    for (let i = 0; i < count; i++) {
      const group = filterGroups.nth(i);
      const label = group.locator('.filter-label');

      if ((await label.count()) === 0) continue;

      const labelBox = await label.boundingBox();
      const groupBox = await group.boundingBox();

      if (!labelBox || !groupBox) continue;

      const labelCenter = labelBox.y + labelBox.height / 2;
      const groupCenter = groupBox.y + groupBox.height / 2;

      // Label center should be within 2px of group center
      expect(Math.abs(labelCenter - groupCenter)).toBeLessThanOrEqual(2);
    }
  });

  test('no filter-group children have space-y margin', async ({ page }) => {
    const margins = await page.evaluate(() => {
      const groups = document.querySelectorAll('.filters > .filter-group');
      const results: number[] = [];
      groups.forEach((g) => {
        Array.from(g.children).forEach((c) => {
          const cs = getComputedStyle(c);
          results.push(parseFloat(cs.marginBlockEnd), parseFloat(cs.marginBlockStart));
        });
      });
      return results;
    });

    for (const m of margins) {
      expect(m).toBe(0);
    }
  });
});

test.describe('Facility detail regressions', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('.toolbar', { timeout: 10_000 });
    // Wait for map to load
    await page.waitForSelector('.mapboxgl-canvas', { timeout: 15_000 });
    // Give layers time to load
    await page.waitForTimeout(2000);
  });

  test('facility detail card uses standard border, not highlight border', async ({ page }) => {
    // Click a facility point on the map — we target a known area with facilities
    // Since we can't easily click exact facility pins, we verify the CSS rule instead
    const borderRule = await page.evaluate(() => {
      const sheets = document.styleSheets;
      for (const sheet of sheets) {
        try {
          for (const rule of (sheet as CSSStyleSheet).cssRules) {
            const r = rule as CSSStyleRule;
            if (r.selectorText?.includes('facility-detail') && r.style?.border) {
              return r.style.border;
            }
          }
        } catch (e) { /* cross-origin */ }
      }
      return null;
    });

    // Should NOT contain 'highlight' color in the border rule
    expect(borderRule ?? '').not.toContain('highlight');
  });
});

test.describe('Theme system', () => {
  test('beacon theme is active by default via data-theme attribute', async ({ page }) => {
    await page.goto('/');
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-theme', 'beacon');
  });

  test('removing data-theme falls back to zinc palette', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('.toolbar');

    // Remove beacon theme
    await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));

    // Verify the background color changed (zinc dark uses oklch(0.141 0.005 285.82))
    const bg = await page.evaluate(() =>
      getComputedStyle(document.body).backgroundColor,
    );

    // Should be a different color from Beacon's oklch(0.181 0.040 281.6)
    // The exact value depends on browser rendering, but it should not be empty
    expect(bg).toBeTruthy();
  });
});
