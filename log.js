// The Applications page: the list, your details, and erasing everything.
import { saved, download, cell, eraseAll, STATES } from "./lib/store.js";
const $ = (s) => document.querySelector(s); let only = "All";
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const day = (iso) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");
function draw() {
  const log = saved.get("log", []); $("#empty").hidden = !!log.length; $("#has").hidden = !log.length;
  const names = ["All", ...STATES], count = (s) => (s === "All" ? log.length : log.filter((x) => x.state === s).length), at = document.activeElement?.dataset?.state;
  $("#tally").style.setProperty("--n", names.length); // the box: a divider per state, and a card behind it for each job (12 at most)
  $("#tally").replaceChildren(...names.map((s) => { const n = count(s), b = el("button"), stack = el("span", "stack"), tab = el("span", "tab"); b.type = "button"; b.dataset.state = s; b.setAttribute("aria-pressed", s === only); for (let k = Math.min(12, n); k > 0; k--) { const i = el("i"); i.style.setProperty("--k", k); stack.append(i); } tab.append(el("span", "", s), el("b", "", n)); b.append(stack, tab); b.onclick = () => { only = s; draw(); }; return b; }));
  if (at) document.querySelector(`[data-state="${at}"]`)?.focus(); $("#shown").textContent = only === "All" ? "Every job" : count(only) ? only : `Nothing marked ${only}`;
  $("#log").replaceChildren(...log.filter((x) => only === "All" || x.state === only).map((x) => {
    const li = el("li"), sc = el("span", "score", x.score), box = el("div"), b = el("b"), a = el("a", "", x.title), pick = el("select"), rm = el("button", "btn", "Remove");
    sc.style.setProperty("--s", x.score); sc.setAttribute("aria-label", `Score ${x.score} of 10`); if (/^https:\/\//.test(x.url)) { a.href = x.url; a.target = "_blank"; a.rel = "noopener noreferrer"; } b.append(a); const where = el("span", "", [x.company, x.place].filter(Boolean).join(" · ")); where.style.display = "block"; box.append(b, where);
    pick.setAttribute("aria-label", `Status of ${x.title}`); pick.append(...STATES.map((s) => new Option(s, s, false, s === x.state)));
    pick.onchange = () => { const l = saved.get("log", []), y = l.find((z) => z.id === x.id); if (y) { y.state = pick.value; if (pick.value === "Applied" && !y.applied) y.applied = new Date().toISOString(); saved.set("log", l); } draw(); };
    rm.type = "button"; rm.setAttribute("aria-label", `Remove ${x.title}`); rm.onclick = () => { if (rm.dataset.sure) { saved.set("log", saved.get("log", []).filter((z) => z.id !== x.id)); draw(); } else { rm.dataset.sure = 1; rm.textContent = "Sure?"; setTimeout(() => { delete rm.dataset.sure; rm.textContent = "Remove"; }, 3000); } };
    li.append(sc, box, el("span", "when", x.applied ? `Applied ${day(x.applied)}` : `Saved ${day(x.added)}`), pick, rm); return li;
  }));
}
$("#csv").addEventListener("click", () => { const cols = ["title", "company", "place", "score", "state", "added", "applied", "url"]; download(new Blob(["\ufeff" + [cols, ...saved.get("log", []).map((x) => cols.map((c) => (c === "added" || c === "applied" ? (x[c] || "").slice(0, 10) : x[c])))].map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }), "applications.csv"); });
const form = $("#details"), d = saved.get("details", {});
for (const i of form.querySelectorAll("input")) i.value = d[i.name] || "";
form.addEventListener("submit", (e) => e.preventDefault());
form.addEventListener("input", () => { const ok = saved.set("details", Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, v.trim()]))); $("#saved").textContent = ok ? "Saved in this browser." : "This browser won’t let the page save. Private browsing can cause that."; });
const bin = $("#bin");
$("#erase").addEventListener("click", (e) => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Yes, erase it all"; bin.classList.add("armed"); setTimeout(() => { bin.classList.remove("armed"); delete b.dataset.sure; b.textContent = "Erase everything"; }, 4000); return; } eraseAll(); bin.classList.add("done"); setTimeout(() => bin.classList.remove("done"), 2600); form.reset(); for (const i of form.querySelectorAll("input")) i.value = ""; $("#saved").textContent = "Erased."; delete b.dataset.sure; b.textContent = "Erase everything"; draw(); });
draw();
