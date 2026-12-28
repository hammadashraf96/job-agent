// What this site remembers in this browser: your resume, details and applications until you erase them; the last run until the tab closes.
// Signed in, the first five are also kept in your account (lib/account.js).
export const SYNCED = ["resume", "details", "log", "setup", "built"];
const read = (s, k, d) => { try { return JSON.parse(s.getItem(`job-agent:${k}`)) ?? d; } catch { return d; } };
const write = (s, k, v) => { try { v === null ? s.removeItem(`job-agent:${k}`) : s.setItem(`job-agent:${k}`, JSON.stringify(v)); return true; } catch { return false; } };
export const saved = { get: (k, d) => read(localStorage, k, d), set: (k, v) => {
  const ok = write(localStorage, k, v);
  if (ok && SYNCED.includes(k)) { const s = read(localStorage, "sync", null); if (s) { s.dirty[k] = new Date().toISOString(); write(localStorage, "sync", s); dispatchEvent(new Event("job-agent:saved")); } }
  return ok;
} };
export const visit = { get: (k, d) => read(sessionStorage, k, d), set: (k, v) => write(sessionStorage, k, v) };
export function eraseAll() { for (const s of [localStorage, sessionStorage]) Object.keys(s).filter((k) => k.startsWith("job-agent:")).forEach((k) => s.removeItem(k)); }
export function download(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
export async function copy(btn, text) { const was = btn.textContent; try { await navigator.clipboard.writeText(text); btn.textContent = "Copied"; } catch { btn.textContent = "Couldn't copy"; } setTimeout(() => { btn.textContent = was; }, 1500); }
/** One CSV cell. A leading = + - @ would run as a formula in a spreadsheet, so it gets a quote mark in front. */
export const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
export const STATES = ["Saved", "Applied", "Interview", "Offer", "Rejected"];
