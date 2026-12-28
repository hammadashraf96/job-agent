// LinkedIn's public job search, the page anyone sees without an account. LinkedIn doesn't permit automated access, so this stays
// small and open about itself: no login, no cookies, its own name in the User-Agent, one slow request at a time, a daily limit,
// and a full stop when LinkedIn says no. Don't add retries, proxies or a browser's User-Agent to get past a refusal.
import { readFile, writeFile } from "node:fs/promises";
import { strip } from "../lib/boards.js";

export const GAP = 5000, DAILY = 30, PAUSE = 6 * 3600e3;
const PACE = new URL("../data/linkedin-pace.json", import.meta.url), cache = new Map();
const pick = (s, re) => strip(s.match(re)?.[1] || "");

/** Search page HTML → [{ id, title, company, place, posted, url }] */
export function readCards(html) {
  return html.split(/<li\b/).slice(1).map((c) => {
    const id = c.match(/urn:li:jobPosting:(\d+)/)?.[1];
    return id && { id, title: pick(c, /base-search-card__title[^>]*>([\s\S]*?)<\/h3>/), company: pick(c, /base-search-card__subtitle[^>]*>([\s\S]*?)<\/h4>/), place: pick(c, /job-search-card__location[^>]*>([\s\S]*?)<\/span>/), posted: c.match(/<time[^>]*datetime="([\d-]+)"/)?.[1] || "", url: `https://www.linkedin.com/jobs/view/${id}` };
  }).filter((j) => j && j.title);
}

export function searchUrl({ keywords, location = "United States", days, remote }, start = 0) {
  const q = new URLSearchParams({ keywords, location, start, sortBy: "DD" });
  if (days) q.set("f_TPR", `r${Math.round(days * 86400)}`);
  if (remote) q.set("f_WT", "2");
  return `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?${q}`;
}

/** Keeps the pace across runs: { get(url) }. The arguments are there for the tests. */
export function pacer({ file = PACE, fetch = globalThis.fetch, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let line = Promise.resolve();
  const one = async (url) => {
    const today = new Date(now()).toISOString().slice(0, 10);
    let p = {}; try { p = JSON.parse(await readFile(file, "utf8")); } catch { /* first run */ }
    if (p.day !== today) p = { ...p, day: today, count: 0 };
    if (p.until > now()) throw new Error(`LinkedIn refused an earlier request, so this is paused until ${new Date(p.until).toLocaleString("en-US")}. Use search_company_jobs meanwhile, or search on linkedin.com yourself.`);
    if (p.count >= DAILY) throw new Error(`That is today's limit of ${DAILY} LinkedIn requests. Use search_company_jobs, or try again tomorrow.`);
    const wait = (p.last || 0) + GAP - now(); if (wait > 0) await sleep(Math.min(wait, GAP));
    p.last = now(); p.count++; await writeFile(file, JSON.stringify(p));
    const r = await fetch(url, { headers: { "User-Agent": "job-agent/1.0 (personal job search)" }, redirect: "manual", signal: AbortSignal.timeout(20000) });
    if (r.status !== 200) { // 429, 999, 403 or a redirect to the sign-in page
      p.until = now() + Math.max(PAUSE, 1000 * (Number(r.headers.get("retry-after")) || 0)); await writeFile(file, JSON.stringify(p));
      throw new Error(`LinkedIn refused the request (${r.status}). Paused until ${new Date(p.until).toLocaleString("en-US")}. Use search_company_jobs meanwhile.`);
    }
    return r.text();
  };
  return { get: (url) => { const r = line.then(() => one(url)); line = r.catch(() => {}); return r; } };
}

/** Up to `limit` openings, ten to a request. What was found before a refusal is still returned, with a note. */
export async function searchLinkedIn(q, limit, pace) {
  const key = JSON.stringify([q, limit]), had = cache.get(key); if (had && Date.now() - had.at < 3600e3) return had.out;
  const jobs = new Map(); let note = "";
  for (let start = 0; jobs.size < limit; start += 10) {
    let cards; try { cards = readCards(await pace.get(searchUrl(q, start))); } catch (e) { if (!jobs.size) throw e; note = e.message; break; }
    const before = jobs.size; for (const j of cards) jobs.set(j.id, j);
    if (cards.length < 10 || jobs.size === before) break;
  }
  const out = { jobs: [...jobs.values()].slice(0, limit), ...(note && { note }) };
  if (!note) cache.set(key, { at: Date.now(), out });
  return out;
}
