import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ToolbarComponent } from './toolbar';
import { FilterService } from '../filters/filter.service';

describe('ToolbarComponent', () => {
  let fixture: ComponentFixture<ToolbarComponent>;
  let component: ToolbarComponent;
  let filters: FilterService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ToolbarComponent],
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

  it('should render age, language, and income selects', () => {
    const selects = fixture.nativeElement.querySelectorAll('select');
    expect(selects.length).toBe(3);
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
});
