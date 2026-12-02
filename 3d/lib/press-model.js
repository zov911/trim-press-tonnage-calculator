// Straight-side, single-point mechanical stamping press (non-geared, flywheel on the crankshaft),
// built in metres from code. Every major component is a part (Group) that the Exploder can move;
// moving components carry an inner pivot that pose() drives, so explode and motion never fight.
//
// Power path: motor -> V-belt -> flywheel (stores energy) -> air friction clutch -> crankshaft
//   -> connecting rod (pitman) -> slide (ram) in gibs -> upper die.  Brake stops the crank at top.
// Forces close through the frame: slide -> crown -> tie rods -> bed -> bolster -> lower die.
import { THREE, mat, mesh, part, rbox, xCyl, holePlate, hull2 } from "./stage.js";
import { slideTravel } from "./physics.js";
import { buildDieSet, DIE } from "./die-set.js";

export const PG = {
  bedTop: 1.0, bolsterT: 0.12, r: 0.1, L: 0.9,
  slideH: 0.5, wristAbove: 0.4,
  crownBottom: 2.55, crownTop: 3.35,
  flyX: 1.38, flyR: 0.6,
};
PG.bolsterTop = PG.bedTop + PG.bolsterT;                       // 1.12
PG.slideBottomBDC = PG.bolsterTop + DIE.SHUT;                  // 1.47
PG.yc = PG.slideBottomBDC + PG.wristAbove + PG.L + PG.r;        // 2.87 crankshaft centre
PG.stroke = 2 * PG.r;

const info = (g, data) => Object.assign(g.userData, data);

