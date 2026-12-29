// The Run page: resume + search → live openings → scores → a tailored resume, a letter and a filled form.
import { BOARDS, readLink, list, describe, terms, titleFits, placeFits } from "./lib/boards.js";
import { SKILLS, score, skillsIn, yearsIn, bestLines, FLAGS } from "./lib/score.js";
import { saved, visit, download, copy } from "./lib/store.js";
import { readResume, makeDocx, editDocx } from "./lib/docx.js";
import { bookmark } from "./lib/fill.js";
import * as claude from "./lib/claude.js";
import { SAMPLE } from "./lib/sample.js";
import { $, h, say } from "./lib/dom.js";
import { mostAsked, gaps, stays, edge } from "./lib/sort.js";
import { dealJobs, showPicks, onPicks } from "./hero.js";

const PAGE = 60; // how many postings one press reads in full
const S = { jobs: [], queue: [], found: 0, boards: 0, open: null, tab: "Match", resume: "", status: "", docx: null, busy: null, errors: [], needles: [] };
const form = $("#setup"), resumeBox = $("#resume");
const key = () => $("#key").value.trim();
const filled = new Set(); // a score grows once, not on every redraw
const holes = (j) => h("span", { class: "edge", "aria-hidden": "true" }, edge(j).map((open) => h("i", { class: open ? "open" : null }))); // the card's edge: a notch per skill you have, a hole per skill you lack
const scoreTile = (n, id, big) => { const e = h("span", { class: big ? "score big" : "score", "aria-label": `Score ${n} of 10` }, String(n)); e.style.setProperty("--s", n); if (!filled.has(id + n)) { filled.add(id + n); e.classList.add("fresh"); } return e; };

// --- Setting up -------------------------------------------------------------
const setup = saved.get("setup", { titles: "test engineer, validation engineer, hardware engineer", places: "", status: "", bar: 6, boards: BOARDS.Chips.map((b) => b[1] + "/" + b[2]), links: "" });
const every = Object.values(BOARDS).flat(), idOf = (b) => `${b[1]}/${b[2]}`;
resumeBox.value = saved.get("resume", "");
for (const k of ["titles", "places", "status", "links"]) form.elements[k].value = setup[k];
$("#bar").value = $("#bar-out").value = setup.bar;
for (const [group, boards] of Object.entries(BOARDS)) {
  $("#groups").append(h("label", { class: "chip" }, h("input", { type: "checkbox", "data-group": group }), h("span", {}, group)));
  $("#names").append(h("li", { class: "group" }, group), ...boards.map((b) => h("li", {}, h("label", {}, h("input", { type: "checkbox", name: "board", value: idOf(b), checked: setup.boards.includes(idOf(b)) }), b[0]))));
}
const boxes = () => [...document.querySelectorAll("[name=board]")];
function syncGroups() {
  for (const g of document.querySelectorAll("[data-group]")) { const ids = BOARDS[g.dataset.group].map(idOf), on = boxes().filter((b) => ids.includes(b.value) && b.checked).length; g.checked = on === ids.length; g.indeterminate = on > 0 && !g.checked; }
  $("#count").textContent = `${boxes().filter((b) => b.checked).length} of ${every.length} companies picked`;
}
syncGroups();
$("#groups").addEventListener("change", (e) => { const ids = BOARDS[e.target.dataset.group].map(idOf); boxes().forEach((b) => { if (ids.includes(b.value)) b.checked = e.target.checked; }); syncGroups(); });
$("#names").addEventListener("change", syncGroups);
async function take(file) {
  if (!file) return; say("#problem", ""); $("#file-note").textContent = `Reading ${file.name}…`;
  try { const r = await readResume(file); resumeBox.value = r.text; S.docx = r.docx ? { buf: r.docx, text: r.text } : null; $("#file-note").textContent = `Read ${file.name}. Check the text above.`; saved.set("resume", r.text); }
  catch (e) { $("#file-note").textContent = ""; say("#problem", /^(That|No text|Use)/.test(e.message) ? e.message : "That file couldn't be read. Paste the text instead."); }
}
$("#file").addEventListener("change", (e) => { take(e.target.files[0]); e.target.value = ""; });
$("#pick").addEventListener("click", () => $("#file").click());
const drop = $(".drop");
for (const t of ["dragover", "dragleave", "drop"]) drop.addEventListener(t, (e) => { if (![...(e.dataTransfer?.types || [])].includes("Files")) return; e.preventDefault(); drop.classList.toggle("over", t === "dragover"); if (t === "drop") take(e.dataTransfer.files[0]); });
resumeBox.addEventListener("input", () => { S.docx = null; saved.set("resume", resumeBox.value); });
$("#start").addEventListener("click", () => { form.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); resumeBox.focus({ preventScroll: true }); });
$("#sample").addEventListener("click", () => { resumeBox.value = SAMPLE; S.docx = null; form.requestSubmit(); });

