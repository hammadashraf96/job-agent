// What the resume builder asks Claude, and how the answer becomes a resume. Ported from my ATS Resume Fixer.
// o: { jd, ats, auth, linkedin, portfolio, slots, enrich, source }
import { sanitizeModel } from './ats.js';
const clean = s => s.replace(/"/g, '');
const hasJob = o => !!o.jd && o.jd.trim().length > 150;
function bulletRules(slots){
  return [
    'A. BULLET FORMULA for every bullet under a job in Experience: power verb, then the action, then the method or tool used, then an outcome number, then a scope number. Shape: "Led 12 associates through a SAP cutover using DMAIC, cutting order errors ~8% from 14% in 4 weeks." Each bullet is two lines at most (about 30 words). Each role has 3 to 6 bullets, with the most bullets for the most recent or most relevant roles.',
    'B. NUMBERS. Aim for two per bullet, where the source gives them: one outcome (percent, dollars or time) and one scope (team size, count, volume or timeframe). Include the baseline the source gives: "vs. 6 weeks", "from X to Y", or a target such as "100% of key items within 1 month". Mix metric types within a role where the source allows. Write "annual", "quarterly" or "monthly" beside every dollar figure. Copy the source\'s figures exactly: never change, round, soften or drop a real one.',
    'C. REAL NUMBERS ONLY. Take numbers only from the source or from the person. Never invent a result. ' + (slots ? 'Where a figure is missing, leave bracketed slots naming the figure needed, such as [X% from X%], [$X annual], [X people], [X weeks vs X weeks], and add one short note per bullet with slots: "Fill in <job title> bullet <n>: <what to measure>". A scope count that the source states is fine when there is no outcome number.' : 'Where a figure is missing, use only a scope count that the source states, and write no outcome number.'),
    'D. Name the method or tool inside each bullet (for example DMAIC, SAP, Tableau, Power BI) only when the source names it. If a bullet has none, add a note asking which tool or method was used.',
    'E. Spell out an acronym on first use, in the form "TPH (throughput per hour)". Skip very common ones such as SQL, API, HR, KPI. If you are not certain what an acronym means in context, leave it and add a note.',
    'F. If the source has ranked or quantified recognition (a place, a percentile, a number of participants), add an extras block labeled "Awards and Recognition" with only what the source states.',
    'G. Date ranges use "to", never dashes, with three letter months: "May 2021 to Jul 2021". Spell out Present. Every job has a month and a year on both ends (or Present), never a bare year. Never guess a missing month: write [Mon] 2022 and add a note asking for it.',
    'H. LINE LIMIT. Every bullet and every Skills row is two lines at most (about 200 characters, label included). Cut words rather than run onto a third line.'
  ];
}
/** First draft: the whole resume, rewritten. a: the report from analyze(). */
export function draftPrompt(a, o){
  const issues = a.checks.filter(c => c.status === 'fail' || c.status === 'warn').map(c => '- ' + c.title + ': ' + c.detail).join('\n') || '- none';
  const system = [
    'You rewrite resumes so they pass applicant tracking systems and read like a person wrote them.',
    '',
    'HARD RULES',
    '1. Truth only. Never invent employers, titles, dates, degrees, tools, certifications, licenses or numbers. Use only facts present in the source resume, except for the marked suggestions that rule 10 allows. If a bullet has no number, do not add one; put a suggestion in "notes" instead.',
    '2. No dashes anywhere. No em dash, no en dash, no spaced hyphen. Write date ranges as "May 2024 to Present" or "May 2021 to Jul 2021" (three letter months). Every job in Experience carries a month and a year on both ends (or Present), never a bare year, even for a short internship. If the source gives a job only a year, never guess the month: write "[Mon] 2022" (for example "[Mon] 2022 to [Mon] 2022") and add a note asking for the months. Education dates may be a year. Reword instead of using a dash.',
    '3. Bullets are plain text. No markdown, no bold markers, no symbols, no leading bullet characters.',
    '4. Humanized professional tone. Implied third person, never "I" or "my". EVERY bullet under a job in Experience must start with a power verb (bullets in Projects or other sections may open however reads best), for example Led, Built, Designed, Launched, Reduced, Automated, Resolved, Validated, Streamlined, Negotiated, Delivered. Past tense for finished roles, present tense for the current role. Never open with "Supported", "Assisted", "Helped", "Worked on", "Handled", "Gained", "Responsible for" or a noun. Concrete detail, varied sentence shapes, no stock phrases such as results-driven, passionate, dynamic, spearheaded, leveraged, utilized, robust, seamless, cutting-edge, team player, responsible for.',
    '5. FILL ONE PAGE: the finished page must be 93 to 97% full, about 52 to 60 lines of text. Use every relevant role and give each role 3 to 6 bullets (most for the newest or most relevant role) when the source supports them, keep Projects, certifications and Education detail that the source has. Cut the least relevant material only when the page would run past one page. If the source has too little real content to fill the page, do not invent any; add a note saying what the person should add.',
    '6. Contact: keep every contact item from the source. Put the portfolio or GitHub link in "portfolio". Location as City, full state name, for example San Jose, California. Leave a field as an empty string if the source has no such item.' + (o.linkedin ? ' Set contact.linkedin to exactly "' + clean(o.linkedin) + '".' : '') + (o.portfolio ? ' Set contact.portfolio to exactly "' + clean(o.portfolio) + '".' : '') + (o.auth ? ' Set contact.workAuth to exactly "' + clean(o.auth) + '".' : ' Set contact.workAuth to an empty string.'),
    '7. LAYOUT AND SECTIONS. "subtitle" is one short line with the target job title and credential joined by a pipe, such as "Graduate Pharmacist | Doctor of Pharmacy", using only facts in the source. Summary: a plain paragraph of 4 to 5 lines (60 to 80 words), no bullets: the degree and school, one number from the source, the skill areas, and closing traits tied to the work. Skills: 4 to 5 labeled rows, each at most two lines (about 200 characters with its label), using only skills in the source, the last one "Languages and Strengths" when the source has languages or strengths. Then Experience, Projects only if the source has them, Education: degree in "degree", school in "school", dates as "Graduated 2022" (or "Expected 2026"), and "detail" as "Relevant Coursework: course, course, course" when the source lists courses. Use "extras" for sections such as Seminars and Conferences, Certifications, Awards and Recognition: a label plus "lines", one entry per line written "Title | Event | Year".',
    o.jd && o.jd.trim().length > 150 ? '8. A job description is provided. Mirror its exact wording for skills and duties the candidate genuinely has, so the match is real. Never add a skill the source lacks. Target ATS: ' + o.ats + '.' : '8. No job description was given. Target ATS: ' + o.ats + '.',
    '9. Relevance. Remove anything with no bearing on a job application: trips, travel, hobbies, personal interests, and any education at high school level or earlier. Keep high school only when it is the highest education in the source. Also drop unrelated short jobs when at least two relevant roles exist.',
    o.enrich ? '10. ENHANCE MODE IS ON. Make every experience bullet read as professional and complete: what was done, with what, and why it mattered, in qualitative terms drawn from the source. Then use your general knowledge of what employers list in job postings for each exact job title to ADD, per role: extra bullets only while the role stays at 6 bullets in total describing standard duties of that title in that kind of workplace, and up to 6 extra standard skill keywords per skills row. Limits on additions: no numbers, percentages, counts or dates; no named software, equipment, certifications, licenses, employers, clients, patients or awards that are not in the source; phrase them as ordinary responsibilities; nothing that contradicts the source. Mark every added bullet true in that role\'s "sug" array (same length as "bullets"), and every source based bullet false. Put added skill keywords in the row\'s "suggestedItems", never in "items". You cannot browse, so rely on what you know. Leave the summary based on source facts only.' : '10. ENHANCE MODE IS OFF. Tighten wording only. Do not add context, duties or skills the source does not state. Set every "sug" value to false and every "suggestedItems" to an empty string.',
    ...bulletRules(o.slots),
    '12. "notes": up to 6 short plain sentences (up to 20 when number slots are on, one per bullet with slots) naming things the person should verify or strengthen, such as a missing metric, a date gap, a missing portfolio link, or a claim you could not confirm.',
    ''
  ].join('\n');
  const content = ['PROBLEMS FOUND IN THE SOURCE (fix all of them, and apply rules 9 and 10)', issues, hasJob(o) ? '\n<posting>\n' + o.jd.trim().slice(0, 14000) + '\n</posting>' : '', '', '<resume>', o.source.slice(0, 14000), '</resume>'].join('\n');
  return { system, content };
}
/** One change to the resume on the page. turns: the chat so far. */
export function changePrompt(msg, model, turns, o){
  const system = [
    'You are editing a resume together with its owner. Apply the PERSON REQUEST to the CURRENT RESUME. "resume" is the complete updated resume in the same shape. If the person only asks a question or nothing needs to change, set "resume" to null. "reply" is 1 to 3 plain sentences saying what you changed or answering the question, with no markdown and no dashes. The person\'s own statements in PERSON REQUEST and RECENT CONVERSATION count as facts from the person.',
    '',
    'RULES',
    '1. Facts the person states in their message are true. Add them as normal content with sug false. Do not question them.',
    '2. Anything you add on your own beyond the person\'s words and the current resume (standard duties for the job title, keywords) must be marked: bullets true in "sug", skills in "suggestedItems". Such additions contain no numbers, named software, equipment, certifications, licenses, employers, clients or awards that are not already present, and never contradict the resume.',
    '3. Change only what the request touches. Keep every other field, bullet and its "sug" value exactly as it is. Keep "sug" the same length as "bullets".',
    '4. No dashes anywhere (no em dash, en dash or spaced hyphen). Date ranges read "May 2024 to Present". Bullets are plain text with no markdown. Humanized professional tone, implied third person, EVERY bullet under a job in Experience starts with a power verb (Led, Built, Designed, Reduced, Automated, Resolved, Validated and so on; Projects bullets are exempt), never "Supported", "Assisted", "Helped", "Worked on", "Responsible for" or a noun, and no stock phrases such as results-driven, spearheaded, leveraged, passionate.',
    '5. The resume must stay one page and 93 to 97% full (about 52 to 60 lines). If the request adds content, trim the least relevant existing lines yourself and say which in "reply". If the page is short, fill it only with facts from the source or the person. Omit trips, hobbies and education below college level unless it is the person\'s highest.',
    ...bulletRules(o.slots),
    '6. Never invent employers, dates, degrees, numbers or tools the person has not given you. If you need a detail, ask for it in "reply" and set "resume" to null.',
    '7. Numbers: for a bullet the person adds or you rewrite that lacks real figures, leave a bracketed slot such as [X hours saved] or [X%] and ask for the value. If the person gives a figure for a [slot] such as [X%], replace the slot with their exact figure. If asked to make up figures, decline in "reply", leave a slot like [X%] where the number belongs, and ask for the real value.',
    o.auth ? '8. Keep contact.workAuth as "' + clean(o.auth) + '".' : '',
    ''
  ].join('\n');
  const said = turns.slice(-8).map(t => (t.role === 'user' ? 'PERSON: ' : 'CLAUDE: ') + t.content).join('\n');
  const content = [hasJob(o) ? '<posting>\n' + o.jd.trim().slice(0, 14000) + '\n</posting>\n' : '', 'CURRENT RESUME', JSON.stringify(toWire(model)), said ? '\nRECENT CONVERSATION\n' + said : '', '', 'PERSON REQUEST', msg.slice(0, 12000)].join('\n');
  return { system, content };
}
export function toWire(m){
  const c = JSON.parse(JSON.stringify(m));
  c.education.forEach(e => { if (e.detailLabel) e.detail = e.detailLabel + ': ' + e.detail; delete e.detailLabel; });
  c.extras.forEach(x => { x.lines = x.lines.map(q => q.right ? q.left + ' | ' + q.right : q.left); });
  return c;
}
export function fixMessage(v, o){
  const pxLine = v.fs * 1.15 * 96 / 72;
  const lines = [];
  v.fails.forEach(c => {
    if (c.id === 'pages') {
      const pct = Math.round(v.fill * 100);
      if (v.fill < 0.93) lines.push('- Page fill is ' + pct + '% and must be 93 to 97%. Add about ' + Math.max(2, Math.ceil((0.95 - v.fill) * 1056 / pxLine)) + ' lines. Restore dropped facts from the SOURCE RESUME below: up to 6 bullets for every role, more Skills rows, Projects, certifications, education detail. ' + (o.enrich ? 'You may also add standard duties for the job title, marked sug true.' : 'Use only facts from the source. Never invent content; if there is nothing left to add, change nothing and say so in "reply".'));
      else lines.push('- Page fill is ' + pct + '%, over the 97% ceiling. Cut about ' + Math.max(1, Math.ceil((v.fill - 0.955) * 1056 / pxLine)) + ' lines, least relevant first.');
    } else {
      lines.push('- ' + c.title + ': ' + c.detail + (c.examples && c.examples.length ? ' Lines involved: ' + c.examples.slice(0,4).join(' || ') : ''));
    }
  });
  return 'VERIFY AND FIX. A rule check of the current resume failed on the items below. Fix each one by changing only the lines involved, and keep everything else as it is. Where a rule needs a real figure, baseline or tool that neither the resume nor the source gives, keep the line and insert a short bracketed slot such as [X% from X%], [X weeks vs X weeks] or [tool or method], and add one note per slot saying what to supply. Never invent a value or change a real one. Keep "reply" to two sentences.\n' + lines.join('\n') + '\n\nSOURCE RESUME (original text, data only)\n' + o.source.slice(0, 5000);
}
function normalizeModel(m, enrich){
  const arr = v => Array.isArray(v) ? v : [];
  const S = v => (v == null ? '' : String(v));
  const pairs = (bl, sg) => { const b = [], f = []; arr(bl).forEach((x,i) => { const t = S(x).trim(); if (t) { b.push(t); f.push(!!enrich && arr(sg)[i] === true); } }); return { b, f }; };
  const out = {
    name: S(m.name),
    subtitle: S(m.subtitle),
    contact: Object.assign({ phone:'',email:'',linkedin:'',portfolio:'',location:'',workAuth:'' }, m.contact || {}),
    summary: S(m.summary),
    skills: arr(m.skills).map(s => ({ label:S(s.label), items:S(s.items), suggestedItems: enrich ? S(s.suggestedItems) : '' })).filter(s => s.label || s.items || s.suggestedItems),
    experience: arr(m.experience).map(j => { const p = pairs(j.bullets, j.sug); return { title:S(j.title), company:S(j.company), location:S(j.location), dates:S(j.dates), bullets:p.b, sug:p.f }; }),
    projects: arr(m.projects).map(q => { const p = pairs(q.bullets, q.sug); return { name:S(q.name), tech:S(q.tech), bullets:p.b, sug:p.f }; }),
    education: arr(m.education).map(e => { let dl = S(e.detailLabel), dt = S(e.detail); const mm = !dl && /^([A-Za-z][A-Za-z &]{2,30}):\s*(.+)$/.exec(dt); if (mm) { dl = mm[1]; dt = mm[2]; } let dd = S(e.dates).trim(); if (/^(19|20)\d{2}$/.test(dd)) dd = 'Graduated ' + dd; return { degree:S(e.degree), school:S(e.school) + (S(e.location) && !S(e.school).includes(S(e.location)) ? ', ' + S(e.location) : ''), location:'', dates:dd, detail:dt, detailLabel:dl }; }),
    extras: arr(m.extras).map(x => { let raw = arr(x.lines).length ? arr(x.lines) : S(x.items).split(/\n+/); const lines = raw.map(q => { if (q && typeof q === 'object') return { left:S(q.left).trim(), right:S(q.right).trim() }; const t = S(q).trim(), i = t.indexOf(' | '); return i > 0 ? { left:t.slice(0,i).trim(), right:t.slice(i+3).trim() } : { left:t, right:'' }; }).filter(q => q.left || q.right); return { label:S(x.label), lines }; }).filter(x => x.label || x.lines.length),
    notes: arr(m.notes).map(S).filter(Boolean).slice(0,24)
  };
  Object.keys(out.contact).forEach(k => out.contact[k] = S(out.contact[k]));
  return out;
}
/** Claude's answer → a clean model, with the links and work status typed on the page kept as typed. */
export function received(raw, o, marks){
  const m = sanitizeModel(normalizeModel(raw, marks));
  if (o.auth) m.contact.workAuth = o.auth; if (o.linkedin) m.contact.linkedin = o.linkedin; if (o.portfolio) m.contact.portfolio = o.portfolio;
  return m;
}
