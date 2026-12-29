// What every page shares: panels behind tabs, copy buttons, and the page list on small screens.
const here = document.querySelector('.nav [aria-current="page"]');
if (here) { const list = here.parentElement; list.scrollLeft = here.offsetLeft - (list.clientWidth - here.offsetWidth) / 2; }

/** Turns the children of a [data-pick] box into panels, each behind its own tab. Without this script they all simply show. */
function panels(box) {
  const panes = [...box.children].filter((c) => c.dataset.name), bar = document.createElement("div");
  bar.className = "pick-tabs"; bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", box.dataset.pick);
  const tabs = panes.map((pane, k) => { const b = document.createElement("button"); Object.assign(b, { type: "button", id: `${pane.id}-tab`, textContent: pane.dataset.name }); b.setAttribute("role", "tab"); b.setAttribute("aria-controls", pane.id); pane.setAttribute("role", "tabpanel"); pane.setAttribute("aria-labelledby", b.id); b.onclick = () => { open(k); history.replaceState(null, "", `#${pane.id}`); }; bar.append(b); return b; });
  function open(k) { panes.forEach((p, i) => { p.hidden = i !== k; tabs[i].setAttribute("aria-selected", i === k); tabs[i].tabIndex = i === k ? 0 : -1; }); box.dispatchEvent(new CustomEvent("opened", { detail: panes[k] })); }
  bar.addEventListener("keydown", (e) => { const i = tabs.indexOf(document.activeElement), to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 }[e.key]; if (i < 0 || to === undefined) return; e.preventDefault(); const b = tabs[(to + tabs.length) % tabs.length]; b.focus(); b.click(); });
  const asked = () => Math.max(0, panes.findIndex((p) => `#${p.id}` === location.hash));
  addEventListener("hashchange", () => open(asked())); box.prepend(bar); box.classList.add("picked"); box.pick = open; open(asked());
}
document.querySelectorAll("[data-pick]").forEach(panels);

for (const box of document.querySelectorAll(".cmd")) {
  const b = document.createElement("button"); Object.assign(b, { type: "button", className: "btn", textContent: "Copy" });
  b.onclick = async () => { try { await navigator.clipboard.writeText(box.querySelector("code").textContent); b.textContent = "Copied"; } catch { b.textContent = "Select and copy"; } setTimeout(() => { b.textContent = "Copy"; }, 1800); };
  box.firstElementChild.append(b);
}
