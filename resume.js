// The Resume page: check a resume against the rules, lay it out on one page, change it by hand or with Claude, save it as Word.
import { analyze, textToModel, modelToText, contactLayout, setPath, sanitizeDashes, strangers, isWords, HINTS } from "./lib/ats.js";
import { draftPrompt, changePrompt, fixMessage, received, toWire } from "./lib/build.js";
import { saved, visit, download, copy } from "./lib/store.js";
import { readResume } from "./lib/docx.js";
import { resumeDocx } from "./lib/resume-docx.js";
import { skillsIn } from "./lib/score.js";
import { $, h, say } from "./lib/dom.js";
import * as claude from "./lib/claude.js";
import { ROUGH } from "./lib/sample.js";

const box = $("#resume"), paper = $("#paper"), run = visit.get("run", null), jobs = [...(run?.jobs || [])].sort((a, b) => (b.ai?.score ?? b.score) - (a.ai?.score ?? a.score));
const COLORS = { Navy: "#1f4e79", Blue: "#2557a7", Teal: "#0f766e", Forest: "#2f6b3f", Burgundy: "#8a1f3d", Plum: "#6b3fa0", Rust: "#a34814", Charcoal: "#2b2b2b" };
const S = { meta: { kind: "text" }, report: null, model: null, now: null, fit: null, source: "", told: "", jd: "", company: "", before: null, accent: COLORS.Navy, past: [], turns: [], tab: "Rules", picked: null, busy: false, sure: false };

// --- Step 1: the resume and the job ------------------------------------------
const want = new URLSearchParams(location.search).get("job"); // set when you come from a job on the Run page
box.value = (want && run?.resume) || saved.get("resume", "") || (run?.resume ?? "");
const details = saved.get("details", {}), bare = (v) => String(v || "").trim().replace(/^https?:\/\/(www\.)?/i, "").replace(/\/+$/, "").replace(/\s+/g, "");
$("#linkedin").value = bare(details.linkedin); $("#portfolio").value = bare(details.portfolio || details.github);
if (jobs.length) $("#job").append(h("optgroup", { label: "From your last run" }, jobs.map((j) => h("option", { value: j.id }, `${j.title}, ${j.company}`.slice(0, 90))))); else $("#job-note").textContent = "Jobs you find on the Run page show up here.";
const jobNow = () => jobs.find((j) => j.id === $("#job").value);
function jobChanged() { $("#posting-box").hidden = $("#job").value !== "paste"; const j = jobNow(), via = /greenhouse|lever|ashby/i.exec(j?.id + j?.apply)?.[0]; if (j) $("#ats").value = via ? via[0].toUpperCase() + via.slice(1).toLowerCase() : "Any ATS"; }
$("#job").addEventListener("change", jobChanged);
const opts = () => ({ jd: S.jd, ats: $("#ats").value, auth: $("#auth").value.trim(), linkedin: bare($("#linkedin").value), portfolio: bare($("#portfolio").value), slots: $("#slots").checked, enrich: $("#enrich").checked, source: S.source, find: skillsIn });
async function take(file) {
  if (!file) return; say("#problem", ""); $("#file-note").textContent = `Reading ${file.name}…`;
  try { const r = await readResume(file); box.value = r.text; S.meta = r.meta; $("#file-note").textContent = `Read ${file.name}. Check the text above.`; saved.set("resume", r.text); }
  catch (e) { $("#file-note").textContent = ""; say("#problem", /^(That|No text|Use)/.test(e.message) ? e.message : "That file couldn't be read. Paste the text instead."); }
}
$("#file").addEventListener("change", (e) => { take(e.target.files[0]); e.target.value = ""; });
$("#pick").addEventListener("click", () => $("#file").click());
const drop = $(".drop");
for (const t of ["dragover", "dragleave", "drop"]) drop.addEventListener(t, (e) => { if (![...(e.dataTransfer?.types || [])].includes("Files")) return; e.preventDefault(); drop.classList.toggle("over", t === "dragover"); if (t === "drop") take(e.dataTransfer.files[0]); });
box.addEventListener("input", () => { S.meta = { kind: "text" }; saved.set("resume", box.value); });
$("#sample").addEventListener("click", () => { box.value = ROUGH; S.meta = { kind: "text" }; $("#setup").requestSubmit(); });
$("#setup").addEventListener("submit", (e) => {
  e.preventDefault(); say("#problem", "");
  if (isWords(box.value) < 40) { say("#problem", "Add your resume first, or press “Try it with a rough sample”."); box.focus(); return; }
  const j = jobNow(); S.jd = j ? `${j.title}\n${j.text}` : $("#job").value === "paste" ? $("#posting").value : ""; S.company = j?.company || "";
  if ($("#job").value === "paste" && S.jd.trim().length <= 150) { say("#problem", "Paste the whole posting, or pick “No particular job”."); $("#posting").focus(); return; }
  S.source = box.value.trim(); S.report = analyze(S.source, S.meta, opts()); report(); go(2);
});

