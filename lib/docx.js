// Word files, read and written in the browser: a .docx is a zip of XML. Enough zip for that and no more.
const u8 = new TextEncoder(), txt = new TextDecoder();
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
/** The zip's files, still packed: [{ name, method, crc, size, data }] */
function unzip(buf) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength); let e = buf.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("That isn’t a Word .docx file.");
  const out = []; let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n--; ) {
    const nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), packed = v.getUint32(p + 20, true), from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    out.push({ name: txt.decode(buf.subarray(p + 46, p + 46 + nl)), method: v.getUint16(p + 10, true), crc: v.getUint32(p + 16, true), size: v.getUint32(p + 24, true), data: buf.subarray(from, from + packed) });
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
const open = async (f) => txt.decode(f.method === 8 ? await pipe(f.data, new DecompressionStream("deflate-raw")) : f.data);
const T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 8; k--; ) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n; });
const crc = (b) => { let c = ~0; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
export const file = (name, text) => { const data = u8.encode(text); return { name, method: 0, crc: crc(data), size: data.length, data }; };
export function zip(files) {
  const parts = [], dir = []; let at = 0;
  for (const f of files) {
    const name = u8.encode(f.name), head = (sig, extra) => { const h = new DataView(new ArrayBuffer(extra ? 46 : 30)); h.setUint32(0, sig, true); let o = 4; if (extra) { h.setUint16(o, 20, true); o += 2; } h.setUint16(o, 20, true); h.setUint16(o + 2, 0x800, true); h.setUint16(o + 4, f.method, true); h.setUint32(o + 6, 0x00210000, true); h.setUint32(o + 10, f.crc, true); h.setUint32(o + 14, f.data.length, true); h.setUint32(o + 18, f.size, true); h.setUint16(o + 22, name.length, true); if (extra) h.setUint32(42, at, true); return new Uint8Array(h.buffer); };
    dir.push(head(0x02014b50, true), name); const h = head(0x04034b50); parts.push(h, name, f.data); at += h.length + name.length + f.data.length;
  }
  const len = dir.reduce((n, d) => n + d.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, len, true); e.setUint32(16, at, true);
  return new Blob([...parts, ...dir, e.buffer], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}
const NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const paras = (d) => [...d.getElementsByTagNameNS(NS, "p")];
const said = (p) => [...p.getElementsByTagNameNS(NS, "*")].map((e) => (e.localName === "t" ? e.textContent : e.localName === "tab" && e.parentNode.localName === "r" ? "\t" : e.localName === "br" ? "\n" : "")).join("");
const xml = (s) => new DOMParser().parseFromString(s, "application/xml");
// numbered directly, or through a style such as List Bullet
const inList = (p) => p.getElementsByTagNameNS(NS, "numPr").length || /list|bullet/i.test(p.getElementsByTagNameNS(NS, "pStyle")[0]?.getAttributeNS(NS, "val") || "");
/** A .docx's text, one line per paragraph; list items get a bullet. */
export async function readDocx(buf) {
  const f = unzip(buf).find((x) => x.name === "word/document.xml"); if (!f) throw new Error("That isn’t a Word .docx file.");
  const d = xml(await open(f)), ps = paras(d), n = (tag) => d.getElementsByTagNameNS(NS, tag).length;
  return {
    text: ps.map((p) => (inList(p) && said(p).trim() ? "• " : "") + said(p)).join("\n").replace(/\n{3,}/g, "\n\n").trim(),
    meta: { kind: "docx", tables: n("tbl"), images: n("drawing") + n("pict"), boldList: ps.filter((p) => inList(p) && said(p).trim() && isBold([...p.getElementsByTagNameNS(NS, "r")].find((r) => r.textContent.trim()))).map((p) => said(p).slice(0, 100)) },
  };
}
const isBold = (r) => { const b = r?.getElementsByTagNameNS(NS, "b")[0]; return !!b && !/^(0|false)$/.test(b.getAttributeNS(NS, "val") || ""); };
const norm = (s) => s.replace(/^[•\-*–·▪]\s*/, "").replace(/\s+/g, " ").trim();
/** The same Word file with some lines swapped (Map old → new); fonts, spacing and everything else stay. */
export async function editDocx(buf, swaps) {
  const files = unzip(buf), i = files.findIndex((x) => x.name === "word/document.xml"), d = xml(await open(files[i])); let done = 0;
  const want = new Map([...swaps].map(([a, b]) => [norm(a), b]));
  for (const p of paras(d)) {
    const to = want.get(norm(said(p))), ts = [...p.getElementsByTagNameNS(NS, "t")]; if (to === undefined || !ts.length) continue;
    ts.forEach((t, k) => { t.textContent = k ? "" : to; }); ts[0].setAttribute("xml:space", "preserve"); done++;
  }
  files[i] = file("word/document.xml", new XMLSerializer().serializeToString(d));
  return { blob: zip(files), done };
}
export const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]).replace(/[^\t\n\r\x20-\uFFFD]/g, "");
/** A plain, clean Word file from text: capital or short stand-alone lines become headings, • lines hang. */
export function makeDocx(text) {
  const body = text.split("\n").map((l, i) => {
    const s = l.trim(), b = /^[•\-*–·▪]\s*/.test(s), h = !b && i > 0 && /^[A-Z][A-Z &/]{3,40}$/.test(s);
    const pr = b ? '<w:pPr><w:spacing w:after="60"/><w:ind w:left="300" w:hanging="200"/></w:pPr>' : h ? '<w:pPr><w:spacing w:before="200" w:after="60"/></w:pPr>' : '<w:pPr><w:spacing w:after="60"/></w:pPr>';
    const rp = `<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>${h || i === 0 && s.length < 60 ? "<w:b/>" : ""}<w:sz w:val="${i === 0 && s.length < 60 ? 32 : 21}"/></w:rPr>`;
    return `<w:p>${pr}<w:r>${rp}<w:t xml:space="preserve">${esc(b ? `• ${s.replace(/^[•\-*–·▪]\s*/, "")}` : s)}</w:t></w:r></w:p>`;
  }).join("");
  const top = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zip([
    file("[Content_Types].xml", `${top}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`),
    file("_rels/.rels", `${top}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`),
    file("word/document.xml", `${top}<w:document xmlns:w="${NS}"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1000" w:right="1080" w:bottom="1000" w:left="1080" w:header="700" w:footer="700" w:gutter="0"/></w:sectPr></w:body></w:document>`),
  ]);
}
/** A resume file → text. PDF.js is only fetched when a PDF is picked. */
export async function readResume(f) {
  if (f.size > 8e6) throw new Error("That file is over 8 MB. Try a smaller one, or paste the text.");
  const buf = new Uint8Array(await f.arrayBuffer());
  if (/\.docx$/i.test(f.name)) return { ...(await readDocx(buf)), docx: buf };
  if (/\.pdf$/i.test(f.name)) {
    const pdf = await import("../vendor/pdf.min.mjs"); pdf.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdf.worker.min.mjs", import.meta.url).href;
    const doc = await pdf.getDocument({ data: buf, isEvalSupported: false }).promise, out = []; let low = Infinity;
    for (let n = 1; n <= Math.min(doc.numPages, 8); n++) { let s = "", y; for (const it of (await (await doc.getPage(n)).getTextContent()).items) { if (it.str === undefined) continue; if (y !== undefined && Math.abs(it.transform[5] - y) > 3 && !s.endsWith("\n")) s += "\n"; s += it.str + (it.hasEOL ? "\n" : ""); if (it.str) y = it.transform[5]; if (it.str.trim()) low = Math.min(low, y); } out.push(s); }
    const text = joinWrapped(out.join("\n")); if (text.length < 80) throw new Error("No text found in that PDF; it may be a scan. Paste the text instead.");
    const tall = (await doc.getPage(1)).getViewport({ scale: 1 }).height;
    return { text, meta: { kind: "pdf", pages: doc.numPages, fill: doc.numPages === 1 && low < tall ? (tall - low) / tall : null } };
  }
  if (/\.(txt|md)$/i.test(f.name)) return { text: txt.decode(buf).trim(), meta: { kind: "text" } };
  throw new Error("Use a .docx, .pdf or .txt file.");
}
/** PDFs break one bullet over several lines: join a line to the bullet above it when it plainly carries on. */
export const joinWrapped = (s) => s.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).reduce((a, l) => { const last = a[a.length - 1]; if (last && /^[•\-*–·▪●]/.test(last) && !/^[•\-*–·▪●]/.test(l) && (/^[a-z(0-9]/.test(l) && !/[.!?]$/.test(last))) a[a.length - 1] = `${last} ${l}`; else a.push(l.replace(/^●/, "•")); return a; }, []).join("\n");
