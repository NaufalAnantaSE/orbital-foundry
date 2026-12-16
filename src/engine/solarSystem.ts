import type { CelestialBody } from "./types";

/**
 * Scaled 1:20 SFS-style Solar System with real axial rotation, surface pressure,
 * local speed of sound, and exponential atmospheres:
 * - Earth R = 315 km, Karman line = 30 km, LEO speed ~1,650 m/s, eastward pad boost ~66 m/s
 * - Moon orbits Earth at 10,000 km (reachable in a few minutes with Time Warp!)
 * - Mercury, Venus, Earth, Mars orbit the Sun with real circular Kepler motion.
 */
function makeBody(
  raw: Omit<CelestialBody, "mu" | "angularSpeed">,
  parentMu: number
): CelestialBody {
  const mu = raw.surfaceGravity * raw.radius * raw.radius;
  const angularSpeed =
    raw.orbitRadius > 0 && parentMu > 0
      ? Math.sqrt(parentMu / (raw.orbitRadius * raw.orbitRadius * raw.orbitRadius))
      : 0;
  return { ...raw, mu, angularSpeed };
}

const SUN_G = 274.0;
const SUN_R = 34_800_000; // 34,800 km
const SUN_MU = SUN_G * SUN_R * SUN_R;

const SUN = makeBody(
  {
    id: "sun",
    name: "Sun",
    parentId: null,
    radius: SUN_R,
    surfaceGravity: SUN_G,
    orbitRadius: 0,
    initialAngle: 0,
    rotationRate: -0.000003,
    soiRadius: Number.POSITIVE_INFINITY,
    atmosphereHeight: 0,
    scaleHeight: 1,
    seaLevelDensity: 0,
    surfacePressureAtm: 0,
    soundSpeed: 0,
    surfaceColor: "#FBBF24",
    surfaceAccent: "#F59E0B",
    atmosphereColor: "rgba(251, 191, 36, 0.35)",
    atmosphereEdgeColor: "rgba(251, 191, 36, 0)",
    mapColor: "#FBBF24",
    terrainAmplitude: 0,
    terrainFreq: 0,
    summary: "Pusat gravitasi Tata Surya. Jangan jatuh terlalu dekat!"
  },
  0
);

const MERCURY = makeBody(
  {
    id: "mercury",
    name: "Mercury",
    parentId: "sun",
    radius: 122_000,
    surfaceGravity: 3.7,
    orbitRadius: 2_890_000_000,
    initialAngle: 0.7,
    rotationRate: -0.000012,
    soiRadius: 45_000_000,
    atmosphereHeight: 0,
    scaleHeight: 1,
    seaLevelDensity: 0,
    surfacePressureAtm: 0,
    soundSpeed: 0,
    surfaceColor: "#78716C",
    surfaceAccent: "#57534E",
    atmosphereColor: "rgba(0,0,0,0)",
    atmosphereEdgeColor: "rgba(0,0,0,0)",
    mapColor: "#A8A29E",
    terrainAmplitude: 80,
    terrainFreq: 42,
    summary: "Planet terdalam tanpa atmosfer (g = 3.7 m/s²). Butuh Δv tinggi & pendaratan propulsif."
  },
  SUN_MU
);

const VENUS = makeBody(
  {
    id: "venus",
    name: "Venus",
    parentId: "sun",
    radius: 302_500,
    surfaceGravity: 8.87,
    orbitRadius: 5_410_000_000,
    initialAngle: 2.35,
    rotationRate: 0.000008, // Real retrograde slow spin!
    soiRadius: 110_000_000,
    atmosphereHeight: 42_000,
    scaleHeight: 7_200,
    seaLevelDensity: 4.5,
    surfacePressureAtm: 3.67,
    soundSpeed: 410,
    surfaceColor: "#CA8A04",
    surfaceAccent: "#A16207",
    atmosphereColor: "rgba(250, 204, 21, 0.45)",
    atmosphereEdgeColor: "rgba(234, 179, 8, 0)",
    mapColor: "#EAB308",
    terrainAmplitude: 65,
    terrainFreq: 28,
    summary: "Atmosfer super pekat (3.67 atm, batas 42 km). Mudah mendarat dengan Heat Shield & parasut, sangat sulit lepas landas kembali."
  },
  SUN_MU
);