export function buildPress({ punchR = 0.11, stripT = 0.002, withStrip = false } = {}) {
  const root = new THREE.Group();
  root.name = "press";
  const P = PG;
  const parts = {};

  // ── Bed: a box frame with a central opening for blanks and scrap to fall through ──
  const bedMat = mat("frame");
  const bed = part("bed",
    mesh(rbox(0.85, 0.95, 1.4, 0.03), bedMat, { pos: [-0.725, 0.525, 0] }),
    mesh(rbox(0.85, 0.95, 1.4, 0.03), bedMat, { pos: [0.725, 0.525, 0] }),
    mesh(rbox(0.6, 0.95, 0.4, 0.02), bedMat, { pos: [0, 0.525, -0.5] }),
    mesh(rbox(0.6, 0.2, 0.25, 0.02), bedMat, { pos: [0, 0.9, 0.575] }),
    mesh(new THREE.BoxGeometry(2.4, 0.05, 1.5), mat("darkSteel"), { pos: [0, 0.025, 0] }));
  info(bed, { label: "Bed", note: "base of the frame", stage: 3, explode: [0, -0.0, 0],
    desc: "The heavy base casting or weldment. It carries the bolster and the whole cutting load, and has an opening in the middle so blanks or slugs can fall through to a chute or conveyor." });
  parts.bed = bed;

  const bolster = part("bolster", mesh(holePlate(1.5, 1.25, P.bolsterT, [[0, 0, 0.2]], { r: 0.015 }), mat("darkSteel"), { pos: [0, P.bedTop, 0] }));
  for (const z of [-0.35, 0, 0.35]) bolster.add(mesh(new THREE.BoxGeometry(1.5, 0.004, 0.03), mat("rubber"), { pos: [0, P.bolsterTop + 0.001, z], shadow: false }));
  info(bolster, { label: "Bolster plate", note: "T-slots clamp the lower die", stage: 3, explode: [0, 0.0, 0.0],
    desc: "A thick precision-ground plate bolted to the bed. The lower die is clamped to it through T-slots. Its top face and the slide face must stay parallel under load." });
  parts.bolster = bolster;

  // ── Uprights (columns) with gibs ──
  const upMat = mat("frame");
  for (const s of [-1, 1]) {
    const up = part(s < 0 ? "uprightL" : "uprightR", mesh(rbox(0.34, P.crownBottom - P.bedTop, 0.9, 0.03), upMat, { pos: [s * 0.95, (P.crownBottom + P.bedTop) / 2, 0] }));
    info(up, { shell: true, label: s < 0 ? "Upright (left)" : "Upright (right)", note: "columns of the frame", stage: 0, explode: [s * 0.55, 0, 0],
      desc: "Side columns that tie the crown to the bed. In a straight-side press they take the load evenly, so the frame stretches less and the die stays parallel, unlike an open C-frame that yawns open." });
    parts[up.name] = up;
    if (s > 0) up.userData.label = "Upright (column)";
  }
  const gibMat = mat("brass");
  const gibs = part("gibs");
  for (const s of [-1, 1]) for (const z of [-0.33, 0.33]) gibs.add(mesh(new THREE.BoxGeometry(0.03, 1.0, 0.12), gibMat, { pos: [s * 0.765, 1.98, z] }));
  info(gibs, { label: "Gibs (slide guides)", note: "bronze wear strips", stage: 1, explode: [0, 0, 0.0],
    desc: "Adjustable bronze guides on the uprights. They keep the slide square and stop it tilting under off-centre loads. Worn gibs mean the punch can shift and chip the die." });
  parts.gibs = gibs;

  // ── Crown ──
  const crown = part("crown", mesh(rbox(2.3, P.crownTop - P.crownBottom, 1.2, 0.04), mat("frame"), { pos: [0, (P.crownTop + P.crownBottom) / 2, 0] }));
  info(crown, { shell: true, label: "Crown", note: "houses the crankshaft", stage: 0, explode: [0, 0.95, 0],
    desc: "The top of the frame. It holds the crankshaft bearings, and the cutting force pulls up on it through the connecting rod. Tie rods clamp it to the bed." });
  parts.crown = crown;

  const tieMat = mat("steel");
  const tie = part("tieRods");
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    tie.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, P.crownTop + 0.1 - 0.05, 18), tieMat, { pos: [sx * 0.95, (P.crownTop + 0.1 + 0.05) / 2, sz * 0.38] }));
    tie.add(mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.08, 6), mat("darkSteel"), { pos: [sx * 0.95, P.crownTop + 0.04, sz * 0.38] }));
  }
  info(tie, { label: "Tie rods", note: "pre-stressed, clamp the frame", stage: 1, explode: [0, 1.25, 0],
    desc: "Four steel rods run through the uprights and are heated and nutted so they shrink tight. The pre-load keeps the crown, uprights and bed clamped even at full tonnage." });
  parts.tieRods = tie;

  // ── Crankshaft (rotates about X) ──
  const crankPivot = new THREE.Group();
  crankPivot.position.set(0, P.yc, 0);
  const cMat = mat("steel");
  crankPivot.add(mesh(xCyl(0.09, 2.7), cMat, { pos: [0, 0, 0] }));
  for (const x of [-0.17, 0.17]) crankPivot.add(mesh(rbox(0.07, 0.36, 0.26, 0.03), mat("darkSteel"), { pos: [x, P.r * 0.5, 0] }));
  crankPivot.add(mesh(xCyl(0.08, 0.3), cMat, { pos: [0, P.r, 0] }));
  crankPivot.add(mesh(xCyl(0.012, 0.3), mat("red"), { pos: [0, P.r + 0.08, 0] }));
  const crank = part("crankshaft", crankPivot);
  info(crank, { label: "Crankshaft", note: "turns rotation into stroke", stage: 2, explode: [0, 0.6, 0],
    desc: "The eccentric throw (crank radius = half the stroke) turns rotation into up-and-down motion. Near the bottom it gives huge mechanical advantage, which is why a press is rated at a point just above bottom dead centre." });
  parts.crankshaft = crank;

  // ── Connecting rod (pitman) ──
  const rodPivot = new THREE.Group();
  const rMat = mat("darkSteel");
  rodPivot.add(mesh(new THREE.TorusGeometry(0.11, 0.045, 12, 32).rotateY(Math.PI / 2), rMat, {}));
  rodPivot.add(mesh(rbox(0.16, P.L - 0.2, 0.12, 0.03), rMat, { pos: [0, -P.L / 2, 0] }));
  rodPivot.add(mesh(xCyl(0.06, 0.22), mat("steel"), { pos: [0, -P.L, 0] }));
  rodPivot.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 20), mat("brass"), { pos: [0, -P.L + 0.16, 0] }));
  const rod = part("pitman", rodPivot);
  info(rod, { label: "Connecting rod (pitman)", note: "with shut-height screw", stage: 2, explode: [0, 0.3, 0.45],
    desc: "Links the crank pin to the slide. A threaded adjustment at its lower end raises or lowers the slide to set the shut height for each die, then is locked." });
  parts.pitman = rod;

  // ── Slide (ram) ──
  const slidePivot = new THREE.Group();
  slidePivot.add(mesh(rbox(1.5, P.slideH, 0.8, 0.03), mat("accent"), { pos: [0, P.slideBottomBDC + P.slideH / 2, 0] }));
  slidePivot.add(mesh(new THREE.BoxGeometry(1.52, 0.02, 0.82), mat("darkSteel"), { pos: [0, P.slideBottomBDC + 0.01, 0] }));
  const slide = part("slide", slidePivot);
  info(slide, { label: "Slide (ram)", note: "carries the upper die", stage: 2, explode: [0, 0.0, 0.0],
    desc: "The heavy block that moves up and down in the gibs. The upper die is clamped to its underside. Air counterbalance cylinders (not shown) carry its weight so the drive is not fighting gravity." });
  parts.slide = slide;

  // ── Flywheel, clutch, brake ──
  const flyPivot = new THREE.Group();
  flyPivot.position.set(P.flyX, P.yc, 0);
  const fMat = mat("frame", { color: "#4b525a" });
  flyPivot.add(mesh(new THREE.TorusGeometry(P.flyR - 0.06, 0.07, 14, 64).rotateY(Math.PI / 2), fMat));
  flyPivot.add(mesh(xCyl(P.flyR - 0.02, 0.16, 64), fMat, { pos: [0, 0, 0] }));
  for (const g of [0.06, 0.03, 0.0, -0.03, -0.06]) flyPivot.add(mesh(new THREE.TorusGeometry(P.flyR - 0.005, 0.008, 6, 72).rotateY(Math.PI / 2), mat("rubber"), { pos: [g, 0, 0], shadow: false }));
  flyPivot.add(mesh(xCyl(0.16, 0.22), mat("darkSteel")));
  flyPivot.add(mesh(new THREE.BoxGeometry(0.17, 0.08, 0.04), mat("accent"), { pos: [0.01, P.flyR - 0.15, 0] }));
  const fly = part("flywheel", flyPivot);
  info(fly, { label: "Flywheel", note: "stores the energy for each hit", stage: 1, explode: [0.75, 0, 0],
    desc: "A heavy wheel kept spinning by the motor. Each hit takes energy out of it and it slows down; the motor tops it back up before the next hit. The motor alone could never deliver the peak power of a cut." });
  parts.flywheel = fly;

  const clutch = part("clutch", mesh(xCyl(0.3, 0.09), mat("red"), { pos: [1.225, P.yc, 0] }), mesh(xCyl(0.32, 0.02), mat("darkSteel"), { pos: [1.27, P.yc, 0] }));
  info(clutch, { label: "Clutch", note: "air-engaged friction discs", stage: 1, explode: [0.4, 0, 0],
    desc: "Air pressure clamps friction discs to connect the spinning flywheel to the crankshaft. Releasing the air lets springs disengage it. It is interlocked with the brake so both can never be engaged at once." });
  parts.clutch = clutch;

  const brake = part("brake", mesh(xCyl(0.3, 0.1), mat("red"), { pos: [-1.22, P.yc, 0] }), mesh(rbox(0.12, 0.22, 0.2, 0.02), mat("darkSteel"), { pos: [-1.22, P.yc + 0.3, 0] }));
  info(brake, { label: "Brake", note: "spring-applied, fail-safe", stage: 1, explode: [-0.55, 0, 0],
    desc: "Springs apply it and air releases it, so losing air or power stops the slide. In single-stroke mode it stops the crank at top dead centre after every hit; a stop-time monitor checks it is not getting slow." });
  parts.brake = brake;

  // ── Motor + belt ──
  const motorMat = mat("motor");
  const motorY = 3.7, motorZ = -0.25;
  const motor = part("motor",
    mesh(xCyl(0.2, 0.5), motorMat, { pos: [0.85, motorY, motorZ] }),
    mesh(new THREE.BoxGeometry(0.55, 0.15, 0.4), mat("darkSteel"), { pos: [0.85, P.crownTop + 0.075, motorZ] }),
    mesh(xCyl(0.03, 0.28), mat("steel"), { pos: [1.24, motorY, motorZ] }),
    mesh(xCyl(0.1, 0.12), mat("steel"), { pos: [P.flyX, motorY, motorZ] }));
  for (let i = 0; i < 10; i++) motor.add(mesh(xCyl(0.205, 0.012), mat("darkSteel"), { pos: [0.65 + i * 0.045, motorY, motorZ], shadow: false }));
  info(motor, { label: "Main motor", note: "keeps the flywheel at speed", stage: 0, explode: [0.0, 1.55, 0],
    desc: "An induction motor that only has to replace the energy each hit takes from the flywheel, so it is far smaller than the peak cutting power would suggest. A variable-frequency drive sets strokes per minute." });
  parts.motor = motor;

  const pts = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    pts.push([P.yc + Math.cos(a) * (P.flyR + 0.01), Math.sin(a) * (P.flyR + 0.01)]);
    pts.push([motorY + Math.cos(a) * 0.11, motorZ + Math.sin(a) * 0.11]);
  }
  const loop = hull2(pts).map(([y, z]) => new THREE.Vector3(P.flyX, y, z));
  const belt = part("belt", mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop, true, "catmullrom", 0.05), 240, 0.018, 6, true), mat("rubber")));
  info(belt, { label: "V-belts", note: "motor to flywheel", stage: 0, explode: [0.45, 0.4, 0],
    desc: "A set of V-belts from the motor pulley to the flywheel rim. The size ratio is the first speed reduction." });
  parts.belt = belt;

  // ── Light curtain ──
  const lc = part("lightCurtain");
  for (const s of [-1, 1]) {
    lc.add(mesh(new THREE.BoxGeometry(0.05, 1.2, 0.05), mat("darkSteel"), { pos: [s * 0.82, 1.62, 0.8] }));
    lc.add(mesh(new THREE.BoxGeometry(0.012, 1.05, 0.012), mat("red", { emissive: "#ff2a1a", emissiveIntensity: 0.6 }), { pos: [s * 0.79, 1.62, 0.8], shadow: false }));
    lc.add(mesh(new THREE.BoxGeometry(0.09, 0.03, 0.12), mat("darkSteel"), { pos: [s * 0.82, 1.03, 0.73] }));
  }
  info(lc, { label: "Light curtain", note: "stops the stroke if a hand enters", stage: 0, explode: [0, 0, 0.6],
    desc: "Infrared beams across the die opening. Breaking them during the down-stroke drops the clutch and applies the brake. Its distance from the die is set by the press's measured stopping time." });
  parts.lightCurtain = lc;

  // ── Die set: lower half on the bolster, upper half under the slide ──
  const die = buildDieSet({ punchR, stripT, withStrip });
  const lowerDie = part("lowerDie"), upperDie = part("upperDie");
  const upperInner = new THREE.Group();
  upperDie.add(upperInner);
  for (const p of Object.values(die.parts)) {
    if (p.name === "strip") continue;
    (p.userData.half === "upper" ? upperInner : lowerDie).add(p);
  }
  lowerDie.position.y = P.bolsterTop;
  upperDie.position.y = P.bolsterTop;
  info(lowerDie, { label: "Lower die", note: "die block on a die shoe", stage: 3, explode: [0, 0, 0.0],
    desc: "Die shoe, guide posts and the hardened die block. It sets the outside shape of the blank. Open the Assembly page to take it apart piece by piece." });
  info(upperDie, { label: "Upper die", note: "punch, stripper, shoe", stage: 3, explode: [0, 0.18, 0],
    desc: "Upper shoe, backing plate, punch retainer, punch and spring stripper. It rides with the slide and is aligned to the lower die by the guide posts, not by the press." });
  parts.lowerDie = lowerDie;
  parts.upperDie = upperDie;
  if (die.parts.strip) parts.strip = die.parts.strip;

  root.add(...Object.values(parts).filter((p) => p.name !== "strip"));

  // pose by crank angle theta (0 = TDC) and flywheel angle
  const state = { theta: 0, gap: 0 };
  function pose(theta, flyAngle = theta, stripSurface) {
    state.theta = theta;
    const sn = Math.sin(theta);
    crankPivot.rotation.x = theta;
    rodPivot.position.set(0, P.yc + P.r * Math.cos(theta), P.r * sn);
    rodPivot.rotation.x = Math.asin((P.r * sn) / P.L);
    const gap = P.stroke - slideTravel(theta, P.r, P.L);   // height above BDC
    slidePivot.position.y = gap;
    upperInner.position.y = gap;
    state.gap = gap;
    flyPivot.rotation.x = flyAngle;
    die.poseStripper(gap, stripSurface);
    return gap;
  }
  pose(0);

  return { root, parts, pose, state, die, flyPivot, crankPivot };
}
