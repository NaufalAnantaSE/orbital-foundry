import type { CelestialBody, OrbitalElements } from "./types";
import { bodyRelativeState } from "./solarSystem";

const EPS = 1e-9;

/**
 * Analytical 2D Keplerian orbital elements from relative position (x, y)
 * and velocity (vx, vy) around `body`.
 */
export function computeOrbit(
  x: number,
  y: number,
  vx: number,
  vy: number,
  body: CelestialBody
): OrbitalElements {
  const mu = body.mu;
  const r = Math.hypot(x, y);
  const v2 = vx * vx + vy * vy;
  const h = x * vy - y * vx;

  // Eccentricity vector: e_vec = (v x h) / mu - r_hat
  // In 2D with h_z = h: v x h = (vy*h, -vx*h)
  const ex = (vy * h) / mu - x / Math.max(r, 1);
  const ey = (-vx * h) / mu - y / Math.max(r, 1);
  const e = Math.hypot(ex, ey);

  const specificEnergy = 0.5 * v2 - mu / Math.max(r, 1);
  const isEscape = specificEnergy >= 0;
  const semiMajorAxis =
    Math.abs(specificEnergy) < 1e-8 ? -1e15 : -mu / (2 * specificEnergy);

  const p = (h * h) / mu; // semi-latus rectum
  const rp = p / (1 + e);
  const ra = isEscape
    ? Number.POSITIVE_INFINITY
    : semiMajorAxis * (1 + Math.min(1, e));

  const periapsisAlt = rp - body.radius;
  const apoapsisAlt = isEscape ? Number.POSITIVE_INFINITY : ra - body.radius;

  const argumentOfPeriapsis =
    e > 1e-6 ? Math.atan2(ey, ex) : Math.atan2(y, x);

  const posAngle = Math.atan2(y, x);
  let trueAnomaly = posAngle - argumentOfPeriapsis;
  if (h < 0) trueAnomaly = -trueAnomaly;
  trueAnomaly = normalizeAngle(trueAnomaly);

  let meanAnomaly = 0;
  let period = Number.POSITIVE_INFINITY;
  if (!isEscape && semiMajorAxis > 0) {
    period = 2 * Math.PI * Math.sqrt((semiMajorAxis ** 3) / mu);
    const cosE = Math.max(
      -1,
      Math.min(1, (e + Math.cos(trueAnomaly)) / (1 + e * Math.cos(trueAnomaly)))
    );
    let E = Math.acos(cosE);
    if (trueAnomaly < 0) E = -E;
    meanAnomaly = E - e * Math.sin(E);
  } else if (isEscape && semiMajorAxis < 0) {
    const coshH = (e + Math.cos(trueAnomaly)) / Math.max(EPS, 1 + e * Math.cos(trueAnomaly));
    if (coshH >= 1) {
      let H = Math.acosh(coshH);
      if (trueAnomaly < 0) H = -H;
      meanAnomaly = e * Math.sinh(H) - H;
    }
  }

  const minSafeAlt = Math.max(500, body.atmosphereHeight);
  const isSuborbital = periapsisAlt < minSafeAlt;
  const isStableOrbit = !isEscape && !isSuborbital;

  return {
    bodyId: body.id,
    eccentricity: e,
    semiMajorAxis,
    apoapsisAlt,
    periapsisAlt,
    argumentOfPeriapsis,
    trueAnomaly,
    meanAnomaly,
    period,
    specificEnergy,
    angularMomentum: h,
    isEscape,
    isSuborbital,
    isStableOrbit
  };
}

export function normalizeAngle(a: number): number {
  let out = a % (2 * Math.PI);
  if (out > Math.PI) out -= 2 * Math.PI;
  if (out < -Math.PI) out += 2 * Math.PI;
  return out;
}

export interface OrbitPathSample {
  points: Array<{ x: number; y: number }>;
  apoapsisPos?: { x: number; y: number };
  periapsisPos?: { x: number; y: number };
  impactPos?: { x: number; y: number };
}

/**
 * Samples world coordinates along the predicted orbital trajectory around `body`,
 * clipped cleanly at terrain impact or SOI boundary.
 */
