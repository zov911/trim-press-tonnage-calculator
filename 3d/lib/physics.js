// Press physics: pure functions, no three.js, so they can be unit-tested in Node.
//
// Conventions
//   theta  crank angle in radians, 0 = top dead centre (TDC), PI = bottom dead centre (BDC)
//   s      slide travel down from TDC (m);  h = stroke - s = height above BDC (m)
//   forces in kN unless the name ends in N; lengths in mm unless the name ends in M
//
// Sources for the rules of thumb used here: the standard slider-crank equations, the
// mechanical press "tonnage curve" (rated force is only available near BDC, torque-limited
// above the rating point), and common blanking practice (peak force = cut length x thickness
// x shear strength; cracks meet at 25-60 % of thickness; snap-through releases the energy
// stored in the stretched frame). Material data is the same table the calculator uses.

export const MPA_PER_KSI = 6.894757;
export const KN_PER_US_TON = 8.896443;
export const KN_PER_METRIC_T = 9.80665;

// Same shear strengths (MPa) as the Trim Press Tonnage Calculator (single source of truth there).
export const MATERIALS = [
  { id: "al1100", name: "Aluminum 1100-O", mpa: 62, color: "#c9d6e6" },
  { id: "al5052", name: "Aluminum 5052-H32", mpa: 117, color: "#b9c9dc" },
  { id: "al6061", name: "Aluminum 6061-T6", mpa: 207, color: "#aebfd4" },
  { id: "cu110", name: "Copper C110 1/2H", mpa: 185, color: "#d08a5a" },
  { id: "brass", name: "Brass C260 1/2H", mpa: 290, color: "#d7b45a" },
  { id: "mild", name: "Mild steel CS / A36", mpa: 345, color: "#9aa3ad" },
  { id: "hsla", name: "HSLA grade 50", mpa: 380, color: "#8a939e" },
  { id: "ss304", name: "Stainless 304 annealed", mpa: 483, color: "#c7ccd2" },
  { id: "dp600", name: "AHSS DP600", mpa: 480, color: "#9c8f93" },
  { id: "ss316h", name: "Stainless 316 1/2H", mpa: 620, color: "#bfc4ca" },
  { id: "dp980", name: "AHSS DP980", mpa: 785, color: "#8e7f86" },
  { id: "a380", name: "Aluminum A380 (die cast)", mpa: 190, color: "#a9b9cc" },
  { id: "zamak3", name: "Zinc Zamak 3 (die cast)", mpa: 214, color: "#b6bcc4" },
];

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ── Slider-crank kinematics ────────────────────────────────────────────────
// r = crank radius (half the stroke), L = connecting-rod (pitman) length, same units.
export function slideTravel(theta, r, L) {
  const sn = Math.sin(theta);
  return r * (1 - Math.cos(theta)) + L - Math.sqrt(L * L - r * r * sn * sn);
}
// ds/dtheta: slide travel per radian of crank (same units as r). Zero at TDC and BDC.
export function slideRate(theta, r, L) {
  const sn = Math.sin(theta), cs = Math.cos(theta);
  return r * sn + (r * r * sn * cs) / Math.sqrt(L * L - r * r * sn * sn);
}
export function heightAboveBDC(theta, r, L) {
  return 2 * r - slideTravel(theta, r, L);
}
// Crank angle on the down-stroke (0..PI) at which the slide is h above BDC. Bisection: h falls monotonically.
export function thetaAtHeight(h, r, L) {
  if (h >= 2 * r) return 0;
  if (h <= 0) return Math.PI;
  let a = 0, b = Math.PI;
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2;
    if (heightAboveBDC(m, r, L) > h) a = m; else b = m;
  }
  return (a + b) / 2;
}

// ── Mechanical press capacity (tonnage curve) ──────────────────────────────
// press = { ratedKN, ratingMm, strokeMm, rodMm }
// Below the rating point the frame limits force to the rated value. Above it the crankshaft,
// gears and clutch are the limit: they are sized for the torque that the rated force needs at the
// rating point, so the allowed force falls as the slide's mechanical advantage drops.
export function ratedTorqueNm(press) {
  const r = press.strokeMm / 2 / 1000, L = press.rodMm / 1000;
  const th = thetaAtHeight(press.ratingMm / 1000, r, L);
  return press.ratedKN * 1000 * slideRate(th, r, L);
}
export function capacityAt(hMm, press) {
  if (hMm <= press.ratingMm) return press.ratedKN;
  const r = press.strokeMm / 2 / 1000, L = press.rodMm / 1000;
  const v = slideRate(thetaAtHeight(hMm / 1000, r, L), r, L);
  return Math.min(press.ratedKN, ratedTorqueNm(press) / v / 1000);
}
export function capacityCurve(press, maxMm = 60, n = 120) {
  const out = [];
  for (let i = 0; i <= n; i++) { const h = (maxMm * i) / n; out.push([h, capacityAt(h, press)]); }
  return out;
}

