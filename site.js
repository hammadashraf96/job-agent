// The route: pick a stop, its sign updates. Without this script every stop shows its own text.
const route = document.getElementById("route");
if (route) {
  const stops = [...route.querySelectorAll(".stop")];
  const set = (id, text) => { document.getElementById(id).textContent = text; };
  function go(i) {
    stops.forEach((s, j) => { s.classList.toggle("done", j < i); s.firstElementChild.setAttribute("aria-pressed", j === i); });
    set("stop-n", i + 1);
    set("stop-t", stops[i].querySelector(".t").textContent);
    set("stop-b", stops[i].querySelector(".stop-body p").textContent);
  }
  stops.forEach((s, i) => s.firstElementChild.addEventListener("click", () => go(i)));
  route.classList.add("live");
  go(0);

  // The conveyor only loads when it is on screen
  const belt = document.getElementById("belt");
  new IntersectionObserver(async ([e], io) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    try { (await import("./vendor/hairline-slow.js")).slow(belt, { theme: "dark", label: "Crates riding a belt through a gate. Hover to slow it down." }); }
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