// --- Running ----------------------------------------------------------------
async function pool(items, n, fn) { const q = [...items]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); })); }
const progress = (text, p) => { $("#state").textContent = text; $("#progress").hidden = p == null; $("#progress i").style.setProperty("--p", p ?? 0); };
form.addEventListener("submit", async (e) => {
  e.preventDefault(); say("#problem", "");
  if (S.busy) return;
  const resume = resumeBox.value.trim(), picked = every.filter((b) => boxes().some((x) => x.checked && x.value === idOf(b))), links = terms(form.elements.links.value), own = links.map(readLink);
  if (resume.length < 80) { say("#problem", "Add your resume first, or press “Try it with a sample”."); resumeBox.focus(); return; }
  if (own.includes(null)) { say("#problem", `“${links[own.indexOf(null)]}” isn’t a Greenhouse, Lever, Ashby, SmartRecruiters or Workable job page.`); $("#more").open = true; form.elements.links.focus(); return; }
  const boards = [...picked, ...own.filter((b) => !picked.some((p) => idOf(p) === idOf(b)))];
  if (!boards.length) { say("#problem", "Pick at least one group of companies."); return; }
  if (resume !== SAMPLE) saved.set("resume", resume);
  const f = Object.fromEntries(["titles", "places", "status", "links"].map((k) => [k, form.elements[k].value.trim()]));
  saved.set("setup", { ...f, bar: +$("#bar").value, boards: picked.map(idOf) });
  const stop = new AbortController(); Object.assign(S, { jobs: [], queue: [], found: 0, boards: boards.length, open: null, resume, status: f.status, busy: stop, errors: [], needles: [] });
  $("#results").hidden = false; $("#desk").classList.remove("reading"); draw(); $("#results").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const titles = terms(f.titles), places = terms(f.places), per = []; let done = 0;
  progress(`Reading ${boards.length} job boards…`, 0.02);
  await pool(boards, 6, async (b) => {
    try { const all = await list(b, stop.signal); S.found += all.length; per.push(all.filter((j) => titleFits(j.title, titles) && placeFits(j.place, places))); }
    catch (err) { if (!stop.signal.aborted) S.errors.push(`${b[0]} ${/^(has|answered)/.test(err.message) ? err.message : "didn’t answer"}`); }
    if (!stop.signal.aborted) progress(`Read ${++done} of ${boards.length} job boards: ${S.found.toLocaleString("en-US")} openings`, 0.4 * done / boards.length);
  });
  // take turns between companies, so one big board can't use up the first page
  for (let i = 0; per.some((p) => i < p.length); i++) for (const p of per) if (i < p.length) S.queue.push(p[i]);
  await scan(stop);
});
async function scan(stop) {
  const mine = skillsIn(S.resume), years = yearsIn(S.resume), batch = S.queue.splice(0, PAGE), missed = []; let done = 0;
  S.busy = stop; drawSoon();
  await pool(batch, 6, async (j) => {
    if (stop.signal.aborted) { missed.push(j); return; }
    try { await describe(j, stop.signal); S.jobs.push({ ...j, text: j.text.slice(0, 20000), ...score(j, S.resume, { status: S.status, mine, years }) }); } catch { missed.push(j); }
    done++; if (!stop.signal.aborted) progress(`Scoring ${done} of ${batch.length} matching jobs`, 0.4 + 0.6 * done / batch.length); drawSoon();
  });
  S.queue.unshift(...missed); if (missed.length && !stop.signal.aborted) S.errors.push(`${missed.length} posting${missed.length > 1 ? "s" : ""} couldn’t be read; “Score more” tries again`);
  S.busy = null; summarize(); draw(); keep(); dealJobs(order(S.jobs).filter((j) => !j.blocked.length));
  if (!S.open && innerWidth > 960) { const first = sorted().pass[0]; if (first) show(first.id); }
}
$("#stop").addEventListener("click", () => S.busy?.abort());
$("#more-jobs").addEventListener("click", () => { if (!S.busy) scan(new AbortController()); });
function summarize() {
  const { pass } = sorted(), n = S.jobs.length;
  progress(n ? `${pass.length} of ${n} scored jobs reach your line, from ${S.found.toLocaleString("en-US")} openings at ${S.boards} ${S.boards === 1 ? "company" : "companies"}.` : S.found ? `None of ${S.found.toLocaleString("en-US")} openings match that search.` : "No openings read.", null);
}
const keep = () => visit.set("run", { jobs: S.jobs, found: S.found, boards: S.boards, resume: S.resume, status: S.status, open: S.open });

