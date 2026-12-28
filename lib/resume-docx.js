// The builder's page as a Word file: one column, real bullets, real links, Arial, and the spacing the page was fitted with.
import { file, zip, esc } from "./docx.js";
import { contactLayout } from "./ats.js";
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main", TOP = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
/** fit: { fs: points, t: 0 to 1 spare room }, accent: "#1F4E79" */
export function resumeDocx(m, fit, accent) {
  const ac = accent.slice(1).toUpperCase(), sz = Math.round(fit.fs * 2), tw = (px) => Math.round(px * 15), t = fit.t, sec = tw(5 + 20 * t), job = tw(3 + 8 * t), bul = tw(0.5 + 4 * t), links = [], body = [];
  const run = (text, { b, i, color, size = sz, u } = {}) => `<w:r><w:rPr>${b ? "<w:b/>" : ""}${i ? "<w:i/>" : ""}${color ? `<w:color w:val="${color}"/>` : ""}<w:sz w:val="${size}"/>${u ? '<w:u w:val="single"/>' : ""}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
  const gray = (text, o) => run(text, { color: "666666", ...o });
  const p = (runs, { before = 0, after = 0, pr = "", end = "" } = {}) => body.push(`<w:p><w:pPr>${pr}<w:spacing w:before="${before}" w:after="${after}" w:line="240" w:lineRule="auto"/>${end}</w:pPr>${runs}</w:p>`);
  const mid = '<w:jc w:val="center"/>', small = Math.round(sz * 0.9);
  const link = (v) => { const url = /^https?:\/\//i.test(v) ? v : `https://${v}`; try { new URL(url); } catch { return gray(v, { size: small }); } links.push(url); return `<w:hyperlink r:id="L${links.length}">${run(v, { color: "0563C1", size: small, u: true })}</w:hyperlink>`; };
  const head = (s) => p(run(s.toUpperCase(), { b: true, color: ac, size: Math.round(sz * 1.1) }), { before: sec, after: 40, pr: `<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="1" w:color="${ac}"/></w:pBdr>` });
  const sides = (left, right, before) => p(`${left}${right ? `<w:r><w:tab/></w:r>${right}` : ""}`, { before, pr: '<w:tabs><w:tab w:val="right" w:pos="10800"/></w:tabs>' });
  const bullet = (s) => p(run(s), { before: bul, pr: '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' });
  p(run(m.name.toUpperCase(), { b: true, color: ac, size: Math.round(sz * 2.1) }), { end: mid });
  if (m.subtitle) p(gray(m.subtitle, { size: Math.round(sz * 1.2) }), { before: 30, end: mid });
  for (const line of contactLayout(m.contact)) if (line.length) p(line.map((k) => (k === "linkedin" || k === "portfolio" ? link(m.contact[k].trim()) : gray(m.contact[k], { size: small }))).join(gray(" | ", { size: small })), { before: 30, end: mid });
  if (m.summary) { head("Summary"); p(run(m.summary)); }
  if (m.skills.length) { head("Skills"); m.skills.forEach((s, i) => p(`${s.label ? run(`${s.label}: `, { b: true }) : ""}${run([s.items, s.suggestedItems].filter((x) => x?.trim()).join(", "))}`, { before: i ? bul : 0 })); }
  if (m.experience.length) { head("Experience"); m.experience.forEach((j, i) => { sides(run(j.title, { b: true }), j.dates && gray(j.dates), i ? job : 0); const at = [j.company, j.location].filter(Boolean).join(" | "); if (at) p(gray(at, { i: true })); j.bullets.forEach(bullet); }); }
  if (m.projects.length) { head("Projects"); m.projects.forEach((q, i) => { sides(run(q.name, { b: true }), q.tech && gray(q.tech), i ? job : 0); q.bullets.forEach(bullet); }); }
  if (m.education.length) { head("Education"); m.education.forEach((e, i) => { sides(run(e.degree, { b: true }), gray([e.school, e.dates].filter(Boolean).join(" | ")), i ? job : 0); if (e.detail) p(`${e.detailLabel ? run(`${e.detailLabel}: `, { b: true }) : ""}${run(e.detail)}`); }); }
  m.extras.forEach((x) => { head(x.label); x.lines.forEach((q) => (q.right ? sides(run(q.left, { b: true }), gray(q.right), 0) : p(run(q.left)))); });
  const type = (part, name) => `<Override PartName="/word/${part}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${name}+xml"/>`, xmlEsc = (s) => esc(s).replace(/"/g, "&quot;");
  return zip([
    file("[Content_Types].xml", `${TOP}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${type("document", "document.main")}${type("styles", "styles")}${type("numbering", "numbering")}</Types>`),
    file("_rels/.rels", `${TOP}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`),
    file("word/_rels/document.xml.rels", `${TOP}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rS" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rN" Type="${REL}/numbering" Target="numbering.xml"/>${links.map((u, i) => `<Relationship Id="L${i + 1}" Type="${REL}/hyperlink" Target="${xmlEsc(u)}" TargetMode="External"/>`).join("")}</Relationships>`),
    file("word/styles.xml", `${TOP}<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:sz w:val="${sz}"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`),
    file("word/numbering.xml", `${TOP}<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="225" w:hanging="225"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`),
    file("word/document.xml", `${TOP}<w:document xmlns:w="${W}" xmlns:r="${REL}"><w:body>${body.join("")}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="600" w:right="720" w:bottom="500" w:left="720" w:header="300" w:footer="300" w:gutter="0"/></w:sectPr></w:body></w:document>`),
  ]);
}