const EARTH = makeBody(
  {
    id: "earth",
    name: "Earth",
    parentId: "sun",
    radius: 315_000,
    surfaceGravity: 9.8,
    orbitRadius: 7_480_000_000,
    initialAngle: Math.PI / 2,
    rotationRate: -0.00021, // ~66 m/s eastward rotational boost at launchpad!
    soiRadius: 140_000_000,
    atmosphereHeight: 30_000,
    scaleHeight: 4_800,
    seaLevelDensity: 1.225,
    surfacePressureAtm: 1.0,
    soundSpeed: 340,
    surfaceColor: "#2F6B4F",
    surfaceAccent: "#1E4D38",
    atmosphereColor: "rgba(56, 189, 248, 0.55)",
    atmosphereEdgeColor: "rgba(14, 165, 233, 0)",
    mapColor: "#38BDF8",
    terrainAmplitude: 55,
    terrainFreq: 36,
    summary: "Planet asal (g = 9.8 m/s², atmosfer 30 km, LEO ~1,650 m/s). Miring ke kanan (timur) saat naik untuk memanfaatkan bonus rotasi Bumi."
  },
  SUN_MU
);

const MOON = makeBody(
  {
    id: "moon",
    name: "Moon",
    parentId: "earth",
    radius: 86_500,
    surfaceGravity: 1.62,
    orbitRadius: 10_000_000, // 10,000 km from Earth center
    initialAngle: 0.42, // Nice initial phase angle for transfer right after LEO!
    rotationRate: -0.000018,
    soiRadius: 2_200_000, // 2,200 km SOI
    atmosphereHeight: 0,
    scaleHeight: 1,
    seaLevelDensity: 0,
    surfacePressureAtm: 0,
    soundSpeed: 0,
    surfaceColor: "#94A3B8",
    surfaceAccent: "#64748B",
    atmosphereColor: "rgba(0,0,0,0)",
    atmosphereEdgeColor: "rgba(0,0,0,0)",
    mapColor: "#CBD5E1",
    terrainAmplitude: 110,
    terrainFreq: 54,
    summary: "Satelit alami Bumi tanpa atmosfer (g = 1.62 m/s²). Parasut tidak bekerja — wajib mendarat dengan mesin Retrograde & Landing Leg!"
  },
  EARTH.mu
);

const MARS = makeBody(
  {
    id: "mars",
    name: "Mars",
    parentId: "sun",
    radius: 169_500,
    surfaceGravity: 3.72,
    orbitRadius: 11_390_000_000,
    initialAngle: 1.92,
    rotationRate: -0.00018,
    soiRadius: 95_000_000,
    atmosphereHeight: 22_000,
    scaleHeight: 4_500,
    seaLevelDensity: 0.24,
    surfacePressureAtm: 0.19,
    soundSpeed: 240,
    surfaceColor: "#B45309",
    surfaceAccent: "#7C2D12",
    atmosphereColor: "rgba(251, 146, 60, 0.35)",
    atmosphereEdgeColor: "rgba(234, 88, 12, 0)",
    mapColor: "#F97316",
    terrainAmplitude: 130,
    terrainFreq: 40,
    summary: "Planet Merah (g = 3.72 m/s², atmosfer tipis 22 km). Cocok aerobraking + parasut ditambah sedikit dorongan mesin sebelum menyentuh tanah."
  },
  SUN_MU
);

const PHOBOS = makeBody(
  {
    id: "phobos",
    name: "Phobos",
    parentId: "mars",
    radius: 12_000,
    surfaceGravity: 0.14,
    orbitRadius: 1_450_000,
    initialAngle: 1.1,
    rotationRate: -0.00012,
    soiRadius: 240_000,
    atmosphereHeight: 0,
    scaleHeight: 1,
    seaLevelDensity: 0,
    surfacePressureAtm: 0,
    soundSpeed: 0,
    surfaceColor: "#78716C",
    surfaceAccent: "#44403C",
    atmosphereColor: "rgba(0,0,0,0)",
    atmosphereEdgeColor: "rgba(0,0,0,0)",
    mapColor: "#D6D3D1",
    terrainAmplitude: 140,
    terrainFreq: 18,
    summary: "Bulan kecil Mars bergravitasi sangat rendah (g = 0.14 m/s²). Hati-hati jangan terpental saat mendarat!"
  },
  MARS.mu
);

export const CELESTIAL_BODIES: CelestialBody[] = [
  SUN,
  MERCURY,
  VENUS,
  EARTH,
  MOON,
  MARS,
  PHOBOS
];

export const BODIES_BY_ID: Record<string, CelestialBody> = Object.fromEntries(
  CELESTIAL_BODIES.map((b) => [b.id, b])
);

export function getBody(id: string): CelestialBody {
  return BODIES_BY_ID[id] ?? EARTH;
}