export function sampleOrbitPath(
  orbit: OrbitalElements,
  body: CelestialBody,
  segments = 180
): OrbitPathSample {
  const e = orbit.eccentricity;
  const mu = body.mu;
  const h = orbit.angularMomentum;
  const p = (h * h) / mu;
  const w = orbit.argumentOfPeriapsis;
  const dir = h >= 0 ? 1 : -1;

  if (p < 10) {
    return { points: [] };
  }

  const rp = p / (1 + e);
  const periapsisPos =
    rp > body.radius * 0.99 && rp < body.soiRadius
      ? { x: rp * Math.cos(w), y: rp * Math.sin(w) }
      : undefined;

  let apoapsisPos: { x: number; y: number } | undefined;
  if (!orbit.isEscape) {
    const ra = orbit.semiMajorAxis * (1 + e);
    if (ra < body.soiRadius && ra > body.radius) {
      apoapsisPos = {
        x: ra * Math.cos(w + Math.PI),
        y: ra * Math.sin(w + Math.PI)
      };
    }
  }

  const points: Array<{ x: number; y: number }> = [];
  let impactPos: { x: number; y: number } | undefined;

  if (!orbit.isEscape && orbit.periapsisAlt > 0 && orbit.apoapsisAlt + body.radius < body.soiRadius) {
    // Full closed ellipse
    for (let i = 0; i <= segments; i++) {
      const nu = (i / segments) * Math.PI * 2;
      const r = p / (1 + e * Math.cos(nu));
      const ang = w + dir * nu;
      points.push({ x: r * Math.cos(ang), y: r * Math.sin(ang) });
    }
    return { points, apoapsisPos, periapsisPos };
  }

  // Forward trajectory from current trueAnomaly until impact or SOI exit
  const maxNu = orbit.isEscape
    ? Math.acos(Math.max(-0.9999, -1 / Math.max(1.0001, e))) * 0.985
    : Math.PI * 2;

  const startNu = orbit.trueAnomaly;
  const span = orbit.isEscape ? Math.max(0.05, maxNu - startNu) : Math.PI * 2;
  const maxR = Number.isFinite(body.soiRadius) ? body.soiRadius : body.radius * 800;

  for (let i = 0; i <= segments; i++) {
    const nu = startNu + (i / segments) * span;
    const denom = 1 + e * Math.cos(nu);
    if (denom <= 0.0005) break;
    const r = p / denom;
    const ang = w + dir * nu;
    const px = r * Math.cos(ang);
    const py = r * Math.sin(ang);

    if (r <= body.radius && i > 0) {
      // Clamp to surface impact point
      impactPos = {
        x: body.radius * Math.cos(ang),
        y: body.radius * Math.sin(ang)
      };
      points.push(impactPos);
      break;
    }
    if (r > maxR && i > 0) {
      points.push({ x: maxR * Math.cos(ang), y: maxR * Math.sin(ang) });
      break;
    }
    points.push({ x: px, y: py });
  }

  return { points, apoapsisPos, periapsisPos, impactPos };
}

/**
 * Exact on-rails Kepler propagation for rock-solid Time Warp (up to 100,000x).
 */
