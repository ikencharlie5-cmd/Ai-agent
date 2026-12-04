import fs from 'node:fs';
import { ProxyAgent, fetch as ufetch } from 'undici';

// Loads .env (KEY=value lines) without overriding real env vars.
export function loadEnv() {
  if (!fs.existsSync('.env')) return;
  for (const line of fs.readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

// fetch that respects HTTPS_PROXY (needed in cloud sandboxes).
export function proxyFetch(url, opts = {}) {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  return proxy ? ufetch(url, { ...opts, dispatcher: new ProxyAgent(proxy) }) : ufetch(url, opts);
}
