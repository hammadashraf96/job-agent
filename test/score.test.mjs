// node --test test/
import test from "node:test"; import assert from "node:assert/strict";
import { score, skillsIn, yearsIn, yearsAsked, flagsIn, blockedBy, bullets, bestLines } from "../lib/score.js";
import { readLink, titleFits, placeFits, terms } from "../lib/boards.js";
import { joinWrapped } from "../lib/docx.js";
import { cell } from "../lib/store.js";
import { SAMPLE } from "../lib/sample.js";
const job = (title, text) => ({ title, text, company: "X" });

test("a close match beats a poor one", () => {
  const good = score(job("ATE Test Engineer", "Develop ATE programs on V93000 in Python and C++. Wafer probe, characterization, yield. 5+ years of experience."), SAMPLE);
  const poor = score(job("Payroll Accountant", "Run payroll in Excel. SQL a plus. 3 years of experience in accounting."), SAMPLE);
  assert.ok(good.score >= 8, `good ${good.score}`); assert.ok(poor.score <= 4, `poor ${poor.score}`);
  assert.ok(good.have.includes("V93000"));
});
test("asking for more years, an internship or a director role lowers the score", () => {
  const t = "ATE V93000 Python C++ wafer probe."; const base = score(job("ATE Test Engineer", t), SAMPLE).score;
  assert.ok(score(job("ATE Test Engineer", `${t} 15+ years of experience.`), SAMPLE).score < base);
  assert.ok(score(job("ATE Test Engineer Intern", t), SAMPLE).score < base);
  assert.ok(score(job("Director, ATE Test", t), SAMPLE).score < base);
});
test("score stays between 1 and 10, even with nothing to go on", () => { for (const [t, x, r] of [["", "", ""], ["Engineer", "", SAMPLE], ["Intern", "20 years of experience", "2 years"]]) { const s = score(job(t, x), r).score; assert.ok(s >= 1 && s <= 10); } });
test("skills need whole words and the right case", () => {
  assert.deepEqual(skillsIn("We cater to separate goals in Section C.1 of the C-suite"), []);
  assert.ok(!skillsIn("a nimble team that will go far").some((s) => ["Go", "NI / PXI"].includes(s)));
  assert.ok(skillsIn("C++ and C#").includes("C++") && !skillsIn("C++ and C#").includes("C"));
});
test("years from the resume leave out school and do not count overlaps twice", () => {
  assert.equal(yearsIn(SAMPLE, 2026), 7);
  assert.equal(yearsIn("EXPERIENCE\nA 2018 - 2022\nB 2020 - 2023", 2026), 5);
  assert.equal(yearsIn("12 years in test"), 12);
});
test("years a posting asks for", () => {
  assert.equal(yearsAsked("BS and 5+ years of relevant experience, or MS and 3 years of experience"), 3);
  assert.equal(yearsAsked("Founded 10 years ago."), 0);
});
test("flags: who may apply", () => {
  const itar = "To conform to ITAR, applicant must be a U.S. citizen, lawful permanent resident of the U.S., or refugee.";
  assert.deepEqual(flagsIn(itar), ["person"]);
  assert.deepEqual(flagsIn("Must be a U.S. citizen. Ability to obtain a Secret clearance."), ["citizen", "clearance"]);
  assert.deepEqual(flagsIn("We are unable to sponsor visas."), ["nosponsor"]);
  assert.deepEqual(flagsIn("We welcome everyone regardless of citizenship."), []);
  assert.deepEqual(blockedBy(["person"], "person"), []); assert.deepEqual(blockedBy(["person"], "visa"), ["person"]); assert.deepEqual(blockedBy(["citizen"], ""), []);
});
test("lines", () => { assert.equal(bullets(SAMPLE).length, 8); assert.match(bestLines(SAMPLE, job("RF Test", "LabVIEW TestStand GPIB RF"))[0], /LabVIEW and TestStand/); });
test("job board links", () => {
  assert.deepEqual(readLink("https://job-boards.greenhouse.io/acme/jobs/1"), ["Acme", "greenhouse", "acme"]);
  assert.deepEqual(readLink("jobs.lever.co/zoox"), ["Zoox", "lever", "zoox"]);
  assert.deepEqual(readLink("https://boards.greenhouse.io/embed/job_board?for=acme"), ["Acme", "greenhouse", "acme"]);
  for (const bad of ["https://greenhouse.io.evil.com/a", "javascript:alert(1)", "nonsense", ""]) assert.equal(readLink(bad), null);
});
test("titles and places", () => {
  assert.ok(titleFits("Senior Test Engineer, RF", ["test engineer"])); assert.ok(!titleFits("Contest Engineer", ["test engineer"])); assert.ok(titleFits("Anything", []));
  assert.ok(placeFits("Austin, TX", ["Texas"])); assert.ok(placeFits("Austin, Texas, United States", ["TX"])); assert.ok(!placeFits("Indianapolis", ["IN"])); assert.ok(placeFits("Remote - US", ["remote"]));
  assert.deepEqual(terms(" a, b;c\n"), ["a", "b", "c"]);
});
test("wrapped PDF lines join their bullet", () => assert.equal(joinWrapped("• Built a tester\nfor boards\nEDUCATION"), "• Built a tester for boards\nEDUCATION"));
test("CSV cells cannot run as formulas", () => { assert.equal(cell('=1+1'), `"'=1+1"`); assert.equal(cell('a"b'), '"a""b"'); });
