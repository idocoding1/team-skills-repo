// `npm run check:github`: checks .env against GitHub without printing any secret.
// The App ID + private key must belong together, and the app must be installed on SKILLS_REPO.
import { createPrivateKey, createSign } from 'node:crypto';
import { existsSync } from 'node:fs';

if (!existsSync('.env')) {
  console.error('No .env here. Copy .env.example to .env and fill it in.');
  process.exit(1);
}
process.loadEnvFile('.env');
const env = process.env;
let ok = true;
const check = (pass, label, detail = '') => {
  console.log(`${pass ? 'OK  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!pass) ok = false;
  return pass;
};

const appId = (env.GITHUB_APP_ID ?? '').trim();
const repo = (env.SKILLS_REPO ?? '').trim();
check(/^[\w.-]+\/[\w.-]+$/.test(repo), 'SKILLS_REPO', repo);
check(/^Iv/.test(env.GITHUB_CLIENT_ID ?? ''), 'GITHUB_CLIENT_ID');
check(/^\d+$/.test(appId), 'GITHUB_APP_ID is a number', appId ? '' : 'empty: copy "App ID" from the GitHub App settings page');
check((env.SESSION_SECRET ?? '').trim().length >= 32, 'SESSION_SECRET is at least 32 characters');

let key = null;
try {
  key = createPrivateKey((env.GITHUB_APP_PRIVATE_KEY ?? '').replace(/\\n/g, '\n').trim());
  check(true, 'GITHUB_APP_PRIVATE_KEY loads', `${key.asymmetricKeyType} ${key.asymmetricKeyDetails.modulusLength} bits`);
} catch (e) {
  check(false, 'GITHUB_APP_PRIVATE_KEY loads', e.message);
}

if (key && /^\d+$/.test(appId)) {                                                        
  const b = (s) => Buffer.from(s).toString('base64url');
  const iat = Math.floor(Date.now() / 1000) - 60;
  const body = `${b(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b(JSON.stringify({ iat, exp: iat + 540, iss: appId }))}`;
  const jwt = `${body}.${createSign('RSA-SHA256').update(body).sign(key).toString('base64url')}`;
  const headers = { Accept: 'application/vnd.github+json', Authorization: `Bearer ${jwt}`, 'X-GitHub-Api-Version': '2022-11-28' };
  try {
    const app = await fetch('https://api.github.com/app', { headers });
    const a = await app.json();
    if (check(app.ok, 'App ID and private key belong together', app.ok ? `app "${a.name}" owned by ${a.owner.login}` : a.message)) {
      check(a.client_id === env.GITHUB_CLIENT_ID, 'GITHUB_CLIENT_ID is this app\'s Client ID');
      check(a.permissions?.contents === 'write' && a.permissions?.pull_requests === 'write', 'App has Contents + Pull requests: write', JSON.stringify(a.permissions));
      const inst = await fetch(`https://api.github.com/repos/${repo}/installation`, { headers });
      check(inst.ok, `App is installed on ${repo}`, inst.ok ? '' : 'install it: app settings → Install App → only select repositories');
    }
  } catch (e) {
    check(false, 'Reach api.github.com', e.cause?.code ?? e.message);
  }
}
console.log(ok ? '\nAll good: run `npm run dev`.' : '\nFix the FAIL lines above, save .env, and run this again.');
process.exit(ok ? 0 : 1);
