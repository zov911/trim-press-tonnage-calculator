// Exploded views for any three.js assembly: staged explode, x-ray, section cut, pinned labels
// with leader lines, and hover/click picking.
//
// Based on explode.js from open-3d-skills/exploded-view (MIT, (c) 2026 exploraX,
// https://github.com/Moh4696/open-3d-skills). Changes in this copy (zov911):
//   Exploder  `overlap` option (0 = strictly sequential stages), easeTo(target, dt) for slider/button driven motion, per-part spin at full explode
//             (userData.spin = [rx, ry, rz]), progressOf(part), and stage windows exposed as
//             stageRange(i) so a step list can play the real assembly order one stage at a time.
//   Labels    a part hidden by any ancestor hides its label (the original only checked the part),
//             setFocus(part), labels are clickable (onClick), and a compact mode for phones that
//             shows only the focused label as a caption instead of two columns.
//   Xray      optional per-call opacity and an `only` filter (x-ray a chosen set of parts).
//   Picker    ignores the click that ends an orbit drag (the original picked after every drag),
//             works with touch taps, and exposes setPart()/clear() for keyboard or list selection.
//
//   import { Exploder, Labels, Xray, Section, Picker } from "./explode.js";
//   const ex = new Exploder(motor, { axis: new THREE.Vector3(1, 0, 0) });   // parts = motor.children
//   ex.set(0.6);                                 // 0 = assembled, 1 = fully exploded
//   const labels = new Labels(document.querySelector(".labels"), camera, canvas);
//   labels.add(rotor, "Rotor", { anchor: [0, 0.4, 0] });
//   // every frame, after rendering: labels.update();
//
// Per-part options on part.userData:
//   explode: [x, y, z]  offset at full explosion (overrides the computed direction)
//   spin: [x, y, z]     extra rotation (radians) at full explosion, e.g. flip a plate to show its face
//   stage: n            parts with lower stages move first (outer shells before inner parts)
//   shell: true         an outer casing: x-ray makes it ghostly, the section cut opens it
import * as THREE from "three";

const smooth = (t) => t * t * (3 - 2 * t);
const _v = new THREE.Vector3(), _b = new THREE.Box3();