// --- Steps --------------------------------------------------------------------
function go(n) {
  $("#step-fig").dataset.step = n;
  for (const b of document.querySelectorAll("[data-step]")) { const i = +b.dataset.step; b.disabled = i === 2 ? !S.report : i === 3 && !S.model; i === n ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current"); $(`#step-${i}`).hidden = i !== n; }
  if (n === 3) { size(); refit(); } scrollTo(0, 0); (n === 1 ? null : $(n === 2 ? "#verdict" : "#verdict-2"))?.focus({ preventScroll: true });
}
for (const b of document.querySelectorAll("[data-step]")) b.addEventListener("click", () => go(+b.dataset.step));

// --- Step 2: the report ---------------------------------------------------------
const WORD = { fail: "Fix", warn: "Improve", pass: "Pass", skip: "Not checked" }, bad = (c) => c.status === "fail" || c.status === "warn";
const rank = (a, b) => (a.status === "fail" ? 0 : 1) - (b.status === "fail" ? 0 : 1) || b.weight - a.weight, hint = (c) => (typeof HINTS[c.id] === "function" ? HINTS[c.id](c) : HINTS[c.id]);
const tile = (n) => { const e = h("span", { class: "score big", "aria-label": `Score ${n} of 100` }, String(n)); e.style.setProperty("--s", n / 10); return e; };
const inside = (c, short) => [h("span", { class: "rule-top" }, h("b", {}, c.title), h("span", { class: "mark" }, WORD[c.status])), h("span", {}, c.detail), ...(short ? [] : c.examples.map((x) => h("q", {}, x))), c.kw?.miss.length ? h("span", {}, `Missing: ${c.kw.miss.join(", ")}.`) : null, bad(c) ? h("span", { class: "how" }, hint(c)) : null];
function gauge(el, fill, guess) { const p = Math.round(fill * 100), e = $(el); e.style.setProperty("--p", Math.min(1, fill)); e.classList.toggle("off", p < 93 || p > 97); e.replaceChildren(h("span", {}, `${guess ? "About " : ""}${p}% of one page. Aim for 93 to 97%.`), h("div", { "aria-hidden": "true" }, h("i"), h("b"))); }
function report() {
  const a = S.report, n = (s) => a.checks.filter((c) => c.status === s).length, todo = a.checks.filter(bad).sort(rank), fine = a.checks.filter((c) => !bad(c));
  $("#edge").replaceChildren(...a.checks.filter((c) => c.status !== "skip").map((c) => h("i", { class: c.status === "pass" ? "open" : null }))); // a notch per rule that passes
  $("#score").replaceChildren(tile(a.score)); $("#verdict").textContent = a.score >= 85 ? "Nearly there" : a.score >= 65 ? "A good start, with gaps" : "This needs work";
  $("#tally").textContent = `${n("fail")} to fix, ${n("warn")} to improve, ${n("pass")} pass. The score is how much of this rule set you meet; it can’t promise an interview.`;
  gauge("#fill", a.pages > 1 ? Math.max(1, a.fill) : a.fill, a.fillSource === "estimated");
  $("#report").replaceChildren(...todo.map((c) => h("li", { class: `rule ${c.status}` }, inside(c)))); $("#fine").replaceChildren(...fine.map((c) => h("li", { class: `rule ${c.status}` }, inside(c)))); $("#fine-sum").textContent = `${n("pass")} pass, ${n("skip")} not checked`;
}
const key = () => $("#key").value.trim();
function start(model) { S.before = S.report.score; S.told = ""; S.past = []; S.turns = []; S.picked = null; S.tab = "Rules"; put(model); go(3); }
$("#plain").addEventListener("click", () => { const m = textToModel(S.source), o = opts(); if (o.linkedin) m.contact.linkedin = o.linkedin; if (o.portfolio) m.contact.portfolio = o.portfolio; if (o.auth) m.contact.workAuth = o.auth; start(m); });
$("#rebuild").addEventListener("click", async (e) => {
  const b = e.currentTarget, note = $("#rebuild-note"); if (S.busy) return;
  if (!key()) { note.textContent = "Add your Claude key first."; $("#key").focus(); return; }
  S.busy = b.disabled = true; note.textContent = "Claude is rewriting your resume. This can take a minute or two.";
  try { const o = opts(), m = received(await claude.draft(key(), draftPrompt(S.report, o)), o, o.enrich); note.textContent = ""; start(m); } catch (err) { note.textContent = err.message; }
  S.busy = b.disabled = false;
});

// --- Step 3: the page -------------------------------------------------------------
const keep = () => saved.set("built", { model: S.model, accent: S.accent, source: S.source, told: S.told, jd: S.jd, company: S.company, before: S.before });
function put(model, undoable) { if (undoable) { S.past.push(JSON.stringify(S.model)); if (S.past.length > 10) S.past.shift(); } S.model = model; S.sure = false; drawPaper(); }
const AT = { name: "Name", subtitle: "Title line", summary: "Summary" }, label = (path) => AT[path] || path.replace(/\.(\d+)/g, (_, n) => ` ${+n + 1}`).replace(/\./g, " ");
function ed(tag, cls, path, text) { return h(tag, { class: cls, contenteditable: "true", role: "textbox", "aria-label": label(path), "data-p": path }, ...String(text).split(/(\[[^\]\n]{1,28}\])/).filter(Boolean).map((t) => (/^\[.*\]$/.test(t) ? h("mark", {}, t) : t))); }
function drawPaper() {
  const m = S.model, out = [ed("div", "nm", "name", m.name)], sec = (t) => out.push(h("div", { class: "sh" }, t)), joined = (kids, by) => kids.filter(Boolean).flatMap((k, i) => (i ? [by, k] : [k])), some = (tag, cls, path, v) => (v ? ed(tag, cls, path, v) : null);
  const items = (at, x) => h("ul", {}, x.bullets.map((b, k) => h("li", { class: x.sug?.[k] ? "sug" : null }, ed("span", null, `${at}.bullets.${k}`, b))));
  if (m.subtitle) out.push(ed("div", "st", "subtitle", m.subtitle));
  for (const line of contactLayout(m.contact)) out.push(h("div", { class: "ct" }, joined(line.map((k) => ed("span", /linkedin|portfolio/.test(k) ? "lnk" : null, `contact.${k}`, m.contact[k])), " | ")));
  if (m.summary) { sec("Summary"); out.push(ed("div", "sum", "summary", m.summary)); }
  if (m.skills.length) { sec("Skills"); m.skills.forEach((s, i) => out.push(h("div", { class: "sk" }, s.label ? [ed("b", null, `skills.${i}.label`, s.label), h("b", {}, ": ")] : null, joined([some("span", null, `skills.${i}.items`, s.items), some("span", "sug", `skills.${i}.suggestedItems`, s.suggestedItems)], ", ")))); }
  if (m.experience.length) { sec("Experience"); m.experience.forEach((j, i) => { const at = `experience.${i}`; out.push(h("div", { class: "blk", "data-exp": i }, h("div", { class: "jt" }, ed("span", "l", `${at}.title`, j.title), ed("span", "r", `${at}.dates`, j.dates)), h("div", { class: "js" }, joined([some("span", null, `${at}.company`, j.company), some("span", null, `${at}.location`, j.location)], " | ")), items(at, j))); }); }
  if (m.projects.length) { sec("Projects"); m.projects.forEach((p, i) => out.push(h("div", { class: "blk" }, h("div", { class: "jt" }, ed("span", "l", `projects.${i}.name`, p.name), some("span", "r", `projects.${i}.tech`, p.tech)), items(`projects.${i}`, p)))); }
  if (m.education.length) { sec("Education"); m.education.forEach((e, i) => { const at = `education.${i}`; out.push(h("div", { class: "blk" }, h("div", { class: "jt" }, ed("span", "l", `${at}.degree`, e.degree), h("span", { class: "r" }, joined([some("span", null, `${at}.school`, e.school), some("span", null, `${at}.dates`, e.dates)], " | "))), e.detail ? h("div", {}, e.detailLabel ? [ed("b", null, `${at}.detailLabel`, e.detailLabel), h("b", {}, ": ")] : null, ed("span", null, `${at}.detail`, e.detail)) : null)); }); }
  m.extras.forEach((x, i) => { sec(x.label); out.push(h("div", { class: "blk" }, x.lines.map((q, k) => { const at = `extras.${i}.lines.${k}`; return q.right ? h("div", { class: "jt" }, ed("span", "l", `${at}.left`, q.left), ed("span", "r", `${at}.right`, q.right)) : ed("div", null, `${at}.left`, q.left); }))); });
  paper.replaceChildren(...out); paper.style.setProperty("--ac", S.accent); size(); refit(); if (S.model) keep();
}
function size() { const st = $("#stage"), cs = getComputedStyle(st), room = st.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); if (room <= 0) return; $("#paper-box").style.setProperty("--z", $("#larger").getAttribute("aria-pressed") === "true" ? 1 : Math.min(1, room / 816).toFixed(4)); }
addEventListener("resize", size);
$("#larger").addEventListener("click", (e) => { const on = e.currentTarget.getAttribute("aria-pressed") !== "true"; e.currentTarget.setAttribute("aria-pressed", on); size(); });
/** The biggest type that fits at the tightest spacing, then the spare room goes into spacing. */
function fitPage() {
  const MAX = 0.955, set = (fs, t) => { for (const [k, v] of [["--fs", `${fs}pt`], ["--sec", `${5 + 20 * t}px`], ["--job", `${3 + 8 * t}px`], ["--bul", `${0.5 + 4 * t}px`]]) paper.style.setProperty(k, v); const l = paper.lastElementChild; return (l.offsetTop + l.offsetHeight) / 1056; };
  for (const fs of [11.5, 11, 10.5, 10, 9.5, 9, 8.5]) { if (set(fs, 0) > MAX) continue; let lo = 0, hi = 1; if (set(fs, 1) <= MAX) lo = 1; else for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; set(fs, mid) <= MAX ? (lo = mid) : (hi = mid); } return { fs, t: lo, fill: set(fs, lo) }; }
  return { fs: 8.5, t: 0, fill: set(8.5, 0) };
}
const marked = () => S.model.experience.concat(S.model.projects).reduce((n, j) => n + (j.sug || []).filter(Boolean).length, 0) + S.model.skills.filter((s) => s.suggestedItems?.trim()).length;
const gaps = () => (modelToText(S.model).match(/\[[^\]\n]{1,28}\]/g) || []).length;
function refit() {
  if (!S.model || $("#step-3").hidden) return;
  S.fit = fitPage(); const { fill, fs } = S.fit, a = analyze(modelToText(S.model), { kind: "builder", fill }, { ...opts(), auth: S.model.contact.workAuth }), odd = strangers(S.model, `${S.source}\n${S.told}\n${S.model.contact.workAuth}`);
  a.checks.push({ id: "figures", title: "Facts from your resume", weight: 10, status: odd.length ? "fail" : "pass", detail: odd.length ? `${odd.length} line${odd.length > 1 ? "s have" : " has"} a number or a name that isn’t in the resume you gave.` : "Every number, employer, job title and school is in the resume you gave.", examples: odd.slice(0, 3).map((x) => x.slice(0, 110)), hits: odd });
  S.now = a; const live = a.checks.filter((c) => c.status !== "skip"), ok = live.filter((c) => c.status === "pass").length, line = fs * 1.15 * 96 / 72;
  $("#score-2").replaceChildren(tile(a.score)); $("#verdict-2").textContent = `${ok} of ${live.length} rules pass${S.before != null ? `. It started at ${S.before}.` : "."}`; gauge("#fill-2", fill);
  $("#fit-note").textContent = fill > 0.97 ? `Too long even in the smallest type. Cut about ${Math.ceil((fill - 0.955) * 1056 / line)} lines.` : fill < 0.93 ? `Room for about ${Math.ceil((0.95 - fill) * 1056 / line)} more lines of real detail.` : `Set in ${fs} pt type to fit.`;
  $("#undo").hidden = !S.past.length; tools(); light();
}
let soon; paper.addEventListener("input", (e) => { const t = e.target.closest("[data-p]"); if (!t) return; setPath(S.model, t.dataset.p, t.textContent); S.sure = false; $("#save").textContent = "Download as Word"; clearTimeout(soon); soon = setTimeout(() => { refit(); keep(); }, 350); });
let was = "";
paper.addEventListener("focusin", (e) => { was = e.target.closest("[data-p]")?.textContent ?? ""; });
paper.addEventListener("focusout", (e) => { // what you type yourself counts as known
  const t = e.target.closest("[data-p]"); if (!t || t.textContent === was) return;
  const p = t.dataset.p, now = t.textContent, num = (s) => s.match(/\d+(?:[.,]\d+)*/g) || [];
  S.told += `\n${/bullets|summary|items/.test(p) ? num(now).filter((n) => !num(was).includes(n)).join(" ") : now}`;
  const m = /^(experience|projects)\.(\d+)\.bullets\.(\d+)$/.exec(p);
  if (m && !now.trim()) { const j = S.model[m[1]][+m[2]]; j.bullets.splice(+m[3], 1); j.sug?.splice(+m[3], 1); setTimeout(drawPaper); } else { refit(); keep(); }
});
paper.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } });
paper.addEventListener("paste", (e) => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain").replace(/\s+/g, " ")); });
$("#undo").addEventListener("click", () => { S.model = JSON.parse(S.past.pop()); S.sure = false; drawPaper(); });

/** Marks the lines the picked rule is about. */
function light(scroll) {
  paper.classList.remove("whole"); paper.querySelectorAll(".hl").forEach((e) => e.classList.remove("hl"));
  const c = S.now.checks.find((x) => x.id === S.picked && bad(x)); if (!c) return;
  const flat = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, ""), all = (q) => [...paper.querySelectorAll(q)], rows = all("li, .sk, .sum, .jt, .js, .st, .blk > div"), hit = new Set();
  for (const x of c.hits || []) {
    if (x === "@page") paper.classList.add("whole"); else if (x === "@ct") all(".ct, .nm").forEach((e) => hit.add(e)); else if (x === "@sh") all(".sh").forEach((e) => hit.add(e)); else if (x === "@dates") all(".jt .r").forEach((e) => hit.add(e));
    else if (x.startsWith("@role:")) { const e = paper.querySelector(`[data-exp="${+x.slice(6)}"]`); if (e) hit.add(e); } else if (x.startsWith("~")) rows.filter((e) => e.textContent.toLowerCase().includes(x.slice(1))).forEach((e) => hit.add(e));
    else { const n = flat(x); if (n) rows.filter((e) => { const t = flat(e.textContent); return t === n || (t.length > 9 && n.length > 11 && (t.includes(n) || n.includes(t))) || (c.id === "figures" && t.includes(n)); }).forEach((e) => hit.add(e)); }
  }
  hit.forEach((e) => e.classList.add("hl")); if (scroll) [...hit][0]?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

// --- The tools beside the page ------------------------------------------------------
const TOOLS = { Rules: rulesTab, Claude: chatTab, Color: colorTab };
function tools() {
  const names = Object.keys(TOOLS), typed = $("#ask")?.value, had = document.activeElement?.id, turn = (n) => { S.tab = n; tools(); $(`#k-${n}`).focus({ preventScroll: true }); };
  $("#tools").replaceChildren(...names.map((n, i) => h("button", { type: "button", role: "tab", id: `k-${n}`, "aria-controls": "panel", "aria-selected": String(n === S.tab), tabindex: n === S.tab ? "0" : "-1", onclick: () => turn(n), onkeydown: (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); turn(names[(i + d + names.length) % names.length]); } } }, n)));
  $("#panel").setAttribute("aria-labelledby", `k-${S.tab}`); $("#panel").replaceChildren(...TOOLS[S.tab]().filter(Boolean)); if (typed && $("#ask")) $("#ask").value = typed; if (had && /^(k-|r-|ask$)/.test(had)) document.getElementById(had)?.focus({ preventScroll: true });
}
const needKey = () => h("div", {}, h("p", {}, "Claude needs your own API key."), h("button", { type: "button", class: "btn", onclick: () => { go(2); $("#key").focus(); } }, "Add my key"));
// Only you can settle these, so Claude isn't asked to.
const YOURS = new Set(["slots", "links", "jobmonths", "figures"]);
function rulesTab() {
  const todo = S.now.checks.filter(bad).sort(rank), can = todo.filter((c) => !YOURS.has(c.id)), n = marked(), notes = S.model.notes;
  return [
    n ? h("div", {}, h("h3", {}, `${n} suggestion${n > 1 ? "s" : ""} to confirm`), h("p", {}, "The yellow lines are usual duties for your job titles, not from your resume. Keep only what you really did. To remove one line, delete its text."), h("div", { class: "row" }, h("button", { type: "button", class: "btn", onclick: () => settle(true) }, "They’re all true"), h("button", { type: "button", class: "btn", onclick: () => settle(false) }, "Remove them all"))) : null,
    can.length && key() ? working("Fix what Claude can", fix) : null,
    todo.length ? h("div", {}, h("p", { class: "small" }, "Press a rule to mark its lines on the page."), h("ul", { class: "rules" }, todo.map((c) => h("li", {}, h("button", { type: "button", class: `rule ${c.status}`, id: `r-${c.id}`, "aria-pressed": String(S.picked === c.id), onclick: () => { S.picked = S.picked === c.id ? null : c.id; tools(); light(true); } }, inside(c, true)))))) : h("p", {}, "Every rule passes."),
    notes.length ? h("div", {}, h("h3", {}, "Check before you send it"), h("ul", { class: "chat" }, notes.map((x) => h("li", {}, x)))) : null,
  ];
}
function settle(yes) { const m = structuredClone(S.model); for (const j of m.experience.concat(m.projects)) { if (!yes) j.bullets = j.bullets.filter((_, i) => !j.sug?.[i]); j.sug = j.bullets.map(() => false); } for (const s of m.skills) { if (yes) s.items = [s.items, s.suggestedItems].filter((x) => x?.trim()).join(", "); s.suggestedItems = ""; } if (yes) S.told += `\n${modelToText(m)}`; put(m, true); }
/** A button for a Claude request: one at a time, and an error is said under it. */
function working(name, job) { const note = h("p", { class: "small", role: "status" }), b = h("button", { type: "button", class: "btn btn--primary", onclick: async () => { if (S.busy) return; S.busy = b.disabled = true; note.textContent = "Claude is working on it…"; try { await job((t) => { note.textContent = t; }); S.busy = false; tools(); } catch (e) { note.textContent = e.message; } S.busy = b.disabled = false; } }, name); return h("div", {}, b, note); }
async function change(text) {
  const at = JSON.stringify(S.model), o = opts(), a = await claude.change(key(), changePrompt(text, S.model, S.turns, o));
  if (JSON.stringify(S.model) !== at) throw new Error("You changed the page while Claude was working, so its version was left out. Try again.");
  if (a.resume) { const next = received(a.resume, o, true); next.name ||= S.model.name; if (JSON.stringify(toWire(next)) !== JSON.stringify(toWire(S.model))) { put(next, true); return { reply: a.reply, changed: true }; } }
  return { reply: a.reply, changed: false };
}
async function fix() {
  let reply = "";
  for (let i = 0; i < 2; i++) { const fails = S.now.checks.filter((c) => bad(c) && !YOURS.has(c.id)); if (!fails.length) break; const n = fails.length, r = await change(fixMessage({ fails, fill: S.fit.fill, fs: S.fit.fs }, opts())); reply = r.reply; if (!r.changed || S.now.checks.filter((c) => bad(c) && !YOURS.has(c.id)).length >= n) break; }
  if (reply) { S.turns.push({ role: "user", content: "Fix the rules that fail." }, { role: "assistant", content: sanitizeDashes(reply) }); S.tab = "Claude"; }
}
function chatTab() {
  if (!key()) return [needKey()];
  const t = h("textarea", { id: "ask", rows: "3", placeholder: "I moved 14 reports to Power BI. Add that to my current job.", onkeydown: (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send.querySelector("button").click(); } } });
  const send = working("Send", async () => { const text = t.value.trim(); if (!text) throw new Error("Type what to change first."); S.told += `\n${text}`; const r = await change(text); S.turns.push({ role: "user", content: text }, { role: "assistant", content: sanitizeDashes(r.reply) }); t.value = ""; const old = $("#ask"); if (old) old.value = ""; });
  return [S.turns.length ? h("ul", { class: "chat", "aria-label": "Your conversation" }, S.turns.map((x) => h("li", { class: x.role === "user" ? "me" : null }, x.content))) : null, h("div", { class: "field" }, h("label", { for: "ask" }, "Tell Claude what to change"), t, h("small", {}, "What you say here is taken as true.")), send, claude.cost() ? h("p", { class: "small" }, `Claude so far: about $${claude.cost().toFixed(2)}.`) : null];
}
function colorTab() {
  const set = (c) => { S.accent = c; paper.style.setProperty("--ac", c); keep(); };
  return [h("div", { class: "swatches", role: "group", "aria-label": "Color of the headings" }, Object.entries(COLORS).map(([n, c]) => h("button", { type: "button", style: `--c:${c}`, title: n, "aria-label": n, "aria-pressed": String(c === S.accent), onclick: (e) => { set(c); const l = e.currentTarget.getAttribute("aria-label"); tools(); document.querySelector(`[aria-label="${l}"]`).focus(); } }))), h("div", { class: "field" }, h("label", { for: "own" }, "Your own color"), h("input", { type: "color", id: "own", value: S.accent, oninput: (e) => set(e.target.value) }))];
}

