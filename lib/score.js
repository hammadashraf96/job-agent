// The built-in matcher: scores a posting against a resume from 1 to 10 with no AI. Pure functions, tested in test/.
// Each skill is [name, pattern]; patterns without a flag of their own are matched on whole words, any case.
const w = (s) => new RegExp(`(?<![A-Za-z0-9])(?:${s})(?![A-Za-z0-9])`, "gi");
const W = (s) => new RegExp(`(?<![A-Za-z0-9])(?:${s})(?![A-Za-z0-9])`, "g");
export const SKILLS = [
  ["ATE", W("ATE|[Aa]utomated [Tt]est [Ee]quipment")], ["V93000", w("v93000|v93k|93k|smartest ?[78]")], ["UltraFLEX", w("ultra ?flex(?:plus)?|ig-?xl")], ["wafer probe", w("wafer (?:probe|sort|test)|probe cards?")],
  ["load boards", w("load ?boards?|dib|device interface boards?|test fixtures?|fixtur(?:e|es|ing)")], ["DFT", W("DFT|[Dd]esign[- ][Ff]or[- ][Tt]est")], ["scan/ATPG", w("atpg|scan chains?|jtag|boundary scan|mbist|bist")],
  ["characterization", w("characteri[sz](?:ation|e|ing)")], ["bring-up", w("bring[- ]?up")], ["post-silicon validation", w("post[- ]silicon|silicon validation")], ["yield analysis", w("yield")], ["failure analysis", w("failure analysis|root[- ]cause|fmea|8d")],
  ["statistics (SPC, Cpk)", w("spc|cpk|gage r&r|gr&r|statistical (?:process|analysis)|jmp|minitab|doe")], ["reliability (HALT/HASS)", w("halt|hass|htol|esd|burn[- ]in|reliability test(?:s|ing)?")], ["environmental test", w("thermal (?:cycling|vacuum|chamber)|tvac|environmental test(?:s|ing)?|vibration")],
  ["oscilloscope", w("oscilloscopes?|scopes")], ["spectrum analyzer", w("spectrum analy[sz]ers?|signal analy[sz]ers?")], ["VNA", w("vnas?|(?:vector )?network analy[sz]ers?|s-parameters?")], ["BERT / high-speed I/O", w("bert|serdes|pcie|high[- ]speed (?:digital|serial|i/?o|interfaces?)")], ["signal integrity", w("signal integrity|power integrity|si/pi")],
  ["RF", W("RF|[Rr]adio[- ][Ff]requency|[Mm]icrowave|mmWave|mm-wave")], ["mixed-signal", w("mixed[- ]signal")], ["analog", w("analog")], ["power electronics", w("power (?:electronics|supply|supplies|converters?|management|conversion)|dc[-/]dc|pmics?")], ["ADC/DAC", w("adcs?|dacs?|data converters?")], ["PLL", w("plls?|clocking")],
  ["photonics", w("photonics?|lasers?|fiber optics?")], ["PCB design", w("pcbs?|pcbas?|board layout|schematics?(?: capture)?")], ["Altium", w("altium")], ["Cadence", w("cadence|allegro|orcad|virtuoso")], ["SPICE", w("spice|ltspice|pspice|hspice|spectre")], ["FPGA", w("fpgas?|vivado|quartus")],
  ["Verilog/SystemVerilog", w("verilog|systemverilog|rtl")], ["VHDL", w("vhdl")], ["UVM", w("uvm")], ["embedded firmware", w("firmware|embedded (?:c|software|systems?)|microcontrollers?|mcus?")], ["RTOS", w("rtos|freertos|zephyr")], ["I2C/SPI/UART", w("i2c|spi|uart")], ["CAN / Ethernet", w("can ?bus|can-?fd|ethernet|modbus|rs-?(?:232|422|485)")],
  ["LabVIEW", w("labview")], ["TestStand", w("teststand")], ["NI / PXI", W("PXI|PXIe|[Nn]ational [Ii]nstruments|NI-?DAQ|NI")], ["GPIB / SCPI", w("gpib|scpi|visa(?= instrument)|pyvisa")], ["data acquisition", w("daq|data acquisition|telemetry")], ["hardware-in-the-loop", w("hitl|hil|hardware[- ]in[- ]the[- ]loop")],
  ["Python", w("python")], ["C++", /(?<![A-Za-z0-9])C\+\+/g], ["C", /(?<![A-Za-z0-9&/.'’-])C(?![A-Za-z0-9+#&.'’-])(?!\s*(?:corp|suite|level))/g], ["C#", /(?<![A-Za-z0-9])C#/g], ["Java", w("java")], ["JavaScript", w("javascript|typescript")], ["MATLAB", w("matlab|simulink")], ["Perl / Tcl", w("perl|tcl")], ["Go", W("Golang|Go(?= (?:and|or|programming|language)|,)")], ["Rust", W("Rust")],
  ["SQL", w("sql|postgres(?:ql)?|mysql|sqlite")], ["Linux", w("linux|unix")], ["shell scripting", w("bash|shell script(?:s|ing)?")], ["Git", w("git|github|gitlab|version control")], ["CI/CD", w("ci/?cd|jenkins|continuous integration")], ["Docker", w("docker|kubernetes|containers")], ["AWS / cloud", W("AWS|GCP|Azure|cloud infrastructure")], ["machine learning", w("machine learning|pytorch|tensorflow|deep learning")], ["test automation", w("test automation|automated (?:\\w+ )?test(?:s|ing)?|automation framework|automating tests?|pytest|selenium")],
  ["CAD (SolidWorks, NX)", W("CAD|SolidWorks|SOLIDWORKS|Solidworks|NX|CATIA|Creo")], ["GD&T", w("gd&t|geometric dimensioning")], ["FEA", W("FEA|ANSYS|Ansys|Abaqus|[Ff]inite element")], ["CNC / machining", w("cnc|machining")], ["soldering", w("solder(?:ing)?|rework")], ["wire harnesses", w("(?:wire |cable )?harness(?:es|ing)?")], ["avionics", w("avionics")], ["motors / controls", w("motor (?:control|drives?)|control systems?|controls engineering|pid|servo")], ["robotics", w("robotics?|ros2?")], ["batteries", w("batter(?:y|ies)|bms")],
  ["manufacturing test", w("manufacturing test|production test(?:ing)?|end[- ]of[- ]line|high[- ]volume (?:manufacturing|production)|hvm")], ["NPI", W("NPI|[Nn]ew [Pp]roduct [Ii]ntroduction")], ["lean / Six Sigma", w("six sigma|lean manufacturing|kaizen")], ["test plans", w("test (?:plans?|procedures?|cases|strategy|strategies)")], ["requirements verification", w("requirements? (?:verification|traceability|management)|verification and validation|v&v|design verification")], ["debugging", w("debug(?:ged|ging)?|troubleshoot(?:ing)?|troubleshot")],
];
const has = (re, text) => { re.lastIndex = 0; return re.test(text); };
const count = (re, text) => (text.match(re) || []).length;
export const skillsIn = (text) => SKILLS.filter(([, re]) => has(re, text)).map(([n]) => n);

/** Years of work, from the date ranges outside Education, or from "6 years". */
export function yearsIn(resume, now = new Date().getFullYear()) {
  const work = resume.replace(/^\s*education\b[\s\S]*?(?=^\s*(?:experience|work|employment|skills|projects)\b|$(?![\s\S]))/gim, "");
  const spans = [...work.matchAll(/\b((?:19|20)\d\d)\s*(?:-|–|—|to)\s*(?:[A-Za-z]{3,9}\.?\s+)?((?:19|20)\d\d|present|current|now|today)/gi)].map((m) => [+m[1], /\d/.test(m[2]) ? +m[2] : now]).filter(([a, b]) => b >= a).sort((a, b) => a[0] - b[0]);
  let total = 0, end = 0;
  for (const [a, b] of spans) { total += Math.max(0, b - Math.max(a, end)); end = Math.max(end, b); }
  return total || +(resume.match(/(\d{1,2})\+?\s*years/i)?.[1] || 0);
}
/** Years a posting asks for: the lowest figure, since postings often list one per degree. 0 if it names none. */
export function yearsAsked(text) {
  const n = [...text.matchAll(/\b(\d{1,2})\s*(?:\+|(?:-|–|to)\s*\d{1,2}\+?)?\s*(?:or more )?(?:years|yrs)\b(?=[^.\n]{0,60}(?:experience|work|industry|hands|relevant|professional|in ))/gi)].map((m) => +m[1]).filter((x) => x <= 20);
  return n.length ? Math.min(...n) : 0;
}
/** What the posting says about who may apply. */
export function flagsIn(text) {
  const t = text.replace(/\s+/g, " "), f = [];
  const person = /lawful(?:ly admitted)?,? permanent resident|permanent resident of the u|u\.?s\.? persons?\b|green card/i.test(t);
  if (person || /\bITAR\b|export control/i.test(t)) f.push("person");
  if (!person && /(?:must be (?:an? )?|requires? |require[sd]? to be (?:an? )?)(?:u\.?s\.?|united states) citizen|(?:u\.?s\.?|united states) citizenship (?:is )?(?:required|and)/i.test(t)) f.push("citizen");
  if (/(?:active|current|obtain|maintain|hold|possess|eligib\w+)[^.]{0,50}(?:security |secret |sci |government )clearance|ts\/sci/i.test(t)) f.push("clearance");
  if (/(?:unable|not able|cannot|can ?not|will not|do(?:es)? not|not)\s+(?:to\s+)?(?:offer|provide|sponsor|support)[^.]{0,40}(?:visa|sponsor|immigration)|no (?:visa )?sponsorship|without (?:the need for )?(?:visa |employer )?sponsorship/i.test(t)) f.push("nosponsor");
  return f;
}
export const FLAGS = { person: "US persons only (export rules)", citizen: "US citizenship required", clearance: "Mentions a security clearance", nosponsor: "No visa sponsorship" };
const BLOCKS = { "": [], citizen: [], person: ["citizen", "clearance"], visa: ["citizen", "clearance", "person", "nosponsor"] };
/** The flags that rule this person out, given what they said about their work status. */
export const blockedBy = (flags, status) => flags.filter((f) => (BLOCKS[status] || []).includes(f));

const DULL = new Set("engineer engineering senior sr junior jr staff principal lead i ii iii iv v the and of for a an to in on at new early career intern internship associate level all levels full time".split(" "));
const words = (s) => s.toLowerCase().match(/[a-z0-9+#]+/g) || [];
const stem = (s) => s.replace(/(?:ing|ation|s)$/, "");

/** score(job {title, text}, resume, {status}) → { score, have, missing, asked, flags, blocked } */
export function score(job, resume, { status = "", mine = skillsIn(resume), years = yearsIn(resume) } = {}) {
  const have = [], missing = []; let got = 0, all = 0;
  for (const [name, re] of SKILLS) {
    const n = count(re, job.text) + 2 * count(re, job.title); if (!n) continue;
    const weight = n > 2 ? 2 : n > 1 ? 1.5 : 1; all += weight;
    if (mine.includes(name)) { got += weight; have.push([name, weight]); } else missing.push([name, weight]);
  }
  const by = (a) => a.sort((x, y) => y[1] - x[1]).map(([n]) => n);
  const mineWords = new Set(words(resume).map(stem)), title = words(job.title.replace(/\(.*?\)/g, "")).filter((x) => !DULL.has(x) && x.length > 1);
  const fit = title.length ? title.filter((x) => mineWords.has(stem(x))).length / title.length : 0.5;
  // a posting that names only one or two skills says little, so pull its coverage toward the middle
  const cover = (got + 0.3 * 2) / (all + 2), asked = yearsAsked(job.text);
  let s = 1 + 9 * Math.min(1, 0.72 * Math.min(1, cover * 1.1) + 0.28 * fit);
  if (!fit) s -= 2; // nothing in the title appears in the resume: another field
  if (asked > years) s -= Math.min(3, (asked - years) * 0.6);
  if (/\b(director|vp|vice president|head of|chief)\b/i.test(job.title)) s -= 3;
  else if (/\bmanager\b/i.test(job.title) && !/\bmanager\b/i.test(resume)) s -= 2;
  if (/\b(intern|internship|co-?op)\b/i.test(job.title) && years >= 1) s -= 4;
  const flags = flagsIn(job.text), blocked = blockedBy(flags, status);
  return { score: Math.max(1, Math.min(10, Math.round(s))), have: by(have), missing: by(missing), asked, years, flags, blocked };
}
/** The resume's own lines that share the most with a posting, best first. */
export function bestLines(resume, job, n = 4) {
  const wanted = skillsIn(`${job.title}\n${job.text}`);
  return bullets(resume).map((l) => [l, skillsIn(l).filter((s) => wanted.includes(s)).length + (/\d/.test(l) ? 0.5 : 0)]).filter(([, k]) => k >= 1).sort((a, b) => b[1] - a[1]).slice(0, n).map(([l]) => l);
}
/** Lines that read as achievements: the bulleted ones, or in a resume without bullets, its full sentences. */
export function bullets(resume) {
  const lines = resume.split(/\n+/).map((l) => l.trim()), mark = /^[•\-*–·▪]\s*/;
  const marked = lines.filter((l) => mark.test(l));
  return (marked.length ? marked : lines.filter((l) => l.length > 50 && !/^(skills|tools|languages)\b/i.test(l))).map((l) => l.replace(mark, "")).filter((l) => l.length > 20);
}
