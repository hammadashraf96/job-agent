import test from "node:test"; import assert from "node:assert/strict";
import { plan, mergeLogs, mergeDetails } from "../lib/account.js";
const row = (value, updated_at = "2026-12-28T10:00:00+00:00") => ({ value, updated_at });
test("nothing here: everything comes from the account", () => assert.deepEqual(plan({ local: {}, dirty: {}, rows: { resume: row("a"), log: row([]) } }), { take: ["resume", "log"], push: {}, ask: [] }));
test("first sign-in sends what's here, and asks when both sides differ", () => {
  const o = { local: { resume: "mine", details: { a: 1, b: 2 }, setup: { x: 1 } }, dirty: { resume: "", details: "", setup: "" }, first: true };
  assert.deepEqual(plan({ ...o, rows: {} }).push, o.local);
  const rows = { resume: row("theirs"), details: row({ b: 2, a: 1 }), setup: row({ x: 2 }) };
  assert.deepEqual(plan({ ...o, rows }), { take: ["details", "setup"], push: {}, ask: ["resume"] });
  assert.deepEqual(plan({ ...o, rows, choice: "account" }).take, ["resume", "details", "setup"]); assert.equal(plan({ ...o, rows, choice: "browser" }).push.resume, "mine");
});
test("later on, the newer change wins", () => { const f = (t) => plan({ local: { resume: "mine" }, dirty: { resume: t }, rows: { resume: row("theirs") } }); assert.equal(f("2026-12-28T10:00:01.000Z").push.resume, "mine"); assert.deepEqual(f("2026-12-28T09:59:59.000Z").take, ["resume"]); });
test("an unchanged item isn't sent", () => assert.deepEqual(plan({ local: { resume: "mine" }, dirty: {}, rows: {} }), { take: [], push: {}, ask: [] }));
test("application lists are joined, never replaced", () => {
  const a = { id: 1, added: "2026-12-01", state: "Saved" }, a2 = { ...a, applied: "2026-12-05", state: "Applied" }, b = { id: 2, added: "2026-12-03", state: "Saved" };
  assert.deepEqual(mergeLogs([a], [a2, b]), [b, a2]); assert.deepEqual(mergeLogs([a2], [a]), [a2]);
  assert.deepEqual(plan({ local: { log: [a] }, dirty: { log: "" }, rows: { log: row([b]) }, first: true }).push.log, [b, a]);
});
test("typing on a new device never blanks saved details", () => {
  assert.deepEqual(plan({ local: { details: { name: "", city: "Austin" } }, dirty: { details: "2026-12-28T11:00:00.000Z" }, rows: { details: row({ name: "Ann", city: "Waco" }) } }).push.details, { name: "Ann", city: "Austin" });
  assert.deepEqual(mergeDetails({ name: "", city: "Waco" }, { name: "Ann", city: "Austin" }), { name: "Ann", city: "Waco" });
});
test("details with nothing in conflict are joined without asking", () => {
  const f = (mine) => plan({ local: { details: mine }, dirty: { details: "" }, rows: { details: row({ name: "Ann", title: "" }) }, first: true });
  assert.deepEqual(f({ name: "", title: "Tester" }), { take: [], push: { details: { name: "Ann", title: "Tester" } }, ask: [] }); assert.deepEqual(f({ name: "Bo" }).ask, ["details"]);
});
