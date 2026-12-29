// The set-up page remembers which steps you have ticked off, in this browser only.
import { saved } from "./lib/store.js";
const box = document.querySelector("[data-pick]"), ticks = [...document.querySelectorAll("[data-done]")], done = new Set(saved.get("setup-done", []));
const show = () => ticks.forEach((t) => { t.checked = done.has(t.dataset.done); const tab = document.getElementById(`step-${t.dataset.done}-tab`); if (tab) tab.textContent = `${t.closest("[data-name]").dataset.name}${t.checked ? " ✓" : ""}`; });
ticks.forEach((t, k) => t.addEventListener("change", () => { t.checked ? done.add(t.dataset.done) : done.delete(t.dataset.done); saved.set("setup-done", [...done]); show(); if (t.checked && k < ticks.length - 1) setTimeout(() => { box.pick(k + 1); document.getElementById(`step-${k + 2}-tab`).focus(); }, 350); }));
show();
