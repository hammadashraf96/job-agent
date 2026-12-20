import { Cam, proj, fit, unproj, clamp, mk, solid, register, pointer, disposer, spring, stepS, boxer, line, flat, type Els, type Vec3 } from "../kit";

/* An application form: six fields, each with a box to tick. The pointer moves down the form and every
   field above it is filled in and ticked; when all six are done, Submit lights. */
const W = 80, D = 104, Z = 6, N = 6, ROW = 13, Y0 = 16;

export function form({ stage, svg }: Els) {
  const bag = disposer();
  const C = Cam(45, 0.5, 2.05);
  fit(C, [[-8, -8, 0], [W + 8, -8, 0], [-8, D + 8, 0], [W + 8, D + 8, 0], [0, 0, Z + 4]] as Vec3[], 200, 162);
  const P = proj(C), box = boxer(P, C);
  box(solid(svg), -8, -8, W + 8, D + 8, 0, 4, 5, 1.6);
  box(solid(svg), 0, 0, W, D, 4, Z, 1, 0.6);
  mk("path", { d: line(P, [[6, 8, Z], [44, 8, Z]]), class: "nf" }, svg);
  const rows = Array.from({ length: N }, (_, i) => {
    const y = Y0 + i * ROW;
    mk("path", { d: flat(P, [[6, y, Z], [14, y, Z], [14, y + 8, Z], [6, y + 8, Z]]), class: "nf" }, svg);
    mk("path", { d: line(P, [[20, y + 6, Z], [W - 6, y + 6, Z]]), class: "nf lo" }, svg);
    return { y, fill: mk("path", { class: "nf hi" }, svg), tick: mk("path", { class: "nf hi" }, svg), sp: spring(0, { eps: 0.004 }), len: 30 + ((i * 17) % 24) };
  });
  const submit = mk("g", {}, svg), sb = solid(submit);
  box(sb, W - 30, D - 14, W - 6, D - 6, Z, Z + 3, 1.5, 0.8);
  const draw = () => {
    let all = true;
    for (const r of rows) {
      const f = clamp(r.sp.x, 0, 1);
      r.fill.setAttribute("d", f < 0.02 ? "" : line(P, [[20, r.y + 3.5, Z], [20 + r.len * f, r.y + 3.5, Z]]));
      const t = clamp((f - 0.5) * 2, 0, 1), a: Vec3 = [7.5, r.y + 4.5, Z], b: Vec3 = [9.5, r.y + 6.8, Z], c: Vec3 = [13, r.y + 1.5, Z];
      r.tick.setAttribute("d", t < 0.02 ? "" : t < 0.4 ? line(P, [a, [a[0] + (b[0] - a[0]) * t / 0.4, a[1] + (b[1] - a[1]) * t / 0.4, Z]]) : line(P, [a, b, [b[0] + (c[0] - b[0]) * (t - 0.4) / 0.6, b[1] + (c[1] - b[1]) * (t - 0.4) / 0.6, Z]]));
      all = all && r.sp.t > 0.5;
    }
    sb.sil.classList.toggle("hi", all);
  };
  const loop = register(stage, (dt) => { let m = false; for (const r of rows) m = stepS(r.sp, dt) || m; draw(); return m; });
  bag.add(loop.unregister);
  const aim = (wy: number) => { rows.forEach((r) => { r.sp.t = r.y + 4 < wy ? 1 : 0; }); loop.wake(); };
  bag.add(pointer(stage, { move: (p) => { const [, wy] = unproj(C, p[0], p[1], Z); aim(clamp(wy, 0, D)); }, leave: () => aim(Y0 + ROW * 1.5) }));
  aim(Y0 + ROW * 1.5);
  bag.add(() => svg.replaceChildren());
  return bag.dispose;
}
