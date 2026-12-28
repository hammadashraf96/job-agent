// The resume builder's rules, from my ATS Resume Fixer: reads a resume as text, checks it line by line and scores it.
// A resume "model" is the same resume as data: { name, subtitle, contact, summary, skills, experience, projects, education, extras, notes }.
export const BUL_RE = /^\s*([•▪◦●·*✓✔➤➢★☆◆◇❖✦➔►▶■□→]|[-–—](?=\s))\s*/;
const NONSTD_BULLET = /[✓✔➤➢★☆◆◇❖✦➔►▶■□→]/;
const SEC_MAP = [
  ['summary', /^(professional |career |executive )?(summary|profile)$/],
  ['objective', /^(career |professional )?objective$/],
  ['skills', /^((technical|core|key|relevant) )?(skills|competencies)( and [a-z ]+)?$/],
  ['experience', /^((professional|work|relevant|employment) )?(experience|history)$|^employment( history)?$/],
  ['education', /^education( and [a-z ]+)?$/],
  ['projects', /^(key |selected |personal |technical )?projects$/],
  ['extras', /^(certifications?|licenses?( and certifications?)?|awards( and recognition)?|recognition|publications|languages|volunteer(ing)?( experience)?|leadership|activities|honors|seminars( and conferences)?|conferences|trainings?( and workshops)?|workshops)$/]
];
const CLICHES = ['results-driven','results driven','passionate','dynamic','team player','synergy','spearheaded','spearhead','leveraged','leverage','utilized','utilize','responsible for','hard-working','hardworking','go-getter','self-starter','proven track record','cutting-edge','cutting edge','seamless','seamlessly','robust','holistic','fast-paced','think outside the box','orchestrated','pivotal','testament','showcasing','underscoring','tapestry','delve','innovative','strategic thinker','motivated','extensive experience','wide range of'];
const MONTHS = '(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\\.?';
const STOP = new Set('the and for with you your are our will that this from have has not but all can who their they such other more about into including able also work working team teams role job position company years year experience ability strong skills knowledge required preferred responsibilities requirements qualifications must may etc new using use used within across between through while well what when where which these those its than then them been being were was would should could one two get make help part we is in of to a an as at by on or be it if do so no any each per via over under least plus based related level high good great excellent proven familiarity understanding demonstrated candidate looking seeking opportunity join benefits salary equal employer apply will'.split(' '));