function shownInTree(o) {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

export class Exploder {
  // overlap: how much consecutive stages overlap (0.5 = next stage starts when the previous is half
  // done, the original behaviour; 0 = strictly one stage after another, best for step-by-step lists)
  constructor(root, { parts = null, axis = null, spread = 1, center = null, overlap = 0.5 } = {}) {
    this.root = root;
    this.overlap = overlap;
    this.parts = parts || [...root.children];
    root.updateMatrixWorld(true);
    const all = new THREE.Box3().setFromObject(root);
    const c = center ? new THREE.Vector3(...center) : all.getCenter(new THREE.Vector3());
    const size = all.getSize(new THREE.Vector3()).length();
    const stages = new Set();
    this.items = this.parts.map((p) => {
      const home = p.position.clone();
      const homeRot = p.rotation.clone();
      let off;
      if (p.userData.explode) off = new THREE.Vector3(...p.userData.explode);
      else {
        // away from the assembly centre (along `axis` if given), scaled by distance from it
        const pc = _b.setFromObject(p).getCenter(_v).clone();
        const d = pc.sub(c);
        if (axis) d.copy(axis).multiplyScalar(d.dot(axis));
        off = d.lengthSq() < 1e-8 ? new THREE.Vector3(0, size * 0.25, 0) : d.multiplyScalar(spread * 1.2);
        if (p.parent) off.applyQuaternion(p.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
      }
      const spin = p.userData.spin ? new THREE.Vector3(...p.userData.spin) : null;
      const stage = p.userData.stage ?? 0;
      stages.add(stage);
      return { p, home, homeRot, off, spin, stage, k: 0 };
    });
    this.stages = [...stages].sort((a, b) => a - b);
    this.t = 0;
  }

  // the slice of t in which stage index i moves (windows overlap by half, so outer parts lead)
  stageRange(i) {
    const n = this.stages.length, o = this.overlap;
    const w = n > 1 ? 1 / (n - (n - 1) * o) : 1;
    const start = n > 1 ? i * w * (1 - o) : 0;
    return [start, Math.min(1, start + w)];
  }

  set(t) {
    this.t = THREE.MathUtils.clamp(t, 0, 1);
    for (const it of this.items) {
      const [a, b] = this.stageRange(this.stages.indexOf(it.stage));
      it.k = smooth(THREE.MathUtils.clamp((this.t - a) / (b - a), 0, 1));
      it.p.position.copy(it.home).addScaledVector(it.off, it.k);
      if (it.spin) it.p.rotation.set(it.homeRot.x + it.spin.x * it.k, it.homeRot.y + it.spin.y * it.k, it.homeRot.z + it.spin.z * it.k);
    }
  }

  // critically damped approach toward a target; call every frame. Returns true while moving.
  easeTo(target, dt, rate = 3) {
    const d = target - this.t;
    if (Math.abs(d) < 1e-4) { if (d !== 0) this.set(target); return false; }
    const step = Math.sign(d) * Math.min(Math.abs(d), Math.max(Math.abs(d) * (1 - Math.exp(-rate * dt)), 0.15 * dt));
    this.set(this.t + step);
    return true;
  }

  progressOf(part) { return this.items.find((it) => it.p === part)?.k ?? 0; }
}

// HTML labels pinned to points on parts, laid out in two columns beside the model with
// leader lines, so they never cover the thing they name. Container must overlay the canvas.
export class Labels {
  constructor(container, camera, canvas, { margin = 24, gap = 6, compactBelow = 720, onClick = null } = {}) {
    Object.assign(this, { container, camera, canvas, margin, gap, compactBelow, onClick, items: [] });
    container.style.pointerEvents = "none";
    this.svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    Object.assign(this.svg.style, { position: "absolute", inset: "0", width: "100%", height: "100%", overflow: "visible" });
    container.appendChild(this.svg);
    this.caption = document.createElement("div");
    this.caption.className = "label-caption";
    container.appendChild(this.caption);
  }

  // ref: the part this label stands for (defaults to object). Pin to a moving inner pivot, report the part.
  add(object, text, { anchor = [0, 0, 0], note = "", ref = null } = {}) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "label";
    el.innerHTML = `<b></b>${note ? "<span></span>" : ""}`;
    el.querySelector("b").textContent = text;
    if (note) el.querySelector("span").textContent = note;
    Object.assign(el.style, { position: "absolute", left: "0", top: "0", whiteSpace: "nowrap", pointerEvents: "auto" });
    const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
    line.setAttribute("class", "leader");
    this.container.appendChild(el);
    this.svg.appendChild(line);
    const item = { object, ref: ref || object, el, line, text, note, anchor: new THREE.Vector3(...anchor), focus: false };
    el.addEventListener("click", () => this.onClick && this.onClick(item.ref));
    this.items.push(item);
    return item;
  }

  setFocus(part) { for (const it of this.items) it.focus = !!part && it.ref === part; }

  update() {
    const r = this.canvas.getBoundingClientRect();
    const compact = r.width < this.compactBelow;
    const mid = r.width / 2;
    const shown = [];
    let focused = null;
    for (const it of this.items) {
      _v.copy(it.anchor);
      it.object.localToWorld(_v);
      _v.project(this.camera);
      const visible = shownInTree(it.object) && _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05;
      if (it.focus && visible) focused = it;
      const show = visible && !compact;
      it.el.style.display = it.line.style.display = show ? "" : "none";
      if (!show) continue;
      it.sx = (_v.x * 0.5 + 0.5) * r.width;
      it.sy = (-_v.y * 0.5 + 0.5) * r.height;
      it.h = it.el.offsetHeight || 20;
      it.w = it.el.offsetWidth || 80;
      shown.push(it);
    }
    // phones: one caption for the focused part instead of two columns
    this.caption.style.display = compact && focused ? "" : "none";
    if (compact && focused) this.caption.innerHTML = `<b>${focused.text}</b>${focused.note ? `<span>${focused.note}</span>` : ""}`;
    // two columns; within each, keep the anchors' vertical order and push apart overlaps
    for (const left of [true, false]) {
      const col = shown.filter((it) => (it.sx < mid) === left).sort((a, b) => a.sy - b.sy);
      let y = this.margin;
      for (const it of col) { it.ly = Math.max(it.sy - it.h / 2, y); y = it.ly + it.h + this.gap; }
      const over = y - this.gap - (r.height - this.margin);
      if (over > 0) for (const it of col) it.ly -= over;   // shift the column up if it runs off
      for (const it of col) {
        const x = left ? this.margin : r.width - this.margin - it.w;
        it.el.style.transform = `translate(${x}px, ${it.ly}px)`;
        it.el.style.textAlign = left ? "left" : "right";
        const ex = left ? x + it.w + 6 : x - 6, ey = it.ly + it.h / 2;
        const bend = left ? ex + 18 : ex - 18;
        it.line.setAttribute("d", `M${ex},${ey} L${bend},${ey} L${it.sx},${it.sy}`);
        it.el.classList.toggle("focus", it.focus);
        it.line.classList.toggle("focus", it.focus);
      }
    }
  }
}

// X-ray: shells turn into faint, depth-sorted glass so the inside shows; other parts stay solid
export class Xray {
  constructor(root, { only = null } = {}) {
    this.mats = [];
    root.traverse((o) => {
      if (!o.isMesh) return;
      let shell = false;
      for (let p = o; p; p = p.parent) if (only ? only.includes(p) : p.userData.shell) shell = true;
      if (!shell) return;
      for (const m of [].concat(o.material)) if (!this.mats.find((e) => e.m === m)) this.mats.push({ m, opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite });
    });
    this.on = false;
  }
  set(on, opacity = 0.14) {
    this.on = on;
    for (const e of this.mats) {
      e.m.transparent = on || e.transparent;
      e.m.opacity = on ? opacity : e.opacity;
      e.m.depthWrite = on ? false : e.depthWrite;
      e.m.needsUpdate = true;
    }
  }
}

// Section cut: a clipping plane through the shells. renderer.localClippingEnabled must be true.
export class Section {
  constructor(root, normal = [0, 0, -1]) {
    this.plane = new THREE.Plane(new THREE.Vector3(...normal), 1e6);
    this.mats = new Set();
    root.traverse((o) => {
      if (!o.isMesh) return;
      let shell = false;
      for (let p = o; p; p = p.parent) if (p.userData.shell) shell = true;
      if (shell) for (const m of [].concat(o.material)) { m.clippingPlanes = [this.plane]; m.clipShadows = true; m.side = THREE.DoubleSide; this.mats.add(m); }
    });
  }
  // offset along the normal; Infinity (or null) switches the cut off
  set(offset) { this.plane.constant = offset == null || !isFinite(offset) ? 1e6 : offset; }
}

// Hover highlight and click/tap selection of whole parts. A drag (orbit) never counts as a click.
export class Picker {
  constructor(canvas, camera, parts, { onPick = null, onHover = null, color = "#ff8a3d", dragPx = 6 } = {}) {
    Object.assign(this, { canvas, camera, parts, onPick, onHover });
    this.ray = new THREE.Raycaster();
    this.hot = null;
    this.selected = null;
    this.glow = new THREE.Color(color);
    const pick = (e) => {
      const r = canvas.getBoundingClientRect();
      this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = this.ray.intersectObjects(this.parts, true).find((h) => shownInTree(h.object) && !(h.object.material?.opacity < 0.3));
      if (!hit) return null;
      let o = hit.object;
      while (o && !this.parts.includes(o)) o = o.parent;
      return o;
    };
    let down = null;
    canvas.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; });
    canvas.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const p = pick(e);
      if (p !== this.hot) { this.hot = p; this.refresh(); canvas.style.cursor = p ? "pointer" : ""; onHover && onHover(p); }
    });
    canvas.addEventListener("pointerup", (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > dragPx) return;
      this.setPart(pick(e));
    });
  }
  setPart(part) { this.selected = part; this.refresh(); this.onPick && this.onPick(part); }
  clear() { this.setPart(null); }
  refresh() {
    for (const p of this.parts) this.highlight(p, p === this.hot || p === this.selected);
  }
  highlight(part, on) {
    part?.traverse((o) => {
      if (!o.isMesh || !o.material.emissive) return;
      if (o.userData._em === undefined) o.userData._em = o.material.emissive.clone();
      if (on) o.material.emissive.copy(this.glow).multiplyScalar(0.3);
      else o.material.emissive.copy(o.userData._em);
    });
  }
}
