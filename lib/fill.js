// The form filler: a bookmark that types your details into the company's own form, on their page, when you press it.
// It fills only empty text boxes it recognizes by label. It never submits, and leaves legal and personal questions to you.
export function filler(d) {
  const name = (e) => [e.labels?.[0]?.innerText, e.getAttribute("aria-label"), e.placeholder, (e.name || "").replace(/^_systemfield_/, "").replace(/[_\[\]]+/g, " "), (e.id || "").replace(/^_systemfield_/, "").replace(/[_-]+/g, " ")].map((s) => (s || "").replace(/[*✱]/g, "").replace(/\s+/g, " ").trim().toLowerCase()).filter(Boolean);
  const rules = [[/^(legal )?(first|given) name$/, d.first_name], [/^(legal )?(last|family) name$|^surname$/, d.last_name], [/^((your|full|legal|legal full) )?name$/, [d.first_name, d.last_name].filter(Boolean).join(" ")], [/^(your )?e-?mail( address)?$/, d.email], [/^(mobile |cell )?(phone|telephone)( number)?$|^mobile$/, d.phone], [/linked ?in/, d.linkedin], [/^github( (url|profile))?$|^urls github $/, d.github], [/^(personal )?(website|portfolio)( url)?$|^urls (portfolio|other) $/, d.portfolio], [/^(current |your )?(company|employer)( name)?$|^org$/, d.current_company], [/^(current |your )?(job )?title$/, d.current_title], [/^(current )?(location|city)$/, [d.city, d.state].filter(Boolean).join(", ")]];
  const filled = [];
  for (const e of document.querySelectorAll("input,textarea")) {
    if (!/^(text|email|tel|url|textarea)$/.test(e.type) || e.value || e.disabled || e.readOnly || e.getAttribute("role") === "combobox" || !e.getClientRects().length) continue;
    const names = name(e), rule = rules.find(([re, v]) => v && names.some((s) => s.length < 60 && re.test(s))); if (!rule) continue;
    Object.getOwnPropertyDescriptor(e.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value").set.call(e, rule[1]); // React only notices the native setter
    for (const t of ["input", "change", "blur"]) e.dispatchEvent(new Event(t, { bubbles: true })); filled.push(e);
  }
  // some forms clear a box they want picked from a list, so count what stayed
  setTimeout(() => { const n = filled.filter((e) => e.value).length;
  const b = document.createElement("div"); b.setAttribute("role", "status"); b.textContent = n ? `Job Agent filled ${n} ${n === 1 ? "box" : "boxes"}. Check them, attach your resume, and answer the rest yourself.` : "Job Agent found no empty boxes it knows on this page. Open the application form first.";
  b.style.cssText = "position:fixed;left:16px;bottom:16px;z-index:2147483647;max-width:320px;padding:14px 16px;border-radius:10px;background:#10231b;color:#fff;font:15px/1.4 system-ui"; document.body.append(b); setTimeout(() => b.remove(), 9000); }, 400);
}
const KEYS = ["first_name", "last_name", "email", "phone", "linkedin", "github", "portfolio", "current_company", "current_title", "city", "state"];
export const bookmark = (details) => `javascript:${encodeURIComponent(`(${filler})(${JSON.stringify(Object.fromEntries(KEYS.filter((k) => details[k]).map((k) => [k, details[k]])))});void 0`)}`;
