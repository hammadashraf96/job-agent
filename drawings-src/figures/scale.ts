import { Cam, proj, fit, clamp, rad, mk, solid, register, pointer, disposer, spring, stepS, boxer, line, flat, circ, shift, rings, prism, facing, put, type Els, type Vec3 } from "../kit";

/* A balance: a job on one pan, your profile (a stack of sheets) on the other. The beam tips toward
   the side the pointer is on, and the lower pan lights: the screen weighing one against the other. */
const L = 48, PIV = 74, DROP = 34, PR = 15, MAX = 16;

export function scale({ stage, svg }: Els) {
  const bag = disposer();
  const C = Cam(45, 0.5, 2.05);
  const cx = 30, cy = 20;
  fit(C, [[cx - L - PR, cy, PIV - DROP - 12], [cx + L + PR, cy, PIV - DROP - 12], [0, 0, 0], [60, 40, 0], [cx, cy, PIV + 6], [cx - L, cy - PR, PIV - DROP]] as Vec3[], 200, 166);
  const P = proj(C), box = boxer(P, C), front = facing(C);

  const side = (sign: number) => {
    const g = mk("g", {}, svg);
    return { g, strings: mk("path", { class: "nf" }, g), pan: solid(g), load: solid(g), load2: solid(g), load3: solid(g), sign };
  };
  const left = side(-1); // farther: drawn first
  const base = solid(svg), post = solid(svg);
  box(base, 0, 0, 60, 40, 0, 6, 5, 1.6);
  box(post, cx - 3, cy - 3, cx + 3, cy + 3, 6, PIV, 1.5, 0.6);
  const beam = mk("path", { class: "sil" }, svg);
  const pivot = solid(svg);
  const right = side(1);

  const sp = spring(0, { eps: 0.01 });
  const draw = () => {
    const a = rad(sp.x), ca = Math.cos(a), sa = Math.sin(a);
    const end = (s: number): Vec3 => [cx + s * L * ca, cy, PIV - s * L * sa];
    const [l, r] = [end(-1), end(1)];
    beam.setAttribute("d", flat(P, [[l[0], cy - 1.6, l[2] + 1.6], [r[0], cy - 1.6, r[2] + 1.6], [r[0], cy + 1.6, r[2] - 1.6], [l[0], cy + 1.6, l[2] - 1.6]]));
    box(pivot, cx - 3.5, cy - 3.5, cx + 3.5, cy + 3.5, PIV - 2, PIV + 4, 3.5, 1);
    for (const sd of [left, right]) {
      const e = sd.sign < 0 ? l : r, pz = e[2] - DROP;
      const rim = [90, 210, 330].map((d) => [e[0] + PR * Math.cos(rad(d)), cy + PR * Math.sin(rad(d)), pz + 2] as Vec3);
      sd.strings.setAttribute("d", rim.map((p) => line(P, [e, p])).join(""));
      const ring = shift(circ(PR, 48), e[0], cy), inner = shift(circ(PR - 2, 48), e[0], cy);
      put(sd.pan, prism(P, front, ring, inner, pz, pz + 2));
      if (sd.sign < 0) { // the job: one posting
        box(sd.load, e[0] - 8, cy - 6, e[0] + 8, cy + 6, pz + 2, pz + 4, 1, 0.6);
        sd.load2.g.style.display = sd.load3.g.style.display = "none";
      } else { // the profile: a stack of three sheets
        [sd.load, sd.load2, sd.load3].forEach((s, i) => box(s, e[0] - 8 + i, cy - 6 + i, e[0] + 8 + i, cy + 6 + i, pz + 2 + i * 2.2, pz + 4 + i * 2.2, 1, 0.6));
      }
      const low = sd.sign * sp.x > 2;
      sd.pan.sil.classList.toggle("hi", low);
      sd.strings.classList.toggle("lo", !low);
    }
  };
  const loop = register(stage, (dt) => { const m = stepS(sp, dt); draw(); return m; });
  bag.add(loop.unregister);
  const mid = P(cx, cy, PIV)[0];
  bag.add(pointer(stage, { move: (p) => { sp.t = MAX * clamp((p[0] - mid) / 110, -1, 1); loop.wake(); }, leave: () => { sp.t = 0; loop.wake(); } }));
  draw();
  bag.add(() => svg.replaceChildren());
  return bag.dispose;
}
