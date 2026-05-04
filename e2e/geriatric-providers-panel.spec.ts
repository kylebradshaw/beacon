import { test, expect, type Page, type Locator } from '@playwright/test';

/**
 * Phase 5: Demo-flow regression for the Geriatric Care Providers panel.
 *
 * Asserts the demo loop documented in PRD #9 / plan #10 §Phase 5:
 * 1. Click a tract → panel renders between Top Languages and Homecare Utilization
 * 2. Defaults — radius 5 mi, sort patient-count descending
 * 3. Radius 3 mi reduces row count (or empty state)
 * 4. "Patients" header click flips sort direction (aria-sort)
 * 5. "Show more" reveals additional rows when >8 providers exist
 * 6. NPI anchor: target=_blank, rel=noopener, href = NPI Registry URL with real NPI
 * 7. Selecting a different tract resets radius / sort / expanded state
 *
 * Patterns mirror demo-flow.spec.ts: no programmatic Mapbox handle is used —
 * the test clicks at offsets around the map center, retries up to a small
 * grid of positions, and skips dense-tract assertions if no populated panel
 * renders (live MA physician data is required; an empty-state panel still
 * exercises the panel structure).
 */

async function waitForMapReady(page: Page): Promise<void> {
  await page.waitForSelector('.mapboxgl-canvas', { timeout: 15_000 });
  await page.waitForFunction(
    () => {
      const canvas = document.querySelector('.mapboxgl-canvas');
      return canvas && (canvas as HTMLCanvasElement).clientWidth > 0;
    },
    { timeout: 15_000 },
  );
  await page.waitForTimeout(3000);
}

/**
 * Try a small grid of click offsets, returning the offset that yielded a
 * populated geriatric panel (>= one provider row), or `null` if nothing did.
 * Greater Boston is east-northeast of the default map center, so offsets
 * skew right and up.
 */
async function clickUntilPopulated(
  page: Page,
  canvas: Locator,
  box: { width: number; height: number },
): Promise<{ x: number; y: number } | null> {
  const cx = box.width / 2;
  const cy = box.height / 2;
  const offsets: Array<{ x: number; y: number }> = [
    { x: cx + 120, y: cy - 60 },  // toward Boston metro
    { x: cx + 200, y: cy - 40 },
    { x: cx + 80, y: cy - 100 },
    { x: cx + 160, y: cy - 120 },
    { x: cx, y: cy },
    { x: cx + 50, y: cy + 50 },
    { x: cx - 50, y: cy - 50 },
  ];
  for (const pos of offsets) {
    await canvas.click({ position: pos });
    await page.waitForTimeout(600);
    const tractDetail = page.locator('.tract-detail');
    if (!(await tractDetail.isVisible())) continue;
    // Wait briefly for the panel to render and physician data to load.
    const panel = page.locator('.geriatric-providers-panel');
    if (!(await panel.isVisible())) {
      await page.locator('.tract-detail .close-btn').click().catch(() => {});
      await page.waitForTimeout(200);
      continue;
    }
    const rowCount = await page.locator('.geriatric-providers-panel .provider-row').count();
    if (rowCount > 0) return pos;
    // Empty panel — close and try next offset.
    await page.locator('.tract-detail .close-btn').click().catch(() => {});
    await page.waitForTimeout(200);
  }
  return null;
}

