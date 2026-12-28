// Tools that aren't public yet stay on this computer; the repo only holds them encrypted, in mcp/private.enc.
//   node mcp/lock.js          encrypt them again after a change
//   node mcp/lock.js --open   bring them back, with the key in data/private.key
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"; import { readFile, writeFile } from "node:fs/promises";
const at = (p) => new URL(`../${p}`, import.meta.url), FILES = ["mcp/linkedin.js", "test/linkedin.test.mjs"], BOX = at("mcp/private.enc"), KEY = at("data/private.key"), open = process.argv.includes("--open");
let key; try { key = Buffer.from((await readFile(KEY, "utf8")).trim(), "hex"); } catch (e) { if (open || e.code !== "ENOENT") throw new Error("The key belongs in data/private.key."); key = randomBytes(32); await writeFile(KEY, key.toString("hex"), { mode: 0o600, flag: "wx" }); }
if (open) {
  const b = await readFile(BOX), d = createDecipheriv("aes-256-gcm", key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28));
  for (const [p, text] of Object.entries(JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()])))) if (FILES.includes(p)) await writeFile(at(p), text, { flag: "wx" }); // never over a newer copy
} else {
  const files = {}; for (const p of FILES) files[p] = await readFile(at(p), "utf8");
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv), body = Buffer.concat([c.update(JSON.stringify(files)), c.final()]);
  await writeFile(BOX, Buffer.concat([iv, c.getAuthTag(), body]));
}
console.log(open ? "Opened." : "Locked in mcp/private.enc.");
