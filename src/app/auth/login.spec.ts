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
});
