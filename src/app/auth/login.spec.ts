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

  it('should render a text input for code entry', () => {
    const el: HTMLElement = fixture.nativeElement;
    const input = el.querySelector('input[type="text"]');
    expect(input).toBeTruthy();
  });

  it('should render an enter button', () => {
    const el: HTMLElement = fixture.nativeElement;
    const button = el.querySelector('button[type="submit"]');
    expect(button?.textContent?.trim()).toBe('Enter');
  });

  it('should call auth.login on form submit', () => {
    const el: HTMLElement = fixture.nativeElement;
    const input = el.querySelector('input') as HTMLInputElement;
    const form = el.querySelector('form') as HTMLFormElement;

    input.value = 'BEACON-1234-5678';
    input.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(mockAuth.login).toHaveBeenCalledWith('BEACON-1234-5678');
  });

  it('should not call auth.login with empty code', () => {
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

  it('should disable input while loading', () => {
    mockAuth.loading.set(true);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const input = el.querySelector('input') as HTMLInputElement;
    expect(input.disabled).toBe(true);
  });
});
