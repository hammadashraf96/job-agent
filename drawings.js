/* Linework's color drawings on this site. One file, vendor/linework.js, loads when the first drawing comes near the screen.
   draw(el, name, label): one drawing. stage(el): show(key, mount) turns one drawing into the next. hold(el, x, y): keeps an unseen
   pointer at a place in a drawing, so it can show a state (a light on green, a lid open) and still answer a real pointer. */
let lib; const load = () => (lib ??= import("./vendor/linework.js?v=3"));
const paint = { color: true, theme: "light" };
export const near = (el, run) => new IntersectionObserver(async ([e], io) => { if (!e.isIntersecting) return; io.disconnect(); try { await run(await load()); } catch { el.remove(); } }, { rootMargin: "200px" }).observe(el); // no drawing rather than a broken box
export const draw = (el, name, label = "", play = true) => new Promise((ok) => near(el, (l) => { l[name](el, { ...paint, label, play }); if (el.held) push(el); ok(el); }));
const send = (el, x, y) => { const o = { clientX: x, clientY: y, pointerType: "mouse", bubbles: false }; (el.querySelector("[data-hairline]") || el).dispatchEvent(new PointerEvent("pointermove", o)); };
const push = (el) => { const r = el.getBoundingClientRect(); if (el.held && r.width) send(el, r.x + r.width * el.held[0], r.y + r.height * el.held[1]); };
export function hold(el, x, y) { if (!el.held) el.addEventListener("pointerleave", () => setTimeout(() => push(el), 60)); el.held = [x, y]; push(el); }
export const letGo = (el) => { el.held = null; (el.querySelector("[data-hairline]") || el).dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" })); };

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const EASE = "cubic-bezier(0.65, 0, 0.35, 1)";

// pathLength="1" lets every line run 0 to 1 whatever its size; the figure keeps animating underneath.
function trace(fig, out) {
  const paths = [...fig.querySelectorAll("svg path")];
  const runs = paths.map((path, k) => {
    path.setAttribute("pathLength", "1");
    path.style.vectorEffect = "none";
    path.style.strokeDasharray = "1 1";
    const delay = (k / paths.length) * 260 + (out ? 0 : 320);
    return path.animate(out
      ? [{ strokeDashoffset: 0, fillOpacity: 1 }, { strokeDashoffset: -1, fillOpacity: 0 }]
      : [{ strokeDashoffset: 1, fillOpacity: 0 }, { strokeDashoffset: 0, fillOpacity: 1 }],
      { duration: 560, delay, easing: EASE, fill: "both" });
  });
  return Promise.all(runs.map((r) => r.finished)).then(() => {
    if (out) return;
    runs.forEach((r) => r.cancel());
    paths.forEach((path) => { path.removeAttribute("pathLength"); path.style.vectorEffect = path.style.strokeDasharray = ""; });
  }, () => {});
}

export function stage(el) {
  let shown = null, drawn, leaving = [];
  return function show(key, mount) {
    if (key === drawn) return;
    drawn = key;
    leaving.forEach((f) => f()); // a drawing still on its way out goes at once
    leaving = [];
    const old = shown, oldEl = el.querySelector(".fig");
    const next = document.createElement("div");
    next.className = "fig";
    el.append(next);
    shown = mount(next);
    if (!oldEl) return;
    let gone = false;
    const done = () => { if (gone) return; gone = true; old && old.destroy(); oldEl.remove(); };
    if (still) { done(); return; }
    oldEl.setAttribute("aria-hidden", "true");
    leaving.push(done);
    trace(oldEl, true).then(done);
    trace(next, false);
  };
}


/** Fills a stage with the named drawing. */
export function scenes(el) { const show = stage(el); return (name, label = "") => near(el, (l) => show(name, (div) => l[name](div, { ...paint, label, play: true }))); }

for (const el of document.querySelectorAll("[data-draw]")) draw(el, el.dataset.draw, el.dataset.label, !el.hasAttribute("data-still"));

// Pickers with data-figures: each panel's data-figure is drawn beside its text, and redraws itself into the next one.
const box = document.querySelector("[data-pick][data-figures]");
if (box) {
  const fig = document.createElement("div"), show = scenes(fig); fig.className = "figure-line card-fig";
  const put = () => { const item = [...box.children].find((c) => c.dataset.figure && !c.hidden); if (!item) return; item.classList.add("has-fig"); item.append(fig); show(item.dataset.figure, item.dataset.figureLabel); };
  box.addEventListener("picked", put); put();
}

// The road at the top of the Run page: the pointer anywhere over it drives the car and lights the lamps as far as it has come.
const road = document.querySelector(".road");
if (road) {
  const car = road.querySelector(".car"), parts = [...road.querySelectorAll("[data-draw]:not(.car)")], band = road.closest(".hero");
  const drive = (p) => car.style.setProperty("--go", p.toFixed(3));
  setTimeout(() => drive(0.5), 500);
  band.addEventListener("pointermove", (e) => { const r = road.getBoundingClientRect(); drive(Math.min(1, Math.max(0, (e.clientX - r.x) / r.width))); for (const p of parts) if (!p.contains(e.target)) send(p, e.clientX, e.clientY); });
}
