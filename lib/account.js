// Accounts: signing in with Google through Supabase, and keeping the saved items the same on every device.
// The key below is meant to be public. What each person can reach is decided by the database's own rules (supabase/setup.sql).
import { saved, SYNCED } from "./store.js";
export const BASE = "https://ruxkczmjijtrdjuedgiy.supabase.co", KEY = "sb_publishable_-nL4utY3ayPWL1EfaEaqdQ_2X7hUEiK";
const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export class SignedOut extends Error {}
export const session = () => saved.get("session", null);

async function call(path, { token, headers, body, ...o } = {}) {
  let r; try { r = await fetch(BASE + path, { ...o, headers: { apikey: KEY, "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }), ...headers }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000) }); } catch { throw new Error("Your account can’t be reached right now."); }
  if (!r.ok) throw Object.assign(new Error(`Your account answered with an error (${r.status}).`), { status: r.status });
  const text = await r.text(); return text ? JSON.parse(text) : null;
}
const keep = (s) => { const mine = { access: s.access_token, refresh: s.refresh_token, until: Date.now() + s.expires_in * 1000, id: s.user.id, email: s.user.email || "" }; saved.set("session", mine); return mine; };

/** The address of Google's sign-in, which comes back to `back` with a code only this tab can use. */
export async function signInUrl(back) {
  const verifier = b64(crypto.getRandomValues(new Uint8Array(48))); sessionStorage.setItem("job-agent:verifier", verifier);
  const challenge = b64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  return `${BASE}/auth/v1/authorize?${new URLSearchParams({ provider: "google", redirect_to: back, code_challenge: challenge, code_challenge_method: "s256" })}`;
}
export async function finishSignIn(code) {
  const verifier = sessionStorage.getItem("job-agent:verifier"); sessionStorage.removeItem("job-agent:verifier");
  if (!verifier) throw new Error("That sign-in was started in another tab. Try again here.");
  const s = keep(await call("/auth/v1/token?grant_type=pkce", { method: "POST", body: { auth_code: code, code_verifier: verifier } })), was = saved.get("sync", null);
  if (was && was.user !== s.id) for (const k of SYNCED) localStorage.removeItem(`job-agent:${k}`); // someone else's things: they are in that person's account
  if (was?.user !== s.id) saved.set("sync", { user: s.id, seen: {}, dirty: Object.fromEntries(SYNCED.filter((k) => saved.get(k, null) !== null).map((k) => [k, ""])), first: true });
}
/** A token that still works. One tab at a time renews it, since each renewal can be used once. */
const token = () => navigator.locks.request("job-agent-token", async () => {
  const s = session(); if (!s) throw new SignedOut(); if (s.until > Date.now() + 60000) return s.access;
  try { return keep(await call("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: s.refresh } })).access; }
  catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) { saved.set("session", null); throw new SignedOut(); } throw e; }
});

const flat = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
/** Two application lists as one: every job once, with its later status. */
export function mergeLogs(mine, theirs) {
  const out = new Map((theirs || []).map((x) => [x.id, x]));
  for (const x of mine || []) { const y = out.get(x.id); if (!y || (x.applied || "") >= (y.applied || "")) out.set(x.id, x); }
  return [...out.values()].sort((a, b) => ((a.added || "") < (b.added || "") ? 1 : -1));
}
/** Details from two devices: the newer one's fields, with its gaps filled from the other. */
export const mergeDetails = (newer, older) => ({ ...older, ...Object.fromEntries(Object.entries(newer).filter(([k, v]) => v || !older[k])) });
/**
 * What to do with each item. `rows` are the account's changed items, { key: { value, updated_at } }; `dirty` says when each item was changed here.
 * → { take: [keys], push: { key: value }, ask: [keys] }. It asks only on the first sign-in, when both sides already have one and they differ.
 */
export function plan({ local, dirty, rows, first, choice }) {
  const take = [], push = {}, ask = [];
  for (const k of SYNCED) {
    const mine = k in dirty && local[k] != null, theirs = rows[k];
    if (theirs && mine) {
      if (flat(theirs.value) === flat(local[k])) take.push(k);
      else if (k === "log") push.log = mergeLogs(local.log, theirs.value);
      else if (first && !choice && k !== "setup" && (k !== "details" || Object.keys(local[k]).some((f) => local[k][f] && theirs.value[f] && local[k][f] !== theirs.value[f]))) ask.push(k);
      else if (k === "details") push.details = (first ? choice === "browser" : Date.parse(dirty[k]) > Date.parse(theirs.updated_at)) ? mergeDetails(local[k], theirs.value) : mergeDetails(theirs.value, local[k]);
      else if (first ? choice === "browser" : Date.parse(dirty[k]) > Date.parse(theirs.updated_at)) push[k] = local[k];
      else take.push(k);
    } else if (theirs) take.push(k); else if (mine) push[k] = local[k];
  }
  return { take, push, ask };
}
/** Brings this browser and the account together → { changed: items this browser got, ask: items to choose between }. */
export const sync = (choice) => navigator.locks.request("job-agent-sync", async () => {
  const t = await token(), start = saved.get("sync", null); if (!start) throw new SignedOut();
  const now = await call("/rest/v1/saved?select=key,updated_at", { token: t }), fresh = now.filter((r) => SYNCED.includes(r.key) && start.seen[r.key] !== r.updated_at).map((r) => r.key);
  const rows = Object.fromEntries((fresh.length ? await call(`/rest/v1/saved?select=key,value,updated_at&key=in.(${fresh})`, { token: t }) : []).map((r) => [r.key, r]));
  const local = Object.fromEntries(SYNCED.map((k) => [k, saved.get(k, null)])), at = saved.get("sync", start), was = { ...at.dirty };
  const p = plan({ local, dirty: was, rows, first: at.first, choice }); if (p.ask.length) return { changed: [], ask: p.ask };
  const sent = Object.entries(p.push).map(([key, value]) => ({ key, value, updated_at: new Date().toISOString() }));
  const back = sent.length ? await call("/rest/v1/saved?on_conflict=user_id,key&select=key,updated_at", { token: t, method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=representation" }, body: sent }) : [];
  const end = saved.get("sync", null); if (!end || end.user !== at.user) throw new SignedOut(); // signed out or erased meanwhile
  const untouched = (k) => end.dirty[k] === was[k], put = (k, v) => localStorage.setItem(`job-agent:${k}`, JSON.stringify(v)), changed = []; // not saved.set: this isn't a change to send back
  for (const k of p.take) if (untouched(k)) { if (flat(saved.get(k, null)) !== flat(rows[k].value)) { put(k, rows[k].value); changed.push(k); } end.seen[k] = rows[k].updated_at; delete end.dirty[k]; }
  for (const r of back) { if (untouched(r.key)) { if (flat(local[r.key]) !== flat(p.push[r.key])) { put(r.key, p.push[r.key]); changed.push(r.key); } delete end.dirty[r.key]; } end.seen[r.key] = r.updated_at; }
  delete end.first; saved.set("sync", end); return { changed, ask: [] };
});
export async function signOut() { const t = await token().catch(() => ""); if (t) await call("/auth/v1/logout?scope=local", { token: t, method: "POST" }).catch(() => {}); }
export async function deleteAccount() { await call("/rest/v1/rpc/delete_my_account", { token: await token(), method: "POST", body: {} }); saved.set("sync", null); saved.set("session", null); }
