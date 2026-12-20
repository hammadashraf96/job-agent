import { Cam, proj, fit, unproj, clamp, mk, solid, register, pointer, disposer, spring, stepS, boxer, line, type Els, type Vec3 } from "../kit";

/* A job board: twelve postings pinned to a slab. The postings near the pointer lift off the board,
   the nearest most, as the search picks them up. */
const BW = 132, BD = 92, BH = 8, CW = 26, CD = 18, GAP = 6, T = 2.4, LIFT = 18, R = 36;

export function jobs({ stage, svg }: Els) {
  const bag = disposer();
  const C = Cam(45, 0.5, 2);
  const ext: Vec3[] = [[0, 0, 0], [BW, 0, 0], [0, BD, 0], [BW, BD, 0], [0, 0, BH + LIFT + T], [BW, BD, BH + LIFT + T]];
  fit(C, ext, 200, 168);
  const P = proj(C), box = boxer(P, C);
  box(solid(svg), 0, 0, BW, BD, 0, BH, 5, 1.6);

  const cards: { x: number; y: number; s: ReturnType<typeof solid>; marks: SVGPathElement; sp: ReturnType<typeof spring> }[] = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    const x = 8 + c * (CW + GAP), y = 8 + r * (CD + 3);
    if (x + CW > BW - 4 || y + CD > BD - 4) continue;
    cards.push({ x, y, s: null!, marks: null!, sp: spring(0, { eps: 0.05 }) });
  }
  cards.sort((a, b) => a.x + a.y - (b.x + b.y)); // back to front
  for (const k of cards) { const g = mk("g", {}, svg); k.s = solid(g); k.marks = mk("path", { class: "nf lo" }, g); }

  const draw = () => {
    for (const k of cards) {
      const z = BH + k.sp.x, top = z + T;
      box(k.s, k.x, k.y, k.x + CW, k.y + CD, z, top, 1.5, 0.8);
      k.marks.setAttribute("d", line(P, [[k.x + 4, k.y + 5, top], [k.x + CW - 6, k.y + 5, top]]) + line(P, [[k.x + 4, k.y + 10, top], [k.x + CW - 12, k.y + 10, top]]) + line(P, [[k.x + 4, k.y + 14, top], [k.x + CW - 9, k.y + 14, top]]));
      const on = k.sp.t > LIFT * 0.45;
      k.s.sil.classList.toggle("hi", on); k.marks.classList.toggle("lo", !on);
    }
  };
  const loop = register(stage, (dt) => { let m = false; for (const k of cards) m = stepS(k.sp, dt) || m; draw(); return m; });
  bag.add(loop.unregister);
  const aim = (wx: number, wy: number) => {
    for (const k of cards) { const d = Math.hypot(k.x + CW / 2 - wx, k.y + CD / 2 - wy); k.sp.t = LIFT * clamp(1 - d / R, 0, 1) ** 1.4; }
    loop.wake();
  };
  bag.add(pointer(stage, { move: (p) => { const [wx, wy] = unproj(C, p[0], p[1], BH); aim(wx, wy); }, leave: () => aim(-999, -999) }));
  draw();
  bag.add(() => svg.replaceChildren());
  return bag.dispose;
}