// --- Saving ----------------------------------------------------------------------------
$("#save").addEventListener("click", (e) => {
  refit(); const n = marked(), g = gaps(), odd = S.now.checks.at(-1).status === "fail", left = [n && `${n} suggestion${n > 1 ? "s" : ""} to confirm`, g && `${g} gap${g > 1 ? "s" : ""} to fill`, odd && "facts that aren’t in your resume", S.fit.fill > 0.97 && "more than one page of text"].filter(Boolean);
  if (left.length && !S.sure) { S.sure = true; S.tab = "Rules"; tools(); e.currentTarget.textContent = "Download anyway"; $("#save-note").textContent = `It still has ${left.join(", ")}.`; return; }
  S.sure = false; e.currentTarget.textContent = "Download as Word";
  download(resumeDocx(S.model, S.fit, S.accent), `${[S.model.name || "resume", S.company, "resume"].filter(Boolean).join("-").replace(/[^\p{L}\p{N}]+/gu, "-")}.docx`);
  $("#save-note").textContent = "Saved. Open it in Word to check it, and use Save As there if you need a PDF.";
});
$("#copy").addEventListener("click", (e) => copy(e.currentTarget, modelToText(S.model)));

const old = saved.get("built", null);
if (old?.model) { Object.assign(S, old); S.report = analyze(S.source, S.meta, opts()); report(); }
if (want && jobs.some((j) => j.id === want)) { $("#job").value = want; jobChanged(); go(1); } else if (S.model) { drawPaper(); go(3); } else go(1);
document.fonts?.ready.then(refit);
