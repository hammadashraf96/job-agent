// Employers with their own job sites, searched there directly, and a reader for any employer's job page.
// The reader uses the JobPosting data employers put in their pages for search engines: the same data Google Jobs is built from.
import { lookup } from "node:dns/promises"; import { BlockList, isIP } from "node:net";
import { strip } from "../lib/boards.js"; import { slugs } from "./elsewhere.js";
const UA = "job-agent/1.0 (personal job search)", JSONS = { "User-Agent": UA, Accept: "application/json", "Content-Type": "application/json" };

export const SITES = [
  ["Amazon", "amazon", "", ["Amazon Web Services", "AWS", "Annapurna Labs", "Amazon Leo"]], ["Thales", "phenom", "https://careers.thalesgroup.com/global/en", ["Thales Group"]],
  ["Analog Devices", "workday", "analogdevices.wd1/External", ["ADI"]], ["Applied Materials", "workday", "amat.wd1/External"], ["Blue Origin", "workday", "blueorigin.wd5/BlueOrigin"], ["Boeing", "workday", "boeing.wd1/EXTERNAL_CAREERS", ["The Boeing Company"]],
  ["Broadcom", "workday", "broadcom.wd1/External_Career"], ["Cadence", "workday", "cadence.wd1/External_Careers", ["Cadence Design Systems"]], ["GlobalFoundries", "workday", "globalfoundries.wd1/External"], ["Intel", "workday", "intel.wd1/External"],
  ["KLA", "workday", "kla.wd1/Search"], ["Marvell", "workday", "marvell.wd1/MarvellCareers", ["Marvell Semiconductor"]], ["Micron", "workday", "micron.wd1/External", ["Micron Technology"]], ["NVIDIA", "workday", "nvidia.wd5/NVIDIAExternalCareerSite"],
];
export const siteFor = (company) => { const s = slugs(company); return SITES.find(([name, , , also = []]) => [name, ...also].some((n) => s.includes(slugs(n)[0]))); };

let line = Promise.resolve(), resume = 0;
/** One Workday request at a time, two seconds apart; when Workday says to slow down, half an hour's rest. */
export const inTurn = (fn, gap = 2000) => { const r = line.then(async () => { if (Date.now() < resume) throw new Error(`Workday asked for a break until ${new Date(resume).toLocaleTimeString("en-US")}. Use the company's careers page meanwhile.`); return fn(); }); line = r.catch(() => {}).then(() => new Promise((ok) => setTimeout(ok, gap))); return r; };
async function ask(url, options) {
  const r = await fetch(url, { headers: JSONS, signal: AbortSignal.timeout(20000), ...options });
  if (r.status === 429 && /myworkdayjobs/.test(url)) resume = Date.now() + 1800e3;
  if (!r.ok) throw new Error(`the site answered ${r.status}`);
  return r;
}
/** Openings on one employer's own site: [{ title, place, posted, apply }] */
export async function searchSite([name, kind, at], title, place = "") {
  const words = `${title} ${place}`.trim();
  if (kind === "amazon") return (await (await ask(`https://www.amazon.jobs/en/search.json?${new URLSearchParams({ base_query: title, loc_query: place, "normalized_country_code[]": "USA", result_limit: 50 })}`)).json()).jobs.map((j) => ({ title: j.title, place: j.normalized_location, posted: j.posted_date.replace(/\s+/g, " "), apply: `https://www.amazon.jobs${j.job_path}` }));
  if (kind === "phenom") return readPhenom(await (await ask(`${at}/search-results?${new URLSearchParams({ keywords: words })}`, { headers: { "User-Agent": UA } })).text());
  const [host, site] = at.split("/"), base = `https://${host}.myworkdayjobs.com`;
  const d = await inTurn(async () => (await ask(`${base}/wday/cxs/${host.split(".")[0]}/${site}/jobs`, { method: "POST", body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText: words }) })).json());
  if (!d.jobPostings) throw new Error(`${name}'s job site is down for maintenance`);
  return d.jobPostings.filter((j) => j.externalPath).map((j) => ({ title: j.title, place: j.locationsText || "", posted: (j.postedOn || "").replace(/^Posted /, ""), apply: `${base}/${site}${j.externalPath}` }));
}
export function readPhenom(html) {
  const i = html.indexOf('"eagerLoadRefineSearch"'), from = html.indexOf('"jobs":[', i); if (i < 0 || from < 0) return [];
  return cutArray(html, from + 7).map((j) => ({ title: j.title, place: j.cityStateCountry || j.location, posted: (j.postedDate || "").slice(0, 10), apply: (j.applyUrl || "").replace(/\/apply$/, "") }));
}
/** The JSON array starting at `from` in a longer text. */
function cutArray(s, from) {
  let deep = 0, quoted = false;
  for (let i = from; i < s.length; i++) { const c = s[i]; if (quoted) { if (c === "\\") i++; else if (c === '"') quoted = false; } else if (c === '"') quoted = true; else if (c === "[" || c === "{") deep++; else if ((c === "]" || c === "}") && !--deep) return JSON.parse(s.slice(from, i + 1)); }
  return [];
}

