/* Hairline drawings that turn into one another. stage(el) gives show(key, mount):
   the drawing on show retracts its lines while the next one, mounted by mount(div), traces its lines in over it.
   Used by the route (site.js) and the pickers on Rules and Platforms (below). */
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

// Pickers that carry data-figures="<page>": each panel's data-figure is drawn beside its text,
// and the drawing redraws itself into the next one when another tab is picked.
const box = document.querySelector("[data-pick][data-figures]");
if (box) {
  const fig = document.createElement("div");
  fig.className = "figure-line card-fig";
  const show = stage(fig);
  let lib = null;
  const draw = () => {
    const item = [...box.children].find((c) => c.dataset.figure && !c.hidden);
    if (!lib || !item) return;
    item.classList.add("has-fig");
    item.append(fig);
    show(item.dataset.figure, (div) => lib[item.dataset.figure](div, { theme: "dark", label: item.dataset.figureLabel, play: true }));
  };
  box.addEventListener("picked", draw);
  new IntersectionObserver(async ([e], io) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    try { lib = await import(`./vendor/drawings-${box.dataset.figures}.js?v=2`); draw(); }
    catch { fig.remove(); }
  }, { rootMargin: "200px" }).observe(box);
}
