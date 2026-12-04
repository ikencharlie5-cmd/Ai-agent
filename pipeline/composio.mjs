// Tiny client for Composio Connect (MCP over HTTP). The ck_ key is injected by the environment's network proxy
// (header x-consumer-api-key on connect.composio.dev) — it is never stored in this repo or in env vars.
// Usage as a module: await mcp('tools/list') ; await tool('COMPOSIO_SEARCH_TOOLS', { ... })
// CLI:  node pipeline/composio.mjs tools            list the MCP tools
//       node pipeline/composio.mjs call <TOOL> '<json args>'
import { proxyFetch } from './util.mjs';

const URL_ = 'https://connect.composio.dev/mcp';
let session = null, nextId = 1;

async function rpc(method, params = {}) {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'x-consumer-api-key': 'proxy-injected' };
  if (session) headers['Mcp-Session-Id'] = session;
  const res = await proxyFetch(URL_, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params }) });
  const sid = res.headers.get('mcp-session-id'); if (sid) session = sid;
  const text = await res.text();
  if (!res.ok) throw new Error(`Composio ${res.status}: ${(res.headers.get('x-mcp-auth-failure-reason') || text).slice(0, 300)}`);
  // SSE or plain JSON: take the last JSON-RPC message
  const msgs = text.split('\n').filter((l) => l.startsWith('data:')).map((l) => JSON.parse(l.slice(5)));
  const msg = msgs.length ? msgs[msgs.length - 1] : JSON.parse(text);
  if (msg.error) throw new Error(`Composio ${method}: ${JSON.stringify(msg.error).slice(0, 400)}`);
  return msg.result;
}

let ready = null;
export async function mcp(method, params) {
  if (!ready) ready = rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'video-pipeline', version: '1.0' } });
  await ready;
  return rpc(method, params);
}

// Call an MCP tool; returns parsed JSON from its text content when possible.
export async function tool(name, args = {}) {
  const r = await mcp('tools/call', { name, arguments: args });
  const txt = (r.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  let data = txt; try { data = JSON.parse(txt); } catch {}
  if (r.isError) throw new Error(`${name} failed: ${txt.slice(0, 600)}`);
  return data;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, name, json] = process.argv.slice(2);
  (async () => {
    if (cmd === 'tools') for (const t of (await mcp('tools/list')).tools) console.log(`${t.name} — ${(t.description || '').slice(0, 150).replace(/\n/g, ' ')}`);
    else if (cmd === 'schema') console.log(JSON.stringify((await mcp('tools/list')).tools.find((t) => t.name === name)?.inputSchema, null, 1));
    else if (cmd === 'call') console.log(JSON.stringify(await tool(name, json ? JSON.parse(json) : {}), null, 1).slice(0, 6000));
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