// --- Any employer's job page --------------------------------------------------
/** Does robots.txt let us read this path? The longest matching rule wins; Allow wins a tie. */
export function allowed(robots, path) {
  const groups = []; let g = null, open = false;
  for (const raw of robots.split(/\r?\n/)) {
    const [, k, v] = raw.replace(/#.*/, "").match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/) || []; if (!k) continue;
    if (/^user-agent$/i.test(k)) { if (!open) groups.push((g = { who: [], rules: [] })); g.who.push(v.toLowerCase()); open = true; } else { open = false; if (g && v && /^(dis)?allow$/i.test(k)) g.rules.push([/^allow$/i.test(k), v]); }
  }
  const mine = groups.filter((x) => x.who.includes("job-agent")), rules = (mine.length ? mine : groups.filter((x) => x.who.includes("*"))).flatMap((x) => x.rules);
  const hit = rules.filter(([, v]) => new RegExp(`^${v.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*+/g, ".*").replace(/\$(?!$)/g, "\\$")}`).test(path)).sort((a, b) => b[1].length - a[1].length || b[0] - a[0])[0];
  return hit ? hit[0] : true;
}
const local = new BlockList();
for (const [a, n] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]]) local.addSubnet(a, n);
for (const [a, n] of [["::", 127], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]]) local.addSubnet(a, n, "ipv6");
export const isLocal = (ip) => { const v4 = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)?.[1]; return local.check(v4 || ip, v4 || isIP(ip) === 4 ? "ipv4" : "ipv6"); };
// shortcut: the address is looked up again by fetch, so a hostile DNS server could still switch it in between; pin the address if this ever runs as a public service
async function get(link, hops = 0) {
  let u; try { u = new URL(link); } catch { throw new Error("That isn't a web address."); }
  if (u.protocol !== "https:" || u.port || u.username || isIP(u.hostname.replace(/[[\]]/g, ""))) throw new Error("Only ordinary https addresses can be read.");
  if ((await lookup(u.hostname, { all: true })).some((a) => isLocal(a.address))) throw new Error("That address is on a private network.");
  const r = await fetch(u, { headers: { "User-Agent": UA }, redirect: "manual", signal: AbortSignal.timeout(20000) }), to = r.headers.get("location");
  if (r.status >= 300 && r.status < 400 && to) { if (hops > 3) throw new Error("Too many redirects."); return get(new URL(to, u).href, hops + 1); }
  let text = ""; const dec = new TextDecoder(); for await (const part of r.body || []) { text += dec.decode(part, { stream: true }); if (text.length > 3e6) break; }
  return { status: r.status, text, url: u };
}
const one = (x) => (Array.isArray(x) ? x[0] : x), list = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
/** Page HTML → the job it describes, or null. */
export function readPosting(html) {
  for (const [, body] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let d; try { d = JSON.parse(body.trim()); } catch { continue; }
    const j = list(d).flatMap((x) => [x, ...list(x?.["@graph"])]).find((x) => list(x?.["@type"]).includes("JobPosting")); if (!j) continue;
    const pay = j.baseSalary?.value, place = list(j.jobLocation).map((l) => l?.address).filter(Boolean).map((a) => (typeof a === "string" ? a : [a.addressLocality, a.addressRegion, a.addressCountry?.name || a.addressCountry].filter(Boolean).join(", ")));
    return { title: strip(String(j.title || "")), company: one(j.hiringOrganization)?.name || one(j.hiringOrganization) || "", place: [...place, ...(/TELECOMMUTE/.test(j.jobLocationType) ? ["Remote"] : [])].join("; "), posted: String(j.datePosted || "").slice(0, 10), closes: String(j.validThrough || "").slice(0, 10), pay: pay?.minValue ? `${pay.minValue} to ${pay.maxValue ?? "?"} ${j.baseSalary.currency || ""} per ${String(pay.unitText || "?").toLowerCase()}` : "", text: strip(strip(String(j.description || "")).replace(/\n/g, "<br>")) };
  }
  return null;
}
export async function readJobPage(link) {
  const robots = await get(new URL("/robots.txt", link).href); let u = new URL(link);
  const refused = () => { throw new Error(`${u.hostname} doesn't allow programs to read this page. Open it in your browser: ${link}`); };
  if ([401, 403, 429].includes(robots.status) || (robots.status === 200 && !/<html/i.test(robots.text) && !allowed(robots.text, u.pathname + u.search))) refused();
  const page = await get(link); u = page.url; if ([401, 403, 429, 999].includes(page.status)) refused();
  if (page.status !== 200) throw new Error(`That page answered ${page.status}. The job may have closed.`);
  const job = readPosting(page.text); if (!job) throw new Error(`That page has no job data a program can read. Open it in your browser: ${link}`);
  return { ...job, apply: u.href };
}

/** Adzuna's official job search. Free keys: developer.adzuna.com */
export async function searchAdzuna({ keywords, location, days, limit }, { id = process.env.ADZUNA_APP_ID, key = process.env.ADZUNA_APP_KEY, fetch = globalThis.fetch } = {}) {
  if (!id || !key) throw new Error("Adzuna needs a free key: register at developer.adzuna.com, then set ADZUNA_APP_ID and ADZUNA_APP_KEY.");
  const q = new URLSearchParams({ app_id: id, app_key: key, what: keywords, results_per_page: limit, max_days_old: days, sort_by: "date", ...(location && { where: location }) });
  let r; try { r = await fetch(`https://api.adzuna.com/v1/api/jobs/us/search/1?${q}`, { signal: AbortSignal.timeout(20000) }); } catch { throw new Error("Adzuna didn't answer. Try again later."); } // never repeat the address: it holds the key
  if (!r.ok) throw new Error(r.status === 401 ? "Adzuna didn't accept the key." : `Adzuna answered ${r.status}.`);
  const d = await r.json();
  return { source: "Adzuna (https://www.adzuna.com)", total: d.count, jobs: d.results.map((j) => ({ title: strip(j.title), company: j.company?.display_name || "", place: j.location?.display_name || "", posted: (j.created || "").slice(0, 10), pay: j.salary_min ? `$${Math.round(j.salary_min).toLocaleString("en-US")}${j.salary_is_predicted === "1" ? " (Adzuna's estimate)" : ""}` : "", url: j.redirect_url })) };
}
