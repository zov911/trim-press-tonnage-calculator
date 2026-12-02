// Studio stage shared by the three press pages: renderer, camera, orbit controls, product-shot
// lighting (RoomEnvironment reflections + one shadow-casting key light onto a shadow floor),
// ACES tone mapping, resize handling, camera fitting and a frame loop that sleeps when idle.
// Follows the rendering advice in open-3d-skills (threejs-scene, exploded-view).
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export { THREE };

export function createStage(canvas, { background = "#0c0c0c", target = [0, 1.6, 0], dir = [0.55, 0.32, 1], fov = 34, floorSize = 14 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  renderer.setClearColor(background, 1);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(fov, 1, 0.05, 200);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.target.set(...target);

  const key = new THREE.DirectionalLight("#fff3e0", 2.2);
  key.position.set(4, 8, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 6, bottom: -2, near: 0.5, far: 25 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const fill = new THREE.HemisphereLight("#dfe8ff", "#2a2418", 0.5);
  scene.add(fill);
  const rim = new THREE.DirectionalLight("#9fc2ff", 0.8);
  rim.position.set(-5, 4, -6);
  scene.add(rim);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(floorSize, floorSize), new THREE.ShadowMaterial({ opacity: 0.45 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const grid = new THREE.GridHelper(floorSize, floorSize * 2, "#2e2e2e", "#1c1c1c");
  grid.position.y = 0.001;
  grid.material.transparent = true;
  grid.material.opacity = 0.7;
  scene.add(grid);

  const view = { dir: new THREE.Vector3(...dir).normalize(), radius: 2.5, userMoved: false };
  controls.addEventListener("start", () => { view.userMoved = true; });

  let placed = false;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // on tall screens widen the vertical FOV so the horizontal view stays useful
    camera.fov = camera.aspect < 1 ? Math.min(70, fov / Math.max(camera.aspect, 0.55)) : fov;
    camera.updateProjectionMatrix();
    if (!view.userMoved) fit(view.radius, { keepDir: placed });
    placed = true;
  }

  // place the camera so a sphere of `radius` around the target fills the view
  function fit(radius = view.radius, { keepDir = false, dir: forceDir = null } = {}) {
    view.radius = radius;
    const vf = THREE.MathUtils.degToRad(camera.fov) / 2;
    const hf = Math.atan(Math.tan(vf) * camera.aspect);
    const d = radius / Math.sin(Math.min(vf, hf));
    const dir = forceDir || (keepDir ? camera.position.clone().sub(controls.target).normalize() : view.dir);
    camera.position.copy(controls.target).addScaledVector(dir, d);
    controls.maxDistance = Math.max(controls.maxDistance === Infinity ? 0 : controls.maxDistance, d * 2.2);
    controls.minDistance = radius * 0.35;
    controls.update();
  }

  // fly the orbit target, distance and (optionally) view direction smoothly (respects reduced motion)
  let flight = null;
  function flyTo(target, radius, secs = 1.1, dir = null) {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t1 = new THREE.Vector3(...target);
    const d0 = camera.position.clone().sub(controls.target).normalize();
    const d1 = dir ? new THREE.Vector3(...dir).normalize() : d0.clone();
    if (reduce) { controls.target.copy(t1); fit(radius, { dir: d1 }); return; }
    flight = { t0: controls.target.clone(), t1, r0: view.radius, r1: radius, d0, d1, k: 0, secs };
  }

  new ResizeObserver(resize).observe(canvas);
  resize();

  const tickers = new Set();
  const clock = new THREE.Clock();
  let afterRender = null;
  // one frame; also callable by hand (advance) for frame-exact recording or when the tab is in the background
  function frame(dt) {
    if (flight) {
      flight.k = Math.min(1, flight.k + dt / flight.secs);
      const e = flight.k * flight.k * (3 - 2 * flight.k);
      controls.target.lerpVectors(flight.t0, flight.t1, e);
      fit(flight.r0 + (flight.r1 - flight.r0) * e, { dir: flight.d0.clone().lerp(flight.d1, e).normalize() });
      if (flight.k >= 1) { view.dir.copy(flight.d1); flight = null; }
    }
    for (const f of tickers) f(dt);
    controls.update();
    renderer.render(scene, camera);
    afterRender && afterRender(dt);
  }
  renderer.setAnimationLoop(() => frame(Math.min(clock.getDelta(), 1 / 20)));

  return {
    THREE, renderer, scene, camera, controls, key, floor, grid, view, fit, flyTo, resize,
    onTick: (f) => tickers.add(f),
    advance: (secs, step = 1 / 30) => { for (let t = 0; t < secs; t += step) frame(step); },
    afterRender: (f) => { afterRender = f; },
  };
}

// ── Materials ──────────────────────────────────────────────────────────────
// Every part gets its own material instance (hover and x-ray change materials per part).
const PALETTE = {
  frame: { color: "#3b4148", metalness: 0.35, roughness: 0.55, clearcoat: 0.6, clearcoatRoughness: 0.35 },
  accent: { color: "#F5C100", metalness: 0.2, roughness: 0.45, clearcoat: 0.7, clearcoatRoughness: 0.3 },
  steel: { color: "#b9c0c8", metalness: 0.9, roughness: 0.32 },
  darkSteel: { color: "#5d646c", metalness: 0.85, roughness: 0.42 },
  toolSteel: { color: "#d6dbe0", metalness: 0.95, roughness: 0.22 },
  brass: { color: "#c9a24a", metalness: 0.9, roughness: 0.35 },
  rubber: { color: "#151515", metalness: 0.0, roughness: 0.85 },
  motor: { color: "#2f5d8a", metalness: 0.3, roughness: 0.5, clearcoat: 0.5 },
  red: { color: "#c0392b", metalness: 0.3, roughness: 0.5, clearcoat: 0.5 },
  spring: { color: "#d4a017", metalness: 0.7, roughness: 0.35 },
  sheet: { color: "#a9b1ba", metalness: 0.85, roughness: 0.38 },
  glass: { color: "#9fd3ff", metalness: 0, roughness: 0.1, transparent: true, opacity: 0.25 },
};
export function mat(kind, extra = {}) {
  return new THREE.MeshPhysicalMaterial({ ...(PALETTE[kind] || PALETTE.steel), ...extra });
}

// mesh helper: casts and receives shadows
export function mesh(geo, material, { pos = [0, 0, 0], rot = [0, 0, 0], shadow = true } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  return m;
}

export function part(name, ...children) {
  const g = new THREE.Group();
  g.name = name;
  if (children.length) g.add(...children);
  return g;
}

// rounded box (chamfered look without the cost of a real bevel)
export function rbox(w, h, d, r = 0.02, seg = 3) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const bev = Math.min(r * 0.6, d / 4);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: seg, curveSegments: seg * 2 });
  g.translate(0, 0, -(d - bev * 2) / 2);
  return g;
}

