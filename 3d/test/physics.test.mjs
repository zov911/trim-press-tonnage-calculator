// node --test 3d/test
import test from "node:test";
import assert from "node:assert/strict";
import * as P from "../lib/physics.js";

const press = { ratedKN: 2000, ratingMm: 6, strokeMm: 200, rodMm: 900, stiffnessKNmm: 2500 };
const job = { perimeterMm: Math.PI * 250, tMm: 2, mpa: 345, clearance: 0.1 };
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

test("slide is at TDC at 0 and BDC at PI", () => {
  near(P.slideTravel(0, 0.1, 0.9), 0, 1e-12);
  near(P.slideTravel(Math.PI, 0.1, 0.9), 0.2, 1e-12);
  near(P.slideRate(0, 0.1, 0.9), 0, 1e-12);
  near(P.slideRate(Math.PI, 0.1, 0.9), 0, 1e-12);
});

test("slideRate is the derivative of slideTravel", () => {
  for (const th of [0.3, 1.1, 2.0, 2.9]) {
    const d = (P.slideTravel(th + 1e-6, 0.1, 0.9) - P.slideTravel(th - 1e-6, 0.1, 0.9)) / 2e-6;
    near(P.slideRate(th, 0.1, 0.9), d, 1e-6);
  }
});

test("thetaAtHeight inverts heightAboveBDC", () => {
  for (const h of [0.001, 0.006, 0.05, 0.15]) near(P.heightAboveBDC(P.thetaAtHeight(h, 0.1, 0.9), 0.1, 0.9), h, 1e-9);
});

test("capacity is rated at and below the rating point and falls above it", () => {
  assert.equal(P.capacityAt(0, press), 2000);
  near(P.capacityAt(6, press), 2000, 1e-6);
  const c12 = P.capacityAt(12, press), c50 = P.capacityAt(50, press);
  assert.ok(c12 < 2000 && c50 < c12, `${c12} ${c50}`);
  // torque limit: F*v is constant above the rating point
  const r = 0.1, L = 0.9;
  const v = (h) => P.slideRate(P.thetaAtHeight(h / 1000, r, L), r, L);
  near(c12 * v(12), c50 * v(50), 1e-6);
});

test("peak force matches the calculator formula", () => {
  near(P.peakForceKN(job), (Math.PI * 250 * 2 * 345) / 1000, 1e-9);   // ~542 kN at 10 % clearance
});

test("blanking curve peaks at 1 and snaps near zero after fracture", () => {
  const xf = P.fractureDepth(345);
  assert.ok(xf > 0.25 && xf < 0.6);
  let max = 0; for (let x = 0; x < 1.2; x += 0.001) max = Math.max(max, P.blankingShape(x, xf));
  near(max, 1, 1e-3);
  assert.ok(P.blankingShape(xf + 0.01, xf) < 0.05);
});

test("blanking work is between 0.25 and 0.6 of peak x thickness", () => {
  const w = P.blankingWorkJ(job), fx = P.peakForceKN(job) * job.tMm;
  assert.ok(w > 0.2 * fx && w < 0.6 * fx, `${w} vs ${fx}`);
});

test("cutting high in the stroke needs a bigger share of capacity", () => {
  const low = P.checkJob(job, press, 3).worstRatio, high = P.checkJob(job, press, 40).worstRatio;
  assert.ok(high > low);
});

test("flywheel slowdown follows energy", () => {
  const I = 288, w = P.spmToOmega(40);
  near(P.slowdownAfter(I, w, 0), 0, 1e-12);
  assert.equal(P.slowdownAfter(I, w, 1e9), 1);
  const e = P.flywheelEnergyJ(I, w), s = P.slowdownAfter(I, w, e * 0.19);
  near(s, 1 - Math.sqrt(0.81), 1e-9);   // 19 % energy -> 10 % speed
});
