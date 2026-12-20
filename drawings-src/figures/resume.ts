import { Cam, proj, fit, unproj, clamp, mk, solid, register, pointer, disposer, spring, stepS, boxer, line, flat, type Els, type Vec3 } from "../kit";

/* A resume on a desk pad: a photo, a name, and nine lines of experience. The lines under the pointer
   are rewritten to fit the job: they run out to the full width and light up, and the rest close up. */
const W = 72, D = 96, Z = 6, X0 = 8, FULL = W - 16;
const BASE = [50, 42, 54, 36, 48, 40, 28, 52, 38];

export function resume({ stage, svg }: Els) {
  const bag = disposer();
  const C = Cam(45, 0.5, 2.1);
  fit(C, [[-8, -8, 0], [W + 8, -8, 0], [-8, D + 8, 0], [W + 8, D + 8, 0], [0, 0, Z + 4]] as Vec3[], 200, 162);
  const P = proj(C), box = boxer(P, C);
  box(solid(svg), -8, -8, W + 8, D + 8, 0, 4, 5, 1.6);
  box(solid(svg), 0, 0, W, D, 4, Z, 1, 0.6);
  mk("path", { d: flat(P, [[X0, 7, Z], [X0 + 14, 7, Z], [X0 + 14, 23, Z], [X0, 23, Z]]), class: "nf" }, svg);
  mk("path", { d: line(P, [[X0 + 20, 11, Z], [X0 + 50, 11, Z]]), class: "nf" }, svg);
  mk("path", { d: line(P, [[X0 + 20, 18, Z], [X0 + 38, 18, Z]]), class: "nf lo" }, svg);
  const rows = BASE.map((len, i) => ({ y: 34 + i * 6.6, len, el: mk("path", { class: "nf lo" }, svg), sp: spring(len, { eps: 0.05 }) }));
  const draw = () => { for (const r of rows) { r.el.setAttribute("d", line(P, [[X0, r.y, Z], [X0 + r.sp.x, r.y, Z]])); r.el.classList.toggle("hi", r.sp.t > r.len + 1); r.el.classList.toggle("lo", r.sp.t <= r.len + 1); } };
  const loop = register(stage, (dt) => { let m = false; for (const r of rows) m = stepS(r.sp, dt) || m; draw(); return m; });
  bag.add(loop.unregister);
  const aim = (wy: number | null) => {
    for (const r of rows) r.sp.t = wy === null ? r.len : Math.abs(r.y - wy) < 10 ? FULL : r.len * 0.8;
    loop.wake();
  };
  bag.add(pointer(stage, { move: (p) => { const [, wy] = unproj(C, p[0], p[1], Z); aim(clamp(wy, 20, D + 10)); }, leave: () => aim(null) }));
  draw();
  bag.add(() => svg.replaceChildren());
  return bag.dispose;
}
