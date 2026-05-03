/**
 * Standalone vitest tests for choropleth Mapbox expression builders.
 * These test the pure functions without requiring the Angular build pipeline.
 */
import {
  buildFillColor,
  buildHomecareFillColor,
  buildHomecareOpacity,
  buildIncomeOpacity,
  COLOR_RAMP,
  ELIGIBLE_COLOR_RAMP,
  RECEIVING_COLOR_RAMP,
  GAP_COLOR_RAMP,
  HOMECARE_RAMPS,
  MISSING_FILL_COLOR,
  MISSING_FILL_OPACITY,
} from './population-layer.service';

describe('buildFillColor (population mode)', () => {
  it('returns an interpolate expression for a string property', () => {
    const expr = buildFillColor('age_pop65plus') as unknown[];
    expect(expr[0]).toBe('interpolate');
    expect(expr[1]).toEqual(['linear']);
    expect(expr[2]).toEqual(['get', 'age_pop65plus']);
  });

  it('uses COLOR_RAMP stops', () => {
    const expr = buildFillColor('age_pop65plus') as unknown[];
    // After ['interpolate', ['linear'], input], the rest are value/color pairs
    const stops = expr.slice(3);
    for (const [value, color] of COLOR_RAMP) {
      expect(stops).toContain(value);
      expect(stops).toContain(color);
    }
  });

  it('accepts a compound expression as input', () => {
    const input = ['+', ['get', 'race_whiteNonHispanic'], ['get', 'race_blackNonHispanic']];
    const expr = buildFillColor(input) as unknown[];
    expect(expr[2]).toEqual(input);
  });
});

describe('buildHomecareFillColor', () => {
  it('returns a case expression wrapping an interpolate fallback', () => {
    const expr = buildHomecareFillColor('homecareGap') as unknown[];
    expect(expr[0]).toBe('case');
    expect(expr).toHaveLength(4);
  });

  it('checks for null as the first condition', () => {
    const expr = buildHomecareFillColor('homecareEligible') as unknown[];
    expect(expr[1]).toEqual(['==', ['get', 'homecareEligible'], null]);
    expect(expr[2]).toBe(MISSING_FILL_COLOR);
  });

  it('fallback is a single nested interpolate array (not flattened)', () => {
    const expr = buildHomecareFillColor('homecareGap') as unknown[];
    const fallback = expr[3] as unknown[];
    // Must be a nested array, not spread into the case
    expect(Array.isArray(fallback)).toBe(true);
    expect(fallback[0]).toBe('interpolate');
    expect(fallback[1]).toEqual(['linear']);
    expect(fallback[2]).toEqual(['get', 'homecareGap']);
  });

  it('uses ELIGIBLE_COLOR_RAMP for homecareEligible', () => {
    const expr = buildHomecareFillColor('homecareEligible') as unknown[];
    const fallback = expr[3] as unknown[];
    const stops = fallback.slice(3);
    for (const [value, color] of ELIGIBLE_COLOR_RAMP) {
      expect(stops).toContain(value);
      expect(stops).toContain(color);
    }
  });

  it('uses RECEIVING_COLOR_RAMP for homecareReceiving', () => {
    const expr = buildHomecareFillColor('homecareReceiving') as unknown[];
    const fallback = expr[3] as unknown[];
    const stops = fallback.slice(3);
    for (const [value, color] of RECEIVING_COLOR_RAMP) {
      expect(stops).toContain(value);
      expect(stops).toContain(color);
    }
  });

  it('uses GAP_COLOR_RAMP for homecareGap', () => {
    const expr = buildHomecareFillColor('homecareGap') as unknown[];
    const fallback = expr[3] as unknown[];
    const stops = fallback.slice(3);
    for (const [value, color] of GAP_COLOR_RAMP) {
      expect(stops).toContain(value);
      expect(stops).toContain(color);
    }
  });

  it('each mode produces a structurally different expression', () => {
    const eligible = buildHomecareFillColor('homecareEligible') as unknown[];
    const receiving = buildHomecareFillColor('homecareReceiving') as unknown[];
    const gap = buildHomecareFillColor('homecareGap') as unknown[];

    // Fallback interpolate expressions must differ
    expect(eligible[3]).not.toEqual(receiving[3]);
    expect(receiving[3]).not.toEqual(gap[3]);
    expect(eligible[3]).not.toEqual(gap[3]);
  });
});

describe('color ramp distinctness', () => {
  it('all four ramps use different color palettes', () => {
    const popColors = COLOR_RAMP.map(([, c]) => c);
    const eligibleColors = ELIGIBLE_COLOR_RAMP.map(([, c]) => c);
    const receivingColors = RECEIVING_COLOR_RAMP.map(([, c]) => c);
    const gapColors = GAP_COLOR_RAMP.map(([, c]) => c);

    expect(eligibleColors).not.toEqual(popColors);
    expect(receivingColors).not.toEqual(popColors);
    expect(gapColors).not.toEqual(popColors);
    expect(eligibleColors).not.toEqual(receivingColors);
    expect(eligibleColors).not.toEqual(gapColors);
    expect(receivingColors).not.toEqual(gapColors);
  });

  it('HOMECARE_RAMPS maps each property to its ramp', () => {
    expect(HOMECARE_RAMPS['homecareEligible']).toBe(ELIGIBLE_COLOR_RAMP);
    expect(HOMECARE_RAMPS['homecareReceiving']).toBe(RECEIVING_COLOR_RAMP);
    expect(HOMECARE_RAMPS['homecareGap']).toBe(GAP_COLOR_RAMP);
  });
});

describe('buildHomecareOpacity', () => {
  it('returns a case expression for null handling', () => {
    const expr = buildHomecareOpacity('homecareGap', 0.7) as unknown[];
    expect(expr[0]).toBe('case');
    expect(expr[1]).toEqual(['==', ['get', 'homecareGap'], null]);
    expect(expr[2]).toBe(MISSING_FILL_OPACITY);
    expect(expr[3]).toBe(0.7);
  });
});

describe('buildIncomeOpacity', () => {
  it('returns a case expression filtering by income_median range', () => {
    const expr = buildIncomeOpacity(50000, 80000, 0.7) as unknown[];
    expect(expr[0]).toBe('case');
    // The condition checks income_median is in range
    const condition = expr[1] as unknown[];
    expect(condition[0]).toBe('all');
  });
});

describe('population vs homecare expression structure', () => {
  it('population mode produces plain interpolate, homecare produces case+interpolate', () => {
    const popExpr = buildFillColor('age_pop65plus') as unknown[];
    const hcExpr = buildHomecareFillColor('homecareEligible') as unknown[];

    expect(popExpr[0]).toBe('interpolate');
    expect(hcExpr[0]).toBe('case');

    // Homecare fallback contains an interpolate
    const hcFallback = hcExpr[3] as unknown[];
    expect(hcFallback[0]).toBe('interpolate');
  });
});
