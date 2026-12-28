import test from "node:test"; import assert from "node:assert/strict";
import { spawn } from "node:child_process"; import { mkdtemp, readFile } from "node:fs/promises"; import { tmpdir } from "node:os"; import { join } from "node:path";
import { readCards, searchUrl, pacer, searchLinkedIn, DAILY, GAP } from "../mcp/linkedin.js";
import { call } from "../mcp/tools.js"; import { slugs, closest } from "../mcp/elsewhere.js"; import { strip, readLink } from "../lib/boards.js";

const card = (id, title = "Test &amp; Validation Engineer") => `<li><div class="base-card" data-entity-urn="urn:li:jobPosting:${id}"><h3 class="base-search-card__title">\n ${title} \n</h3><h4 class="base-search-card__subtitle"><a href="#">\n Acme\n</a></h4><span class="job-search-card__location">\n Austin, TX </span><time class="job-search-card__listdate" datetime="2026-12-20">1 week ago</time></div></li>`;
const page = (n, from = 0) => Array.from({ length: n }, (_, i) => card(from + i + 1)).join("");
const rig = async (replies) => {
  const file = join(await mkdtemp(join(tmpdir(), "pace-")), "p.json"), c = { t: Date.UTC(2026, 11, 28, 9), calls: [], slept: [] };
  const make = () => pacer({ file, now: () => c.t, sleep: async (ms) => { c.slept.push(ms); c.t += ms; }, fetch: async (url, o) => { c.calls.push([url, o]); const [status, body = ""] = replies[Math.min(c.calls.length, replies.length) - 1]; return new Response(body, { status }); } });
  return { c, make, pace: make(), file };
};

test("reads a search card", () => assert.deepEqual(readCards(card(42) + "<li>an advert</li>"), [{ id: "42", title: "Test & Validation Engineer", company: "Acme", place: "Austin, TX", posted: "2026-12-20", url: "https://www.linkedin.com/jobs/view/42" }]));
test("builds the search address", () => { const q = new URL(searchUrl({ keywords: "c++ & rf", location: "Austin, TX", days: 2, remote: true }, 10)).searchParams; assert.equal(q.get("keywords"), "c++ & rf"); assert.equal(q.get("f_TPR"), "r172800"); assert.equal(q.get("f_WT"), "2"); assert.equal(q.get("start"), "10"); });
test("waits between requests and says who it is", async () => { const { c, pace } = await rig([[200, page(10)], [200, page(3, 10)]]); const r = await searchLinkedIn({ keywords: "a" }, 20, pace); assert.equal(r.jobs.length, 13); assert.deepEqual(c.slept, [GAP]); assert.match(c.calls[0][1].headers["User-Agent"], /^job-agent/); });
test("a refusal stops it, even after a restart, and is never retried", async () => { const { c, pace, make } = await rig([[429]]); await assert.rejects(pace.get("x"), /refused the request \(429\)/); await assert.rejects(make().get("x"), /paused until/); assert.equal(c.calls.length, 1); c.t += 7 * 3600e3; await assert.rejects(make().get("x"), /429/); assert.equal(c.calls.length, 2); });
test("keeps what it found before a refusal", async () => { const { pace } = await rig([[200, page(10)], [403]]); const r = await searchLinkedIn({ keywords: "b" }, 30, pace); assert.equal(r.jobs.length, 10); assert.match(r.note, /refused/); });
test("stops at the daily limit", async () => { const { c, pace, file } = await rig([[200, "ok"]]); for (let i = 0; i < DAILY; i++) await pace.get("x"); await assert.rejects(pace.get("x"), /today's limit/); assert.equal(c.calls.length, DAILY); assert.equal(JSON.parse(await readFile(file, "utf8")).count, DAILY); });
test("bad arguments are refused before anything is sent", async () => { await assert.rejects(call("search_linkedin_jobs", {}), /needs "keywords"/); await assert.rejects(call("search_linkedin_jobs", { keywords: "a", limit: 500 }), /1 to 50/); await assert.rejects(call("search_linkedin_jobs", { keywords: "a", proxy: "x" }), /no option/); await assert.rejects(call("constructor"), /no tool/); });
test("posting HTML becomes plain text without a browser", () => assert.equal(strip("<p>Test &amp; tune</p><ul><li>RF&nbsp;boards</li><li>ATE</li></ul><script>bad()</script>"), "Test & tune\n\n• RF boards\n• ATE"));
test("speaks MCP over stdin and stdout", async () => {
  const p = spawn(process.execPath, ["mcp/server.js"], { cwd: new URL("..", import.meta.url) }); let out = ""; p.stdout.on("data", (d) => (out += d));
  for (const m of [{ id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } }, { method: "notifications/initialized" }, { id: 2, method: "tools/list" }, { id: 3, method: "tools/call", params: { name: "get_company_job", arguments: { id: "nope" } } }, { id: 4, method: "what" }]) p.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
  p.stdin.end(); await new Promise((r) => p.on("close", r));
  const r = Object.fromEntries(out.trim().split("\n").map((l) => JSON.parse(l)).map((m) => [m.id, m])); assert.equal(Object.keys(r).length, 4);
  assert.equal(r[1].result.protocolVersion, "2025-03-26"); assert.equal(r[2].result.tools.length, 5); assert.equal(r[3].result.isError, true); assert.equal(r[4].error.code, -32601);
});
test("guesses a company's board address", () => { assert.deepEqual(slugs("Rocket Lab, Inc."), ["rocketlabinc", "rocket-lab-inc", "RocketLabInc", "rocketlab", "rocket-lab", "RocketLab"]); assert.deepEqual(slugs(" & "), ["and", "And"]); assert.deepEqual(slugs("../"), []); });
test("puts the closest title first and drops the rest", () => { const j = (title, posted = 0) => ({ title, posted }); assert.deepEqual(closest([j("Payroll Lead"), j("Senior RF Test Engineer II, Nights"), j("RF Test Engineer")], "RF Test Engineer").map((x) => x.title), ["RF Test Engineer", "Senior RF Test Engineer II, Nights"]); assert.equal(closest([j("a", "2026-01-01"), j("b", "2026-02-01")], "")[0].title, "b"); });
test("reads SmartRecruiters and Workable links", () => { assert.deepEqual(readLink("https://jobs.smartrecruiters.com/BoschGroup/744-x").slice(1), ["smartrecruiters", "BoschGroup"]); assert.deepEqual(readLink("apply.workable.com/acme/j/1").slice(1), ["workable", "acme"]); assert.equal(readLink("https://api.smartrecruiters.com/v1"), null); });
