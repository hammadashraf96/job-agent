// The deck at the top of the Run page. It starts with practice cards; once a search has run, it holds that search's best jobs.
import { PRACTICE } from "./deck/cards.js";
import { mostAsked, stays } from "./lib/sort.js";
import { $, h } from "./lib/dom.js";

const still = matchMedia("(prefers-reduced-motion: reduce)").matches, canvas = $("#deck");
let deck = null, now = PRACTICE, touched = false, tell = () => {};
const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]);
function said(left, skills) {
  const n = now.cards.length; if (!skills.length) { $("#outcome").textContent = `${n} ${now === PRACTICE ? "practice cards" : "jobs"} in the tray.`; return; }
  const names = left.slice(0, 3).map((c) => (now === PRACTICE ? c.title : `${c.title} at ${c.company}`)), more = left.length - names.length;
  $("#outcome").textContent = left.length ? `${left.length} of ${n} ask for ${list(skills)}: ${list(more > 0 ? [...names, `${more} more`] : names)}.` : `None of the ${n} ask for ${list(skills)}${skills.length > 1 ? " together" : ""}. Pull a needle out.`;
}
function press(k) { touched = true; const on = picks(); set(on.includes(k) ? on.filter((x) => x !== k) : [...on, k]); }
const picks = () => [...$("#picks").children].flatMap((b, k) => (b.getAttribute("aria-pressed") === "true" ? [k] : []));
/** Put needles through these holes. Without WebGL the words underneath still say what is left. */
function set(on) { [...$("#picks").children].forEach((b, k) => b.setAttribute("aria-pressed", on.includes(k))); said(now.cards.filter((c) => on.every((k) => c.has[k])), on.map((k) => now.holes[k])); deck?.sort(on); if (now !== PRACTICE) tell(on.map((k) => now.holes[k])); }
function lay(next) { now = next; deck?.deal(next); $("#picks").replaceChildren(...next.holes.map((name, k) => h("button", { type: "button", "aria-pressed": "false", onclick: () => press(k) }, name))); $("#needles").hidden = false; said(next.cards, []); }

/** Deal real jobs: the best 24, with the ten skills they ask for most as the holes. */
export function dealJobs(jobs) {
  const top = jobs.slice(0, 24), holes = mostAsked(jobs).map(([s]) => s); if (top.length < 2 || holes.length < 3) return; touched = true;
  lay({ holes, plate: `Your best ${top.length}`, cards: top.map((j) => ({ title: j.title, company: j.company, sub: [j.company, j.place].filter(Boolean).join(", "), has: holes.map((s) => stays(j, [s])) })) });
  $("#deck-title").replaceChildren("Your last search, as a deck. ", h("span", {}, "Push a needle through a skill to sort it. The list below follows."));
}
/** Keep the deck in step with the filter over the list. */
export const showPicks = (skills) => { if (now === PRACTICE) return; const on = skills.map((s) => now.holes.indexOf(s)).filter((k) => k >= 0); if (on.join() !== picks().join()) { const t = tell; tell = () => {}; set(on); tell = t; } };
export const onPicks = (f) => { tell = f; };

lay(PRACTICE);
(async () => {
  try {
    const { mount } = await import("./deck/deck.js"); const d = await mount(canvas, $("#deck-frame"), { still, onPress: press });
    deck = d; const on = picks(); d.deal(now); if (on.length) d.sort(on);
    canvas.addEventListener("decklost", () => { canvas.hidden = true; });
    if (!touched) setTimeout(() => { if (!touched && !document.hidden) set([0, 2]); }, still ? 0 : 900); // one lift to show what it does
  } catch { canvas.hidden = true; if (!touched) set([0, 2]); }
})();
