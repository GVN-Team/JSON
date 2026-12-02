import { writeFile } from 'node:fs/promises';
const url = process.env.CLOUDFLARE_API_URL;
if (!url) throw new Error('CLOUDFLARE_API_URL environment variable is required');
await writeFile(new URL('../config.js', import.meta.url), `window.APP_CONFIG = { API_URL: ${JSON.stringify(url.replace(/\/$/, ''))} };\n`);
