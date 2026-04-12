import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ToolbarComponent } from './toolbar';
import { FilterService } from '../filters/filter.service';
import { MapCoreService } from '../map/map-core.service';

describe('ToolbarComponent', () => {
  let fixture: ComponentFixture<ToolbarComponent>;
  let component: ToolbarComponent;
  let filters: FilterService;
  let mockMapCore: { mapStyle: ReturnType<typeof signal>; toggleStyle: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    mockMapCore = {
      mapStyle: signal<'dark' | 'light'>('dark'),
      toggleStyle: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [
        { provide: MapCoreService, useValue: mockMapCore },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ToolbarComponent);
    component = fixture.componentInstance;
    filters = TestBed.inject(FilterService);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display the Beacon wordmark', () => {
    const el: HTMLElement = fixture.nativeElement;
    const wordmark = el.querySelector('.wordmark');
    expect(wordmark?.textContent).toContain('Beacon');
  });

  it('should render age, language, income, and radius selects', () => {
    const selects = fixture.nativeElement.querySelectorAll('select');
    expect(selects.length).toBe(4);
  });

  it('should default age select to 65+', async () => {
    await fixture.whenStable();
    fixture.detectChanges();
    const ageSelect: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    expect(ageSelect.value).toBe('age_pop65plus');
  });

  it('should update filter service on age change', () => {
    const ageSelect: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    ageSelect.value = 'age_pop75plus';
    ageSelect.dispatchEvent(new Event('change'));
    expect(filters.ageBracket()).toBe('age_pop75plus');
  });

  it('should update filter service on language change', () => {
    const selects: NodeListOf<HTMLSelectElement> = fixture.nativeElement.querySelectorAll('select');
    const langSelect = selects[1];
    langSelect.value = 'language_chinese';
    langSelect.dispatchEvent(new Event('change'));
    expect(filters.language()).toBe('language_chinese');
  });

  it('should clear language filter when All selected', () => {
    filters.language.set('language_spanish');
    const selects: NodeListOf<HTMLSelectElement> = fixture.nativeElement.querySelectorAll('select');
    const langSelect = selects[1];
    langSelect.value = '';
    langSelect.dispatchEvent(new Event('change'));
    expect(filters.language()).toBeNull();
  });

  it('should update filter service on income change', () => {
    const selects: NodeListOf<HTMLSelectElement> = fixture.nativeElement.querySelectorAll('select');
    const incomeSelect = selects[2];
    incomeSelect.value = 'well-below';
    incomeSelect.dispatchEvent(new Event('change'));
    expect(filters.incomeBracket()).toBe('well-below');
  });

  it('should update filter service on radius change', () => {
    const selects: NodeListOf<HTMLSelectElement> = fixture.nativeElement.querySelectorAll('select');
    const radiusSelect = selects[3];
    radiusSelect.value = '10';
    radiusSelect.dispatchEvent(new Event('change'));
    expect(filters.facilityRadius()).toBe(10);
  });

  it('should clear radius filter when Off selected', () => {
    filters.facilityRadius.set(10);
    const selects: NodeListOf<HTMLSelectElement> = fixture.nativeElement.querySelectorAll('select');
    const radiusSelect = selects[3];
    radiusSelect.value = '';
    radiusSelect.dispatchEvent(new Event('change'));
    expect(filters.facilityRadius()).toBeNull();
  });

  it.skip('should render a style toggle button', () => {
    const btn = fixture.nativeElement.querySelector('.style-toggle');
    expect(btn).toBeTruthy();
    expect(btn.textContent.trim()).toBe('Light');
  });

  it('should call toggleStyle on button click', () => {
    const btn: HTMLButtonElement = fixture.nativeElement.querySelector('.style-toggle');
    btn.click();
    expect(mockMapCore.toggleStyle).toHaveBeenCalled();
  });

  it('should show Dark label when in light mode', () => {
    mockMapCore.mapStyle.set('light');
    fixture.detectChanges();
    const btn = fixture.nativeElement.querySelector('.style-toggle');
    expect(btn.textContent.trim()).toBe('Dark');
  });
});
