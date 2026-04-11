import { TestBed } from '@angular/core/testing';
import { FilterService } from './filter.service';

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
});