// ── Blanking ───────────────────────────────────────────────────────────────
// Where the cracks from punch and die edges meet, as a fraction of thickness.
// Soft, ductile metals shear deep before they break; hard, strong ones break early.
export function fractureDepth(mpa) {
  return clamp(0.62 - mpa / 1900, 0.25, 0.6);
}
// Clearance per side as a fraction of thickness. ~8-12 % is the usual sweet spot for steel.
// Tight clearance raises force and leaves secondary shear; loose clearance rolls a burr.
export function clearanceFactor(c) {
  return 1 + clamp(0.1 - c, -0.06, 0.08) * 0.9;
}
export function clearanceVerdict(c, mpa) {
  const lo = mpa > 450 ? 0.1 : 0.06, hi = mpa > 450 ? 0.16 : 0.12;
  if (c < lo) return { ok: false, text: "Tight: secondary shear, faster punch wear, higher force" };
  if (c > hi) return { ok: false, text: "Loose: large burr and rollover, dished part" };
  return { ok: true, text: "Good: clean break, small burr" };
}
// Peak blanking force (kN) = cut length x thickness x shear strength x clearance factor
export function peakForceKN({ perimeterMm, tMm, mpa, clearance = 0.1 }) {
  return (perimeterMm * tMm * mpa * clearanceFactor(clearance)) / 1000;
}
// Force as a fraction of peak, vs penetration x = depth / thickness.
// Rises (elastic, then plastic shear) to the peak at xp, eases while the shear zone narrows,
// drops almost to zero when the cracks meet at xf (the "snap"), then only friction pushes the slug.
export function blankingShape(x, xf) {
  if (x <= 0) return 0;
  const xp = xf * 0.55;
  if (x < xp) { const u = x / xp; return 1 - (1 - u) * (1 - u); }
  if (x < xf) return 1 - 0.28 * ((x - xp) / (xf - xp));
  if (x < 1.15) return 0.04;   // push-through friction until the slug clears the die land
  return 0;
}
export function forceAtPenetration(pMm, job) {
  const x = pMm / job.tMm;
  return peakForceKN(job) * blankingShape(x, fractureDepth(job.mpa));
}
// Work of one cut (J) = integral of F over penetration
export function blankingWorkJ(job, n = 400) {
  const xf = fractureDepth(job.mpa), F = peakForceKN(job), end = 1.15;
  let w = 0;
  for (let i = 0; i < n; i++) {
    const a = (end * i) / n, b = (end * (i + 1)) / n;
    w += ((blankingShape(a, xf) + blankingShape(b, xf)) / 2) * (b - a);
  }
  return w * F * job.tMm;   // kN * mm = J
}

// ── Whole-job check against a press ────────────────────────────────────────
// contactMm: slide height above BDC at which the punch touches the sheet (= t + punch entry into die)
export function checkJob(job, press, contactMm) {
  const xf = fractureDepth(job.mpa);
  const curve = [];
  let worst = 0, worstAt = 0;
  for (let i = 0; i <= 200; i++) {
    const p = (job.tMm * 1.15 * i) / 200, h = contactMm - p;
    if (h < 0) break;
    const need = forceAtPenetration(p, job), cap = capacityAt(h, press);
    curve.push([h, need]);
    const ratio = need / cap;
    if (ratio > worst) { worst = ratio; worstAt = h; }
  }
  const peak = peakForceKN(job);
  const deflMm = peak / press.stiffnessKNmm;
  const storedJ = (peak * deflMm) / 2;                       // energy in the stretched frame
  const reverseFrac = clamp(0.4 * (1 - xf / 0.6) + 0.04, 0.03, 0.4); // indicative share of peak that rebounds
  return {
    peak, xf, curve, worstRatio: worst, worstAtMm: worstAt,
    workJ: blankingWorkJ(job), deflMm, storedJ,
    reverseKN: peak * reverseFrac, reverseOfRated: (peak * reverseFrac) / press.ratedKN,
  };
}

// ── Flywheel ───────────────────────────────────────────────────────────────
export const solidDiscInertia = (massKg, radiusM) => 0.5 * massKg * radiusM * radiusM;
export const spmToOmega = (spm) => (spm * 2 * Math.PI) / 60;
export const omegaToSpm = (w) => (w * 60) / (2 * Math.PI);
export const flywheelEnergyJ = (I, w) => 0.5 * I * w * w;
// Speed drop (fraction) after taking workJ out of a flywheel turning at w
export function slowdownAfter(I, w, workJ) {
  const e = flywheelEnergyJ(I, w) - workJ;
  return e <= 0 ? 1 : 1 - Math.sqrt(e / flywheelEnergyJ(I, w));
}

// Induction motor through a belt, modelled as a slip line capped at breakdown torque.
// Returns torque on the flywheel shaft (Nm).
export function motorTorque(w, w0, ratedNm, slip = 0.05) {
  const t = (ratedNm * (w0 - w)) / (slip * w0);
  return clamp(t, -ratedNm, 2.2 * ratedNm);
}
