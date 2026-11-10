import { TestBed } from '@angular/core/testing';
import { FilterService } from './filter.service';
import { BEACON_CONFIG_TOKEN } from '../beacon-config.token';

describe('FilterService', () => {
  let service: FilterService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(FilterService);
  });

  it('should default to age_pop65plus', () => {
    expect(service.ageBracket()).toBe('age_pop65plus');
  });

  it('should default language to null', () => {
    expect(service.language()).toBeNull();
  });

  it('should default income bracket to null', () => {
    expect(service.incomeBracket()).toBeNull();
  });

  it('activeColorProperty returns age bracket when no language selected', () => {
    service.ageBracket.set('age_pop75plus');
    expect(service.activeColorProperty()).toBe('age_pop75plus');
  });

  it('activeColorProperty returns language key when language selected', () => {
    service.language.set('language_vietnamese');
    expect(service.activeColorProperty()).toBe('language_vietnamese');
  });

  it('activeColorProperty prefers language over age bracket', () => {
    service.ageBracket.set('age_pop80plus');
    service.language.set('language_chinese');
    expect(service.activeColorProperty()).toBe('language_chinese');
  });

  it('clearing language reverts to age bracket', () => {
    service.language.set('language_spanish');
    expect(service.activeColorProperty()).toBe('language_spanish');

    service.language.set(null);
    expect(service.activeColorProperty()).toBe('age_pop65plus');
  });

  it('incomeRange returns null when no bracket selected', () => {
    expect(service.incomeRange()).toBeNull();
  });

  it('incomeRange returns correct range for bracket', () => {
    service.incomeBracket.set('well-below');
    expect(service.incomeRange()).toEqual([0, 53_400]);

    service.incomeBracket.set('above');
    expect(service.incomeRange()).toEqual([102_351, 133_500]);
  });

  it('incomeRange returns null when bracket cleared', () => {
    service.incomeBracket.set('at');
    expect(service.incomeRange()).not.toBeNull();

    service.incomeBracket.set(null);
    expect(service.incomeRange()).toBeNull();
  });

  // layerMode tests
  it('should default layerMode to population', () => {
    expect(service.layerMode()).toBe('population');
  });

  it('activeColorProperty returns homecare property when layerMode is homecareEligible', () => {
    service.layerMode.set('homecareEligible');
    expect(service.activeColorProperty()).toBe('homecareEligible');
  });

  it('activeColorProperty returns homecare property when layerMode is homecareReceiving', () => {
    service.layerMode.set('homecareReceiving');
    expect(service.activeColorProperty()).toBe('homecareReceiving');
  });

  it('activeColorProperty returns homecare property when layerMode is homecareGap', () => {
    service.layerMode.set('homecareGap');
    expect(service.activeColorProperty()).toBe('homecareGap');
  });

  it('activeColorProperty ignores demographic filters in homecare mode', () => {
    service.language.set('language_spanish');
    service.races.set(new Set(['race_blackNonHispanic']));
    service.layerMode.set('homecareGap');
    expect(service.activeColorProperty()).toBe('homecareGap');
  });

  it('switching back to population mode restores demographic filter behavior', () => {
    service.language.set('language_spanish');
    service.layerMode.set('homecareGap');
    expect(service.activeColorProperty()).toBe('homecareGap');

    service.layerMode.set('population');
    expect(service.activeColorProperty()).toBe('language_spanish');
  });

  it('toggleRace adds and removes a key', () => {
    service.toggleRace('race_whiteNonHispanic' as any);
    expect(service.races().has('race_whiteNonHispanic' as any)).toBe(true);
    service.toggleRace('race_whiteNonHispanic' as any);
    expect(service.races().has('race_whiteNonHispanic' as any)).toBe(false);
  });

  // Ethnicity data point is off in the shipped BEACON_CONFIG
  it('ethnicityEnabled is false with the shipped config', () => {
    expect(service.ethnicityEnabled).toBe(false);
  });

  it('activeRaces is empty while ethnicity is off, even with races selected', () => {
    service.races.set(new Set(['race_blackNonHispanic', 'race_whiteNonHispanic'] as any));
    expect(service.activeRaces()).toEqual([]);
  });

  it('activeColorProperty ignores race selections while ethnicity is off', () => {
    service.races.set(new Set(['race_blackNonHispanic'] as any));
    expect(service.activeColorProperty()).toBe('age_pop65plus');

    service.language.set('language_spanish');
    expect(service.activeColorProperty()).toBe('language_spanish');
  });
});

describe('FilterService with ethnicity enabled', () => {
  let service: FilterService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: BEACON_CONFIG_TOKEN, useValue: { dataPoints: { ethnicity: true } } }],
    });
    service = TestBed.inject(FilterService);
  });

  it('ethnicityEnabled is true', () => {
    expect(service.ethnicityEnabled).toBe(true);
  });

  it('activeRaces mirrors the selected races', () => {
    service.races.set(new Set(['race_hispanicLatino'] as any));
    expect(service.activeRaces()).toEqual(['race_hispanicLatino']);
  });

  it('activeColorProperty returns the single selected race key', () => {
    service.races.set(new Set(['race_blackNonHispanic'] as any));
    expect(service.activeColorProperty()).toBe('race_blackNonHispanic');
  });

  it('activeColorProperty combines multiple selected races into a sum expression', () => {
    service.races.set(new Set(['race_blackNonHispanic', 'race_whiteNonHispanic'] as any));
    const expr = service.activeColorProperty() as unknown[];
    expect(expr[0]).toBe('+');
    expect(expr).toContainEqual(['get', 'race_blackNonHispanic']);
    expect(expr).toContainEqual(['get', 'race_whiteNonHispanic']);
  });
});