export function getChildrenOf(bodyId: string): CelestialBody[] {
  return CELESTIAL_BODIES.filter((b) => b.parentId === bodyId);
}

/** Position & velocity of `body` relative to its immediate parent at mission time `t` */
export function bodyRelativeState(
  body: CelestialBody,
  t: number
): { x: number; y: number; vx: number; vy: number } {
  if (!body.parentId || body.orbitRadius === 0) {
    return { x: 0, y: 0, vx: 0, vy: 0 };
  }
  const theta = body.initialAngle + body.angularSpeed * t;
  const r = body.orbitRadius;
  const speed = r * body.angularSpeed;
  return {
    x: r * Math.cos(theta),
    y: r * Math.sin(theta),
    vx: -speed * Math.sin(theta),
    vy: speed * Math.cos(theta)
  };
}

/** Position & velocity of `body` in heliocentric (Sun-centered) coordinates at time `t` */
export function bodyHeliocentricState(
  body: CelestialBody,
  t: number
): { x: number; y: number; vx: number; vy: number } {
  if (!body.parentId) return { x: 0, y: 0, vx: 0, vy: 0 };
  const rel = bodyRelativeState(body, t);
  const parent = getBody(body.parentId);
  const pState = bodyHeliocentricState(parent, t);
  return {
    x: pState.x + rel.x,
    y: pState.y + rel.y,
    vx: pState.vx + rel.vx,
    vy: pState.vy + rel.vy
  };
}

/**
 * Velocity of a rotating planetary surface / co-rotating atmosphere at world offset (x, y)
 * relative to body center: v = omega × r = (-omega * y, omega * x).
 */
export function bodySurfaceVelocityAt(
  body: CelestialBody,
  x: number,
  y: number
): { vx: number; vy: number } {
  const w = body.rotationRate;
  return { vx: -w * y, vy: w * x };
}

/**
 * Deterministic terrain elevation offset (meters) at body-fixed polar angle `localTheta`.
 * Flat around Earth's launchpad (localTheta = PI/2) so rockets sit cleanly on the pad!
 */
export function terrainHeightAt(body: CelestialBody, localTheta: number): number {
  if (body.terrainAmplitude === 0) return 0;
  if (body.id === "earth") {
    let d = Math.abs(Math.atan2(Math.sin(localTheta - Math.PI / 2), Math.cos(localTheta - Math.PI / 2)));
    if (d < 0.004) return 0;
    const blend = Math.min(1, (d - 0.004) / 0.006);
    const raw =
      Math.sin(localTheta * body.terrainFreq) * 0.5 +
      Math.sin(localTheta * body.terrainFreq * 2.7 + 1.3) * 0.3 +
      Math.cos(localTheta * body.terrainFreq * 6.1) * 0.2;
    return Math.max(0, (raw + 0.5) * body.terrainAmplitude) * blend;
  }
  const raw =
    Math.sin(localTheta * body.terrainFreq) * 0.55 +
    Math.sin(localTheta * body.terrainFreq * 2.3 + 0.7) * 0.3 +
    Math.cos(localTheta * body.terrainFreq * 5.9 + 2.1) * 0.15;
  return (raw + 0.35) * body.terrainAmplitude;
}

/** Atmospheric density (kg/m^3) at altitude `alt` (m) above surface */
export function atmosphereDensity(body: CelestialBody, alt: number): number {
  if (body.atmosphereHeight <= 0 || alt >= body.atmosphereHeight) return 0;
  const h = Math.max(0, alt);
  const cutoff = Math.max(0, 1 - h / body.atmosphereHeight);
  return body.seaLevelDensity * Math.exp(-h / body.scaleHeight) * Math.min(1, cutoff * 4);
}

/** Atmospheric pressure in Earth atmospheres (atm) at altitude `alt` (m) */
export function atmospherePressureAtm(body: CelestialBody, alt: number): number {
  if (body.atmosphereHeight <= 0 || body.seaLevelDensity <= 0) return 0;
  return (atmosphereDensity(body, alt) / body.seaLevelDensity) * body.surfacePressureAtm;
}

/** Local speed of sound (m/s) accounting for upper-atmosphere temperature drop */
export function localSoundSpeed(body: CelestialBody, alt: number): number {
  if (body.soundSpeed <= 0 || body.atmosphereHeight <= 0 || alt >= body.atmosphereHeight) {
    return 0;
  }
  const frac = Math.max(0, Math.min(1, alt / body.atmosphereHeight));
  // Troposphere cools slightly (~14% lower speed of sound at high altitude)
  return body.soundSpeed * (1 - 0.14 * Math.min(1, frac * 1.6));
}
