// Live openings from the public job feeds of Greenhouse, Lever, Ashby, SmartRecruiters and Workable. No login, no key: the same data their own job pages use.
export const BOARDS = {
  Chips: [["Astera Labs", "greenhouse", "asteralabs"], ["Cerebras", "ashby", "cerebras"], ["Etched", "ashby", "etched"], ["IonQ", "greenhouse", "ionq"], ["Lightmatter", "greenhouse", "lightmatter"], ["MatX", "ashby", "matx"], ["PsiQuantum", "greenhouse", "psiquantum"], ["Renesas", "smartrecruiters", "RenesasElectronics"], ["SambaNova", "greenhouse", "sambanovasystems"], ["Samsung Semiconductor", "greenhouse", "samsungsemiconductor"], ["Tenstorrent", "greenhouse", "tenstorrent"], ["Western Digital", "smartrecruiters", "WesternDigital"]],
  Space: [["Astranis", "greenhouse", "astranis"], ["Northwood Space", "ashby", "northwoodspace"], ["Rocket Lab", "greenhouse", "rocketlab"], ["SpaceX", "greenhouse", "spacex"], ["Stoke Space", "greenhouse", "stokespacetechnologies"], ["Varda Space", "greenhouse", "vardaspace"]],
  "Robots and vehicles": [["Agility Robotics", "greenhouse", "agilityrobotics"], ["Apptronik", "greenhouse", "apptronik"], ["Intuitive", "smartrecruiters", "Intuitive"], ["Lucid Motors", "greenhouse", "lucidmotors"], ["Skydio", "ashby", "skydio"], ["Waymo", "greenhouse", "waymo"], ["Zipline", "greenhouse", "flyzipline"], ["Zoox", "lever", "zoox"]],
  "Devices and energy": [["Base Power", "ashby", "base-power"], ["Bosch", "smartrecruiters", "BoschGroup"], ["Formlabs", "greenhouse", "formlabs"], ["Planet", "greenhouse", "planetlabs"], ["Redwood Materials", "greenhouse", "redwoodmaterials"], ["Verkada", "greenhouse", "verkada"]],
};
const enc = encodeURIComponent;
/** A pasted job-page link → [name, kind, token], or null if it isn't one of the five platforms. */
export function readLink(link) {
  let u; try { u = new URL(/^https?:/.test(link) ? link : `https://${link}`); } catch { return null; }
  const first = u.pathname.split("/").filter(Boolean)[0], tok = u.searchParams.get("for") || first;
  const kind = /(^|\.)greenhouse\.io$/.test(u.hostname) ? "greenhouse" : /(^|\.)lever\.co$/.test(u.hostname) ? "lever" : /(^|\.)ashbyhq\.com$/.test(u.hostname) ? "ashby" : /^(jobs|careers)\.smartrecruiters\.com$/.test(u.hostname) ? "smartrecruiters" : u.hostname === "apply.workable.com" ? "workable" : "";
  if (!kind || !tok || !/^[\w.-]+$/.test(tok)) return null;
  return [tok.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()), kind, tok];
}
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", bull: "•", hellip: "…" };
/** Turns &amp; and the like back into characters, once. */
export const unescape = (s) => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, d, x, n) => { const c = d ? +d : x ? parseInt(x, 16) : 0; return c ? (c < 0x110000 ? String.fromCodePoint(c) : "") : NAMED[n?.toLowerCase()] ?? all; });
/** The same as plain(), without a browser. */
export const strip = (html) => unescape(html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "").replace(/\s+/g, " ").replace(/<li\b[^>]*>/gi, "\n• ").replace(/<(?:br|\/?(?:p|div|h[1-6]|ul|ol))\b[^>]*>/gi, "\n").replace(/<[^>]*>/g, "")).replace(/[ \t\u00a0]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/•\s*\n+/g, "• ").replace(/\n{3,}/g, "\n\n").trim();
/** Posting HTML → plain text with its line breaks. The parsed document never joins the page, so nothing in it can run. */
export function plain(html) {
  if (typeof DOMParser === "undefined") return strip(html); // in Node, for the MCP server
  const d = new DOMParser().parseFromString(html, "text/html");
  d.querySelectorAll("script,style").forEach((e) => e.remove());
  d.querySelectorAll("br").forEach((e) => e.replaceWith("\n"));
  d.querySelectorAll("li").forEach((e) => e.prepend("\n• "));
  d.querySelectorAll("p,div,h1,h2,h3,h4,h5,h6,ul,ol").forEach((e) => { e.prepend("\n"); e.append("\n"); });
  return d.body.textContent.replace(/ /g, " ").replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/•\s*\n+/g, "• ").replace(/\n{3,}/g, "\n\n").trim();
}
async function json(url, signal) {
  const r = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]) });
  if (!r.ok) throw new Error(r.status === 404 ? "has no job board at that address" : `answered ${r.status}`);
  return r.json();
}
const safe = (u) => (/^https:\/\//.test(u || "") ? u : "");
const seen = new Map();
/** All openings on one board: { id, title, company, place, url, apply, posted, text? }. Kept for the visit. */
export async function list([company, kind, tok], signal) {
  const key = `${kind}/${tok}`; if (seen.has(key)) return seen.get(key);
  let jobs;
  if (kind === "greenhouse") jobs = (await json(`https://boards-api.greenhouse.io/v1/boards/${enc(tok)}/jobs`, signal)).jobs.map((j) => ({ id: `${key}/${j.id}`, title: j.title.trim(), company, place: j.location?.name || "", url: safe(j.absolute_url), apply: safe(j.absolute_url), posted: j.first_published || j.updated_at }));
  else if (kind === "lever") jobs = (await json(`https://api.lever.co/v0/postings/${enc(tok)}?mode=json`, signal)).map((j) => ({ id: `${key}/${j.id}`, title: j.text.trim(), company, place: (j.categories?.allLocations || [j.categories?.location]).filter(Boolean).join("; "), url: safe(j.hostedUrl), apply: safe(j.applyUrl), posted: j.createdAt, text: [j.descriptionPlain, ...(j.lists || []).map((l) => `${l.text}\n${plain(l.content)}`), j.additionalPlain].filter(Boolean).join("\n\n") }));
  else if (kind === "smartrecruiters") {
    // shortcut: US openings only, and the first 1,000 of them; drop country=us if someone needs other countries
    const page = (n) => json(`https://api.smartrecruiters.com/v1/companies/${enc(tok)}/postings?country=us&limit=100&offset=${n}`, signal), first = await page(0), more = [];
    for (let n = 100; n < Math.min(first.totalFound, 1000); n += 100) more.push(page(n));
    jobs = [first, ...(await Promise.all(more))].flatMap((p) => p.content).map((j) => { const url = `https://jobs.smartrecruiters.com/${enc(tok)}/${enc(j.id)}`; return { id: `${key}/${j.id}`, title: j.name.trim(), company, place: [j.location?.city, STATES[j.location?.region?.toLowerCase()] || j.location?.region].filter(Boolean).join(", ") + (j.location?.remote ? " (remote)" : ""), url, apply: url, posted: j.releasedDate }; });
  } else if (kind === "workable") jobs = (await json(`https://apply.workable.com/api/v1/widget/accounts/${enc(tok)}?details=true`, signal)).jobs.map((j) => ({ id: `${key}/${j.shortcode}`, title: j.title.trim(), company, place: [j.city, j.state, j.country].filter(Boolean).join(", ") + (j.telecommuting ? " (remote)" : ""), url: safe(j.url), apply: safe(j.application_url), posted: j.published_on, text: plain(j.description || "") }));
  else jobs = (await json(`https://api.ashbyhq.com/posting-api/job-board/${enc(tok)}`, signal)).jobs.filter((j) => j.isListed !== false).map((j) => ({ id: `${key}/${j.id}`, title: j.title.trim(), company, place: [j.location, ...(j.secondaryLocations || []).map((l) => l.location)].filter(Boolean).join("; "), url: safe(j.jobUrl), apply: safe(j.applyUrl), posted: j.publishedAt, text: j.descriptionPlain || plain(j.descriptionHtml || "") }));
  seen.set(key, jobs); return jobs;
}
/** Fills in the description where the board's list leaves it out (Greenhouse, SmartRecruiters). */
export async function describe(job, signal) {
  if (job.text) return;
  const [kind, tok, id] = job.id.split("/");
  if (kind === "smartrecruiters") {
    const { sections } = (await json(`https://api.smartrecruiters.com/v1/companies/${enc(tok)}/postings/${enc(id)}`, signal)).jobAd;
    job.text = Object.values(sections).filter((s) => s?.text).map((s) => `${s.title}\n${plain(s.text)}`).join("\n\n"); return;
  }
  const j = await json(`https://boards-api.greenhouse.io/v1/boards/${enc(tok)}/jobs/${enc(id)}`, signal);
  job.text = plain(typeof DOMParser === "undefined" ? unescape(j.content || "") : new DOMParser().parseFromString(j.content || "", "text/html").documentElement.textContent); // the feed escapes its HTML once
}
const STATES = Object.fromEntries("Alabama AL,Alaska AK,Arizona AZ,Arkansas AR,California CA,Colorado CO,Connecticut CT,Delaware DE,Florida FL,Georgia GA,Hawaii HI,Idaho ID,Illinois IL,Indiana IN,Iowa IA,Kansas KS,Kentucky KY,Louisiana LA,Maine ME,Maryland MD,Massachusetts MA,Michigan MI,Minnesota MN,Mississippi MS,Missouri MO,Montana MT,Nebraska NE,Nevada NV,New Hampshire NH,New Jersey NJ,New Mexico NM,New York NY,North Carolina NC,North Dakota ND,Ohio OH,Oklahoma OK,Oregon OR,Pennsylvania PA,Rhode Island RI,South Carolina SC,South Dakota SD,Tennessee TN,Texas TX,Utah UT,Vermont VT,Virginia VA,Washington WA,West Virginia WV,Wisconsin WI,Wyoming WY".split(",").map((s) => [s.slice(0, -3).toLowerCase(), s.slice(-2)]));
export const terms = (s) => s.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
/** Does a title match any of the searches? Every word of a search has to be there. */
export const titleFits = (title, searches) => { const t = title.toLowerCase(); return !searches.length || searches.some((q) => q.toLowerCase().split(/\s+/).every((x) => new RegExp(`(?<![a-z0-9])${x.replace(/[^\w+#-]/g, "\\$&")}`).test(t))); };
/** Does a place match any of the wanted ones? "Texas" also finds "Austin, TX", and the other way round. */
export const placeFits = (place, wanted) => !wanted.length || wanted.some((p) => {
  const q = p.toLowerCase(), st = STATES[q] || (Object.values(STATES).includes(p.toUpperCase()) && p.toUpperCase());
  if (st) return new RegExp(`\\b${st}\\b`).test(place) || new RegExp(`\\b${Object.keys(STATES).find((k) => STATES[k] === st)}\\b`, "i").test(place);
  return place.toLowerCase().includes(q);
});
