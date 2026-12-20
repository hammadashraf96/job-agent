import { Cam, proj, fit, clamp, rad, mk, solid, register, pointer, disposer, spring, stepS, boxer, flat, hull, poly, type Els, type Vec3 } from "../kit";

/* A door in its frame. As the pointer nears, the door swings open toward you, and light falls on the
   floor through the doorway: signing in, and the session left open for the next run. */
const W = 40, T = 3, Z0 = 4, Z1 = 70, MAX = 105;

export function door({ stage, svg }: Els) {
  const bag = disposer();
  const C = Cam(45, 0.5, 2.15);
  fit(C, [[-14, -26, 0], [58, -26, 0], [-14, 52, 0], [58, 52, 0], [-6, 0, Z1 + 6], [46, 6, Z1 + 6]] as Vec3[], 200, 166);
  const P = proj(C), box = boxer(P, C);
  box(solid(svg), -14, -26, 58, 52, 0, Z0, 5, 1.6);
  const light = mk("path", { class: "nf lo" }, svg);
  box(solid(svg), -6, 0, 0, 6, Z0, Z1 + 6, 1, 0.5);
  box(solid(svg), W, 0, W + 6, 6, Z0, Z1 + 6, 1, 0.5);
  box(solid(svg), -6, 0, W + 6, 6, Z1, Z1 + 6, 1, 0.5);
  const leaf = mk("path", { class: "sil" }, svg), panel = mk("path", { class: "nf lo" }, svg), knob = mk("path", { class: "nf" }, svg);
  const sp = spring(0.12, { eps: 0.003 });
  const draw = () => {
    const a = rad(MAX * sp.x), u = [Math.cos(a), Math.sin(a)], n = [Math.sin(a), -Math.cos(a)];
    const h = [0, 3 + T];
    const at = (s: number, d: number, z: number): Vec3 => [h[0] + u[0] * s + n[0] * d, h[1] + u[1] * s + n[1] * d, z];
    const pts = [0, W].flatMap((s) => [0, T].flatMap((d) => [Z0, Z1].map((z) => P(...at(s, d, z)))));
    leaf.setAttribute("d", poly(hull(pts)));
    panel.setAttribute("d", flat(P, [at(6, 0, Z0 + 10), at(W - 6, 0, Z0 + 10), at(W - 6, 0, Z1 - 8), at(6, 0, Z1 - 8)]));
    const k: Vec3[] = []; for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; k.push(at(W - 5 + 1.6 * Math.cos(t), 0, 38 + 1.6 * Math.sin(t))); }
    knob.setAttribute("d", flat(P, k));
    const open = sp.x > 0.25;
    leaf.classList.toggle("hi", open);
    // the light through the doorway: a patch on the floor in front of the frame that widens as the door opens
    const w = W * clamp(sp.x / 0.8, 0, 1);
    light.setAttribute("d", w < 1 ? "" : flat(P, [[0, 6, Z0], [w, 6, Z0], [w + 8, 40, Z0], [8, 40, Z0]]));
    light.setAttribute("class", "nf " + (open ? "hi dash" : "lo"));
  };
  const loop = register(stage, (dt) => { const m = stepS(sp, dt); draw(); return m; });
  bag.add(loop.unregister);
  const c = P(W / 2, 3, (Z0 + Z1) / 2);
  bag.add(pointer(stage, { move: (p) => { sp.t = clamp((200 - Math.hypot(p[0] - c[0], p[1] - c[1])) / 140, 0, 1); loop.wake(); }, leave: () => { sp.t = 0.12; loop.wake(); } }));
  draw();
  bag.add(() => svg.replaceChildren());
  return bag.dispose;
}