const POWER_BASE = 'contribute perform apply condense update lead manage build design develop create launch deliver reduce increase improve streamline automate analyze implement optimize resolve coordinate direct drive establish execute generate negotiate organize oversee plan produce secure simplify standardize strengthen supervise train mentor validate verify debug diagnose test troubleshoot document maintain administer dispense prepare counsel review audit forecast calculate model compile summarize present partner architect engineer configure deploy integrate migrate monitor investigate identify evaluate assess advise educate screen reconcile track report research draft author publish redesign rebuild refine accelerate expand grow cut save boost enhance modernize consolidate align advance champion command conduct craft devise enforce formulate guide initiate institute introduce maximize measure motivate navigate operate pilot prioritize program propose recruit reengineer represent restructure revamp schedule select steer synthesize transform triage unify upgrade win own code write run map convert extract clean source close onboard certify inspect calibrate repair assemble install localize price budget'.split(' ');
const POWER_IRREG = 'led built ran wrote drove cut grew won taught made sold held found began oversaw chose spoke'.split(' ');
const POWER = (() => {
  const set = new Set(POWER_IRREG);
  POWER_BASE.forEach(b => {
    [b, b+'s', b+'es', b+'ed', b+'d', b+'ing'].forEach(x => set.add(x));
    if (/[^aeiou]y$/.test(b)) { set.add(b.slice(0,-1)+'ies'); set.add(b.slice(0,-1)+'ied'); }
    const l = b[b.length-1]; set.add(b+l+'ed'); set.add(b+l+'ing');
  });
  return set;
})();
function metricCount(t){
  const x = String(t).replace(/\b(19|20)\d{2}\b(?!\s?%)/g, ' ').replace(/\[[^\]\n]{1,28}\]/g, ' ');
  return (x.match(/(^|[\s($~≈])\$?\d[\d,]*(\.\d+)?(%|[kKmMbB]\b|x\b)?/g) || []).length;
}
function metricType(t){
  const x = String(t).replace(/\[[^\]\n]{1,28}\]/g, ' ');
  if (/\$/.test(x)) return 'dollars';
  if (/\d\s?%|\bpercent\b/i.test(x)) return 'percent';
  if (/\b\d[\d.,]*\s?(hours?|hrs?|days?|weeks?|months?|minutes?|mins?|seconds?|secs?)\b/i.test(x)) return 'time';
  return metricCount(x) > 0 ? 'volume' : null;
}
const OUTCOME_TYPES = ['percent','dollars','time'];
const BASELINE_RE = /\bfrom\s+[~$]?\d|\bvs\.?\s|\bversus\b|\bfrom\s+[~$]?\d[^.;]*?\s+to\s+[~$]?\d|\bdown from\b|\bup from\b|\bcompared (to|with)\b|\bbaseline\b|\bpreviously\b|\bwithin\s+\d/i;
const DOLLAR_TIME_RE = /annual|quarterly|monthly|yearly|per (year|quarter|month|annum)|each (year|quarter|month)|a (year|month)|\/(yr|year|mo|month)/i;
const ACRO_OK = new Set('USA US UK EU UN CEO CFO COO CTO VP HR IT PC AI ML PDF QA UI UX LLC INC LTD MBA GPA MS BS BA MA PHD RN CPA PMP SQL HTML CSS API URL PM KPI KPIS ROI B2B B2C SAAS CRM ERP ETL ATS GDPR HIPAA OSHA FDA ISO STEM NASA USD EUR SAP AWS GCP SEO CAD GPS AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' '));
const AWARD_RE = /\b(\d+(st|nd|rd|th) place|first place|second place|third place|top \d+%?|percentile|ranked|finalist|winner|runner[- ]up|out of \d+ (participants|teams|candidates|entrants)|among \d+)\b/i;
function hasToolName(t){
  const words = String(t).replace(/\[[^\]]*\]/g,' ').split(/\s+/).slice(1).map(w => w.replace(/^[("]+|[),.;:"]+$/g,''));
  return words.some(w => w.length >= 2 && /^[A-Z][A-Za-z0-9+#.\-]*$/.test(w) && !/^(The|In|On|At|To|For|And|Of|By|With|From|Into|Across)$/.test(w)) || words.some(w => /[A-Za-z]/.test(w) && /\d/.test(w));
}
function normHeading(s){ return s.toLowerCase().replace(/[:\s]+$/,'').replace(/&/g,'and').replace(/\s+/g,' ').trim(); }
function headingKind(line){
  const t = line.trim();
  if (t.length > 42 || /[@\d]/.test(t)) return null;
  const n = normHeading(t);
  for (const [k, re] of SEC_MAP) if (re.test(n)) return k;
  return null;
}
export function isWords(s){ return s.trim().split(/\s+/).filter(Boolean).length; }
function esc(s){ return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); }

function parseLines(text){
  const raw = text.split(/\r?\n/).map(s => s.replace(/\s+$/,'')).filter(s => s.trim());
  const items = []; let cur = null;
  const dateLine = new RegExp('\\b(19|20)\\d{2}\\b.*(present|current|(19|20)\\d{2})|' + MONTHS + '\\s+(19|20)\\d{2}', 'i');
  for (const ln of raw) {
    const t = ln.trim();
    if (BUL_RE.test(t)) {
      cur = { type:'bullet', text:t.replace(BUL_RE,'').trim(), raw:t, lastLen:t.length };
      items.push(cur); continue;
    }
    if (cur && cur.type === 'bullet' && !headingKind(t) && !dateLine.test(t)) {
      const looksWrap = /^[a-z0-9(,;%$]/.test(t) || (cur.lastLen >= 88 && !/[.!?]$/.test(cur.text) && !(t.length < 48 && /,/.test(t)));
      if (looksWrap && isWords(cur.text) < 70) { cur.text += ' ' + t; cur.raw += ' ' + t; cur.lastLen = t.length; continue; }
    }
    cur = null;
    items.push({ type:'line', text:t, raw:t });
  }
  return items;
}

export function sanitizeDashes(str){
  if (typeof str !== 'string') return str;
  let s = str.replace(/((?:19|20)\d{2}|\bPresent\b|\bCurrent\b)\s*[—–-]\s*((?:19|20)\d{2}|Present|Current|[A-Z][a-z]{2,8}\.?\s+(?:19|20)\d{2})/gi, '$1 to $2');
  s = s.replace(/(\d{1,2}\/\d{4})\s*[—–-]\s*(\d{1,2}\/\d{4}|Present|Current)/gi, '$1 to $2');
  s = s.replace(/(\d%?)\s*(?:[—–]|\s-\s)\s*(?=[-$~]?\d)/g, '$1 to ').replace(/([A-Za-z])–(?=[A-Za-z])/g, '$1-');
  s = s.replace(/\s*[—–]\s*|\s+-\s+|\s*--\s*/g, ', ');
  return s.replace(/,\s*,/g, ',').replace(/\s{2,}/g, ' ').trim();
}

function findDashes(lines){
  const re = /[—–]|(?<=\s)-(?=\s)|--|\b(?:19|20)\d{2}\s*-\s*(?:(?:19|20)\d{2}|Present|Current)\b|\b\d{1,2}\/\d{4}\s*-\s*/i;
  return lines.filter(l => re.test(l.raw));
}

function keywordsFrom(jd){
  const toks = (jd.toLowerCase().match(/[a-z][a-z0-9+#./-]*/g) || []).map(t => t.replace(/[.\/-]+$/,'')).filter(t => t.length >= 3 && !STOP.has(t));
  const count = new Map(), first = new Map();
  toks.forEach((t,i) => { count.set(t,(count.get(t)||0)+1); if(!first.has(t)) first.set(t,i); });
  const arr = [...count.keys()].sort((a,b) => count.get(b)-count.get(a) || first.get(a)-first.get(b));
  const multi = arr.filter(t => count.get(t) >= 2).slice(0,16);
  if (multi.length < 12) arr.filter(t => count.get(t) === 1 && t.length >= 5 && !multi.includes(t)).slice(0, 16 - multi.length).forEach(t => multi.push(t));
  return multi.slice(0,16);
}

function estimateFill(items){
  let lines = 0;
  for (const it of items) {
    if (it.type === 'bullet') lines += Math.max(1, Math.ceil((it.text.length + 3) / 104));
    else lines += Math.max(1, Math.ceil(it.text.length / 112));
  }
  const heads = items.filter(i => i.type === 'line' && headingKind(i.text)).length;
  lines += heads * 0.9 + 1.5;
  return (lines * 12.2 + 44) / 792;
}

/* opts.find: a skill matcher, text → names; without one the posting's repeated words are used. */
/* meta: {kind:'pdf'|'docx'|'text'|'builder', pages, fill, boldList, tables, images} */
export function analyze(text, meta, opts){
  meta = meta || { kind:'text' }; opts = opts || {};
  const items = parseLines(text);
  const lines = items;
  const OTHER_HEAD = /\b(projects?|accomplishments?|achievements?|volunteer(ing)?|leadership|activities|publications|awards?|certifications?|interests|honors|research|coursework)\b/i;
  let curSec = null, roleIdx = -1, prevBullet = false;
  items.forEach(it => {
    if (it.type === 'line') {
      const k = headingKind(it.text);
      if (k) { curSec = k; roleIdx = -1; }
      else if (OTHER_HEAD.test(it.text) && it.text.length <= 46 && it.text.split(/\s+/).length <= 6 && !/[,@\d|]/.test(it.text) && (it.text === it.text.toUpperCase() || /^[A-Z][a-z]+(\s+(and|&|[A-Z][a-z]+))*$/.test(it.text))) { curSec = 'other'; roleIdx = -1; }
      else if (curSec === 'experience' && (prevBullet || roleIdx === -1)) roleIdx++;
      it.sec = curSec; prevBullet = false;
    } else { it.sec = curSec; it.role = roleIdx < 0 ? 0 : roleIdx; prevBullet = true; }
  });
  const bullets = items.filter(i => i.type === 'bullet');
  const checks = []; const H = {};
  const add = (id, title, weight, status, detail, examples, extra) => checks.push(Object.assign({ id, title, weight, status, detail, examples: examples || [] }, extra || {}));

  /* page length and fill */
  let fill = null, fillSource = '';
  if (meta.kind === 'builder') { fill = meta.fill; fillSource = 'measured'; }
  else if (meta.kind === 'pdf' && meta.pages === 1 && meta.fill != null) { fill = meta.fill; fillSource = 'measured'; }
  else { fill = estimateFill(items); fillSource = 'estimated'; }
  const pages = meta.kind === 'pdf' ? meta.pages : (fill > 1.0 ? 2 : 1);
  const pct = Math.round(fill * 100);
  if (meta.kind === 'pdf' && meta.pages > 1) add('pages','One page',16,'fail','Your PDF runs ' + meta.pages + ' pages. This rule set asks for one. Cut the oldest or least relevant content.');
  else if (fill > 0.99) add('pages','One page, 93 to 97% full',16,'fail','The page is ' + fillSource + ' at ' + pct + '% full. It will spill onto a second page. Trim a few lines or tighten the wording.');
  else if (fill > 0.97) add('pages','One page, 93 to 97% full',16,'warn','The page is ' + fillSource + ' at ' + pct + '% full, just over the 97% ceiling. One short bullet less will fix it.');
  else if (fill < 0.93) add('pages','One page, 93 to 97% full',16,'warn','The page is ' + fillSource + ' at ' + pct + '% full. A page under 93% reads thin. Add real detail such as results, tools or scope.');
  else add('pages','One page, 93 to 97% full',16,'pass','The page is ' + fillSource + ' at ' + pct + '% full.');

  /* dashes */
  const dashLines = findDashes(lines); H.dashes = dashLines.map(l => l.raw);
  if (dashLines.length === 0) add('dashes','No dashes',12,'pass','No em dashes, en dashes or spaced hyphens found.');
  else add('dashes','No dashes',12, dashLines.length > 3 ? 'fail' : 'warn', dashLines.length + ' line' + (dashLines.length > 1 ? 's use' : ' uses') + ' a dash. Write date ranges as "May 2024 to Present" and split dashed clauses into two sentences or use a comma.', dashLines.slice(0,4).map(l => l.raw.slice(0,110)));

  /* bold bullets */
  if (meta.kind === 'builder') add('bold','No bold bullets',8,'pass','Bullets are plain text.');
  else if (meta.kind === 'docx') {
    const n = (meta.boldList || []).length;
    if (n === 0) add('bold','No bold bullets',8,'pass','No bold bullet lines or bold lead ins found.');
    else add('bold','No bold bullets',8, n > 2 ? 'fail' : 'warn', n + ' bullet' + (n>1?'s start':' starts') + ' with bold text. Some parsers drop styled runs and bold lead ins look templated. Keep bullets as plain sentences.', meta.boldList.slice(0,4));
  } else add('bold','No bold bullets',8,'skip','Bold cannot be read from ' + (meta.kind === 'pdf' ? 'a PDF' : 'pasted text') + '. Upload a DOCX to test this rule. The rebuild never bolds bullets.');

  /* sections */
  const kinds = new Set(); const odd = [];
  items.forEach((it, idx) => {
    if (it.type !== 'line') return;
    const k = headingKind(it.text);
    if (k) kinds.add(k);
    else if (idx > 2 && it.text === it.text.toUpperCase() && /[A-Z]{3}/.test(it.text) && it.text.length <= 46 && !/[@\d|]/.test(it.text)) odd.push(it.text);
  });
  const missing = [];
  if (!kinds.has('experience')) missing.push('Experience');
  if (!kinds.has('education')) missing.push('Education');
  H.sections = missing.length ? ['@sh'] : odd.slice();
  if (missing.includes('Experience')) add('sections','Standard section headings',10,'fail','No "Experience" heading found. Most ATS parsers look for Experience, Education and Skills by name.', odd.slice(0,3));
  else if (missing.length || odd.length) add('sections','Standard section headings',10,'warn',(missing.length ? 'Missing: ' + missing.join(', ') + '. ' : '') + (odd.length ? 'Nonstandard headings can break section mapping. Rename them to Summary, Skills, Experience, Projects or Education.' : ''), odd.slice(0,4));
  else add('sections','Standard section headings',10,'pass','Found ' + [...kinds].filter(k=>k!=='extras').join(', ') + '.');

  /* header and contact */
  let firstHead = items.findIndex(i => i.type === 'line' && headingKind(i.text));
  if (firstHead < 0 || firstHead > 6) firstHead = Math.min(items.length, 5);
  const headerItems = items.slice(0, firstHead);
  const headerText = headerItems.map(i => i.raw).join('\n');
  const has = {
    email: /[\w.+-]+@[\w-]+\.[\w.]+/.test(headerText),
    phone: /(\+?\d[\d\s().-]{8,}\d)/.test(headerText),
    linkedin: /linkedin/i.test(headerText),
    portfolio: /github|gitlab|portfolio|behance|dribbble|\b[\w-]+\.(io|dev|me|design|tech|page)\b/i.test(headerText) || /\b(?:https?:\/\/)?(?:www\.)?(?!linkedin)[a-z0-9-]+\.(com|net|org|co)\/[\w./-]+/i.test(headerText),
    location: /[A-Z][A-Za-z.]+(?: [A-Z][A-Za-z.]+)*,\s?[A-Z]{2}\b|remote|relocat/i.test(headerText)
  };
  const nContact = Object.values(has).filter(Boolean).length + (opts.auth ? 1 : 0);
  if (!has.email || !has.phone) add('header','Contact details in the header',8,'fail','Missing ' + [!has.email && 'email', !has.phone && 'phone'].filter(Boolean).join(' and ') + ' in the header. Put contact details in the body of the page, never in a Word header or footer, since many parsers skip those.');
  else add('header','Contact details in the header',8,'pass','Email and phone found in the first lines.');

  const missingLinks = [!has.linkedin && 'LinkedIn', !has.portfolio && 'a GitHub or portfolio link'].filter(Boolean);
  if (missingLinks.length) add('links','LinkedIn and portfolio link',6,'warn','Add ' + missingLinks.join(' and ') + ' to the header. Recruiters click through, and a portfolio link shows work the page has no room for.');
  else add('links','LinkedIn and portfolio link',6,'pass','LinkedIn and a portfolio or GitHub link are in the header.');

  const contactLineCount = headerItems.filter(i => /@|linkedin|github|\+?\d[\d\s().-]{8,}\d|,\s?[A-Z]{2}\b/i.test(i.raw)).length;
  if (nContact >= 5 && contactLineCount < 2) add('split','Header split in two lines',4,'warn','You have ' + nContact + ' contact items. Put phone, email and LinkedIn on line one, then links, location and work authorization on line two, both centered.');
  else if (nContact >= 5) add('split','Header split in two lines',4,'pass','Contact items sit on more than one line.');
  else add('split','Header split in two lines',4,'pass','Under five contact items, so one line is fine.');

  /* bullet glyphs */
  if (NONSTD_BULLET.test(text)) {
    H.glyphs = lines.filter(l => NONSTD_BULLET.test(l.raw)).map(l => l.raw);
    const ex = lines.filter(l => NONSTD_BULLET.test(l.raw)).slice(0,3).map(l => l.raw.slice(0,90));
    add('glyphs','Plain round bullets',5,'fail','Arrows, check marks, stars and squares often turn into question marks in an ATS. Use a standard round bullet.', ex);
  } else add('glyphs','Plain round bullets',5,'pass','No unusual bullet symbols.');

  /* tone */
  const low = ' ' + text.toLowerCase() + ' ';
  const hits = [...new Set(CLICHES.filter(c => low.includes(c)))]; H.tone = hits.map(h => '~' + h);
  if (hits.length === 0) add('tone','Plain, human tone',8,'pass','No stock resume phrases found.');
  else add('tone','Plain, human tone',8, hits.length > 3 ? 'fail' : 'warn', 'These phrases read as filler or machine written: ' + hits.slice(0,8).join(', ') + '. Say what you did in concrete terms.');

  const pron = bullets.concat(items.filter(i => i.type==='line' && isWords(i.text) > 12)).filter(i => /(^|[\s(])(I|I'm|I've|my|My|me|myself)(?=[\s,.;:!?)]|$)/.test(i.text));
  H.pronouns = pron.map(i => i.text);
  if (pron.length === 0) add('pronouns','No first person',5,'pass','Bullets and summary avoid "I" and "my".');
  else add('pronouns','No first person',5,'warn', pron.length + ' line' + (pron.length>1?'s use':' uses') + ' "I" or "my". Drop the pronoun and start with the action.', pron.slice(0,3).map(i => i.text.slice(0,100)));

  /* bullets */
  if (bullets.length === 0) {
    add('openers','Power verb openers',8,'warn','No bullets were detected. Experience reads best as short bullet points that start with an action.');
    add('metrics','Outcome and scope numbers',10,'skip','No bullets to measure.');
  } else {
    const firstWord = b => (b.text.match(/^[A-Za-z]+/) || [''])[0].toLowerCase();
    const expB = bullets.filter(b => b.sec === 'experience');
    const verbB = expB.length ? expB : bullets;
    const nonPower = verbB.filter(b => !POWER.has(firstWord(b))); H.openers = nonPower.map(b => b.text);
    if (nonPower.length === 0) add('openers','Power verb openers',8,'pass','Every bullet under your job entries starts with a power verb.');
    else add('openers','Power verb openers',8, nonPower.length > 2 ? 'fail' : 'warn', nonPower.length + ' of ' + verbB.length + ' job bullets do not start with a power verb (' + [...new Set(nonPower.map(b => firstWord(b) || '?'))].slice(0,6).join(', ') + '). Open with what you built, led, reduced or fixed, not with "Supported", "Helped" or "Responsible for". This applies to bullets under your jobs only, not to projects or other sections.', nonPower.slice(0,3).map(b => b.text.slice(0,100)));

    const oneLine = b => b.text.slice(0,100);
    /* two numbers */
    const noTwo = verbB.filter(b => !(metricCount(b.text) >= 2 && OUTCOME_TYPES.includes(metricType(b.text)))); H.metrics = noTwo.map(b => b.text);
    if (noTwo.length === 0) add('metrics','Outcome and scope numbers',10,'pass','Every job bullet carries an outcome number (percent, dollars or time) and a scope number (team size, count, volume or timeframe).');
    else add('metrics','Outcome and scope numbers',10, noTwo.length > Math.max(2, verbB.length * 0.4) ? 'fail' : 'warn', noTwo.length + ' of ' + verbB.length + ' job bullets lack two real numbers: one outcome (percent, dollars or time) and one scope (team size, count, volume or timeframe). Use your real figures. Where you have none, a scope count is fine, but never invent a result. With "Mark where numbers would help" ticked, Claude leaves a slot for each one.', noTwo.slice(0,3).map(oneLine), { slotty: noTwo.some(b => /\[[^\]\n]{1,28}\]/.test(b.text)) });

    /* baseline */
    const outcomeB = verbB.filter(b => OUTCOME_TYPES.includes(metricType(b.text)));
    const noBase = outcomeB.filter(b => !BASELINE_RE.test(b.text)); H.baseline = noBase.map(b => b.text);
    if (!outcomeB.length) add('baseline','Baseline for every outcome',6,'skip','No outcome numbers yet, so there is nothing to compare.');
    else if (!noBase.length) add('baseline','Baseline for every outcome',6,'pass','Every outcome number comes with a baseline or target.');
    else add('baseline','Baseline for every outcome',6, noBase.length > 2 ? 'fail' : 'warn', noBase.length + ' outcome' + (noBase.length>1?'s have':' has') + ' no baseline. Add "vs. 6 weeks", "from X to Y", or a target such as "100% of key items within 1 month". A comparison is what makes a number believable.', noBase.slice(0,3).map(oneLine));

    /* mix of metric types per role */
    const roles = new Map();
    verbB.forEach(b => { const k = b.role == null ? 0 : b.role; if (!roles.has(k)) roles.set(k, []); roles.get(k).push(b); });
    const dups = []; let multi = false;
    roles.forEach(arr => { if (arr.length >= 2) multi = true; const seen = new Set(); arr.forEach(b => { const t = metricType(b.text); if (!t) return; if (seen.has(t)) { dups.push(t + ': ' + b.text.slice(0,80)); (H.mix = H.mix || []).push(b.text); } else seen.add(t); }); });
    if (!multi) add('mix','Mix of metric types',5,'skip','Needs at least two bullets in a role.');
    else if (!dups.length) add('mix','Mix of metric types',5,'pass','Each role mixes percent, dollar, time and volume figures.');
    else add('mix','Mix of metric types',5,'warn', dups.length + ' bullet' + (dups.length>1?'s repeat':' repeats') + ' a kind of number already used in the same role. Mix a percent gain, dollars saved, and speed or volume.', dups.slice(0,3));

    /* dollars labeled */
    const dollarB = bullets.filter(b => /\$/.test(b.text));
    const dollarBad = dollarB.filter(b => !DOLLAR_TIME_RE.test(b.text)); H.dollars = dollarBad.map(b => b.text);
    if (!dollarB.length) add('dollars','Time frame on dollar figures',5,'skip','No dollar figures found.');
    else if (!dollarBad.length) add('dollars','Time frame on dollar figures',5,'pass','Every dollar figure says annual, quarterly or monthly.');
    else add('dollars','Time frame on dollar figures',5,'fail', dollarBad.length + ' dollar figure' + (dollarBad.length>1?'s lack':' lacks') + ' a time frame. Write "annual", "quarterly" or "monthly" next to each one.', dollarBad.slice(0,3).map(oneLine));

    /* rounded percentages; a true figure is never too big, only over-precise */
    const prec = bullets.filter(b => (b.text.match(/\d+\.\d+(?=\s?%)/g) || []).some(m => parseFloat(m) < 90)); H.rounded = prec.map(b => b.text);
    if (!bullets.some(b => /\d\s?%/.test(b.text))) add('rounded','Rounded percentages',5,'skip','No percentages found.');
    else if (!prec.length) add('rounded','Rounded percentages',5,'pass','Percentages are whole numbers.');
    else add('rounded','Rounded percentages',5,'warn', prec.length + ' bullet' + (prec.length>1?'s give':' gives') + ' a percentage with decimals. A whole number is easier to read and to explain in an interview.', prec.slice(0,3).map(oneLine));

    /* method or tool named */
    const noTool = verbB.filter(b => !hasToolName(b.text)); H.tool = noTool.map(b => b.text);
    if (!noTool.length) add('tool','Method or tool named',5,'pass','Every job bullet names a tool or method.');
    else add('tool','Method or tool named',5,'warn', noTool.length + ' of ' + verbB.length + ' job bullets name no tool or method. Say how it was done, for example DMAIC, SAP, Tableau or Power BI, if you used it.', noTool.slice(0,3).map(oneLine));

    /* two lines at most */
    const longB = bullets.filter(b => b.text.length > 200 || isWords(b.text) > 33); H.blen = longB.map(b => b.text);
    if (!longB.length) add('blen','Two lines per bullet',5,'pass','Every bullet fits on two lines.');
    else add('blen','Two lines per bullet',5,'warn', longB.length + ' bullet' + (longB.length>1?'s run':' runs') + ' past two lines (about 30 words). Cut the extra clause.', longB.slice(0,2).map(b => b.text.slice(0,110) + '...'));

    /* skills rows: two lines at most */
  {
    const skillL = lines.filter(l => l.type === 'line' && l.sec === 'skills' && !headingKind(l.text));
    const longS = skillL.filter(l => l.raw.length > 200); H.skilllen = longS.map(l => l.raw);
    if (!skillL.length) add('skilllen','Skills rows: two lines at most',4,'skip','No skills rows found.');
    else if (!longS.length) add('skilllen','Skills rows: two lines at most',4,'pass','Every skills row fits on two lines.');
    else add('skilllen','Skills rows: two lines at most',4,'warn', longS.length + ' skills row' + (longS.length>1?'s run':' runs') + ' past two lines (about 200 characters). Keep the strongest items and cut the rest.', longS.slice(0,3).map(l => l.raw.slice(0,110) + '...'));
  }

  /* 3 to 6 bullets per role */
    if (!expB.length) add('perrole','3 to 6 bullets per role',5,'skip','No job bullets found.');
    else {
      const rc = new Map(); expB.forEach(b => rc.set(b.role, (rc.get(b.role) || 0) + 1));
      const badRoles = [...rc.entries()].filter(([, n]) => n < 3 || n > 6); H.perrole = badRoles.map(([r]) => '@role:' + r);
      if (!badRoles.length) add('perrole','3 to 6 bullets per role',5,'pass','Every role has 3 to 6 bullets.');
      else add('perrole','3 to 6 bullets per role',5,'warn', badRoles.length + ' role' + (badRoles.length>1?'s do':' does') + ' not have 3 to 6 bullets (' + badRoles.map(([r, n]) => 'role ' + (r + 1) + ': ' + n).join(', ') + '). Give each role 3 to 6 bullets, with the most for your newest or most relevant roles.');
    }
  }

  /* unfilled slots */
  const slotLines = lines.filter(l => /\[[^\]\n]{1,28}\]/.test(l.raw)); H.slots = slotLines.map(l => l.raw);
  if (slotLines.length) add('slots','No unfilled brackets',6,'fail', slotLines.length + ' line' + (slotLines.length>1?'s still hold':' still holds') + ' a bracketed slot such as [X%]. Replace each with your real figure or delete the number before you send this.', slotLines.slice(0,4).map(l => l.raw.slice(0,110)));
  else add('slots','No unfilled brackets',6,'pass','No bracketed placeholders left in the text.');

  /* acronyms */
  const acroSeen = new Map();
  lines.forEach((l, idx) => {
    if (idx < firstHead || l.raw === l.raw.toUpperCase()) return;
    (l.raw.match(/\b[A-Z]{2,6}\b/g) || []).forEach(a => { if (!ACRO_OK.has(a) && !acroSeen.has(a)) acroSeen.set(a, l.raw); });
  });
  const undef = [...acroSeen.keys()].filter(a => !(new RegExp('\\(\\s*' + a + '\\s*\\)').test(text) || new RegExp('\\b' + a + '\\s*\\(\\s*[A-Za-z]').test(text)));
  H.acronyms = undef.map(a => acroSeen.get(a));
  if (!undef.length) add('acronyms','Acronyms spelled out',5,'pass','Every acronym is explained on first use or is a common one.');
  else add('acronyms','Acronyms spelled out',5, undef.length > 3 ? 'fail' : 'warn', undef.length + ' acronym' + (undef.length>1?'s are':' is') + ' not spelled out: ' + undef.slice(0,6).join(', ') + '. Write it as "TPH (throughput per hour)" on first use. It helps readers and ATS keyword matching.', undef.slice(0,3).map(a => acroSeen.get(a).slice(0,100)));

  /* awards block */
  const awardHead = items.some(i => i.type === 'line' && /^(awards?( and recognition)?|recognition|honors?( and awards)?)$/i.test(normHeading(i.text)));
  if (AWARD_RE.test(text) && !awardHead) add('awards','Awards and Recognition block',4,'warn','Ranked or quantified recognition appears in the text (a place, percentile or number of participants). Give it its own "Awards and Recognition" section.');
  else add('awards','Awards and Recognition block',4,'pass', awardHead ? 'An Awards and Recognition section is present.' : 'No ranked or quantified awards to list.');

  /* dates */
  const fMonth = new RegExp('\\b' + MONTHS + '\\s+(19|20)\\d{2}', 'i').test(text);
  const fNum = /\b\d{1,2}\/\d{4}\b/.test(text);
  if (fMonth && fNum) add('dates','Consistent date format',4,'warn','Dates mix "Month YYYY" and "MM/YYYY". Pick one. "May 2024 to Present" parses best.');
  else add('dates','Consistent date format',4,'pass','Date format is consistent.');

  /* every job date carries a month */
  {
    const MY = /\b(Jan(uary)?|Feb(ruary)?|Mar(ch)?|Apr(il)?|May|Jun(e)?|Jul(y)?|Aug(ust)?|Sep(t(ember)?)?|Oct(ober)?|Nov(ember)?|Dec(ember)?)\.?,?\s+(19|20)\d{2}\b|\b\d{1,2}\/(19|20)\d{2}\b|\[[^\]\n]{1,28}\]\s*(19|20)\d{2}\b/gi;
    const jobDates = lines.filter(l => l.type === 'line' && l.sec === 'experience' && !headingKind(l.text) && l.raw.length < 170 && /\b(19|20)\d{2}\b/.test(l.raw));
    const noMonth = jobDates.filter(l => (l.raw.match(/\b(19|20)\d{2}\b/g) || []).length > (l.raw.match(MY) || []).length); H.jobmonths = noMonth.map(l => l.raw);
    if (!jobDates.length) add('jobmonths','Month on every job date',5,'skip','No dated jobs found.');
    else if (!noMonth.length) add('jobmonths','Month on every job date',5,'pass','Every job date has a month and a year.');
    else add('jobmonths','Month on every job date',5,'fail', noMonth.length + ' job date' + (noMonth.length>1?'s show':' shows') + ' a year with no month. Write the month too, such as "Jun 2022 to Aug 2022", even for a short internship. It shows a recruiter and an ATS how long you held the role.', noMonth.slice(0,3).map(l => l.raw.slice(0,100)));
  }

  /* layout */
  if (meta.kind === 'docx') {
    const t = meta.tables || 0, im = meta.images || 0;
    if (!t && !im) add('layout','Parser safe layout',6,'pass','No tables or images found.');
    else add('layout','Parser safe layout',6,'warn',[t && (t + ' table' + (t>1?'s':'')), im && (im + ' image' + (im>1?'s':''))].filter(Boolean).join(' and ') + ' found. Tables and images can scramble reading order in an ATS. Use plain paragraphs and tab stops.');
  } else if (meta.kind === 'builder') add('layout','Parser safe layout',6,'pass','Single column, plain paragraphs, standard fonts, no tables or images.');
  else add('layout','Parser safe layout',6,'skip','Tables, columns and images cannot be detected from ' + (meta.kind === 'pdf' ? 'a PDF' : 'pasted text') + '. Upload a DOCX to test.');

  /* relevance: trips, hobbies, high school and earlier */
  const HS = /\b(high school|secondary school|senior secondary|ssc|hssc|matric(ulation)?|o[- ]levels?|a[- ]levels?|ged|grammar school|prep school|middle school)\b/i;
  const HIGHER = /\b(bachelor|b\.?\s?s\.?c?|b\.?\s?a\.?|b\.?\s?e\.?|b\.?\s?tech|master|m\.?\s?s\.?c?|m\.?\s?a\.?|mba|ph\.?d|doctor(ate)?|associate|university|college|institute of technology)\b/i;
  const TRIP = /\b(travel(l?ed|l?ing|s)?|trips?|vacations?|backpacking|hiking|road ?trips?|hobbies|hobby|interests|enjoys|in my free time|volunteer(ed|ing)? abroad)\b/i;
  const hsLines = lines.filter(l => HS.test(l.raw) && !/\b(degree|bachelor|master)\b/i.test(l.raw));
  const higherLines = lines.filter(l => HIGHER.test(l.raw) && !HS.test(l.raw) && l.raw.length < 160);
  const tripLines = lines.filter(l => TRIP.test(l.raw) && !/\b(travel(l?ing)? (to|for) (customers?|clients?|sites?|work)|business travel|travel required)\b/i.test(l.raw));
  const irrel = [];
  if (hsLines.length && higherLines.length) irrel.push(...hsLines);
  irrel.push(...tripLines); H.relevance = irrel.map(l => l.raw);
  if (irrel.length) add('relevance','Relevant content only',5,'warn','Remove ' + [ (hsLines.length && higherLines.length) ? 'high school or earlier education (kept only when it is your highest)' : '', tripLines.length ? 'trips, travel and hobby lines' : '' ].filter(Boolean).join(' and ') + '. They take space from content a recruiter scores.', irrel.slice(0,4).map(l => l.raw.slice(0,100)));
  else if (hsLines.length) add('relevance','Relevant content only',5,'pass','High school is listed, which is fine because it is your highest education. No travel or hobby lines.');
  else add('relevance','Relevant content only',5,'pass','No high school entries next to a higher degree, and no travel or hobby lines.');

  const extras = [];
  if (/\b(date of birth|DOB|marital status|nationality|religion|photo)\b/i.test(text)) extras.push('personal details such as birth date, marital status or photo');
  if (/references (available|upon|on request)/i.test(text)) extras.push('"References available upon request"');
  if (kinds.has('objective')) extras.push('an Objective heading, which a short Summary replaces');
  if (extras.length) add('extras','Outdated or risky content',3,'warn','Remove ' + extras.join(', and ') + '.');
  else add('extras','Outdated or risky content',3,'pass','No objective line, photo or personal details.');

  /* keywords */
  let kw = null;
  if (opts.jd && opts.jd.trim().length > 150) {
    const named = opts.find ? opts.find(opts.jd) : [], bySkill = named.length >= 3, words = bySkill ? named : keywordsFrom(opts.jd), mine = bySkill ? opts.find(text) : [];
    const lowText = text.toLowerCase();
    const hit = [], miss = [];
    if (bySkill) words.forEach(w => (mine.includes(w) ? hit : miss).push(w));
    else words.forEach(w => { const re = new RegExp('(^|[^a-z0-9+#])' + esc(w) + '($|[^a-z0-9+#])'); (re.test(lowText) ? hit : miss).push(w); });
    const cov = words.length ? hit.length / words.length : 0;
    kw = { hit, miss, cov };
    add('keywords','Job description keywords',10, cov >= 0.7 ? 'pass' : cov >= 0.45 ? 'warn' : 'fail', Math.round(cov*100) + '% of the ' + (bySkill ? 'skills the posting names' : 'posting\'s repeated terms') + ' appear in your resume. Work in the missing ones only where they are true for you.', [], { kw });
  }

  let earned = 0, possible = 0;
  H.pages = ['@page']; H.layout = ['@page']; H.header = ['@ct']; H.links = ['@ct']; H.split = ['@ct']; H.dates = ['@dates'];
  checks.forEach(c => { c.hits = (H[c.id] || []).filter(Boolean); });
  checks.forEach(c => { if (c.status === 'skip') return; possible += c.weight; earned += c.status === 'pass' ? c.weight : c.status === 'warn' ? c.weight * 0.5 : 0; });
  const score = possible ? Math.round(100 * earned / possible) : 0;
  return { checks, score, fill, fillSource, pages, words: isWords(text), bullets: bullets.length };
}

/* resume model helpers */
export function contactLayout(c){
  const keys = ['phone','email','linkedin','portfolio','location','workAuth'].filter(k => c && c[k] && String(c[k]).trim());
  if (keys.length >= 4) return [keys.filter(k => ['phone','email','linkedin'].includes(k)), keys.filter(k => !['phone','email','linkedin'].includes(k))].filter(l => l.length);
  return [keys];
}
export function modelToText(m){
  const L = [];
  L.push(m.name || '');
  if (m.subtitle) L.push(m.subtitle);
  contactLayout(m.contact).forEach(line => L.push(line.map(k => m.contact[k]).join(' | ')));
  if (m.summary) { L.push('SUMMARY'); L.push(m.summary); }
  if ((m.skills||[]).length) { L.push('SKILLS'); m.skills.forEach(s => L.push((s.label ? s.label + ': ' : '') + [s.items, s.suggestedItems].filter(x => x && x.trim()).join(', '))); }
  if ((m.experience||[]).length) {
    L.push('EXPERIENCE');
    m.experience.forEach(j => { L.push(j.title + '  ' + (j.dates||'')); L.push([j.company, j.location].filter(Boolean).join(', ')); (j.bullets||[]).forEach(b => L.push('• ' + b)); });
  }
  if ((m.projects||[]).length) {
    L.push('PROJECTS');
    m.projects.forEach(p => { L.push(p.name + (p.tech ? '  ' + p.tech : '')); (p.bullets||[]).forEach(b => L.push('• ' + b)); });
  }
  if ((m.education||[]).length) {
    L.push('EDUCATION');
    m.education.forEach(e => { L.push([e.degree, e.school].filter(Boolean).join(', ') + '  ' + (e.dates||'')); if (e.detail) L.push((e.detailLabel ? e.detailLabel + ': ' : '') + e.detail); });
  }
  (m.extras||[]).forEach(x => { L.push(String(x.label||'').toUpperCase()); (x.lines||[]).forEach(q => L.push(q.right ? q.left + ' | ' + q.right : q.left)); });
  return L.filter(l => l != null).join('\n');
}
export function sanitizeModel(m){
  const walk = v => Array.isArray(v) ? v.map(walk) : (v && typeof v === 'object') ? Object.fromEntries(Object.entries(v).map(([k,x]) => [k, walk(x)])) : (typeof v === 'string' ? sanitizeDashes(v.replace(/\*\*|__|`/g,'')) : v);
  return walk(m);
}
export function setPath(obj, path, val){
  const parts = path.split('.'); let o = obj;
  for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
  o[parts[parts.length-1]] = val;
}

export const HINTS = {
  pages: c => /under 93|thin/i.test(c.detail) ? 'Add real detail until the page is 93 to 97% full: a 3rd to 6th bullet per role, a project, coursework or a certification.' : 'Trim the least relevant lines or tighten the wording until the resume fits one page.',
  dashes: 'Replace each dash with "to" in dates, or reword the line so no dash is needed.',
  bold: 'Remove the bold from bullet lines. Keep bold only for job titles, skill labels and headings.',
  sections: 'Rename the headings to Summary, Skills, Experience, Projects or Education, and add any that are missing.',
  header: 'Put your email and phone in the body of the page, not in a Word header or footer.',
  links: 'Add your LinkedIn link and a portfolio or GitHub link in step 1.',
  split: 'Put contact details on two centered lines: phone, email and LinkedIn first, then location and work authorization.',
  glyphs: 'Replace decorative bullet symbols with plain round bullets.',
  tone: 'Rewrite the flagged phrases to say what you did, in plain words.',
  pronouns: 'Drop "I" and "my" and start each line with the action.',
  openers: 'Start every job bullet with a power verb such as Led, Built, Reduced or Automated.',
  metrics: c => (c.slotty || (c.examples || []).some(x => /\[[^\]]{1,28}\]/.test(x))) ? 'Add numbers to fix the fail: replace each [X] slot with your real figure. Each job bullet needs one outcome (percent, dollars or time) and one scope (team size, count or timeframe).' : 'Add numbers to fix the fail: give each job bullet one outcome number and one scope number you can explain in an interview.',
  baseline: 'Add a baseline to each outcome, such as "from 10 to 8 minutes" or "vs. 6 weeks". Replace any [X] slot with the real before and after.',
  mix: 'Change the repeated kind of number in that role to a different one: percent, dollars, speed or volume.',
  dollars: 'Write "annual", "quarterly" or "monthly" next to every dollar figure.',
  rounded: 'Round it to a whole number. Do not change what it says.',
  tool: 'Name the method or tool used in each bullet, such as DMAIC, SAP, Tableau or Power BI. Replace any [tool or method] slot with the real one.',
  blen: 'Cut each long bullet down to two lines, about 30 words.',
  perrole: 'Give each role 3 to 6 bullets, with the most for your newest or most relevant roles.',
  skilllen: 'Trim each skills row to two lines by keeping the strongest items.',
  slots: 'Replace each [bracketed] slot with your real figure or tool, or delete the number. Tell Claude in the chat or type it on the page.',
  acronyms: 'Spell out each acronym on first use, like "TPH (throughput per hour)".',
  awards: 'Add an "Awards and Recognition" section for the ranked or quantified items.',
  dates: 'Use one date format throughout, like "May 2024 to Present".',
  jobmonths: 'Add a start and end month to each job date, like "Jun 2022 to Aug 2022". Tell Claude the months in the chat.',
  figures: 'Check each one. Keep it only if it is true; otherwise click the line and correct it.',
  layout: 'Use plain paragraphs and tab stops instead of tables or images.',
  extras: 'Remove the objective line, photo, personal details and "references available".',
  relevance: 'Delete trips, hobbies and high school education (unless it is your highest).',
  keywords: 'Work the missing job description terms into your skills and bullets, only where they are true for you.'
};

const flat = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const figures = t => new Set((String(t).match(/\d+(?:[.,]\d+)*/g) || []).map(n => n.replace(/,/g, '')));
/** Lines holding a figure, employer, title, degree or school that the source never mentions. */
export function strangers(m, source){
  const known = figures(source), src = flat(source), out = [];
  const line = t => { if ([...figures(String(t).replace(/\[[^\]\n]{1,28}\]/g, ''))].some(n => !known.has(n))) out.push(t); };
  const name = t => { if (flat(t) && !src.includes(flat(t))) out.push(t); };
  line(m.summary); m.skills.forEach(s => line(s.items));
  m.experience.forEach(j => { name(j.title); name(j.company); line(j.dates); j.bullets.forEach(line); });
  m.projects.forEach(p => { name(p.name); p.bullets.forEach(line); });
  m.education.forEach(e => { name(e.degree); name(e.school); line(e.dates); });
  m.extras.forEach(x => x.lines.forEach(q => line(q.left + ' ' + q.right)));
  return out.filter(Boolean);
}

const DATES = new RegExp('(?:' + MONTHS + '\\s+|\\d{1,2}/)?(?:19|20)\\d{2}(?:\\s*(?:[—–-]|to)\\s*(?:(?:' + MONTHS + '\\s+|\\d{1,2}/)?(?:19|20)\\d{2}|Present|Current|Now))?', 'i');
const trim = t => t.replace(/^[\s,|·•–—-]+|[\s,|·•–—-]+$/g, '').trim();
/** Text → model with no AI: it sorts your own lines into sections and drops none of them. */
export function textToModel(text){
  const m = { name:'', subtitle:'', contact:{ phone:'', email:'', linkedin:'', portfolio:'', location:'', workAuth:'' }, summary:'', skills:[], experience:[], projects:[], education:[], extras:[], notes:[] };
  let sec = 'head', cur = null, left = [];
  const split = t => { const d = (t.match(DATES) || [''])[0]; return { d, rest: trim(d ? t.replace(d, ' ').replace(/\(\s*\)/g, ' ').replace(/\s{2,}/g, ' ') : t) }; };
  const extra = label => { cur = { label, lines:[] }; m.extras.push(cur); sec = 'extras'; };
  parseLines(text).forEach((it, i) => {
    const t = it.text, k = it.type === 'line' ? headingKind(t) : null;
    if (k && i) { sec = k === 'objective' ? 'summary' : k; cur = null; if (k === 'extras') extra(t); return; }
    if (it.type === 'line' && i > 2 && t === t.toUpperCase() && /[A-Z]{3}/.test(t) && t.length <= 46 && !/[@\d|]/.test(t)) { extra(t); return; }
    if (sec === 'head') {
      if (!i) { m.name = t; return; }
      t.split(/\s*[|•·]\s*/).map(trim).filter(Boolean).forEach(p => {
        const c = m.contact, put = key => { if (c[key]) left.push(p); else c[key] = p; };
        if (/@[\w-]+\./.test(p)) put('email'); else if (/linkedin/i.test(p)) put('linkedin'); else if (/^\+?[\d\s().-]{9,}$/.test(p)) put('phone');
        else if (/^(https?:\/\/)?[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(p)) put('portfolio'); else if (/,\s?([A-Z]{2}|[A-Z][a-z]+)( \d{5})?$/.test(p) && p.length < 45) put('location'); else left.push(p);
      });
    } else if (sec === 'summary') m.summary = (m.summary + ' ' + t).trim();
    else if (sec === 'skills') { const s = /^([^:]{2,40}):\s*(.+)$/.exec(t); m.skills.push(s ? { label:s[1], items:s[2], suggestedItems:'' } : { label:'', items:t, suggestedItems:'' }); }
    else if (sec === 'experience') {
      if (it.type === 'line' && (!cur || cur.bullets.length) && t.length < 130) { cur = { title:'', company:'', location:'', dates:'', bullets:[], sug:[] }; m.experience.push(cur); }
      if (!cur) { cur = { title:'', company:'', location:'', dates:'', bullets:[], sug:[] }; m.experience.push(cur); }
      if (it.type === 'bullet' || t.length >= 130) { cur.bullets.push(t); cur.sug.push(false); return; }
      const { d, rest } = split(t); if (d && !cur.dates) cur.dates = d; else if (d) { cur.company = [cur.company, t].filter(Boolean).join(', '); return; }
      if (!rest) return;
      if (cur.title) { cur.company = [cur.company, rest].filter(Boolean).join(', '); return; }
      const at = /^(.+?)(?:\s+[—–|-]\s+|\s*\|\s*|,\s+|\s+at\s+)(.+)$/.exec(rest); cur.title = at ? at[1] : rest; cur.company = at ? at[2] : '';
    } else if (sec === 'projects') {
      if (it.type === 'line' || !cur) { cur = { name:it.type === 'line' ? t : '', tech:'', bullets:[], sug:[] }; m.projects.push(cur); }
      if (it.type === 'bullet') { cur.bullets.push(t); cur.sug.push(false); }
    } else if (sec === 'education') {
      const { d, rest } = split(t), lab = /^([A-Za-z][A-Za-z &]{2,30}):\s*(.+)$/.exec(t);
      if (cur && lab && !cur.detail) { cur.detailLabel = lab[1]; cur.detail = lab[2]; return; }
      if (cur && !rest && !cur.dates) { cur.dates = d; return; }
      const at = /^(.+?)(?:\s+[—–|-]\s+|\s*\|\s*|,\s+)(.+)$/.exec(rest); cur = { degree:at ? at[1] : rest, school:at ? at[2] : '', location:'', dates:d, detail:'', detailLabel:'' }; m.education.push(cur);
    } else cur.lines.push({ left:t, right:'' });
  });
  m.subtitle = left.join(' | ');
  return sanitizeModel(m);
}