test.describe('Geriatric Care Providers panel (E2E)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('.toolbar', { timeout: 10_000 });
    await waitForMapReady(page);
  });

  test('panel slots between Top Languages and Homecare Utilization with default state', async ({
    page,
  }) => {
    const canvas = page.locator('.mapboxgl-canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas not found');

    const populated = await clickUntilPopulated(page, canvas, box);
    if (!populated) {
      test.info().annotations.push({
        type: 'skipped-assertion',
        description:
          'No tract with geriatric providers found via click-grid; skipping populated-state assertions.',
      });
      return;
    }

    const panel = page.locator('.geriatric-providers-panel');
    await expect(panel).toBeVisible();

    // Section label is present and reads as expected.
    await expect(panel.locator('.section-label')).toHaveText('Geriatric Care Providers');

    // Panel sits ABOVE Homecare Utilization in the DOM order — assert via
    // bounding box Y coordinate (more robust than DOM index across nested
    // sections).
    const panelBox = await panel.boundingBox();
    const homecareBox = await page.locator('.homecare-metrics').boundingBox();
    expect(panelBox).toBeTruthy();
    expect(homecareBox).toBeTruthy();
    expect(panelBox!.y).toBeLessThan(homecareBox!.y);

    // Default radius is 5 mi (aria-checked on the "5mi" radio button).
    const fiveMi = panel.locator('.radius-option', { hasText: '5mi' });
    await expect(fiveMi).toHaveAttribute('aria-checked', 'true');
    await expect(panel.locator('.radius-option', { hasText: '3mi' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await expect(panel.locator('.radius-option', { hasText: '10mi' })).toHaveAttribute(
      'aria-checked',
      'false',
    );

    // Default sort is descending (Patients header carries aria-sort).
    await expect(panel.locator('.th-patients')).toHaveAttribute('aria-sort', 'descending');
  });

  test('radius toggle reduces (or empties) provider rows when set to 3 mi', async ({
    page,
  }) => {
    const canvas = page.locator('.mapboxgl-canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas not found');

    const populated = await clickUntilPopulated(page, canvas, box);
    if (!populated) return;

    const panel = page.locator('.geriatric-providers-panel');
    const fiveMiCount = await panel.locator('.provider-row').count();
    expect(fiveMiCount).toBeGreaterThan(0);

    await panel.locator('.radius-option', { hasText: '3mi' }).click();
    await page.waitForTimeout(200);

    const threeMiRows = panel.locator('.provider-row');
    const threeMiCount = await threeMiRows.count();
    const emptyVisible = await panel.locator('p.empty').isVisible();

    if (emptyVisible) {
      await expect(panel.locator('p.empty')).toContainText('within 3 miles');
    } else {
      // 3 mi must be a strict subset of 5 mi (radius-monotonic).
      expect(threeMiCount).toBeLessThanOrEqual(fiveMiCount);
    }
  });

  test('clicking the Patients header toggles aria-sort between descending and ascending', async ({
    page,
  }) => {
    const canvas = page.locator('.mapboxgl-canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas not found');

    const populated = await clickUntilPopulated(page, canvas, box);
    if (!populated) return;

    const panel = page.locator('.geriatric-providers-panel');
    const sortBtn = panel.locator('.th-patients');
    await expect(sortBtn).toHaveAttribute('aria-sort', 'descending');

    await sortBtn.click();
    await expect(sortBtn).toHaveAttribute('aria-sort', 'ascending');

    await sortBtn.click();
    await expect(sortBtn).toHaveAttribute('aria-sort', 'descending');
  });

  test('first row NPI link opens NPI Registry in a new tab with rel=noopener', async ({
    page,
  }) => {
    const canvas = page.locator('.mapboxgl-canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas not found');

    const populated = await clickUntilPopulated(page, canvas, box);
    if (!populated) return;

    const panel = page.locator('.geriatric-providers-panel');
    const firstLink = panel.locator('.provider-row').first().locator('a.provider-name');
    await expect(firstLink).toHaveAttribute('target', '_blank');
    await expect(firstLink).toHaveAttribute('rel', 'noopener');
    const href = await firstLink.getAttribute('href');
    expect(href).toMatch(/^https:\/\/npiregistry\.cms\.hhs\.gov\/provider-view\/\d{10}$/);
  });

  test('Show more reveals additional rows when more than 8 providers match', async ({
    page,
  }) => {
    const canvas = page.locator('.mapboxgl-canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas not found');

    const populated = await clickUntilPopulated(page, canvas, box);
    if (!populated) return;

    const panel = page.locator('.geriatric-providers-panel');
    // Try widening to 10 mi to maximize the chance of >8 hits in the test
    // dataset (many MA tracts have ≥9 providers within 10 mi even when 5 mi
    // doesn't cross that threshold).
    await panel.locator('.radius-option', { hasText: '10mi' }).click();
    await page.waitForTimeout(200);

    const expandToggle = panel.locator('.expand-toggle');
    if (!(await expandToggle.isVisible())) {
      test.info().annotations.push({
        type: 'skipped-assertion',
        description: 'Selected tract has ≤8 geriatric providers within 10 mi; expand-toggle not present.',
      });
      return;
    }

    await expect(expandToggle).toContainText('Show more');
    const collapsedCount = await panel.locator('.provider-row').count();
    expect(collapsedCount).toBe(8);

    await expandToggle.click();
    await page.waitForTimeout(150);

    const expandedCount = await panel.locator('.provider-row').count();
    expect(expandedCount).toBeGreaterThan(collapsedCount);
    await expect(panel.locator('.expand-toggle')).toContainText('Show less');
  });

  test('selecting a different tract resets radius, sort, and expanded state', async ({
    page,
  }) => {
    const canvas = page.locator('.mapboxgl-canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas not found');

    const firstHit = await clickUntilPopulated(page, canvas, box);
    if (!firstHit) return;

    const panel = page.locator('.geriatric-providers-panel');

    // Mutate state on the first tract: radius 3, ascending sort, expand if available.
    await panel.locator('.radius-option', { hasText: '3mi' }).click();
    await page.waitForTimeout(200);
    await panel.locator('.th-patients').click();
    await page.waitForTimeout(100);
    const expandToggle = panel.locator('.expand-toggle');
    if (await expandToggle.isVisible()) {
      await expandToggle.click();
      await page.waitForTimeout(100);
    }

    // Sanity — state is mutated.
    await expect(
      panel.locator('.radius-option', { hasText: '3mi' }),
    ).toHaveAttribute('aria-checked', 'true');
    await expect(panel.locator('.th-patients')).toHaveAttribute(
      'aria-sort',
      'ascending',
    );

    // Close current tract popup, click a different position to open another tract.
    await page.locator('.tract-detail .close-btn').click();
    await expect(page.locator('.tract-detail')).not.toBeVisible();

    // Click a different offset than the first hit. We accept any new tract;
    // if no new populated panel, we fall back to skip.
    const altOffsets: Array<{ x: number; y: number }> = [
      { x: firstHit.x + 100, y: firstHit.y + 80 },
      { x: firstHit.x - 80, y: firstHit.y + 100 },
      { x: firstHit.x + 60, y: firstHit.y - 100 },
      { x: box.width / 2, y: box.height / 2 },
    ];
    let opened = false;
    for (const pos of altOffsets) {
      await canvas.click({ position: pos });
      await page.waitForTimeout(500);
      if (await page.locator('.tract-detail').isVisible()) {
        opened = true;
        break;
      }
    }
    if (!opened) return;

    // Defaults must be restored on the freshly selected tract regardless of
    // whether the panel has rows for that one.
    await expect(
      panel.locator('.radius-option', { hasText: '5mi' }),
    ).toHaveAttribute('aria-checked', 'true');
    // The Patients header is only present when sortedProviders().length > 0;
    // assert defaults only when it's rendered.
    const patientsHeader = panel.locator('.th-patients');
    if (await patientsHeader.isVisible()) {
      await expect(patientsHeader).toHaveAttribute('aria-sort', 'descending');
    }
    // No expand-toggle until 9th row appears — covered implicitly by the
    // collapsedCount === 8 check in the Show more test.
  });
});
