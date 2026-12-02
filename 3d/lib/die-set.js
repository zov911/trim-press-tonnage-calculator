// A compound-free, single-station blanking die (punch above, die below, spring stripper),
// built in metres at shut height: y = 0 is the bottom of the lower die shoe, the upper shoe's top
// face is SHUT (the die's shut height). Every component is its own part (a Group) so the assembly
// page can take it apart; the press page sorts them into an upper half (moves with the slide) and
// a lower half (bolted to the bolster).
//
// Dimensions are illustrative but proportioned like a real die set: 4 guide posts in ball/plain
// bushings, hardened backing plate behind the punch head, punch retainer, spring stripper on
// shoulder bolts, die block with a straight land and relief, blank drop-through hole in the shoe.
import { THREE, mat, mesh, part, holePlate, springGeo, capScrew } from "./stage.js";

export const DIE = {
  SHUT: 0.35,
  lowerShoe: [0.95, 0.08, 0.64], dieBlock: [0.56, 0.06, 0.46],
  upperShoe: [0.95, 0.08, 0.64], backing: [0.5, 0.015, 0.4], retainer: [0.5, 0.03, 0.4], stripper: [0.5, 0.025, 0.4],
  pins: [[-0.4, -0.24], [0.4, -0.24], [-0.4, 0.24], [0.4, 0.24]],
  springs: [[-0.2, -0.14], [0.2, -0.14], [-0.2, 0.14], [0.2, 0.14]],
  entry: 0.003,          // punch goes this far into the die at bottom dead centre
  stripperLead: 0.006,   // free stripper face sits this far below the punch tip
};
// derived heights (die-set coordinates, at shut)
DIE.dieTop = DIE.lowerShoe[1] + DIE.dieBlock[1];                 // 0.14  strip rests here
DIE.upperShoeBottom = DIE.SHUT - DIE.upperShoe[1];               // 0.27
DIE.backingBottom = DIE.upperShoeBottom - DIE.backing[1];         // 0.255
DIE.retainerBottom = DIE.backingBottom - DIE.retainer[1];         // 0.225
DIE.punchTip = DIE.dieTop - DIE.entry;                            // 0.137 at shut
DIE.punchLen = DIE.backingBottom - DIE.punchTip;                  // 0.118

const info = (g, data) => Object.assign(g.userData, data);

