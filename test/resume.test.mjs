// The resume builder's rules, layout and Word file
import test from "node:test"; import assert from "node:assert/strict";
import { analyze, sanitizeDashes, strangers, textToModel, modelToText } from "../lib/ats.js";
import { resumeDocx } from "../lib/resume-docx.js";
import { skillsIn } from "../lib/score.js";
import { SAMPLE, ROUGH } from "../lib/sample.js";
const words = (t) => t.toLowerCase().match(/[a-z0-9$%+#]+/g);

test("laying a resume out keeps every word and adds none that matter", () => {
  for (const [name, t] of [["sample", SAMPLE], ["rough", ROUGH]]) {
    const m = textToModel(t), out = new Set(words(modelToText(m))), lost = words(sanitizeDashes(t)).filter((w) => !out.has(w) && w !== "objective");
    assert.deepEqual(lost, [], name); assert.deepEqual(strangers(m, t), [], name);
  }
});
test("a figure or an employer that isn't in the resume is caught", () => {
  const m = textToModel(SAMPLE); m.experience[0].bullets[0] = "Saved $987K a year."; assert.equal(strangers(m, SAMPLE).length, 1);
  m.experience[0].company = "Invented Industries"; assert.equal(strangers(m, SAMPLE).length, 2);
});
test("cleaning dashes keeps the meaning of a range", () => { assert.equal(sanitizeDashes("40–125 °C"), "40 to 125 °C"); assert.equal(sanitizeDashes("mixed–signal"), "mixed-signal"); });
test("keywords are the skills a posting names", () => {
  const kw = analyze(SAMPLE, { kind: "text" }, { jd: `Test engineer with Python, C++, LabVIEW and Kubernetes. ${"Equal opportunity notice about rights and history. ".repeat(8)}`, find: skillsIn }).checks.find((c) => c.kw)?.kw;
  assert.ok(kw.hit.includes("Python")); assert.ok(!kw.miss.some((w) => /notice|rights|history/i.test(w)));
});
test("the Word file holds the text, escaped", async () => {
  const m = textToModel(SAMPLE); m.summary = "Tests <b> & boards"; const s = new TextDecoder().decode(await resumeDocx(m, { fs: 10, t: 0.5 }, "#1f4e79").arrayBuffer());
  assert.ok(s.startsWith("PK") && s.includes("word/document.xml")); assert.ok(s.includes("Tests &lt;b&gt; &amp; boards") && !s.includes("Tests <b>"));
});
