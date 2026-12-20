/* The kit every drawing here is built from. The drawings are original to this site; the engine underneath
   (projection, springs, the frame loop, pointer and play, the stylesheet) is Hairline's core, MIT licensed,
   by Lucas Marques: see vendor/hairline.LICENSE. */
import { inject } from "hairline/core/styles";
import { tour, LAP, type Tour } from "hairline/core/stage";
import { type Ring, type Projector, type Vec3 } from "hairline/core/iso";
export { Cam, proj, fit, rings, prism, facing, poly, open, seg, clamp, lerp, rad, unproj, circ, hull, type Vec2, type Vec3, type Projector, type Camera, type Ring } from "hairline/core/iso";
export { spring, stepS, type Spring } from "hairline/core/motion";
export { mk, solid, put, register, pointer, disposer, type Solid } from "hairline/core/stage";
export { LAP, type Tour };

export type Els = { stage: HTMLElement; svg: SVGSVGElement };
export type Engine = (els: Els) => () => void;
export type Options = { theme?: "auto" | "light" | "dark"; label?: string; play?: boolean };
export type Figure = { update(o: Options): void; destroy(): void };

const NS = "http://www.w3.org/2000/svg";

/** A drawing as a function of an element, the same shape as a Hairline figure: draw(el, options) gives { update, destroy }. */
export function define(id: string, label: string, engine: Engine, stops: Tour = LAP) {
  return (el: HTMLElement, o: Options = {}): Figure => {
    const doc = el.ownerDocument;
    inject(doc);
    const attrs: Record<string, string> = { "data-hairline": id, role: "img", "aria-label": o.label ?? label };
    if (o.theme === "dark" || o.theme === "light") attrs["data-hairline-theme"] = o.theme;
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    const svg = doc.createElementNS(NS, "svg") as SVGSVGElement;
    svg.setAttribute("viewBox", "0 0 400 320");
    svg.setAttribute("aria-hidden", "true");
    el.appendChild(svg);
    let playing = o.play ? tour(el, stops) : null; // the tour ticks before the engine, as in Hairline
    const stop = engine({ stage: el, svg });
    let dead = false;
    return {
      update(n) {
        if (dead) return;
        if (n.play !== undefined && n.play !== !!playing) { playing?.stop(); playing = n.play ? tour(el, stops) : null; }
        if (n.label) el.setAttribute("aria-label", n.label);
      },
      destroy() {
        if (dead) return;
        dead = true;
        playing?.stop();
        stop();
        svg.remove();
        for (const k in attrs) el.removeAttribute(k);
      },
    };
  };
}

/** A ring moved to (dx, dy). */
export const shift = (ring: Ring, dx: number, dy: number): Ring => ring.map((q) => ({ ...q, u: q.u + dx, v: q.v + dy }));
/** A closed flat shape through world points. */
export const flat = (P: Projector, pts: readonly Vec3[]) => "M" + pts.map((p) => { const q = P(p[0], p[1], p[2]); return q[0].toFixed(2) + " " + q[1].toFixed(2); }).join("L") + "Z";
/** An open line through world points. */
export const line = (P: Projector, pts: readonly Vec3[]) => "M" + pts.map((p) => { const q = P(p[0], p[1], p[2]); return q[0].toFixed(2) + " " + q[1].toFixed(2); }).join("L");
/** Smoothstep. */
export const ss = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

import { rings as _rings, prism as _prism, facing as _facing, type Camera } from "hairline/core/iso";
import { put as _put, type Solid } from "hairline/core/stage";
/** Draws a rounded block from (x0, y0, z0) to (x1, y1, z1) into a solid. */
export const boxer = (P: Projector, C: Camera) => {
  const front = _facing(C);
  return (s: Solid, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, r = 2, b = 1.2) => {
    const [ring, inner] = _rings(x0, y0, x1, y1, r, b);
    _put(s, _prism(P, front, ring, inner, z0, z1));
  };
};
