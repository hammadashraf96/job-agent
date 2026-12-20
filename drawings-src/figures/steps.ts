import { Cam, proj, fit, clamp, mk, solid, register, pointer, disposer, spring, stepS, boxer, line, type Els, type Vec3 } from "../kit";

/* Seven blocks for the seven states an application goes through, NEW to APPLIED, standing as a stair.
   The pointer moves along it, and every state up to there rises and lights: the tracker. */
const N = 7, BW = 12, GAP = 4, BD = 22, RISE = 5, LIFT = 8;

export function steps({ stage, svg }: Els) {
  const bag = disposer();
  const C = Cam(45, 0.5, 2.05);
  const len = N * (BW + GAP);
  fit(C, [[-6, -6, 0], [len + 2, -6, 0], [-6, BD + 6, 0], [len + 2, BD + 6, 0], [len, 0, 8 + N * RISE + LIFT]] as Vec3[], 200, 168);
  const P = proj(C), box = boxer(P, C);
  box(solid(svg), -6, -6, len + 2, BD + 6, 0, 3, 4, 1.4);
  const blocks = Array.from({ length: N }, (_, i) => { const g = mk("g", {}, svg); return { x: i * (BW + GAP), h: 8 + i * RISE, s: solid(g), mark: mk("path", { class: "nf lo" }, g), sp: spring(0, { eps: 0.02 }) }; });
  const draw = () => {
    for (const b of blocks) {
      const top = 3 + b.h + b.sp.x;
      box(b.s, b.x, 0, b.x + BW, BD, 3, top, 1.5, 0.8);
      b.mark.setAttribute("d", line(P, [[b.x + 3, BD / 2, top], [b.x + BW - 3, BD / 2, top]]));
      const on = b.sp.t > LIFT / 2;
      b.s.sil.classList.toggle("hi", on); b.mark.classList.toggle("lo", !on);
    }
  };
  const loop = register(stage, (dt) => { let m = false; for (const b of blocks) m = stepS(b.sp, dt) || m; draw(); return m; });
  bag.add(loop.unregister);
  const x0 = P(0, BD / 2, 0)[0], x1 = P(len, BD / 2, 0)[0];
  const aim = (k: number) => { blocks.forEach((b, i) => { b.sp.t = i < k ? LIFT : 0; }); loop.wake(); };
  bag.add(pointer(stage, { move: (p) => aim(Math.round(clamp((p[0] - x0) / (x1 - x0), 0, 1) * N)), leave: () => aim(2) }));
  aim(2);
  bag.add(() => svg.replaceChildren());
  return bag.dispose;
}
