// The route: pick a stop, its sign updates. Without this script every stop shows its own text.
const route = document.getElementById("route");
if (route) {
  const stops = [...route.querySelectorAll(".stop")];
  const set = (id, text) => { document.getElementById(id).textContent = text; };
  // One line drawing per stop, from Hairline. They load when the route comes on screen.
  const belt = document.getElementById("belt");
  const FIGURES = [
    ["query", "A question mark on a plinth that turns toward the pointer: the search for jobs."],
    ["sieve", "Three sieves over a pan. Point at one to lift it: jobs are screened and the poor fits fall through."],
    ["format", "A file of crooked lines that snap square as the pointer runs down it: your resume, tailored."],
    ["keyboard", "A keyboard whose keys sink under the pointer: the cover letter being written."],
    ["padlock", "A padlock that springs open as the pointer nears: signing in."],
    ["laptop", "A laptop whose lid follows the pointer: the application form being filled."],
    ["plot", "A bar chart whose bars lift under the pointer: every application tracked."],
  ];
  let lib = null, shown = null, current = 0, drawn = -1, leaving = [];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const EASE = "cubic-bezier(0.65, 0, 0.35, 1)";

  // One drawing turns into the next: the old one's lines retract while the new one's lines trace in, in the same place.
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

  function draw(i) {
    if (!lib || i === drawn) return;
    const first = drawn < 0;
    drawn = i;
    leaving.forEach((f) => f()); // a drawing still on its way out goes at once
    leaving = [];
    const old = shown, oldEl = belt.querySelector(".fig");
    const next = document.createElement("div");
    next.className = "fig";
    belt.append(next);
    const [name, label] = FIGURES[i];
    shown = lib[name](next, { theme: "dark", label });
    if (!oldEl) return;
    let gone = false;
    const done = () => { if (gone) return; gone = true; old && old.destroy(); oldEl.remove(); };
    if (still || first) { done(); return; }
    oldEl.setAttribute("aria-hidden", "true");
    leaving.push(done);
    trace(oldEl, true).then(done);
    trace(next, false);
  }

  function go(i) {
    current = i;
    stops.forEach((s, j) => { s.classList.toggle("done", j < i); s.firstElementChild.setAttribute("aria-pressed", j === i); });
    set("stop-n", i + 1);
    set("stop-t", stops[i].querySelector(".t").textContent);
    set("stop-b", stops[i].querySelector(".stop-body p").textContent);
    draw(i);
  }

  // The route plays itself, one stop every few seconds, until someone picks a stop or presses Pause
  const tour = document.getElementById("tour");
  let timer = 0, playing = false;
  function play(on) {
    playing = on; clearInterval(timer);
    tour.textContent = on ? "Pause" : "Play the route";
    if (on) timer = setInterval(() => go((current + 1) % stops.length), 4500);
  }
  tour.addEventListener("click", () => play(!playing));
  // touching a drawing stops the tour; a mouse over it holds the tour until it leaves
  belt.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") play(false); });
  belt.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && playing) clearInterval(timer); });
  belt.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && playing) play(true); });
  stops.forEach((s, i) => s.firstElementChild.addEventListener("click", () => { play(false); go(i); }));
  route.classList.add("live");
  go(0);

  new IntersectionObserver(async ([e], io) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    try { lib = await import("./vendor/hairline-route.js?v=1"); draw(current); }
    catch { belt.remove(); }
    tour.hidden = false;
    play(!still);
  }, { rootMargin: "0px" }).observe(belt);
}

// Copy buttons on the set-up page
document.querySelectorAll(".cmd").forEach((box) => {
  const b = document.createElement("button");
  b.type = "button"; b.className = "btn copy"; b.textContent = "Copy";
  b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(box.querySelector("code").textContent); b.textContent = "Copied"; }
    catch { b.textContent = "Select and copy"; }
    setTimeout(() => { b.textContent = "Copy"; }, 2000);
  });
  box.firstElementChild.append(b);
});
