// Small page helpers shared by the Run and Resume pages.
export const $ = (s) => document.querySelector(s);
/** h("li", { class: "x", onclick }, "text", node): text always goes in as text, never as HTML. */
export const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v === false || v == null) continue; if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "value") e.value = v; else e.setAttribute(k, v === true ? "" : v); } e.append(...kids.flat().filter((k) => k != null && k !== false)); return e; };
export const say = (el, text) => { $(el).textContent = text || ""; $(el).hidden = !text; };
