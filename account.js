// Signing in and staying in step: loaded by the pages that keep something. The account panel is on the Applications page.
import { session, signInUrl, finishSignIn, sync, signOut, deleteAccount, SignedOut } from "./lib/account.js";
import { eraseAll } from "./lib/store.js";
const $ = (s) => document.querySelector(s), panel = $("#account"), note = (t) => { if (panel) $("#account-note").textContent = t; };
const NAMES = { resume: "resume", details: "set of details", built: "built resume" };
let touched = false; for (const t of ["pointerdown", "keydown", "input"]) addEventListener(t, () => { touched = true; }, { once: true });
function show(state) {
  if (panel) for (const d of panel.querySelectorAll("[data-when]")) d.hidden = d.dataset.when !== state;
  const s = session(); if (s) { for (const e of document.querySelectorAll("[data-signed]")) e.textContent = e.dataset.signed; if (panel) $("#who").textContent = s.email; }
}
// Something newer arrived. A page that can show it at once does (it cancels the event); others reload, or ask first if someone is already using them.
function renew() {
  if (!dispatchEvent(new Event("job-agent:pulled", { cancelable: true }))) return;
  if (!touched) return location.reload(); if ($(".newer")) return;
  const bar = document.createElement("div"), b = document.createElement("button"); bar.className = "newer"; bar.setAttribute("role", "status"); b.className = "btn btn--primary"; b.textContent = "Show it"; b.onclick = () => location.reload(); bar.append("Your account has something newer.", b); document.body.append(bar);
}
async function step(choice) {
  try {
    const r = await sync(choice);
    if (r.ask.length) { $("#ask-text") && ($("#ask-text").textContent = `Your account and this browser each have a different ${r.ask.map((k) => NAMES[k]).join(" and ")}. Which should Job Agent keep? The other one is replaced.`); show("ask"); note(""); if (!panel) location.href = "applications.html#account"; return false; }
    show("in"); note(`Saved to your account at ${new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}.`); if (r.changed.length) renew(); return true;
  } catch (e) {
    if (e instanceof SignedOut) { show("out"); note("You’ve been signed out. Sign in again to keep saving to your account."); return false; }
    show("in"); note(`${e.message} Your changes are safe in this browser and will be saved next time.`); return false;
  }
}
let timer = 0; addEventListener("job-agent:saved", () => { if (session()) { clearTimeout(timer); timer = setTimeout(step, 800); } });

if (panel) {
  const sure = (b, ask, fn) => b.addEventListener("click", async () => { if (!b.dataset.sure) { const was = b.textContent; b.dataset.sure = 1; b.textContent = ask; setTimeout(() => { delete b.dataset.sure; b.textContent = was; }, 4000); return; } b.disabled = true; await fn(); b.disabled = false; });
  $("#sign-in").addEventListener("click", async () => { location.href = await signInUrl(location.origin + location.pathname); });
  $("#keep-account").addEventListener("click", () => step("account")); $("#keep-browser").addEventListener("click", () => step("browser"));
  $("#sign-out").addEventListener("click", async (e) => {
    clearTimeout(timer); const b = e.currentTarget;
    if (!b.dataset.anyway && !(await step())) { if (session()) { b.dataset.anyway = 1; b.textContent = "Sign out anyway"; note("Your latest changes couldn’t be saved to your account, and signing out now would lose them."); } return; }
    await signOut(); eraseAll(); location.reload();
  });
  sure($("#delete-account"), "Yes, delete it for good", async () => { clearTimeout(timer); try { await deleteAccount(); show("out"); note("Your account is deleted. This browser still has its copy."); } catch (e) { note(`${e.message} Your account isn’t deleted.`); } });
}
const back = new URLSearchParams(location.search), code = back.get("code"), problem = back.get("error_description") || back.get("error");
if (code || problem) history.replaceState(null, "", location.pathname + "#account"); // the code works once, so it shouldn't stay in the address
if (panel && code) { note("Signing you in…"); try { await finishSignIn(code); } catch (e) { note(`${e.message} You’re not signed in.`); } $("#account").scrollIntoView(); }
else if (panel && problem) { note("Google didn’t finish signing you in. Try again."); $("#account").scrollIntoView(); }
if (session()) { show("in"); await step(); }
