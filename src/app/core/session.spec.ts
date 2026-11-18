import { github } from './github';
import { session } from './session';

describe('session', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('asks to sign in whenever no GitHub account is signed in, even with the old demo flag', () => {
    vi.spyOn(github, 'enabled').mockReturnValue(false);
    localStorage.setItem('team-skills-hub.demo-mode', '1');
    expect(session.needsSignIn()).toBe(true);
  });

  it('skips the sign-in page when signed in', () => {
    vi.spyOn(github, 'enabled').mockReturnValue(true);
    expect(session.needsSignIn()).toBe(false);
  });
});
