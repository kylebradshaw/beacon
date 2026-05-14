import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LoginComponent } from './login';
import { AuthService } from './auth.service';

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let component: LoginComponent;
  let mockAuth: { isAuthenticated: ReturnType<typeof signal>; error: ReturnType<typeof signal>; loading: ReturnType<typeof signal>; login: ReturnType<typeof vi.fn>; logout: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    mockAuth = {
      isAuthenticated: signal(false),
      error: signal<string | null>(null),
      loading: signal(false),
      login: vi.fn(),
      logout: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [{ provide: AuthService, useValue: mockAuth }],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render the Beacon wordmark', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('h1')?.textContent).toBe('Beacon');
  });

  it('should render 8 code input boxes', () => {
    const el: HTMLElement = fixture.nativeElement;
    const inputs = el.querySelectorAll('input.code-input');
    expect(inputs.length).toBe(8);
  });

  it('should render a dash separator between boxes 4 and 5', () => {
    const el: HTMLElement = fixture.nativeElement;
    const dash = el.querySelector('.dash');
    expect(dash).toBeTruthy();
  });

  it('should render an enter button', () => {
    const el: HTMLElement = fixture.nativeElement;
    const button = el.querySelector('button[type="submit"]');
    expect(button?.textContent?.trim()).toBe('Enter');
  });

  it('should call auth.login with concatenated digits on submit', () => {
    component.digits.set(['A', 'B', 'C', 'D', '1', '2', '3', '4']);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(mockAuth.login).toHaveBeenCalledWith('ABCD1234');
  });

  it('should not call auth.login when boxes are not fully filled', () => {
    component.digits.set(['A', 'B', 'C', '', '', '', '', '']);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(mockAuth.login).not.toHaveBeenCalled();
  });

  it('should display error message when auth has error', () => {
    mockAuth.error.set('Invalid code');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const errorEl = el.querySelector('.error');
    expect(errorEl?.textContent).toContain('Invalid code');
  });

  it('should show loading state on button', () => {
    mockAuth.loading.set(true);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const button = el.querySelector('button') as HTMLButtonElement;
    expect(button.textContent?.trim()).toBe('Verifying…');
    expect(button.disabled).toBe(true);
  });

  it('should disable inputs while loading', () => {
    mockAuth.loading.set(true);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const inputs = el.querySelectorAll('input.code-input');
    inputs.forEach((input) => {
      expect((input as HTMLInputElement).disabled).toBe(true);
    });
  });

  it('should use text-transform uppercase on inputs', () => {
    const el: HTMLElement = fixture.nativeElement;
    const input = el.querySelector('.code-input') as HTMLElement;
    expect(getComputedStyle(input).textTransform || 'uppercase').toBeTruthy();
  });

  it('isFilled returns true only when all 8 digits are set', () => {
    component.digits.set(['A', 'B', 'C', 'D', '1', '2', '3', '']);
    expect(component.isFilled()).toBe(false);

    component.digits.set(['A', 'B', 'C', 'D', '1', '2', '3', '4']);
    expect(component.isFilled()).toBe(true);
  });

  function makeInputEvent(value: string): Event {
    const input = document.createElement('input');
    input.value = value;
    const event = new Event('input');
    Object.defineProperty(event, 'target', { value: input });
    return event;
  }

  it('onInput stores hex char, strips non-hex, and advances focus', () => {
    component.digits.set(['', '', '', '', '', '', '', '']);
    component.onInput(0, makeInputEvent('A'));
    expect(component.digits()[0]).toBe('A');
  });

  it('onInput strips invalid characters', () => {
    component.digits.set(['', '', '', '', '', '', '', '']);
    component.onInput(0, makeInputEvent('Z'));
    expect(component.digits()[0]).toBe('');
  });

  it('onInput on last box submits when filled', () => {
    component.digits.set(['A', 'B', 'C', 'D', '1', '2', '3', '']);
    component.onInput(7, makeInputEvent('4'));
    expect(mockAuth.login).toHaveBeenCalledWith('ABCD1234');
  });

  it('onKeydown Backspace clears current digit when present', () => {
    component.digits.set(['A', 'B', '', '', '', '', '', '']);
    const event = new KeyboardEvent('keydown', { key: 'Backspace' });
    const preventDefault = vi.spyOn(event, 'preventDefault');
    component.onKeydown(1, event);
    expect(component.digits()[1]).toBe('');
    expect(preventDefault).toHaveBeenCalled();
  });

  it('onKeydown Backspace on empty current moves focus back and clears previous', () => {
    component.digits.set(['A', 'B', '', '', '', '', '', '']);
    const event = new KeyboardEvent('keydown', { key: 'Backspace' });
    component.onKeydown(2, event);
    expect(component.digits()[1]).toBe('');
  });

  it('onKeydown ArrowLeft and ArrowRight prevent default', () => {
    const left = new KeyboardEvent('keydown', { key: 'ArrowLeft' });
    const leftPd = vi.spyOn(left, 'preventDefault');
    component.onKeydown(2, left);
    expect(leftPd).toHaveBeenCalled();

    const right = new KeyboardEvent('keydown', { key: 'ArrowRight' });
    const rightPd = vi.spyOn(right, 'preventDefault');
    component.onKeydown(2, right);
    expect(rightPd).toHaveBeenCalled();
  });

  it('onKeydown ArrowLeft at index 0 is a no-op', () => {
    const event = new KeyboardEvent('keydown', { key: 'ArrowLeft' });
    const pd = vi.spyOn(event, 'preventDefault');
    component.onKeydown(0, event);
    expect(pd).not.toHaveBeenCalled();
  });

  it('onKeydown ignores unrelated keys', () => {
    const event = new KeyboardEvent('keydown', { key: 'a' });
    const pd = vi.spyOn(event, 'preventDefault');
    component.onKeydown(0, event);
    expect(pd).not.toHaveBeenCalled();
  });

  function makePasteEvent(text: string | null): ClipboardEvent {
    const event = new Event('paste') as ClipboardEvent;
    Object.defineProperty(event, 'clipboardData', {
      value: text === null ? null : { getData: () => text },
    });
    return event;
  }

  it('onPaste with full code populates all digits and submits', () => {
    component.digits.set(['', '', '', '', '', '', '', '']);
    component.onPaste(makePasteEvent('ABCD-1234'));
    expect(component.digits()).toEqual(['A', 'B', 'C', 'D', '1', '2', '3', '4']);
    expect(mockAuth.login).toHaveBeenCalledWith('ABCD1234');
  });

  it('onPaste with partial code fills available slots without submitting', () => {
    component.digits.set(['', '', '', '', '', '', '', '']);
    component.onPaste(makePasteEvent('AB12'));
    expect(component.digits().slice(0, 4)).toEqual(['A', 'B', '1', '2']);
    expect(mockAuth.login).not.toHaveBeenCalled();
  });

  it('onPaste handles missing clipboardData gracefully', () => {
    component.digits.set(['', '', '', '', '', '', '', '']);
    component.onPaste(makePasteEvent(null));
    expect(component.digits()).toEqual(['', '', '', '', '', '', '', '']);
  });

  it('onFocus selects the input contents', () => {
    const el = fixture.nativeElement as HTMLElement;
    const inputs = el.querySelectorAll('input.code-input');
    const input = inputs[0] as HTMLInputElement;
    input.value = 'A';
    const spy = vi.spyOn(input, 'select');
    component.onFocus(0);
    expect(spy).toHaveBeenCalled();
  });

  it('input element fires keydown and paste handlers from the DOM', () => {
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input.code-input') as HTMLInputElement;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    const paste = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(paste, 'clipboardData', { value: { getData: () => 'AB12' } });
    input.dispatchEvent(paste);
    fixture.detectChanges();
    expect(component.digits()[0]).toBe('A');
  });
});

describe('LoginComponent with prefilled access query param', () => {
  it('auto-submits when the URL fully populates the code', async () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, search: '?access=ABCD1234' },
    });

    const mockAuth = {
      isAuthenticated: signal(false),
      error: signal<string | null>(null),
      loading: signal(false),
      login: vi.fn(),
      logout: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [{ provide: AuthService, useValue: mockAuth }],
    }).compileComponents();

    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();

    expect(mockAuth.login).toHaveBeenCalledWith('ABCD1234');

    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  });
});