// --- The list ---------------------------------------------------------------
const bar = () => +$("#bar").value, now = (j) => j.ai?.score ?? j.score;
const order = (jobs) => [...jobs].sort((a, b) => now(b) - now(a) || b.have.length - a.have.length || a.title.localeCompare(b.title));
function sorted() { const by = order(S.jobs).filter((j) => stays(j, S.needles)); return { pass: by.filter((j) => !j.blocked.length && now(j) >= bar()), low: by.filter((j) => !j.blocked.length && now(j) < bar()), out: by.filter((j) => j.blocked.length) }; }
const row = (j, cls = "") => h("li", { class: cls }, h("button", { type: "button", class: "job", "data-id": j.id, "aria-current": j.id === S.open ? "true" : null, onclick: () => show(j.id, true) }, holes(j), scoreTile(now(j), j.id), h("div", {}, h("b", {}, j.title), h("span", {}, [j.company, j.place].filter(Boolean).join(" · ").slice(0, 110)), j.blocked.length ? h("span", { class: "why" }, j.blocked.map((f) => FLAGS[f]).join(". ")) : null)));
let queued = 0; const drawSoon = () => { if (!queued) queued = setTimeout(() => { queued = 0; draw(); }, 150); };
function draw() {
  const { pass, low, out } = sorted(), focus = document.activeElement?.dataset?.id;
  $("#pass").replaceChildren(...pass.map((j) => row(j)), ...(S.busy && !S.jobs.length ? [1, 2, 3, 4].map(() => h("li", { class: "ghost", "aria-hidden": "true" })) : []));
  $("#low").replaceChildren(...low.map((j) => row(j, "low"))); $("#out").replaceChildren(...out.map((j) => row(j, "low")));
  $("#low-box").hidden = !low.length; $("#low-sum").textContent = `${low.length} below your line`; $("#out-box").hidden = !out.length; $("#out-sum").textContent = `${out.length} ruled out by work status`;
  $("#none").hidden = !!S.busy || !!pass.length; $("#none-text").textContent = S.needles.length ? "No job above your line asks for all of that. Take a skill out, or lower your line." : S.jobs.length ? "Nothing reaches your line yet. Lower it, add companies, or look below." : "Try a broader title such as “engineer”, clear the place, or add more companies.";
  $("#stop").hidden = !S.busy; $("#more-jobs").hidden = !!S.busy || !S.queue.length; $("#more-jobs").textContent = `Score ${Math.min(PAGE, S.queue.length)} more of ${S.queue.length}`;
  $("#ask-top").hidden = !!S.busy || !key() || !pass.some((j) => !j.ai); say("#errors", S.errors.length ? `${S.errors.join(". ")}.` : "");
  sift();
  if (focus) document.querySelector(`.job[data-id="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
}
/** Needles for the list: the skills these jobs ask for most, and what your resume lacks most often. */
function sift() {
  const jobs = S.jobs.filter((j) => !j.blocked.length), top = S.busy ? [] : mostAsked(jobs, 10), lack = S.busy ? [] : gaps(jobs, 5), at = document.activeElement?.dataset?.skill;
  for (const s of S.needles) if (!top.some((t) => t[0] === s)) top.push([s, jobs.filter((j) => stays(j, [s])).length]);
  $("#sift").hidden = jobs.length < 3 || !top.length; $("#sift-picks").replaceChildren(...top.map(([s, n]) => h("button", { type: "button", "data-skill": s, "aria-pressed": String(S.needles.includes(s)), onclick: () => { S.needles = S.needles.includes(s) ? S.needles.filter((x) => x !== s) : [...S.needles, s]; showPicks(S.needles); draw(); } }, s, h("small", {}, n))));
  $("#gaps").hidden = !lack.length; $("#gaps").replaceChildren(h("span", {}, "Asked for most, and not on your resume:"), ...lack.map(([s, n]) => h("span", {}, h("b", {}, s), ` in ${n} jobs`)));
  if (at) document.querySelector(`[data-skill="${CSS.escape(at)}"]`)?.focus({ preventScroll: true });
}
onPicks((skills) => { S.needles = skills; draw(); });
$("#bar").addEventListener("input", () => { $("#bar-out").value = bar(); if (S.jobs.length && !S.busy) summarize(); draw(); });
$("#bar").addEventListener("change", () => saved.set("setup", { ...saved.get("setup", setup), bar: bar() }));
$("#key").addEventListener("input", () => { draw(); if (S.open) sheet(); });

// --- One job ----------------------------------------------------------------
const job = () => S.jobs.find((j) => j.id === S.open);
function show(id, byHand) { S.open = id; if (byHand) S.tab = "Match"; document.querySelectorAll(".job").forEach((b) => (b.dataset.id === id ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"))); $("#desk").classList.toggle("reading", !!byHand); sheet(); $(".sheet-in").scrollTop = 0; if (byHand && innerWidth <= 960) { $("#desk").scrollIntoView(); $("#sheet h2").focus({ preventScroll: true }); } keep(); }
const TABS = { Match: match, Resume: resumeTab, Letter: letterTab, Apply: applyTab, Posting: (j) => [h("div", { class: "posting" }, j.text)] };
function sheet() {
  const j = job(); $("#sheet").hidden = !j; if (!j) return;
  const names = Object.keys(TABS), tab = (n) => h("button", { type: "button", role: "tab", id: `t-${n}`, "aria-controls": "panel", "aria-selected": String(n === S.tab), tabindex: n === S.tab ? "0" : "-1", onclick: () => { S.tab = n; sheet(); $(`#t-${n}`).focus({ preventScroll: true }); }, onkeydown: (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); S.tab = names[(names.indexOf(n) + d + names.length) % names.length]; sheet(); $(`#t-${S.tab}`).focus({ preventScroll: true }); } } }, n);
  const days = Math.max(0, Math.round((Date.now() - new Date(j.posted)) / 864e5));
  const at = $(".sheet-in")?.scrollTop || 0;
  $("#sheet").replaceChildren(holes(j), h("div", { class: "sheet-in" },
    h("div", { class: "sheet-top" }, h("button", { type: "button", class: "btn back", onclick: () => { $("#desk").classList.remove("reading"); document.querySelector(`.job[data-id="${CSS.escape(j.id)}"]`)?.focus(); } }, "Back to the list"), scoreTile(now(j), `sheet ${j.id}`, true), h("div", {}, h("h2", { tabindex: "-1" }, j.title), h("p", {}, [j.company, j.place, Number.isFinite(days) && (days ? `posted ${days} day${days > 1 ? "s" : ""} ago` : "posted today")].filter(Boolean).join(" · ")))),
    h("div", { class: "tabs", role: "tablist", "aria-label": "This job" }, names.map(tab)),
    h("div", { class: "panel", id: "panel", role: "tabpanel", "aria-labelledby": `t-${S.tab}` }, TABS[S.tab](j)))); $(".sheet-in").scrollTop = at;
}
/** A button that asks Claude: shows it's working, then redraws; an error is said beside it. */
function asks(label, j, run) {
  const note = h("p", { class: "small", role: "status" }), b = h("button", { type: "button", class: "btn btn--primary", onclick: async () => { b.disabled = true; b.textContent = "Asking Claude…"; note.textContent = ""; try { await run(); keep(); draw(); if (S.open === j.id) sheet(); } catch (e) { b.disabled = false; b.textContent = label; note.textContent = e.message; } } }, label);
  return h("div", {}, b, note);
}
const needKey = (what) => h("p", { class: "small" }, `With your own Claude key (under “Use Claude” at the top), Claude ${what}.`);
const tags = (list, cls) => h("ul", { class: `tags ${cls}` }, list.map((s) => h("li", {}, s)));
function match(j) {
  const yrs = j.asked ? `It asks for ${j.asked}+ years; your resume shows ${j.years}.` : "It doesn’t name a number of years.";
  return [
    j.ai ? h("div", {}, h("h3", {}, `Claude: ${j.ai.score} of 10`), h("p", {}, j.ai.reason), j.ai.gaps.length ? h("p", { class: "small" }, `Not on your resume: ${j.ai.gaps.join("; ")}.`) : null, h("p", { class: "small" }, `The built-in matcher gave it ${j.score}.`)) : null,
    j.flags.length ? h("div", {}, h("h3", {}, "Who may apply"), h("ul", {}, j.flags.map((f) => h("li", {}, FLAGS[f]))), h("p", { class: "small" }, "Read from the posting’s wording, so check it there.")) : null,
    h("div", {}, h("h3", {}, `On your resume (${j.have.length})`), j.have.length ? tags(j.have, "") : h("p", {}, "None of the skills it names.")),
    h("div", {}, h("h3", {}, `Asked for, not on your resume (${j.missing.length})`), j.missing.length ? tags(j.missing, "miss") : h("p", {}, "Nothing the matcher knows.")),
    h("div", {}, h("p", {}, yrs), h("p", { class: "small" }, `The matcher compares ${SKILLS.length} engineering skills, the title and the years. It can’t judge how good you are.`)),
    j.ai ? null : key() ? asks("Ask Claude to score it", j, async () => { j.ai = await claude.judge(key(), j, S.resume); }) : needKey("reads the whole posting and gives its own score and reason"),
  ];
}
const nameOf = () => { const d = saved.get("details", {}), own = [d.first_name, d.last_name].filter(Boolean).join(" "), first = S.resume.split("\n")[0].trim(); return S.resume !== SAMPLE && own ? own : /^[\p{L}.' -]{3,40}$/u.test(first) ? first : ""; };
const fileFor = (j, what) => `${[nameOf() || "resume", j.company, what].join("-").replace(/[^\p{L}\p{N}]+/gu, "-")}.docx`;
function resumeTab(j) {
  const best = bestLines(S.resume, j);
  const save = async () => {
    const on = (j.tailored || []).filter((t) => t.on !== false), swaps = new Map(on.map((t) => [t.from, t.to]));
    if (S.docx && S.docx.text === S.resume) { const r = await editDocx(S.docx.buf, swaps); if (r.done === swaps.size) return download(r.blob, fileFor(j, "resume")); }
    let text = S.resume; for (const [a, b] of swaps) text = text.replace(a, () => b);
    download(makeDocx(text), fileFor(j, "resume"));
  };
  return [
    j.tailored ? h("section", {}, h("h3", {}, "Claude’s rewording"), h("p", { class: "small" }, "Untick any line that isn’t true or doesn’t sound like you."), j.tailored.length ? h("ul", { class: "lines" }, j.tailored.map((t) => h("li", {}, h("label", {}, h("input", { type: "checkbox", checked: t.on !== false, onchange: (e) => { t.on = e.target.checked; keep(); } }), h("span", {}, t.to, h("del", {}, `Was: ${t.from}`), t.adds.length ? h("span", { class: "adds" }, `Check this: ${t.adds.join(", ")} isn’t in your original line.`) : null))))) : h("p", {}, "Claude would leave your lines as they are for this job."), h("button", { type: "button", class: "btn btn--primary", onclick: save }, "Download as Word"), h("p", { class: "small" }, S.docx?.text === S.resume ? "Keeps your own Word file’s layout." : "A plain one-column Word file.")) : null,
    h("section", {}, h("h3", {}, "Lead with these lines"), best.length ? [h("p", { class: "small" }, "Your own lines that share the most with this posting. Move them to the top."), h("ul", { class: "lines" }, best.map((l) => h("li", {}, l)))] : h("p", {}, "None of your lines name a skill from this posting.")),
    j.missing.length ? h("section", {}, h("h3", {}, "Worth adding, if it’s true"), tags(j.missing.slice(0, 8), "miss")) : null,
    h("section", {}, h("h3", {}, "Or build a one-page resume for this job"), h("p", {}, "The resume builder checks yours line by line against this posting, fits it on one page and saves it as Word."), h("a", { class: "btn", href: `resume.html?job=${encodeURIComponent(j.id)}` }, "Open the builder")),
    j.tailored ? null : key() ? asks("Reword my lines with Claude", j, async () => { j.tailored = await claude.tailor(key(), j, S.resume); }) : needKey("rewords your lines in the posting’s terms, using only facts already there, and you download the result as Word"),
  ];
}
const plainLetter = (j) => { const b = bestLines(S.resume, j, 2).map((l) => l.replace(/\.$/, "")), and = (l) => l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l.at(-1)}` : l[0]; return `Dear ${j.company} hiring team,\n\nI’m applying for the ${j.title} position.${j.have.length ? ` The posting asks for ${and(j.have.slice(0, 3))}, and I have worked with ${j.have.length > 1 ? "each of them" : "it"}.` : ""}\n\n${b.length ? `Two results from my resume that fit this job:\n${b.map((l) => `• ${l}`).join("\n")}` : "[Add one or two results that fit this job.]"}\n\nI’d welcome the chance to talk about the role. Thank you for your time.\n\n${nameOf() || "[Your name]"}`; };
function letterTab(j) {
  const t = h("textarea", { id: "letter", rows: "16", value: j.letter ?? plainLetter(j), oninput: () => { j.letter = t.value; keep(); } });
  return [h("div", { class: "field" }, h("label", { for: "letter" }, "Cover letter"), t, h("small", {}, j.byClaude ? "Written by Claude from your resume. Check every fact." : "A simple draft built from your own lines. Edit it before you send it.")),
    h("div", { class: "row" }, h("button", { type: "button", class: "btn", onclick: (e) => copy(e.currentTarget, t.value) }, "Copy"), h("button", { type: "button", class: "btn", onclick: () => download(makeDocx(`\n${t.value}`), fileFor(j, "letter")) }, "Download as Word")),
    key() ? asks(j.byClaude ? "Write it again" : "Write it with Claude", j, async () => { j.letter = await claude.letter(key(), j, S.resume, nameOf()); j.byClaude = true; }) : needKey("writes a letter for this job from the facts on your resume")];
}
function applyTab(j) {
  const d = saved.get("details", {}), log = saved.get("log", []), at = log.find((x) => x.id === j.id);
  const mark = (state) => { const l = saved.get("log", []), x = l.find((y) => y.id === j.id), today = new Date().toISOString(); if (x) Object.assign(x, { state, applied: state === "Applied" ? today : x.applied }); else l.unshift({ id: j.id, title: j.title, company: j.company, place: j.place, url: j.url, score: now(j), state, added: today, applied: state === "Applied" ? today : "" }); if (!saved.set("log", l)) note.textContent = "This browser won’t let the page save. Private browsing can cause that."; else sheet(); };
  const note = h("p", { class: "small", role: "status" });
  const bm = h("a", { class: "btn", href: bookmark(d), draggable: "true", onclick: (e) => { e.preventDefault(); note.textContent = "Drag it to your bookmarks bar, then press it on the company’s form."; } }, "Fill my application");
  const byTouch = matchMedia("(hover: none)").matches, names = { email: "email", phone: "phone", linkedin: "LinkedIn", github: "GitHub", portfolio: "website" };
  const copies = () => h("div", { class: "row" }, Object.entries(names).filter(([k]) => d[k]).map(([k, label]) => h("button", { type: "button", class: "btn", onclick: (e) => copy(e.currentTarget, d[k]) }, `Copy ${label}`)));
  return [h("ol", { class: "steps" },
    d.email && byTouch ? h("li", {}, h("h3", {}, "Copy your details"), h("p", {}, "The form filler is a bookmark button, so it needs a computer. Here, copy what the form asks for."), copies()) : h("li", {}, h("h3", {}, "Get the form filler, once"), h("p", {}, d.email ? "Drag this button to your bookmarks bar. If you change your details, drag it again." : "First add your details, so it has something to type."), d.email ? bm : h("a", { class: "btn", href: "applications.html#details" }, "Add my details"), note),
    h("li", {}, h("h3", {}, "Open the company’s form"), h("p", {}, byTouch ? "It opens in a new tab. You fill it in, attach your resume and submit." : "Press “Fill my application” in your bookmarks. It types your name, contact details and links into empty boxes. You attach the resume, answer the questions and submit."), j.apply ? h("a", { class: "btn btn--primary", href: j.apply, target: "_blank", rel: "noopener noreferrer" }, `Open the form at ${j.company}`) : h("p", {}, "This posting has no form link.")),
    h("li", {}, h("h3", {}, "Note it down"), h("p", {}, at ? `In your list as ${at.state}.` : "Keeps the job in your Applications list."), h("div", { class: "row" }, (!at || at.state === "Saved") && h("button", { type: "button", class: "btn", onclick: () => mark("Applied") }, "I applied"), !at && h("button", { type: "button", class: "btn", onclick: () => mark("Saved") }, "Save for later"), at && h("a", { href: "applications.html" }, "See the list"))))];
}
$("#ask-top").addEventListener("click", async (e) => {
  const top = sorted().pass.filter((j) => !j.ai).slice(0, 10), b = e.currentTarget, stop = new AbortController(); S.busy = stop; let done = 0; draw();
  try { await pool(top, 3, async (j) => { if (stop.signal.aborted) return; progress(`Claude has read ${done} of ${top.length}`, done / top.length); j.ai = await claude.judge(key(), j, S.resume, stop.signal); done++; draw(); }); S.errors = []; }
  catch (err) { stop.abort(); S.errors = [err.message.replace(/\.$/, "")]; }
  S.busy = null; summarize(); if (claude.cost()) $("#state").textContent += ` Claude so far: about $${claude.cost().toFixed(2)}.`; draw(); if (S.open) sheet(); keep(); b.blur();
});
// Back from another page: the last run is still here
const last = visit.get("run", null);
if (last?.jobs?.length) { Object.assign(S, last); $("#results").hidden = false; summarize(); draw(); dealJobs(order(S.jobs).filter((j) => !j.blocked.length)); if (S.open) { const small = innerWidth <= 960; sheet(); $("#desk").classList.toggle("reading", false); if (small) S.open = null; } if (!resumeBox.value) resumeBox.value = S.resume; }
