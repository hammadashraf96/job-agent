// How it works: one card goes through seven steps. Each step is a hole in the card's edge; the punch cuts it open and a line is written down.
import { $, h } from "./lib/dom.js";
const route = $("#route"), stops = [...route.querySelectorAll(".stop")], punch = $("#punch"), tour = $("#tour"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const LINES = ["Found on LinkedIn, applies on the company’s site", "Scored 8 of 10 against the resume", "Resume saved as Example_Test_Engineer_….docx", "Letter written, three paragraphs", "Signed in with Google", "Greenhouse form filled in", "Site confirmed it, logged as APPLIED"];
$("#record").append(...LINES.map((t, k) => h("li", {}, h("b", {}, k + 1), h("span", {}, t))));
let now = -1, timer = 0, playing = false;
function go(k) {
  const same = k === now; now = k; punch.style.setProperty("--x", `${stops[k].offsetLeft + stops[k].offsetWidth / 2 - punch.getBoundingClientRect().width / 2}px`);
  if (!same) { punch.classList.remove("bite"); void punch.offsetWidth; punch.classList.add("bite"); }
  stops.forEach((s, i) => { s.classList.toggle("cut", i <= k); s.firstElementChild.setAttribute("aria-pressed", i === k); });
  [...$("#record").children].forEach((li, i) => { li.classList.toggle("on", i <= k); li.classList.toggle("now", i === k); li.setAttribute("aria-hidden", i > k); });
  $("#stop-t").textContent = stops[k].querySelector(".t").textContent; $("#stop-b").textContent = stops[k].querySelector(".stop-body p").textContent;
}
function play(on) { playing = on; clearInterval(timer); tour.textContent = on ? "Pause" : now === stops.length - 1 ? "Play again" : "Play"; if (on) { if (now === stops.length - 1) go(0); timer = setInterval(() => { go(now + 1); if (now === stops.length - 1) play(false); }, 3600); } } // it runs through once and stops
stops.forEach((s, k) => s.firstElementChild.addEventListener("click", () => { play(false); go(k); if (k < stops.length - 1) tour.textContent = "Play"; }));
tour.addEventListener("click", () => play(!playing));
route.classList.add("live"); go(0); addEventListener("resize", () => go(now)); document.fonts?.ready.then(() => go(now));
new IntersectionObserver(([e], io) => { if (e.isIntersecting && !document.hidden) { io.disconnect(); if (now === 0) play(!still); } }, { threshold: .4 }).observe(route);
