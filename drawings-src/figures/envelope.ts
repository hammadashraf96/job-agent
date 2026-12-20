import { Cam, proj, fit, clamp, rad, mk, solid, register, pointer, disposer, spring, stepS, boxer, line, flat, ss, type Els, type Vec3 } from "../kit";

/* An envelope lying flat. As the pointer nears, the flap swings up and back on its hinge, and once it
   is clear a letter rises out: the cover letter, written and on its way. */
const W = 84, D = 54, H = 5, FL = 32, LH = 46;

export function envelope({ stage, svg }: Els) {
  const bag = disposer();
  const C = Cam(45, 0.5, 2.15);
  fit(C, [[0, 0, 0], [W, 0, 0], [0, D, 0], [W, D, 0], [0, 6, H + LH], [W, 6, H + LH], [W / 2, -FL, H]] as Vec3[], 200, 166);
  const P = proj(C), box = boxer(P, C);
  const flap = mk("path", { class: "sil" }, svg);
  const letter = mk("g", {}, svg);
  const sheet = mk("path", { class: "sil" }, letter), words = mk("path", { class: "nf lo" }, letter);
  const body = mk("g", {}, svg);
  box(solid(body), 0, 0, W, D, 0, H, 1.5, 0.8);
  mk("path", { d: line(P, [[0, D, H], [W / 2, D * 0.45, H], [W, D, H]]), class: "nf lo" }, body);
  const sp = spring(0.2, { eps: 0.003 });
  let order = "";
  const draw = () => {
    const o = sp.x, a = rad(160 * ss(o / 0.6)), h = LH * ss((o - 0.45) / 0.55);
    const apex: Vec3 = [W / 2, FL * Math.cos(a), H + FL * Math.sin(a)];
    flap.setAttribute("d", flat(P, [[0, 0, H], [W, 0, H], apex]));
    const up = a > rad(70);
    flap.classList.toggle("hi", up);
    const want = up ? "open" : "shut";
    if (want !== order) { order = want; if (up) { svg.append(flap, letter, body); } else { svg.append(letter, body, flap); } }
    letter.style.display = h < 0.5 ? "none" : "";
    sheet.setAttribute("d", flat(P, [[6, 6, H - 2], [W - 6, 6, H - 2], [W - 6, 6, H + h], [6, 6, H + h]]));
    words.setAttribute("d", [0.8, 0.62, 0.44, 0.26].map((f, i) => line(P, [[14, 6, H + h * f], [W - 14 - (i % 2) * 18, 6, H + h * f]])).join(""));
  };
  const loop = register(stage, (dt) => { const m = stepS(sp, dt); draw(); return m; });
  bag.add(loop.unregister);
  const c = P(W / 2, D / 2, H);
  bag.add(pointer(stage, { move: (p) => { sp.t = clamp((190 - Math.hypot(p[0] - c[0], p[1] - c[1])) / 130, 0, 1); loop.wake(); }, leave: () => { sp.t = 0.2; loop.wake(); } }));
  draw();
  bag.add(() => svg.replaceChildren());
  return bag.dispose;
}
