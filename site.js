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
  let lib = null, shown = null, current = 0;
  function draw(i) {
    if (!lib) return;
    if (shown) shown.destroy();
    belt.replaceChildren();
    const [name, label] = FIGURES[i];
    shown = lib[name](belt, { theme: "dark", label });
  }

  function go(i) {
    current = i;
    stops.forEach((s, j) => { s.classList.toggle("done", j < i); s.firstElementChild.setAttribute("aria-pressed", j === i); });
    set("stop-n", i + 1);
    set("stop-t", stops[i].querySelector(".t").textContent);
    set("stop-b", stops[i].querySelector(".stop-body p").textContent);
    draw(i);
  }
  stops.forEach((s, i) => s.firstElementChild.addEventListener("click", () => go(i)));
  route.classList.add("live");
  go(0);

  new IntersectionObserver(async ([e], io) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    try { lib = await import("./vendor/hairline-route.js?v=1"); draw(current); }
    catch { belt.remove(); }
  }, { rootMargin: "300px" }).observe(belt);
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
