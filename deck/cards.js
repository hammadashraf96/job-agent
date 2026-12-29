// What is on the cards: a practice deck to try, and the printing of any deck onto one sheet of pictures.
// A card is { title, sub, has: [true, false, ...] }: one entry per hole, true where the hole is cut open to the edge.
export const PRACTICE = {
  plate: "24 practice cards",
  holes: ["Python", "C++", "LabVIEW", "RF", "PCB design", "FPGA", "embedded firmware", "SQL", "Linux", "ATE"],
  cards: [
    ["Test engineer", "0 2 9"], ["Firmware engineer", "1 6 8"], ["RF engineer", "3 4"], ["Validation engineer", "0 2 3"], ["Hardware engineer", "4 5"], ["Test software developer", "0 1 8"],
    ["FPGA engineer", "5 1"], ["Data analyst", "0 7"], ["ATE test developer", "1 9 8"], ["Production test engineer", "2 7 9"], ["Embedded developer", "1 6 4"], ["RF test engineer", "0 3 2"],
    ["Board designer", "4"], ["Yield engineer", "0 7 9"], ["Systems engineer", "0 8"], ["Lab automation engineer", "0 2 7"], ["Antenna engineer", "3"], ["Product engineer", "7 9"],
    ["Verification engineer", "5 0 8"], ["Bring-up engineer", "0 6 4"], ["Radio firmware engineer", "3 6 1"], ["Quality engineer", "7"], ["Tools developer", "0 8 7"], ["Test fixture designer", "4 2"],
  ].map(([title, h]) => ({ title, sub: "Practice card", has: Array.from({ length: 10 }, (_, k) => h.split(" ").includes(String(k))) })),
};
const SHORT = { "embedded firmware": "firmware", "post-silicon validation": "post-silicon", "requirements verification": "verification", "statistics (SPC, Cpk)": "SPC, Cpk", "Verilog/SystemVerilog": "Verilog", "hardware-in-the-loop": "HIL", "BERT / high-speed I/O": "high-speed", "CAD (SolidWorks, NX)": "CAD", "manufacturing test": "mfg. test", "environmental test": "environment", "reliability (HALT/HASS)": "reliability", "characterization": "charact.", "spectrum analyzer": "spectrum", "signal integrity": "signal int.", "power electronics": "power elec.", "failure analysis": "failures", "machine learning": "ML", "test automation": "automation", "shell scripting": "shell", "lean / Six Sigma": "Six Sigma", "motors / controls": "controls", "data acquisition": "DAQ", "wire harnesses": "harnesses" };

export const CARD = { w: 5.2, h: 3.15 };
/** Where hole k of n sits on a card: from its middle, and from its bottom edge. */
export const hole = (k, n) => [((k + .5) / n - .5) * (CARD.w - .42) + .06, CARD.h - .3];

