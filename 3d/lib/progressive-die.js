// Four-station progressive die for the production-line model, in die-set coordinates
// (y = 0 bottom of the lower shoe, top of the upper shoe = DIE.SHUT, strip runs along +z).
//   S1 pierce two pilot holes · S2 form a dome (lower form post, upper pad) · S3 pierce the centre
//   hole · S4 blank the part out (it drops through the die). Pilots in later stations locate the
//   strip in the holes S1 made, so feed error does not add up.
import { THREE, mat, mesh, part, holePlate, springGeo } from "./stage.js";
import { DIE } from "./die-set.js";

export const PROG = {
  pitch: 0.13, stripW: 0.2, partR: 0.06, pilotR: 0.012, pilotX: 0.075, holeR: 0.016, domeR: 0.036, domeH: 0.014,
  stations: [-0.39, -0.26, -0.13, 0.0],   // z of S1..S4; S4 sits over the bolster hole
};
const info = (g, d) => Object.assign(g.userData, d);

export function buildProgressiveDie({ stripT = 0.002 } = {}) {
  const P = PROG, D = DIE, [s1, s2, s3, s4] = P.stations;
  const zc = (s1 + s4) / 2, len = s4 - s1 + 0.26;
  const lower = new THREE.Group(), upper = new THREE.Group();

  const pins = [[-0.27, zc - 0.4], [0.27, zc - 0.4], [-0.27, zc + 0.4], [0.27, zc + 0.4]];
  lower.add(mesh(holePlate(0.66, 0.96, D.lowerShoe[1], [[0, s4 - zc, P.partR + 0.012]], { r: 0.02 }), mat("darkSteel"), { pos: [0, 0, zc] }));
  const dbHoles = [[0, s3 - zc, P.holeR], [0, s4 - zc, P.partR + 0.0004]];
  for (const z of [s1, s3, s4]) for (const x of [-P.pilotX, P.pilotX]) dbHoles.push([x, z - zc, P.pilotR]);   // pierce at S1, pilot clearance at S3/S4
  lower.add(mesh(holePlate(0.34, len, D.dieBlock[1], dbHoles, { r: 0.01 }), mat("toolSteel"), { pos: [0, D.lowerShoe[1], zc] }));
  // S2 form post (the dome is pushed up into the upper pad)
  lower.add(mesh(new THREE.CylinderGeometry(P.domeR * 0.8, P.domeR * 0.9, 0.012, 32), mat("toolSteel"), { pos: [0, D.dieTop - 0.004, s2] }));
  // strip guide rails
  for (const s of [-1, 1]) lower.add(mesh(new THREE.BoxGeometry(0.014, 0.012, len), mat("brass"), { pos: [s * (P.stripW / 2 + 0.01), D.dieTop + 0.006, zc] }));
  for (const [x, z] of pins) lower.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.38, 20), mat("steel"), { pos: [x, 0.21, z] }));

  upper.add(mesh(holePlate(0.66, 0.96, D.upperShoe[1], pins.map(([x, z]) => [x, z - zc, 0.036]), { r: 0.02 }), mat("darkSteel"), { pos: [0, D.upperShoeBottom, zc] }));
  for (const [x, z] of pins) upper.add(mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.12, 20, 1, true), mat("brass"), { pos: [x, D.SHUT - 0.05, z] }));
  upper.add(mesh(new THREE.BoxGeometry(0.34, D.backing[1] + D.retainer[1], len), mat("steel"), { pos: [0, (D.retainerBottom + D.upperShoeBottom) / 2, zc] }));
  const pm = mat("toolSteel");
  const punch = (r, x, z, tip) => upper.add(mesh(new THREE.CylinderGeometry(r, r, D.retainerBottom - tip, 32), pm, { pos: [x, (D.retainerBottom + tip) / 2, z] }));
  punch(P.pilotR, -P.pilotX, s1, D.punchTip); punch(P.pilotR, P.pilotX, s1, D.punchTip);
  punch(P.holeR, 0, s3, D.punchTip);
  punch(P.partR, 0, s4, D.punchTip);
  // S2 forming pad, stops on the strip with the dome inside it; pilots at S3 and S4
  punch(P.domeR + 0.012, 0, s2, D.dieTop + stripT + 0.001);
  for (const z of [s3, s4]) for (const x of [-P.pilotX, P.pilotX]) punch(P.pilotR * 0.85, x, z, D.dieTop - 0.006);

  // spring stripper (its own frame so it can stay on the strip while the punches lift)
  const stripperInner = new THREE.Group();
  const sh = [[-P.pilotX, s1 - zc, P.pilotR + 0.002], [P.pilotX, s1 - zc, P.pilotR + 0.002], [0, s2 - zc, P.domeR + 0.014], [0, s3 - zc, P.holeR + 0.002], [0, s4 - zc, P.partR + 0.002]];
  for (const z of [s3, s4]) for (const x of [-P.pilotX, P.pilotX]) sh.push([x, z - zc, P.pilotR]);
  stripperInner.add(mesh(holePlate(0.3, len - 0.02, D.stripper[1], sh, { r: 0.008 }), mat("accent"), { pos: [0, 0, zc] }));
  const springs = new THREE.Group();
  for (const [x, z] of [[-0.12, s1 - 0.05], [0.12, s1 - 0.05], [-0.12, s4 + 0.05], [0.12, s4 + 0.05]]) springs.add(mesh(springGeo(0.016, 0.0035, 1, 6), mat("spring"), { pos: [x, 0, z] }));
  upper.add(stripperInner, springs);

  function pose(gap) {
    const free = D.punchTip - D.stripperLead + gap, surface = D.dieTop + stripT;
    const face = Math.max(free, surface);
    stripperInner.position.y = face - gap;
    const top = face + D.stripper[1];
    springs.position.y = top - gap;
    springs.scale.y = Math.max(0.01, D.retainerBottom + gap - top);
  }
  pose(0);

  const lowerPart = part("progLower", lower), upperPart = part("progUpper", upper);
  info(lowerPart, { label: "Progressive die (lower)", note: "4 stations, one pitch apart",
    desc: "Die block with the cutting holes of every station, a form post at station 2 and guide rails for the strip. Every stroke makes one finished part while each station works on a different pitch of strip." });
  info(upperPart, { label: "Progressive die (upper)", note: "punches + spring stripper",
    desc: "Pilot punches at S1, a forming pad at S2, the centre-hole punch at S3 and the blanking punch at S4. Bullet-nosed pilots enter the S1 holes first and pull the strip to the exact pitch before anything cuts." });
  return { lower: lowerPart, upper: upperPart, pose };
}
