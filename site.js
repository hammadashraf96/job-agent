// The route: pick a stop, its sign updates. Without this script every stop shows its own text.
const route = document.getElementById("route");
if (route) {
  const stops = [...route.querySelectorAll(".stop")];
  const set = (id, text) => { document.getElementById(id).textContent = text; };
  // One line drawing per stop, from Hairline. They load when the route comes on screen.
  const belt = document.getElementById("belt");
  const FIGURES = [
    ["jobs", "A job board of twelve postings: the ones near the pointer lift off the board, as the search picks them up."],
    ["scale", "A balance with a job on one pan and your profile on the other: it tips toward the pointer, weighing one against the other."],
    ["resume", "A resume whose lines under the pointer run out to full width and light up: rewritten to fit the job."],
    ["envelope", "An envelope whose flap swings open as the pointer nears, and a letter rises out: the cover letter."],
    ["door", "A door that swings open as the pointer nears, with light on the floor: signed in, and left open for the next run."],
    ["form", "A form of six fields: every field above the pointer is filled in and ticked, and Submit lights when all are done."],
    ["steps", "Seven blocks standing as a stair, one for each state from NEW to APPLIED: every state up to the pointer rises and lights."],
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
      const [l, d] = await Promise.all([import("./vendor/drawings-route.js?v=1"), import("./drawings.js?v=2")]);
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