/** Prints every card. Returns two pictures laid out alike: the print, and what is cut away (black). */
export function print({ holes, cards, plate }, cell) {
  const cols = 5, rows = Math.ceil((cards.length + 1) / cols), cw = cell, ch = Math.round(cell * CARD.h / CARD.w), k = cw / CARD.w, n = holes.length;
  const page = () => { const c = document.createElement("canvas"); c.width = cw * cols; c.height = ch * rows; return c.getContext("2d"); }, ink = page(), cut = page(), face = '"Special Gothic", system-ui, sans-serif';
  const fit = (g, text, wide) => { while (text.length > 3 && g.measureText(text).width > wide) text = `${text.slice(0, -2).trimEnd()}…`; return text; };
  cards.forEach((card, i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch, at = (g) => { g.setTransform(k, 0, 0, k, x, y); };
    at(ink); ink.fillStyle = ["#ffffff", "#ffffff", "#e6efe9", "#ffffff", "#fbe9e2"][i % 5]; ink.fillRect(0, 0, CARD.w, CARD.h);
    // print: a line under the holes, the skill below each hole, the title, ruled lines
    const type = (size, weight, width = 100) => { ink.font = `${weight} ${size * 100}px ${face}`; ink.fontStretch = width < 85 ? "condensed" : "normal"; }, say = (t, px, py, wide, align = "left") => { ink.save(); ink.translate(px, py); ink.scale(.01, .01); ink.textAlign = align; ink.fillText(fit(ink, t, wide * 100), 0, 0); ink.restore(); };
    ink.fillStyle = "#12382d"; ink.strokeStyle = "#12382d";
    holes.forEach((name, h) => { type(.105, card.has[h] ? 700 : 400, 75); ink.globalAlpha = card.has[h] ? 1 : .5; say(SHORT[name] || name, hole(h, n)[0] + CARD.w / 2, .6, (CARD.w - .42) / n - .03, "center"); });
    ink.globalAlpha = 1; ink.lineWidth = .018; ink.beginPath(); ink.moveTo(.24, .73); ink.lineTo(CARD.w - .24, .73); ink.stroke();
    let size = .42; do type(size, 700); while (ink.measureText(card.title).width / 100 > CARD.w - .48 && (size -= .02) > .28); say(card.title, .24, 1.24, CARD.w - .48);
    type(.17, 400); say(card.sub, .24, 1.56, CARD.w - .48);
    ink.globalAlpha = .22; ink.lineWidth = .012; for (let l = 0; l < 4; l++) { ink.beginPath(); ink.moveTo(.24, 1.95 + l * .27); ink.lineTo(CARD.w - .24 - (l === 3 ? 1.6 : 0), 1.95 + l * .27); ink.stroke(); }
    ink.globalAlpha = .8; type(.15, 700); say(String(i + 1).padStart(2, "0"), CARD.w - .24, CARD.h - .16, 1, "right"); ink.globalAlpha = 1;
    // cut: round corners, one corner clipped, a hole per skill, open to the edge where the card has it
    at(cut); cut.fillStyle = "#fff"; cut.beginPath(); cut.moveTo(.34, 0); cut.lineTo(CARD.w - .09, 0); cut.arcTo(CARD.w, 0, CARD.w, .09, .09); cut.lineTo(CARD.w, CARD.h - .09); cut.arcTo(CARD.w, CARD.h, CARD.w - .09, CARD.h, .09); cut.lineTo(.09, CARD.h); cut.arcTo(0, CARD.h, 0, CARD.h - .09, .09); cut.lineTo(0, .34); cut.closePath(); cut.fill();
    cut.fillStyle = "#000"; card.has.forEach((open, h) => { const [hx, hy] = hole(h, n), cx = hx + CARD.w / 2, cy = CARD.h - hy; cut.beginPath(); cut.arc(cx, cy, .105, 0, 7); cut.fill(); if (open) { cut.beginPath(); cut.moveTo(cx - .1, cy); cut.lineTo(cx - .15, -.02); cut.lineTo(cx + .15, -.02); cut.lineTo(cx + .1, cy); cut.fill(); } });
  });
  // one more cell: the name plate on the front of the tray
  const x = (cards.length % cols) * cw, y = Math.floor(cards.length / cols) * ch; ink.setTransform(k, 0, 0, k, x, y); ink.fillStyle = "#fff"; ink.fillRect(0, 0, CARD.w, CARD.h); ink.fillStyle = "#12382d"; ink.translate(CARD.w / 2, .57); ink.scale(.01, .01); ink.font = `700 44px ${face}`; ink.fontStretch = "normal"; ink.textAlign = "center"; ink.fillText(plate, 0, 0);
  cut.setTransform(1, 0, 0, 1, 0, 0); cut.fillStyle = "#fff"; cut.fillRect(x, y, cw, ch);
  return { ink: ink.canvas, cut: cut.canvas, cell: (i) => [(i % cols) / cols, Math.floor(i / cols) / rows, 1 / cols, 1 / rows] };
}
