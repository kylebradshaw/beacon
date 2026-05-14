import { TestBed } from '@angular/core/testing';
import { SearchJumpComponent } from './search-jump';
import { SearchJumpService } from '../map/search-jump.service';

describe('SearchJumpComponent', () => {
  let searchJump: { resolve: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    localStorage.clear();
    searchJump = { resolve: vi.fn().mockResolvedValue({ center: [-71, 42], zoom: 12 }) };
    TestBed.configureTestingModule({
      imports: [SearchJumpComponent],
      providers: [{ provide: SearchJumpService, useValue: searchJump }],
    });
  });

  afterEach(() => {
    localStorage.clear();
  });

  function create() {
    const fixture = TestBed.createComponent(SearchJumpComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('creates with empty query and no history', () => {
    const fixture = create();
    expect(fixture.componentInstance.query()).toBe('');
    expect(fixture.componentInstance.history()).toEqual([]);
  });

  it('loads history from localStorage on init', () => {
    localStorage.setItem('beacon-search-history', JSON.stringify(['Boston', 'NYC']));
    const fixture = create();
    expect(fixture.componentInstance.history()).toEqual(['Boston', 'NYC']);
  });

  it('handles corrupt history JSON safely', () => {
    localStorage.setItem('beacon-search-history', 'not-json');
    const fixture = create();
    expect(fixture.componentInstance.history()).toEqual([]);
  });

  it('ignores non-array history payload', () => {
    localStorage.setItem('beacon-search-history', JSON.stringify({ not: 'array' }));
    const fixture = create();
    expect(fixture.componentInstance.history()).toEqual([]);
  });

  it('openList shows list and resets active index', () => {
    const fixture = create();
    fixture.componentInstance.history.set(['Boston']);
    fixture.componentInstance.openList();
    expect(fixture.componentInstance.listVisible()).toBe(true);
    expect(fixture.componentInstance.activeIndex()).toBe(-1);
  });

  it('closeList hides and clears active', () => {
    const fixture = create();
    fixture.componentInstance.history.set(['Boston']);
    fixture.componentInstance.openList();
    fixture.componentInstance.activeIndex.set(0);
    fixture.componentInstance.closeList();
    expect(fixture.componentInstance.listVisible()).toBe(false);
    expect(fixture.componentInstance.activeIndex()).toBe(-1);
  });

  it('onArrowDown opens list if hidden', () => {
    const fixture = create();
    fixture.componentInstance.history.set(['Boston']);
    const event = { preventDefault: vi.fn() } as unknown as Event;
    fixture.componentInstance.onArrowDown(event);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(fixture.componentInstance.listVisible()).toBe(true);
  });

  it('onArrowDown advances active index, wrapping', () => {
    const fixture = create();
    fixture.componentInstance.history.set(['a', 'b']);
    fixture.componentInstance.openList();
    const e = { preventDefault: vi.fn() } as unknown as Event;
    fixture.componentInstance.onArrowDown(e);
    expect(fixture.componentInstance.activeIndex()).toBe(0);
    fixture.componentInstance.onArrowDown(e);
    expect(fixture.componentInstance.activeIndex()).toBe(1);
    fixture.componentInstance.onArrowDown(e);
    expect(fixture.componentInstance.activeIndex()).toBe(0);
  });

  it('onArrowUp wraps from -1 to end', () => {
    const fixture = create();
    fixture.componentInstance.history.set(['a', 'b']);
    fixture.componentInstance.openList();
    const e = { preventDefault: vi.fn() } as unknown as Event;
    fixture.componentInstance.onArrowUp(e);
    expect(fixture.componentInstance.activeIndex()).toBe(1);
    fixture.componentInstance.onArrowUp(e);
    expect(fixture.componentInstance.activeIndex()).toBe(0);
  });

  it('onArrowUp is a no-op when list not visible', () => {
    const fixture = create();
    const e = { preventDefault: vi.fn() } as unknown as Event;
    fixture.componentInstance.onArrowUp(e);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(fixture.componentInstance.activeIndex()).toBe(-1);
  });

  it('onSelect sets query, closes list, and triggers search', async () => {
    const fixture = create();
    fixture.componentInstance.history.set(['Boston']);
    fixture.componentInstance.openList();
    const e = { preventDefault: vi.fn() } as unknown as Event;
    await fixture.componentInstance.onSelect('Boston', e);
    expect(searchJump.resolve).toHaveBeenCalledWith('Boston');
  });

  it('onSearch with empty query is a no-op', async () => {
    const fixture = create();
    await fixture.componentInstance.onSearch();
    expect(searchJump.resolve).not.toHaveBeenCalled();
  });

  it('onSearch pushes the query to history on success', async () => {
    const fixture = create();
    fixture.componentInstance.query.set('Boston');
    await fixture.componentInstance.onSearch();
    expect(fixture.componentInstance.history()).toEqual(['Boston']);
    expect(JSON.parse(localStorage.getItem('beacon-search-history')!)).toEqual(['Boston']);
  });

  it('onSearch dedupes repeated entries and caps to 5', async () => {
    const fixture = create();
    for (const q of ['A', 'B', 'C', 'D', 'E', 'F']) {
      fixture.componentInstance.query.set(q);
      await fixture.componentInstance.onSearch();
    }
    expect(fixture.componentInstance.history()).toEqual(['F', 'E', 'D', 'C', 'B']);
  });

  it('onSearch sets error when resolve returns null', async () => {
    vi.useFakeTimers();
    searchJump.resolve.mockResolvedValue(null);
    const fixture = create();
    fixture.componentInstance.query.set('nowhere');
    await fixture.componentInstance.onSearch();
    expect(fixture.componentInstance.error()).toBe(true);
    vi.advanceTimersByTime(900);
    expect(fixture.componentInstance.error()).toBe(false);
    vi.useRealTimers();
  });

  it('onSearch with active history index searches the selected entry', async () => {
    const fixture = create();
    fixture.componentInstance.history.set(['Boston', 'NYC']);
    fixture.componentInstance.openList();
    fixture.componentInstance.activeIndex.set(1);
    fixture.componentInstance.query.set('partial');
    await fixture.componentInstance.onSearch();
    expect(searchJump.resolve).toHaveBeenCalledWith('NYC');
  });

  it('document click outside closes the list', () => {
    const fixture = create();
    fixture.componentInstance.history.set(['Boston']);
    fixture.componentInstance.openList();
    fixture.componentInstance.onDocumentClick({ target: document.body } as unknown as MouseEvent);
    expect(fixture.componentInstance.listVisible()).toBe(false);
  });

  it('renders spinner while loading', () => {
    const fixture = create();
    fixture.componentInstance.loading.set(true);
    fixture.detectChanges();
    const spinner = fixture.nativeElement.querySelector('.spinner');
    expect(spinner).toBeTruthy();
  });

  it('renders history list when listVisible', () => {
    const fixture = create();
    fixture.componentInstance.history.set(['Boston', 'NYC']);
    fixture.componentInstance.openList();
    fixture.detectChanges();
    const items = fixture.nativeElement.querySelectorAll('#search-history-list li');
    expect(items.length).toBe(2);
  });

  it('dispatches enter/arrow/escape keydown via the input', async () => {
    const fixture = create();
    fixture.componentInstance.history.set(['Boston']);
    fixture.componentInstance.openList();
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;

    fixture.componentInstance.query.set('Boston');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    fixture.detectChanges();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.listVisible()).toBe(false);
  });

  it('selecting a history item via pointerdown triggers a search', async () => {
    const fixture = create();
    fixture.componentInstance.history.set(['Boston']);
    fixture.componentInstance.openList();
    fixture.detectChanges();
    const item = fixture.nativeElement.querySelector('#search-history-list li') as HTMLElement;
    item.dispatchEvent(new PointerEvent('pointerdown'));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(searchJump.resolve).toHaveBeenCalledWith('Boston');
  });
});
