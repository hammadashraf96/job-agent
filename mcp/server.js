#!/usr/bin/env node
// Job search for Claude and for scripts. No packages to install.
//   node mcp/server.js               an MCP server on stdin and stdout
//   node mcp/server.js --http 8020   the same tools as a web API on this computer only: GET /search_linkedin_jobs?keywords=test+engineer
import { createInterface } from "node:readline";
import { createServer } from "node:http";
import { TOOLS, call } from "./tools.js";

const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
async function answer({ method, params = {} }) {
  if (method === "initialize") return { protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: "job-agent", version: "1.0.0" } };
  if (method === "ping") return {};
  if (method === "tools/list") return { tools: Object.entries(TOOLS).map(([name, { description, inputSchema }]) => ({ name, description, inputSchema, annotations: { readOnlyHint: true, openWorldHint: true } })) };
  if (method === "tools/call") {
    try { return { content: [{ type: "text", text: JSON.stringify(await call(params.name, params.arguments), null, 1) }] }; }
    catch (e) { return { content: [{ type: "text", text: e.message }], isError: true }; }
  }
  throw Object.assign(new Error(`Unknown method ${method}`), { code: -32601 });
}

const at = process.argv.indexOf("--http");
if (at < 0) {
  const send = (m) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
  createInterface({ input: process.stdin }).on("line", async (line) => {
    if (!line.trim()) return;
    let m; try { m = JSON.parse(line); } catch { return send({ id: null, error: { code: -32700, message: "Not JSON" } }); }
    if (m?.id === undefined || !m.method) return; // a notification, or a reply: nothing to answer
    try { send({ id: m.id, result: await answer(m) }); } catch (e) { send({ id: m.id, error: { code: e.code || -32603, message: e.message } }); }
  });
} else {
  const port = Number(process.argv[at + 1]) || 8020, hosts = [`localhost:${port}`, `127.0.0.1:${port}`];
  createServer(async (req, res) => {
    const reply = (code, data) => res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify(data, null, 1));
    if (!hosts.includes(req.headers.host) || req.headers.origin) return reply(403, { error: "Only programs on this computer may use this." }); // keeps web pages out
    const u = new URL(req.url, `http://${hosts[0]}`), name = u.pathname.slice(1);
    if (!name) return reply(200, Object.fromEntries(Object.entries(TOOLS).map(([n, t]) => [`/${n}`, { about: t.description, options: t.inputSchema.properties }])));
    if (!Object.hasOwn(TOOLS, name)) return reply(404, { error: "No such address. GET / lists them." });
    const props = TOOLS[name].inputSchema.properties, args = {};
    for (const [k, v] of u.searchParams) args[k] = props[k]?.type === "integer" ? Number(v) : props[k]?.type === "boolean" ? v === "true" : v;
    try { reply(200, await call(name, args)); } catch (e) { reply(400, { error: e.message }); }
  }).listen(port, "127.0.0.1", () => console.log(`Job search API: http://localhost:${port}`));
}
