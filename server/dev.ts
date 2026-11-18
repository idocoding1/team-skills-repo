/** Local API for `npm run dev`: loads .env, listens on http://localhost:8787 (ng serve proxies /api here). */
import { existsSync } from 'node:fs';
import { createApp } from './app';

if (existsSync('.env')) process.loadEnvFile('.env');
const port = Number(process.env['PORT'] ?? 8787);
createApp().listen(port, () => console.log(`[api] http://localhost:${port}`));