export function buildDieSet({ punchR = 0.11, stripT = 0.002, withStrip = true } = {}) {
  const D = DIE;
  const parts = {};
  const relief = (r) => r + 0.015;

  // ── lower half ──
  const lsMat = mat("darkSteel");
  const lowerShoe = part("lowerShoe", mesh(holePlate(D.lowerShoe[0], D.lowerShoe[2], D.lowerShoe[1], [[0, 0, relief(punchR)], ...D.pins.map(([x, z]) => [x, z, 0.026])], { r: 0.02 }), lsMat));
  info(lowerShoe, { half: "lower", label: "Lower die shoe", note: "bolted to the bolster",
    desc: "Thick steel plate clamped to the press bolster. Holds the guide posts and the die block, and has a relief hole so blanks can drop through to the chute below." });
  parts.lowerShoe = lowerShoe;

  const dbMat = mat("toolSteel");
  const dieBlockMesh = mesh(holePlate(D.dieBlock[0], D.dieBlock[2], D.dieBlock[1], [[0, 0, punchR + 0.0004]], { r: 0.012 }), dbMat, { pos: [0, D.lowerShoe[1], 0] });
  const dieBlock = part("dieBlock", dieBlockMesh);
  info(dieBlock, { half: "lower", label: "Die block (die button)", note: "hardened cutting edge",
    desc: "Hardened tool steel (D2 / A2, 58-62 HRC). Its hole is the blank size: the punch is made smaller by the clearance. A short straight land under the edge, then taper relief so blanks fall free." });
  parts.dieBlock = dieBlock;

  const pinMat = mat("steel");
  const pins = part("guidePins", ...D.pins.map(([x, z]) => mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.38, 28), pinMat, { pos: [x, 0.02 + 0.19, z] })));
  info(pins, { half: "lower", label: "Guide posts (pins)", note: "keep punch and die aligned",
    desc: "Four ground, hardened posts pressed into the lower shoe. They slide in bushings in the upper shoe so the punch enters the die on centre within a few microns, independent of slide gib wear." });
  parts.pins = pins;

  const lsc = new THREE.Group();
  for (const [x, z] of [[-0.22, -0.17], [0.22, -0.17], [-0.22, 0.17], [0.22, 0.17]]) {
    const s = capScrew(0.016, 0.1); s.rotation.x = Math.PI; s.position.set(x, -0.0, z); lsc.add(s);
  }
  const ld = mat("steel");
  for (const z of [-0.19, 0.19]) lsc.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.11, 12), ld, { pos: [0, 0.075, z] }));
  const lowerFasteners = part("lowerFasteners", lsc);
  info(lowerFasteners, { half: "lower", label: "Die screws + dowels", note: "from below the shoe",
    desc: "Socket head cap screws pull the die block down onto the shoe; two dowel pins locate it exactly, so it goes back in the same place after sharpening." });
  parts.lowerFasteners = lowerFasteners;

  // ── upper half ──
  const usMat = mat("darkSteel");
  const upperShoe = part("upperShoe", mesh(holePlate(D.upperShoe[0], D.upperShoe[2], D.upperShoe[1], D.pins.map(([x, z]) => [x, z, 0.041]), { r: 0.02 }), usMat, { pos: [0, D.upperShoeBottom, 0] }));
  info(upperShoe, { half: "upper", label: "Upper die shoe", note: "clamped to the slide",
    desc: "Clamped to the underside of the slide (ram). Everything above the strip hangs from it and rides up and down with the slide." });
  parts.upperShoe = upperShoe;

  const buMat = mat("brass");
  const bushings = part("bushings", ...D.pins.map(([x, z]) => mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.13, 28, 1, true), buMat, { pos: [x, D.SHUT - 0.065 + 0.01, z] })),
    ...D.pins.map(([x, z]) => mesh(new THREE.TorusGeometry(0.033, 0.008, 8, 28).rotateX(Math.PI / 2), buMat, { pos: [x, D.SHUT - 0.12, z] })));
  info(bushings, { half: "upper", label: "Guide bushings", note: "bronze, lubricated",
    desc: "Bronze-plated or ball-cage bushings pressed into the upper shoe. They ride on the guide posts; posts stay engaged through the whole stroke." });
  parts.bushings = bushings;

  const backing = part("backing", mesh(new THREE.BoxGeometry(D.backing[0], D.backing[1], D.backing[2]), mat("toolSteel"), { pos: [0, D.backingBottom + D.backing[1] / 2, 0] }));
  info(backing, { half: "upper", label: "Backing plate", note: "hardened, stops punch push-back",
    desc: "A hardened plate behind the punch head. Without it the punch head would hob (dent) into the softer shoe under hundreds of tonnes, and the punch would shorten." });
  parts.backing = backing;

  const retainerMesh = mesh(holePlate(D.retainer[0], D.retainer[2], D.retainer[1], [[0, 0, punchR + 0.003]], { r: 0.01 }), mat("steel"), { pos: [0, D.retainerBottom, 0] });
  const retainer = part("retainer", retainerMesh);
  info(retainer, { half: "upper", label: "Punch retainer", note: "holds the punch square",
    desc: "Steel plate with a pocket that grips the punch head and holds it square to the die. Screwed and dowelled to the upper shoe." });
  parts.retainer = retainer;

  const punchMat = mat("toolSteel");
  const punchBody = mesh(new THREE.CylinderGeometry(punchR, punchR, D.punchLen, 72), punchMat, { pos: [0, D.punchTip + D.punchLen / 2, 0] });
  const punchHead = mesh(new THREE.CylinderGeometry(punchR + 0.01, punchR + 0.01, 0.012, 72), punchMat, { pos: [0, D.backingBottom - 0.006, 0] });
  const punch = part("punch", punchBody, punchHead);
  info(punch, { half: "upper", label: "Punch", note: "the cutting tool",
    desc: "Hardened tool steel, ground to the blank size minus twice the clearance. Its sharp edge and the die edge start cracks from both sides of the sheet; when they meet, the blank breaks free." });
  parts.punch = punch;

  const sprMat = mat("spring");
  const sprLen = DIE.retainerBottom - (D.dieTop + stripT + D.stripper[1]);
  const springsInner = new THREE.Group();
  for (const [x, z] of D.springs) { const m = mesh(springGeo(0.018, 0.004, 1, 6), sprMat); m.position.set(x, 0, z); springsInner.add(m); }
  springsInner.position.y = D.dieTop + stripT + D.stripper[1];
  springsInner.scale.y = sprLen;
  const springs = part("springs", springsInner);
  info(springs, { half: "upper", label: "Stripper springs", note: "push the stripper down",
    desc: "Die springs (colour-coded by load) push the stripper plate down. On the up-stroke they hold the strip flat while the punch pulls out of it." });
  parts.springs = springs;

  const stripperMesh = mesh(holePlate(D.stripper[0], D.stripper[2], D.stripper[1], [[0, 0, punchR + 0.002]], { r: 0.01 }), mat("accent"));
  const stripperInner = new THREE.Group();
  stripperInner.add(stripperMesh);
  stripperInner.position.y = D.dieTop + stripT;
  const stripper = part("stripper", stripperInner);
  info(stripper, { half: "upper", label: "Stripper plate", note: "holds the strip down",
    desc: "Spring-loaded plate around the punch. It touches the strip first and clamps it flat, then strips the skeleton off the punch on the way up. Without it the strip would lift with the punch." });
  parts.stripper = stripper;

  const usc = new THREE.Group();
  for (const [x, z] of D.springs) { const s = capScrew(0.014, 0.1); s.position.set(x, D.SHUT, z); usc.add(s); }
  const bolts = [];
  for (const x of [-0.22, 0.22]) {
    const b = new THREE.Group();
    const m1 = mat("darkSteel");
    b.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 20), m1, { pos: [0, D.SHUT + 0.008, 0] }));
    const shank = mesh(new THREE.CylinderGeometry(0.01, 0.01, 1, 14), m1);
    b.add(shank);
    b.userData.shank = shank;
    b.position.x = x;
    usc.add(b);
    bolts.push(b);
  }
  const upperFasteners = part("upperFasteners", usc);
  info(upperFasteners, { half: "upper", label: "Retainer screws + stripper bolts", note: "shoulder bolts set stripper travel",
    desc: "Cap screws hold the retainer and backing plate to the shoe. Shoulder (stripper) bolts hang the stripper plate and set how far it can drop below the punch tip." });
  parts.upperFasteners = upperFasteners;

  let strip = null;
  if (withStrip) {
    const w = punchR * 2 + 0.06, len = 1.4, pitch = punchR * 2 + 0.02;
    const holes = [0, 1, 2].map((k) => [0, -k * pitch, punchR]);
    strip = part("strip", mesh(holePlate(w, len, stripT, holes, { r: 0.002 }), mat("sheet")));
    strip.children[0].position.y = D.dieTop;
    info(strip, { half: "lower", label: "Strip (workpiece)", note: "coil stock fed one pitch per hit",
      desc: "Sheet metal from a coil, fed one pitch per stroke. The punched-out disc is the blank (the product); what is left is the skeleton, which goes to scrap." });
    parts.strip = strip;
  }

  // Pose the spring-loaded stripper. `gap` = distance the upper half sits above shut (0 at BDC).
  // `surface` = top of whatever the stripper lands on (die-set coords); returns stripper face height.
  function poseStripper(gap, surface = D.dieTop + stripT) {
    const free = D.punchTip - D.stripperLead + gap;      // stripper face when hanging on its bolts
    const face = Math.max(free, surface);                  // pushed up once it lands on the strip
    stripperInner.position.y = face - gap;                 // stripper lives in the upper half's frame
    const top = face + D.stripper[1];
    springsInner.position.y = top - gap;
    springsInner.scale.y = Math.max(0.01, D.retainerBottom + gap - top);
    for (const b of bolts) {
      const a = D.SHUT, z = face - gap + D.stripper[1] * 0.5;
      b.userData.shank.scale.y = a - z; b.userData.shank.position.y = (a + z) / 2;
    }
    return face;
  }
  poseStripper(0);

  return { parts, poseStripper, punchR };
}
