// The small working models on the Rules and Platforms pages. Each one does what the desktop program does, with its real numbers.
import { h } from "./lib/dom.js";
const still = matchMedia("(prefers-reduced-motion: reduce)").matches, btn = (text, onclick, more = {}) => h("button", { type: "button", class: "btn", onclick, ...more }, text), say = () => h("p", { class: "say", role: "status" });

/** Rules. Each returns what to show; `start` runs whenever its card is opened, `stop` when it is closed. */
const RULES = {
  "easy-apply"(box) {
    const shut = h("div", { class: "slot shut" }, h("i"), h("b", {}, "Easy Apply")), open = h("div", { class: "slot" }, h("i"), h("b", {}, "Company’s own form")), note = say();
    const send = (easy) => { for (const s of [shut, open]) s.classList.remove("sent"); void box.offsetWidth; (easy ? shut : open).classList.add("sent"); note.textContent = easy ? "Blocked. It never sends a one-click application." : "Through. It opens the company’s form and fills it in."; };
    box.append(h("div", { class: "gate", "aria-hidden": "true" }, shut, open), h("div", { class: "row" }, btn("Send an Easy Apply job", () => send(true)), btn("Send one with a company form", () => send(false))), note);
    return { start: () => send(false) };
  },
  scoring(box) {
    const scores = [3, 7, 5, 9, 6, 2, 8, 4, 7, 10, 5, 6], bars = scores.map((s) => { const i = h("i", {}, s); i.style.setProperty("--s", s); return i; }), note = say(), out = h("output", { for: "least" }, 6), r = h("input", { type: "range", id: "least", min: 1, max: 10, value: 6, oninput: () => set() });
    const set = () => { const at = +r.value, n = scores.filter((s) => s >= at).length; out.textContent = at; bars.forEach((b, k) => b.classList.toggle("out", scores[k] < at)); note.textContent = `${n} of these 12 example jobs would get an application.${at === 6 ? " 6 is what the program starts with." : ""}`; };
    box.append(h("div", { class: "bins", "aria-hidden": "true" }, bars), h("div", { class: "line" }, h("label", { for: "least" }, "Lowest score"), r, out), note); set();
  },
  schedule(box) {
    const note = say(), hours = Array.from({ length: 24 }, (_, k) => h("li", {}, k)); let timer;
    const tick = () => { const t = new Date(), next = new Date(t); next.setHours(9, 0, 0, 0); if (next <= t) next.setDate(next.getDate() + 1); const left = Math.ceil((next - t) / 6e4), hh = Math.floor(left / 60), mm = left % 60; hours.forEach((li, k) => { li.className = k === t.getHours() ? "now" : k === 9 ? "run" : [0, 18, 23].includes(k) ? "tell" : ""; }); note.textContent = `It’s ${t.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} where you are. The next run would start in ${[hh && `${hh} h`, mm && `${mm} min`].filter(Boolean).join(" ")}.`; };
    box.append(h("ol", { class: "hours", "aria-hidden": "true" }, hours), note); return { start: () => { tick(); timer = setInterval(tick, 15000); }, stop: () => clearInterval(timer) };
  },
  "sign-in"(box) {
    const NS = "http://www.w3.org/2000/svg", el = (t, a, ...kids) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...kids); return e; }, days = ["Mon", "Tue", "Wed", "Thu", "Fri"], ink = "#12382d";
    const card = (d, k) => { const x = 120 + k * 92; return el("g", { transform: `translate(${x} 34) skewY(-14)` }, el("path", { d: "M18 0h54v120H0V18z", fill: k % 2 ? "#fff" : "#d5e8dd", stroke: ink, "stroke-width": 2 }), el("circle", { cx: 36, cy: 34, r: 9, fill: "#f8ece8", stroke: ink, "stroke-width": 1.5 }), el("text", { x: 36, y: 74, "text-anchor": "middle", "font-size": 20, "font-weight": 700, fill: ink }, d), el("path", { d: "M14 88h44M14 100h30", stroke: ink, "stroke-width": 3, opacity: .35 })); };
    const rod = el("g", {}, el("path", { d: "M86 66h520", stroke: "#7f8b90", "stroke-width": 9, "stroke-linecap": "round" }), el("path", { d: "M90 63.500h512", stroke: "#dfe5e7", "stroke-width": 2.5 }), el("rect", { x: 6, y: 52, width: 84, height: 28, rx: 13, fill: "#c42d16" }), el("path", { d: "M20 60h50", stroke: "#ee8a77", "stroke-width": 4, "stroke-linecap": "round" }));
    const fronts = days.map((d, k) => el("clipPath", { id: `half-${k}` }, el("path", { d: `M${120 + k * 92} -40h36v300h-36z` })));
    const pic = el("svg", { viewBox: "0 0 620 190", "aria-hidden": "true" }, el("defs", {}, ...fronts), ...days.map(card), rod, ...days.map((d, k) => el("g", { "clip-path": `url(#half-${k})` }, card(d, k)))), note = say();
    box.append(pic, h("div", { class: "row" }, btn("Sign in on Monday", () => run())), note);
    const run = () => { note.textContent = "One sign-in, and the same session is used all week."; if (!still) rod.animate([{ transform: "translateX(-640px)" }, { transform: "none" }], { duration: 1100, easing: "cubic-bezier(.2,.8,.3,1)" }); }; return { start: run };
  },
  captcha(box) {
    const n = h("b", {}, 90), bar = h("div", { class: "bar" }, h("i")), note = say(), solve = btn("I solved it", () => end(true)), begin = btn("Show a CAPTCHA", () => run()); let raf = 0;
    const show = (left) => { n.textContent = Math.ceil(left); bar.style.setProperty("--p", 1 - left / 90); };
    const end = (ok) => { cancelAnimationFrame(raf); raf = 0; solve.hidden = true; begin.hidden = false; begin.textContent = "Again"; note.textContent = ok ? "Good. It tries the form once more." : "Nobody came. It marks the job CAPTCHA_BLOCKED and goes on to the next one."; };
    const run = () => { const t0 = performance.now(); begin.hidden = true; solve.hidden = false; note.textContent = "The window stays open and waits for you. (Ten times faster here.)"; const step = (t) => { const left = Math.max(0, 90 - (t - t0) / 100); show(left); if (left) raf = requestAnimationFrame(step); else end(false); }; raf = requestAnimationFrame(step); };
    solve.hidden = true; note.textContent = "It waits 90 seconds, then moves on."; show(90); box.append(h("div", { class: "timer", "aria-hidden": "true" }, n, bar), h("div", { class: "row" }, begin, solve), note); return { stop: () => { if (raf) end(false); show(90); note.textContent = "It waits 90 seconds, then moves on."; } };
  },
  versions(box) {
    const pad = (v) => String(v).padStart(2, "0"), stamp = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`, file = (c, t, d) => `${`${c}_${t}`.replace(/[^\p{L}\p{N}_]/gu, "_").slice(0, 50)}_${stamp(d)}.docx`, list = h("ul", { class: "files" }), nine = (ago) => { const d = new Date(); d.setDate(d.getDate() - ago); d.setHours(9, 4 + ago * 3, 11 * ago); return d; };
    const company = h("input", { id: "co", value: "Your next company", maxlength: 40, autocomplete: "off", oninput: () => set() }), set = () => list.replaceChildren(...[[company.value.trim() || "Company", 0], ["Example Instruments", 1], ["Sample Semiconductor", 2]].map(([c, a]) => h("li", {}, file(c, "Test Engineer", nine(a)))));
    box.append(h("div", { class: "field" }, h("label", { for: "co" }, "Company"), company, h("small", {}, "This is the name the resume for it would be saved under.")), list); set();
  },
};

/** Platforms: what each form filler goes through, page by page, as the program does it. */
const FORMS = {
  workday: { note: "It reads what each page asks for and goes on until the site confirms, up to 12 pages.", pages: [["Contact", "Name", "Email and phone", "Address"], ["Experience and education", "Work history", "School and degree"], ["Resume", "Tailored Word file"], ["Questions", "Work authorization", "Anything else it asks"], ["Voluntary disclosures", "EEO answers"]] },
  greenhouse: { note: "Everything is on one page, so it fills it top to bottom.", pages: [["One page", "Name, email, phone", "Resume upload", "Cover letter", "LinkedIn link", "Custom questions", "EEO answers"]] },
  lever: { note: "One page. The EEO part at the end is optional on most boards.", pages: [["One page", "Name, email, phone", "Current company", "Resume upload", "Links", "Custom questions", "EEO answers"]] },
  icims: { note: "It applies as a guest and moves through the portal page by page.", pages: [["Guest start", "Email"], ["Personal details", "Name and phone", "Address"], ["Resume", "Upload"], ["Questions", "Whatever the page asks"]] },
  smartrecruiters: { note: "One page with a short list of questions.", pages: [["One page", "Name, email, phone", "Resume upload", "Work authorization", "Links"]] },
  "anything-else": { note: "No map of the page here, so it reads the label next to each box and fills the ones it knows.", pages: [["Labels it looks for", "First name, last name", "Email, phone", "LinkedIn, website", "Resume or CV", "Work authorization"]] },
};
function form(box, id) {
  const { note, pages } = FORMS[id]; let k = 0;
  const draw = () => { k = 0; box.replaceChildren(h("div", { class: "forms" }, pages.map(([title, ...rows], p) => h("section", {}, h("h3", {}, pages.length > 1 ? `${p + 1}. ${title}` : title), h("ul", {}, rows.map((r) => { const li = h("li", {}, h("span", {}, r)); li.style.setProperty("--k", k++); return li; }))))), h("p", {}, note)); };
  draw(); return { start: draw };
}

for (const box of document.querySelectorAll("[data-pick]")) {
  const made = new Map(), id = (p) => p.querySelector("[data-scene]")?.dataset.scene; let on = null;
  const open = (pane) => { on?.stop?.(); const s = pane.querySelector("[data-scene]"); if (!s) return; if (!made.has(pane)) made.set(pane, (RULES[id(pane)] ? RULES[id(pane)](s) : form(s, id(pane))) || {}); on = made.get(pane); on.start?.(); };
  box.addEventListener("opened", (e) => open(e.detail)); open([...box.children].find((c) => c.dataset.name && !c.hidden));
}