// cylinder lying along X
export function xCyl(r, len, seg = 40) {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  g.rotateZ(Math.PI / 2);
  return g;
}

// plate in the XZ plane with circular holes: outline [w, d], holes [[x, z, r], ...], thickness t (y up from 0)
export function holePlate(w, d, t, holes = [], { r = 0.01, outline = null } = {}) {
  const s = outline || new THREE.Shape();
  if (!outline) {
    const x = -w / 2, y = -d / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
    s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  }
  for (const [hx, hz, hr] of holes) {
    const h = new THREE.Path();
    h.absarc(hx, -hz, hr, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 48 });
  g.rotateX(-Math.PI / 2);   // shape XY -> XZ, extrude along +Y
  return g;
}

// helical compression spring along Y, from y=0 to y=len
export function springGeo(radius, wire, len, turns = 7) {
  const pts = [];
  const n = turns * 24;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, (i / n) * len, Math.sin(a) * radius));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, wire, 6, false);
}

// socket head cap screw pointing down (-Y), head on top at y=0
export function capScrew(d, len) {
  const g = new THREE.Group();
  const m1 = mat("darkSteel");
  const head = mesh(new THREE.CylinderGeometry(d * 0.75, d * 0.75, d, 20), m1, { pos: [0, d / 2, 0] });
  const shank = mesh(new THREE.CylinderGeometry(d / 2, d / 2, len, 16), m1, { pos: [0, -len / 2, 0] });
  const hex = mesh(new THREE.CylinderGeometry(d * 0.38, d * 0.38, d * 0.2, 6), mat("rubber"), { pos: [0, d * 0.92, 0] });
  g.add(head, shank, hex);
  return g;
}

// 2D convex hull (Andrew's monotone chain) for belts around pulleys
export function hull2(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

export const $ = (id) => document.getElementById(id);