export function propagateOnRails(
  x: number,
  y: number,
  vx: number,
  vy: number,
  body: CelestialBody,
  dt: number
): { x: number; y: number; vx: number; vy: number } {
  const orbit = computeOrbit(x, y, vx, vy, body);
  const e = orbit.eccentricity;
  const a = orbit.semiMajorAxis;
  const mu = body.mu;
  const w = orbit.argumentOfPeriapsis;
  const dir = orbit.angularMomentum >= 0 ? 1 : -1;

  if (!orbit.isEscape && a > 0 && Math.abs(orbit.angularMomentum) > 100) {
    const n = Math.sqrt(mu / (a * a * a));
    const M = normalizeAngle(orbit.meanAnomaly + n * dt);
    // Newton-Raphson for Kepler's equation M = E - e sin(E)
    let E = M + e * Math.sin(M);
    for (let iter = 0; iter < 8; iter++) {
      const f = E - e * Math.sin(E) - M;
      const fp = 1 - e * Math.cos(E);
      E -= f / Math.max(EPS, fp);
    }
    const cosE = Math.cos(E);
    const sinE = Math.sin(E);
    const sqrtOneMinusE2 = Math.sqrt(Math.max(0, 1 - e * e));
    const xOrb = a * (cosE - e);
    const yOrb = dir * a * sqrtOneMinusE2 * sinE;
    const r = a * (1 - e * cosE);
    const factor = Math.sqrt(mu * a) / Math.max(r, 1);
    const vxOrb = -factor * sinE;
    const vyOrb = dir * factor * sqrtOneMinusE2 * cosE;

    const cosW = Math.cos(w);
    const sinW = Math.sin(w);
    return {
      x: xOrb * cosW - yOrb * sinW,
      y: xOrb * sinW + yOrb * cosW,
      vx: vxOrb * cosW - vyOrb * sinW,
      vy: vxOrb * sinW + vyOrb * cosW
    };
  }

  // Hyperbolic / near-radial fallback: 4-step RK4
  let cx = x;
  let cy = y;
  let cvx = vx;
  let cvy = vy;
  const sub = 8;
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    const acc = (px: number, py: number) => {
      const r2 = px * px + py * py;
      const r3 = Math.max(1, r2 * Math.sqrt(r2));
      return { ax: (-mu * px) / r3, ay: (-mu * py) / r3 };
    };
    const k1a = acc(cx, cy);
    const k2a = acc(cx + 0.5 * h * cvx, cy + 0.5 * h * cvy);
    const k2vx = cvx + 0.5 * h * k1a.ax;
    const k2vy = cvy + 0.5 * h * k1a.ay;
    const k3a = acc(cx + 0.5 * h * k2vx, cy + 0.5 * h * k2vy);
    const k3vx = cvx + 0.5 * h * k2a.ax;
    const k3vy = cvy + 0.5 * h * k2a.ay;
    const k4a = acc(cx + h * k3vx, cy + h * k3vy);
    const k4vx = cvx + h * k3a.ax;
    const k4vy = cvy + h * k3a.ay;

    cx += (h / 6) * (cvx + 2 * k2vx + 2 * k3vx + k4vx);
    cy += (h / 6) * (cvy + 2 * k2vy + 2 * k3vy + k4vy);
    cvx += (h / 6) * (k1a.ax + 2 * k2a.ax + 2 * k3a.ax + k4a.ax);
    cvy += (h / 6) * (k1a.ay + 2 * k2a.ay + 2 * k3a.ay + k4a.ay);
  }
  return { x: cx, y: cy, vx: cvx, vy: cvy };
}

/**
 * Computes predicted closest approach distance to a target child body orbiting
 * the same parent SOI (e.g., Earth -> Moon transfer guidance!).
 */
export function estimateTargetApproach(
  x: number,
  y: number,
  vx: number,
  vy: number,
  soiBody: CelestialBody,
  targetBody: CelestialBody,
  missionTime: number
): { closestDist: number; timeToClosest: number; encounterPos?: { x: number; y: number } } | null {
  if (targetBody.parentId !== soiBody.id) return null;
  const orbit = computeOrbit(x, y, vx, vy, soiBody);
  const horizon = Number.isFinite(orbit.period)
    ? Math.min(orbit.period * 1.1, 45_000)
    : 20_000;
  const steps = 64;
  let bestDist = Number.POSITIVE_INFINITY;
  let bestT = 0;
  let bestPos: { x: number; y: number } | undefined;

  for (let i = 1; i <= steps; i++) {
    const dt = (i / steps) * horizon;
    const future = propagateOnRails(x, y, vx, vy, soiBody, dt);
    const rCraft = Math.hypot(future.x, future.y);
    if (rCraft < soiBody.radius) break;
    const bState = bodyRelativeState(targetBody, missionTime + dt);
    const d = Math.hypot(future.x - bState.x, future.y - bState.y);
    if (d < bestDist) {
      bestDist = d;
      bestT = dt;
      bestPos = { x: future.x, y: future.y };
    }
  }
  if (!Number.isFinite(bestDist)) return null;
  return { closestDist: bestDist, timeToClosest: bestT, encounterPos: bestPos };
}
