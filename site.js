// The route: pick a stop, its sign updates. Without this script every stop shows its own text.
const route = document.getElementById("route");
if (route) {
  const stops = [...route.querySelectorAll(".stop")];
  const set = (id, text) => { document.getElementById(id).textContent = text; };
  const belt = document.getElementById("belt"); let show = null, current = 0;
  const FIGURES = [
    ["telescope", "A telescope that turns to look where the pointer is: the search reading every posting."],
    ["scale", "A balance that tips to one side: each job weighed against your resume."],
    ["pencils", "A cup of pencils: the one under the pointer rises, ready to rework a line."],
    ["envelope", "An envelope whose flap opens and a letter rises out: the cover letter."],
    ["door", "A door that swings open as the pointer nears: signed in once."],
    ["form", "A form whose fields fill in and tick off one after another."],
    ["archive", "Five boxes on a shelf: the one under the pointer slides out, a record of every application."],
  ];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const draw = (i) => show?.(...FIGURES[i]);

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
    try { show = (await import("./drawings.js?v=8")).scenes(belt); draw(current); } catch { belt.remove(); }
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
