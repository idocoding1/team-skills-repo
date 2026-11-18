import { TestBed } from '@angular/core/testing';
import { github } from '../../core/github';
import { DeviceFlowError, deviceFlow } from '../../core/github-auth';
import { session } from '../../core/session';
import { SignInComponent } from './sign-in.component';

const code = {
  device_code: 'dc',
  user_code: 'WDJB-MJHT',
  verification_uri: 'https://github.com/login/device',
  expires_in: 900,
  interval: 5,
};

describe('SignInComponent', () => {
  /** Renders with a Client ID set (index.html leaves it empty in tests). */
  const render = (clientId = 'Iv23test') => {
    const fixture = TestBed.createComponent(SignInComponent);
    (fixture.componentInstance as unknown as { clientId: string }).clientId = clientId;
    fixture.detectChanges();
    return fixture;
  };
  const click = async (fixture: ReturnType<typeof render>) => {
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('.btn-lg')!.click();
    await new Promise((r) => setTimeout(r));
    fixture.detectChanges();
    return el;
  };

  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(window, 'open').mockReturnValue(null);
  });
  afterEach(() => vi.restoreAllMocks());

  it('has no token field, only Sign in with GitHub', () => {
    const el = render().nativeElement as HTMLElement;
    expect(el.querySelector('input[type="password"]')).toBeNull();
    expect(el.querySelector('.btn-lg')?.textContent).toContain('Sign in with GitHub');
  });

  it('explains when the Client ID is missing', () => {
    const el = render('').nativeElement as HTMLElement;
    expect(el.querySelector('.btn-lg')).toBeNull();
    expect(el.textContent).toContain('TEAM_SKILLS_GITHUB_CLIENT_ID');
  });

  it('signs in a team member after they approve on GitHub', async () => {
    vi.spyOn(deviceFlow, 'start').mockResolvedValue(code);
    vi.spyOn(deviceFlow, 'poll').mockResolvedValue({
      token: 'ghu_x',
      refreshToken: 'ghr_y',
      expiresAt: Date.now() + 8 * 3600_000,
    });
    vi.spyOn(github, 'testConnection').mockResolvedValue('IdoCoding1');
    vi.spyOn(github, 'team').mockResolvedValue({ leads: ['idocoding1'], members: [] });
    const signedIn = vi.spyOn(session, 'signedIn').mockImplementation(() => undefined);
    await click(render());
    expect(window.open).toHaveBeenCalledWith(code.verification_uri, '_blank', 'noopener');
    expect(signedIn).toHaveBeenCalled();
    expect(github.settings().refreshToken).toBe('ghr_y');
  });

  it('shows the code while waiting for approval', async () => {
    vi.spyOn(deviceFlow, 'start').mockResolvedValue(code);
    vi.spyOn(deviceFlow, 'poll').mockReturnValue(new Promise(() => undefined));
    const el = await click(render());
    expect(el.textContent).toContain('WDJB-MJHT');
  });

  it('refuses an account that is not in team.json and forgets the token', async () => {
    vi.spyOn(deviceFlow, 'start').mockResolvedValue(code);
    vi.spyOn(deviceFlow, 'poll').mockResolvedValue({ token: 'ghu_z' });
    vi.spyOn(github, 'testConnection').mockResolvedValue('stranger');
    vi.spyOn(github, 'team').mockResolvedValue({ leads: ['idocoding1'], members: [] });
    const signedIn = vi.spyOn(session, 'signedIn').mockImplementation(() => undefined);
    const el = await click(render());
    expect(signedIn).not.toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('stranger');
    expect(github.settings().token).toBe('');
  });

  it('reports a sign-in denied on GitHub', async () => {
    vi.spyOn(deviceFlow, 'start').mockResolvedValue(code);
    vi.spyOn(deviceFlow, 'poll').mockRejectedValue(new DeviceFlowError('denied', 'access_denied'));
    const el = await click(render());
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('cancelled on GitHub');
  });
});
