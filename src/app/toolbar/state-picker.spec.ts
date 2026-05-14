import { TestBed } from '@angular/core/testing';
import { StatePickerComponent } from './state-picker';
import { SearchJumpService } from '../map/search-jump.service';

describe('StatePickerComponent', () => {
  let searchJump: { resolve: ReturnType<typeof vi.fn> };
  let component: StatePickerComponent;

  beforeEach(() => {
    searchJump = { resolve: vi.fn().mockResolvedValue({ center: [0, 0], zoom: 7 }) };
    TestBed.configureTestingModule({
      imports: [StatePickerComponent],
      providers: [{ provide: SearchJumpService, useValue: searchJump }],
    });
    const fixture = TestBed.createComponent(StatePickerComponent);
    component = fixture.componentInstance;
  });

  it('onChange resolves via SearchJumpService for a valid state key', async () => {
    await component.onChange('ma');
    expect(searchJump.resolve).toHaveBeenCalledWith('ma');
  });

  it('onChange ignores invalid state keys', async () => {
    await component.onChange('not-a-state');
    expect(searchJump.resolve).not.toHaveBeenCalled();
  });
});
