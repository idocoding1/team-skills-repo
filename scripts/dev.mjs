// `npm run dev`: the API (http://localhost:8787) and the app (http://localhost:3000) together.
import { spawn } from 'node:child_process';

const run = (name, args) => {
  const child = spawn('npm', ['run', ...args], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  child.on('exit', (code) => {
    console.log(`[dev] ${name} stopped (${code}); stopping the other one`);
    process.exit(code ?? 0);
  });
  return child;
};
const api = run('api', ['api']);
const app = run('app', ['start']);
process.on('SIGINT', () => {
  api.kill();
  app.kill();
});
