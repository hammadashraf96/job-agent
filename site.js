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
    ["terminal", "A terminal whose lines lift off the screen one by one: the cover letter being written."],
    ["padlock", "A padlock that springs open as the pointer nears: signing in."],
    ["laptop", "A laptop whose lid follows the pointer: the application form being filled."],
    ["plot", "A bar chart whose bars lift under the pointer: every application tracked."],
  ];
  let lib = null, show = null, current = 0;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function draw(i) {
    if (!lib) return;
    const [name, label] = FIGURES[i];
    show(i, (div) => lib[name](div, { theme: "dark", label, play: true }));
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
    try {
      const [l, d] = await Promise.all([import("./vendor/hairline-route.js?v=2"), import("./drawings.js?v=2")]);
      lib = l; show = d.stage(belt); draw(current);
    }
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
