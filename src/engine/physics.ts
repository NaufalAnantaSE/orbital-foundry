import type {
  CraftState,
  DebrisPiece,
  FlightPartState,
  FlightTelemetry,
  GameCheats,
  Milestone,
  Particle,
  PlacedPart,
  RocketBlueprint
} from "./types";
import { getEffectiveDims, getPartDef } from "./parts";
import {
  atmosphereDensity,
  atmospherePressureAtm,
  bodyRelativeState,
  bodySurfaceVelocityAt,
  getBody,
  getChildrenOf,
  localSoundSpeed,
  terrainHeightAt
} from "./solarSystem";
import {
  computeOrbit,
  estimateTargetApproach,
  normalizeAngle,
  propagateOnRails
} from "./orbit";
import { spaceAudio } from "./audio";

const G0 = 9.80665;
const CHUTE_SAFE_SPEED = 285; // m/s max safe deployment speed
const CHUTE_MAX_ALT = 3500; // meters

export interface VabStats {
  partCount: number;
  wetMass: number;
  dryMass: number;
  fuelMass: number;
  /** Sea-level thrust (1 atm) of stage 0 engines in kN */
  stage0ThrustAtm: number;
  /** Vacuum thrust of stage 0 engines in kN */
  stage0ThrustVac: number;
  /** Real sea-level Earth TWR */
  twr: number;
  /** Vacuum TWR */
  twrVac: number;
  estimatedDeltaV: number;
  comX: number;
  comY: number;
  copX: number;
  copY: number;
  aeroStable: boolean;
  hasCommand: boolean;
  /** UIDs of parts structurally connected to at least one Command module */
  connectedUids: string[];
  /** UIDs of floating/disconnected parts not attached to any Command module */
  disconnectedUids: string[];
  widthMeters: number;
  heightMeters: number;
}

/** Checks whether two VAB placed parts physically touch/overlap */
export function placedPartsTouch(a: PlacedPart, b: PlacedPart): boolean {
  const da = getPartDef(a.defId);
  const db = getPartDef(b.defId);
  const ea = getEffectiveDims(da, a.rotation);
  const eb = getEffectiveDims(db, b.rotation);
  const tol = 0.22;
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  const overlapX = dx <= (ea.w + eb.w) / 2 + tol;
  const overlapY = dy <= (ea.h + eb.h) / 2 + tol;
  const cornerOnly =
    dx > (ea.w + eb.w) / 2 - 0.05 && dy > (ea.h + eb.h) / 2 - 0.05;
  return overlapX && overlapY && !cornerOnly;
}

/** Returns connected vs disconnected part UIDs via BFS from all Command pods */
export function computeStructuralConnectivity(parts: PlacedPart[]): {
  connectedUids: string[];
  disconnectedUids: string[];
} {
  const seeds = parts.filter((p) => getPartDef(p.defId).isCommand);
  if (seeds.length === 0) {
    return {
      connectedUids: [],
      disconnectedUids: parts.map((p) => p.uid)
    };
  }
  const visited = new Set<string>(seeds.map((s) => s.uid));
  const queue: PlacedPart[] = [...seeds];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const other of parts) {
      if (visited.has(other.uid)) continue;
      if (placedPartsTouch(cur, other)) {
        visited.add(other.uid);
        queue.push(other);
      }
    }
  }
  const connectedUids: string[] = [];
  const disconnectedUids: string[] = [];
  for (const p of parts) {
    if (visited.has(p.uid)) connectedUids.push(p.uid);
    else disconnectedUids.push(p.uid);
  }
  return { connectedUids, disconnectedUids };
}

/** Computes real-time VAB engineering metrics (CoM, CoP, Sea-Level TWR, Tsiolkovsky Δv) */
export function analyzeBlueprint(parts: PlacedPart[]): VabStats {
  if (parts.length === 0) {
    return {
      partCount: 0,
      wetMass: 0,
      dryMass: 0,
      fuelMass: 0,
      stage0ThrustAtm: 0,
      stage0ThrustVac: 0,
      twr: 0,
      twrVac: 0,
      estimatedDeltaV: 0,
      comX: 0,
      comY: 0,
      copX: 0,
      copY: 0,
      aeroStable: true,
      hasCommand: false,
      connectedUids: [],
      disconnectedUids: [],
      widthMeters: 0,
      heightMeters: 0
    };
  }

  let dryMass = 0;
  let fuelMass = 0;
  let mx = 0;
  let my = 0;
  let copWeightSum = 0;
  let copXSum = 0;
  let copYSum = 0;
  let stage0ThrustVac = 0;
  let stage0ThrustAtm = 0;
  let allThrustVac = 0;
  let allThrustAtm = 0;
  let weightedIsp = 0;
  let hasCommand = false;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const part of parts) {
    const def = getPartDef(part.defId);
    const { w, h } = getEffectiveDims(def, part.rotation);
    const m = def.dryMass + (def.fuelCapacity ?? 0);
    dryMass += def.dryMass;
    fuelMass += def.fuelCapacity ?? 0;
    mx += part.x * m;
    my += part.y * m;

    // Aerodynamic pressure weighting for Center of Pressure (CoP):
    // Engine skirts/aft flares stabilize the tail; inline heat shields are shielded until exposed
    const isShieldedInline = def.isHeatShield && parts.length > 3;
    const baseAero = isShieldedInline
      ? 0.5
      : def.thrust
        ? (def.aeroArea ?? w * h * 0.5) * 2.1
        : (def.aeroArea ?? w * h * 0.45);
    const aeroW = baseAero * (0.4 + (isShieldedInline ? 0.35 : def.dragCoeff));
    copWeightSum += aeroW;
    copXSum += part.x * aeroW;
    copYSum += part.y * aeroW;

    if (def.isCommand) hasCommand = true;
    if (def.thrust) {
      const ispVac = def.ispVac ?? 285;
      const ispAtm = def.ispAtm ?? 250;
      const atmRatio = Math.max(0.02, ispAtm / Math.max(1, ispVac));
      const tAtm = def.thrust * atmRatio;
      allThrustVac += def.thrust;
      allThrustAtm += tAtm;
      weightedIsp += def.thrust * ispVac;
      if ((part.stage ?? 0) === 0) {
        stage0ThrustVac += def.thrust;
        stage0ThrustAtm += tAtm;
      }
    }
    minX = Math.min(minX, part.x - w / 2);
    maxX = Math.max(maxX, part.x + w / 2);
    minY = Math.min(minY, part.y - h / 2);
    maxY = Math.max(maxY, part.y + h / 2);
  }

  const wetMass = dryMass + fuelMass;
  const refAtm = stage0ThrustAtm > 0 ? stage0ThrustAtm : allThrustAtm;
  const refVac = stage0ThrustVac > 0 ? stage0ThrustVac : allThrustVac;
  const twr = wetMass > 0 ? refAtm / (wetMass * 9.8) : 0;
  const twrVac = wetMass > 0 ? refVac / (wetMass * 9.8) : 0;
  const avgIsp = allThrustVac > 0 ? weightedIsp / allThrustVac : 0;
  const sepCount = parts.filter((p) => getPartDef(p.defId).isSeparator).length;
  const stageFactor = 1 + Math.min(0.45, sepCount * 0.14);
  const estimatedDeltaV =
    avgIsp > 0 && dryMass > 0 && wetMass > dryMass
      ? avgIsp * G0 * Math.log(wetMass / dryMass) * stageFactor
      : 0;

  const comX = wetMass > 0 ? mx / wetMass : 0;
  const comY = wetMass > 0 ? my / wetMass : 0;
  const copX = copWeightSum > 0 ? copXSum / copWeightSum : comX;
  const copY = copWeightSum > 0 ? copYSum / copWeightSum : comY;

  const { connectedUids, disconnectedUids } = computeStructuralConnectivity(parts);

  return {
    partCount: parts.length,
    wetMass,
    dryMass,
    fuelMass,
    stage0ThrustAtm: refAtm,
    stage0ThrustVac: refVac,
    twr,
    twrVac,
    estimatedDeltaV,
    comX,
    comY,
    copX,
    copY,
    aeroStable: copY <= comY + 0.25,
    hasCommand,
    connectedUids,
    disconnectedUids,
    widthMeters: Math.max(0, maxX - minX),
    heightMeters: Math.max(0, maxY - minY)
  };
}

export interface SimulationState {
  craft: CraftState;
  debris: DebrisPiece[];
  particles: Particle[];
  missionTime: number;
  timeWarp: number;
  milestones: Milestone[];
  recentToast: { text: string; color: string; until: number } | null;
  lastGForce: number;
  lastDynPressure: number;
  peakMaxQKpa: number;
  lastMach: number;
  lastAoaDeg: number;
  lastChuteArmedWaiting: boolean;
}

export const INITIAL_MILESTONES: Milestone[] = [
  { id: "liftoff", title: "Liftoff!", subtitle: "Cleared Earth launchpad" },
  { id: "mach1", title: "Supersonic (Mach 1)", subtitle: "Broke the sound barrier" },
  { id: "alt_10km", title: "Upper Atmosphere", subtitle: "Passed 10 km altitude" },
  { id: "space", title: "Kármán Line", subtitle: "Entered Space (30 km)" },
  { id: "leo", title: "Low Earth Orbit", subtitle: "Achieved stable orbit (Pe > 30 km)" },
  { id: "moon_soi", title: "Lunar Encounter", subtitle: "Entered the Moon's SOI" },
  { id: "moon_orbit", title: "Lunar Orbit", subtitle: "Achieved stable Moon orbit" },
  { id: "moon_land", title: "Lunar Touchdown", subtitle: "Safely landed on the Moon" },
  { id: "mars_soi", title: "Mars Encounter", subtitle: "Entered Mars SOI" },
  { id: "earth_return", title: "Safe Recovery", subtitle: "Returned safely to Earth" }
];

export const TIME_WARP_STEPS = [1, 2, 5, 25, 100, 500, 2500, 10000, 50000];

export function recomputeCraftMassProps(craft: CraftState): {
  minLocalY: number;
  maxLocalY: number;
  shiftX: number;
  shiftY: number;
} {
  const alive = craft.parts.filter((p) => !p.destroyed);
  let dry = 0;
  let fuel = 0;
  let cap = 0;
  let mx = 0;
  let my = 0;
  let controllable = false;
  let maxActiveThrust = 0;

  for (const p of alive) {
    const def = getPartDef(p.defId);
    const m = def.dryMass + p.fuel;
    dry += def.dryMass;
    fuel += p.fuel;
    cap += p.fuelMax;
    mx += p.lx * m;
    my += p.ly * m;
    if (def.isCommand) controllable = true;
    if (def.thrust && p.engineOn) maxActiveThrust += def.thrust;
  }

  const total = Math.max(0.1, dry + fuel);
  const shiftX = mx / total;
  const shiftY = my / total;

  // Recenter part coordinates around new CoM, compute exact Moment of Inertia & CoP offset
  let minY = Infinity;
  let maxY = -Infinity;
  let maxR = 2;
  let moi = 0;
  let copW = 0;
  let copY = 0;
  for (const p of alive) {
    p.lx -= shiftX;
    p.ly -= shiftY;
    const def = getPartDef(p.defId);
    const { w, h } = getEffectiveDims(def, p.rotation);
    const m = def.dryMass + p.fuel;
    // Exact parallel-axis theorem: I = sum(m_i * (r_i^2 + (w^2 + h^2) / 12))
    moi += m * (p.lx * p.lx + p.ly * p.ly + (w * w + h * h) / 12);

    const legExt = def.isLandingLeg ? p.deployProgress * 2.1 : 0;
    minY = Math.min(minY, p.ly - h / 2 - legExt);
    maxY = Math.max(maxY, p.ly + h / 2);
    maxR = Math.max(maxR, Math.hypot(p.lx, p.ly) + Math.max(w, h) * 0.5);

    const solarDragBonus = def.isSolar ? 1 + p.deployProgress * 2.5 : 1;
    const isShieldedInline = def.isHeatShield && alive.length > 3;
    const baseAero = isShieldedInline
      ? 0.5
      : def.thrust
        ? (def.aeroArea ?? w * h * 0.5) * 2.1
        : (def.aeroArea ?? w * h * 0.45);
    const aw = baseAero * (0.4 + (isShieldedInline ? 0.35 : def.dragCoeff)) * solarDragBonus;
    copW += aw;
    copY += p.ly * aw;
  }

  craft.totalMass = total;
  craft.dryMass = dry;
  craft.fuelMass = fuel;
  craft.fuelCapacity = cap;
  craft.momentOfInertia = Math.max(12, moi);
  craft.copLocalY = copW > 0 ? copY / copW : 0;
  craft.controllable = controllable;
  craft.maxActiveThrust = maxActiveThrust;
  craft.boundingRadius = maxR;

  return {
    minLocalY: Number.isFinite(minY) ? minY : -1,
    maxLocalY: Number.isFinite(maxY) ? maxY : 1,
    shiftX,
    shiftY
  };
}

export function createSimulationFromBlueprint(
  blueprint: RocketBlueprint
): SimulationState {
  const earth = getBody("earth");
  const { connectedUids } = computeStructuralConnectivity(blueprint.parts);
  const connectedSet = new Set(connectedUids);
  const hasAnyConnected = connectedSet.size > 0;

  const toFlightPart = (bp: PlacedPart): FlightPartState => {
    const def = getPartDef(bp.defId);
    return {
      uid: bp.uid,
      defId: bp.defId,
      lx: bp.x,
      ly: bp.y,
      rotation: bp.rotation,
      flipX: bp.flipX,
      stage: bp.stage,
      fuel: def.fuelCapacity ?? 0,
      fuelMax: def.fuelCapacity ?? 0,
      engineOn: false,
      spool: 0,
      deployed: false,
      deployProgress: 0,
      ablator: def.isHeatShield ? 1 : 0,
      temp: 290,
      heatLoad: 0,
      destroyed: false
    };
  };

  // Real-physics safety layer: disconnected parts detach immediately as free-falling debris!
  const activeBlueprints = hasAnyConnected
    ? blueprint.parts.filter((bp) => connectedSet.has(bp.uid))
    : blueprint.parts;
  const looseBlueprints = hasAnyConnected
    ? blueprint.parts.filter((bp) => !connectedSet.has(bp.uid))
    : [];

  const parts: FlightPartState[] = activeBlueprints.map(toFlightPart);

  const maxStage = parts.reduce(
    (acc, p) => (p.stage !== undefined ? Math.max(acc, p.stage) : acc),
    -1
  );

  const craft: CraftState = {
    id: "player-craft",
    name: blueprint.name,
    x: 0,
    y: earth.radius + 10,
    vx: 0,
    vy: 0,
    angle: Math.PI / 2,
    omega: 0,
    soiBodyId: "earth",
    throttle: 0,
    sas: "stability",
    rcsOn: false,
    landed: true,
    landedLocalTheta: Math.PI / 2,
    parts,
    nextStageIndex: 0,
    totalStages: Math.max(blueprint.stagesCount, maxStage + 1),
    totalMass: 1,
    dryMass: 1,
    fuelMass: 0,
    fuelCapacity: 0,
    momentOfInertia: 100,
    comOffsetX: 0,
    comOffsetY: 0,
    copLocalY: 0,
    boundingRadius: 4,
    gimbalCmd: 0,
    currentThrust: 0,
    maxActiveThrust: 0,
    targetBodyId: "moon",
    controllable: true,
    crashed: false
  };

  const { minLocalY, shiftX, shiftY } = recomputeCraftMassProps(craft);
  // Sit flush on Earth launchpad (localTheta = PI/2) carrying Earth's eastward rotation
  craft.y = earth.radius - minLocalY + 0.05;
  const padVel = bodySurfaceVelocityAt(earth, craft.x, craft.y);
  craft.vx = padVel.vx;
  craft.vy = padVel.vy;

  // Spawn any unattached parts as independent falling debris in world space
  const initialDebris: DebrisPiece[] = looseBlueprints.map((bp, idx) => {
    const relX = bp.x - shiftX;
    const relY = bp.y - shiftY;
    const wx = craft.x + relX;
    const wy = Math.max(earth.radius + 0.5, craft.y + relY);
    const dv = bodySurfaceVelocityAt(earth, wx, wy);
    return {
      id: `loose-${idx}-${bp.uid}`,
      x: wx,
      y: wy,
      vx: dv.vx,
      vy: dv.vy,
      angle: Math.PI / 2,
      omega: (relX >= 0 ? -0.4 : 0.4),
      soiBodyId: "earth",
      parts: [{ ...toFlightPart(bp), lx: 0, ly: 0 }],
      ttl: 25
    };
  });

  return {
    craft,
    debris: initialDebris,
    particles: [],
    missionTime: 0,
    timeWarp: 1,
    milestones: INITIAL_MILESTONES.map((m) => ({ ...m })),
    recentToast: {
      text:
        initialDebris.length > 0
          ? `${initialDebris.length} part tidak tersambung terlepas & jatuh dari roket!`
          : "Siap di Launchpad — Tekan SPACE (STAGE 1) untuk menyalakan mesin!",
      color: initialDebris.length > 0 ? "#F59E0B" : "#38BDF8",
      until: 6
    },
    lastGForce: 1,
    lastDynPressure: 0,
    peakMaxQKpa: 0,
    lastMach: 0,
    lastAoaDeg: 0,
    lastChuteArmedWaiting: false
  };
}

/** Checks whether two parts physically touch/overlap in local craft space */
function partsTouch(a: FlightPartState, b: FlightPartState): boolean {
  const da = getPartDef(a.defId);
  const db = getPartDef(b.defId);
  const ea = getEffectiveDims(da, a.rotation);
  const eb = getEffectiveDims(db, b.rotation);
  const tol = 0.22;
  const dx = Math.abs(a.lx - b.lx);
  const dy = Math.abs(a.ly - b.ly);
  const overlapX = dx <= (ea.w + eb.w) / 2 + tol;
  const overlapY = dy <= (ea.h + eb.h) / 2 + tol;
  const cornerOnly =
    dx > (ea.w + eb.w) / 2 - 0.05 && dy > (ea.h + eb.h) / 2 - 0.05;
  return overlapX && overlapY && !cornerOnly;
}

/**
 * Finds fuel tanks feeding a given engine within the same stage
 * (BFS through touching non-separator parts). Falls back to all vehicle tanks
 * only if the engine's stage contains zero tank parts at all.
 */
function getEngineFeedTanks(
  alive: FlightPartState[],
  engine: FlightPartState
): FlightPartState[] {
  const visited = new Set<string>([engine.uid]);
  const queue: FlightPartState[] = [engine];
  const stageTanks: FlightPartState[] = [];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.fuelMax > 0) stageTanks.push(cur);
    for (const other of alive) {
      if (visited.has(other.uid)) continue;
      if (getPartDef(other.defId).isSeparator) continue;
      if (partsTouch(cur, other)) {
        visited.add(other.uid);
        queue.push(other);
      }
    }
  }

  if (stageTanks.length > 0) return stageTanks;
  return alive.filter((p) => p.fuelMax > 0);
}

/** Returns true if an active engine currently has propellant to burn. */
export function engineHasFuel(
  craft: CraftState,
  engine: FlightPartState,
  cheats: GameCheats
): boolean {
  if (cheats.infiniteFuel) return true;
  const alive = craft.parts.filter((p) => !p.destroyed);
  return getEngineFeedTanks(alive, engine).some((t) => t.fuel > 0.0001);
}

/** Computes remaining propellant specifically for currently active engines (or total craft if none). */
export function getActiveStageFuel(craft: CraftState): {
  fuel: number;
  capacity: number;
  isStageSpecific: boolean;
} {
  const alive = craft.parts.filter((p) => !p.destroyed);
  const activeEngines = alive.filter(
    (p) => p.engineOn && (getPartDef(p.defId).thrust ?? 0) > 0
  );
  if (activeEngines.length === 0) {
    return {
      fuel: craft.fuelMass,
      capacity: craft.fuelCapacity,
      isStageSpecific: false
    };
  }
  const uniqueTanks = new Map<string, FlightPartState>();
  for (const eng of activeEngines) {
    for (const t of getEngineFeedTanks(alive, eng)) {
      uniqueTanks.set(t.uid, t);
    }
  }
  let fuel = 0;
  let capacity = 0;
  for (const t of uniqueTanks.values()) {
    fuel += t.fuel;
    capacity += t.fuelMax;
  }
  return { fuel, capacity, isStageSpecific: true };
}

/**
 * Fires the next stage: ignites engines, arms/deploys chutes/legs/solar,
 * and physically decouples separators using connected-component BFS.
 */
export function triggerNextStage(sim: SimulationState): void {
  const craft = sim.craft;
  if (craft.crashed || !craft.controllable) return;

  let targetStage = craft.nextStageIndex;
  const alive = craft.parts.filter((p) => !p.destroyed);
  const existingStages = Array.from(
    new Set(
      alive
        .map((p) => p.stage)
        .filter((s): s is number => s !== undefined && s >= targetStage)
    )
  ).sort((a, b) => a - b);

  if (existingStages.length === 0) {
    let ignited = false;
    for (const p of alive) {
      if (getPartDef(p.defId).thrust && !p.engineOn) {
        p.engineOn = true;
        ignited = true;
      }
    }
    if (ignited) {
      if (craft.throttle < 0.05) craft.throttle = 1;
      spaceAudio.playStage();
    }
    return;
  }

  targetStage = existingStages[0];
  craft.nextStageIndex = targetStage + 1;

  const stagedParts = alive.filter((p) => p.stage === targetStage);
  const triggeredSeparators = new Set<string>();
  let ignitedEngine = false;
  let deployedUtility = false;

  for (const p of stagedParts) {
    const def = getPartDef(p.defId);
    if (def.thrust) {
      p.engineOn = true;
      ignitedEngine = true;
    }
    if (def.isSeparator) {
      triggeredSeparators.add(p.uid);
    }
    if (def.isParachute || def.isLandingLeg || def.isSolar) {
      p.deployed = !p.deployed;
      deployedUtility = true;
    }
  }

  if (ignitedEngine && craft.throttle < 0.1) {
    craft.throttle = 1;
  }

  // Physical stage separation via BFS from command pods
  if (triggeredSeparators.size > 0) {
    const remaining = alive.filter((p) => !triggeredSeparators.has(p.uid));
    const commandSeeds = remaining.filter((p) => getPartDef(p.defId).isCommand);
    const keepSet = new Set<string>();

    if (commandSeeds.length > 0) {
      const queue = [...commandSeeds];
      for (const s of queue) keepSet.add(s.uid);
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const other of remaining) {
          if (keepSet.has(other.uid)) continue;
          if (partsTouch(cur, other)) {
            keepSet.add(other.uid);
            queue.push(other);
          }
        }
      }
    } else {
      for (const r of remaining) keepSet.add(r.uid);
    }

    const detached = alive.filter((p) => !keepSet.has(p.uid));
    if (detached.length > 0) {
      const cosA = Math.cos(craft.angle);
      const sinA = Math.sin(craft.angle);

      let dcx = 0;
      let dcy = 0;
      for (const d of detached) {
        dcx += d.lx;
        dcy += d.ly;
        d.engineOn = false;
        d.spool = 0;
      }
      dcx /= detached.length;
      dcy /= detached.length;

      const wx = craft.x + dcy * cosA + dcx * sinA;
      const wy = craft.y + dcy * sinA - dcx * cosA;

      const sepLen = Math.max(0.5, Math.hypot(dcx, dcy));
      const kickLocalX = (dcx / sepLen) * 4.5;
      const kickLocalY = (dcy / sepLen) * 4.5 - 2.2;
      const kvx = kickLocalY * cosA + kickLocalX * sinA;
      const kvy = kickLocalY * sinA - kickLocalX * cosA;

      const debrisParts = detached.map((d) => ({
        ...d,
        lx: d.lx - dcx,
        ly: d.ly - dcy
      }));

      sim.debris.push({
        id: `debris-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        x: wx,
        y: wy,
        vx: craft.vx + kvx,
        vy: craft.vy + kvy,
        angle: craft.angle,
        omega: craft.omega + (dcx >= 0 ? -0.38 : 0.38),
        soiBodyId: craft.soiBodyId,
        parts: debrisParts,
        ttl: 35
      });

      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 8 + Math.random() * 18;
        sim.particles.push({
          x: wx,
          y: wy,
          vx: craft.vx + Math.cos(a) * spd,
          vy: craft.vy + Math.sin(a) * spd,
          size: 1.4,
          maxSize: 2.5,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.35,
          color: "#F59E0B",
          kind: "spark"
        });
      }

      craft.parts = remaining.filter((p) => keepSet.has(p.uid));
      const { shiftX, shiftY } = recomputeCraftMassProps(craft);
      craft.x += shiftY * cosA + shiftX * sinA;
      craft.y += shiftY * sinA - shiftX * cosA;
    }
  } else {
    recomputeCraftMassProps(craft);
  }

  spaceAudio.playStage();
  const label = triggeredSeparators.size
    ? `Stage ${targetStage + 1} Separated`
    : ignitedEngine
      ? `Stage ${targetStage + 1} Ignition`
      : deployedUtility
        ? `Stage ${targetStage + 1} Armed / Deployed`
        : `Stage ${targetStage + 1} Activated`;
  sim.recentToast = {
    text: label,
    color: "#F59E0B",
    until: sim.missionTime + 3.5
  };
}

export function toggleAllPartsOfType(
  sim: SimulationState,
  kind: "parachute" | "leg" | "solar"
): void {
  const alive = sim.craft.parts.filter((p) => !p.destroyed);
  const matching = alive.filter((p) => {
    const d = getPartDef(p.defId);
    if (kind === "parachute") return d.isParachute;
    if (kind === "leg") return d.isLandingLeg;
    return d.isSolar;
  });
  if (matching.length === 0) return;
  const anyDeployed = matching.some((p) => p.deployed);
  for (const p of matching) {
    p.deployed = !anyDeployed;
  }
  spaceAudio.playStage();
}

export interface FlightControls {
  turnLeft: boolean;
  turnRight: boolean;
  throttleUp: boolean;
  throttleDown: boolean;
}

function awardMilestone(sim: SimulationState, id: string): void {
  const m = sim.milestones.find((item) => item.id === id);
  if (!m || m.achievedAt !== undefined) return;
  m.achievedAt = sim.missionTime;
  sim.recentToast = {
    text: `Milestone: ${m.title} — ${m.subtitle}`,
    color: "#10B981",
    until: sim.missionTime + 5.5
  };
  spaceAudio.playMilestone();
}

/** Computes contextual real-time guidance for players based on flight state */
function computeAdvisorTip(
  sim: SimulationState,
  alt: number,
  surfaceSpeed: number,
  verticalSpeed: number,
  orbit: FlightTelemetry["orbit"],
  mach: number,
  dynQKpa: number,
  chuteArmedWaiting: boolean,
  maxTemp: number
): string {
  const craft = sim.craft;
  const body = getBody(craft.soiBodyId);

  if (craft.crashed) {
    return "Wahana hancur. Tekan Revert untuk mencoba lagi atau VAB untuk menyempurnakan desain roket.";
  }

  if (craft.landed) {
    if (body.id === "earth") {
      if (sim.milestones.find((m) => m.id === "space")?.achievedAt) {
        return "Misi Recovery sukses di Bumi! Tekan VAB untuk merakit roket baru atau Revert untuk terbang lagi.";
      }
      return "Di Launchpad: Tekan SPACE (STAGE 1) untuk lepas landas. Miring ke kanan (D) setelah 1 km untuk Gravity Turn.";
    }
    return `Mendarat aman di ${body.name}! Untuk pulang, nyalakan mesin dan percepat menuju orbit ${body.name}.`;
  }

  if (chuteArmedWaiting) {
    return `Parasut ARMED — otomatis terbuka saat ALT < 3.5 km & kecepatan aman < ${CHUTE_SAFE_SPEED} m/s (saat ini ${Math.round(surfaceSpeed)} m/s).`;
  }

  if (maxTemp > 700 && body.atmosphereHeight > 0) {
    return "Re-entry panas! Aktifkan SAS RET agar Heat Shield menghadap aliran plasma hingga melambat aman.";
  }

  const stageFuel = getActiveStageFuel(craft);
  const alive = craft.parts.filter((p) => !p.destroyed);
  const hasMoreStages = alive.some(
    (p) => p.stage !== undefined && p.stage >= craft.nextStageIndex
  );
  if (stageFuel.isStageSpecific && stageFuel.capacity > 0 && stageFuel.fuel < 0.01 && hasMoreStages) {
    return "Bahan bakar stage aktif habis! Tekan SPACE (STAGE) untuk melepas booster kosong & menyalakan stage berikutnya.";
  }

  if (body.id === "earth") {
    if (alt < 1200 && verticalSpeed > 5) {
      return "Naik vertikal melewati udara pekat. Setelah 1 km, mulai miringkan roket perlahan ke kanan (D).";
    }
    if (alt >= 1200 && alt < 18_000 && verticalSpeed > 15 && orbit.apoapsisAlt < 38_000) {
      if (dynQKpa > 24) {
        return `Melewati zona Max-Q (${dynQKpa.toFixed(1)} kPa, Mach ${mach.toFixed(2)}). Jaga arah dekat Prograde agar tetap stabil.`;
      }
      return "Fase Gravity Turn: miring bertahap ke kanan (D) menuju 45°–70° sambil memantau Apoapsis (AP > 40 km).";
    }
    if (orbit.apoapsisAlt >= 38_000 && orbit.periapsisAlt < 30_000 && alt < 32_000 && verticalSpeed > 0) {
      return "AP sudah menembus angkasa! Tekan X (CUT) untuk hemat bahan bakar, lalu meluncur hingga mendekati puncak Ap.";
    }
    if (alt >= 26_000 && !orbit.isStableOrbit && !orbit.isEscape) {
      return "Sirkularisasi Orbit: Aktifkan SAS PRO, tunggu mendekati Ap (bisa pakai Time Warp), lalu burn hingga PE > 30 km!";
    }
    if (orbit.isStableOrbit) {
      return "Stable Orbit Bumi tercapai! Buka Map (M), targetkan Moon, tunggu fase ~110° lalu burn Prograde menuju Bulan — atau burn Retrograde untuk pulang.";
    }
    if (verticalSpeed < -25 && alt < 12_000) {
      const hasChute = alive.some((p) => getPartDef(p.defId).isParachute);
      if (hasChute) {
        return "Fase turun atmosfer: Pertahankan SAS RET dan tekan P (CHUTE) untuk meng-arm parasut pendaratan.";
      }
      return "Fase turun! Aktifkan SAS RET dan nyalakan mesin sebelum menyentuh tanah (target < 15 m/s).";
    }
  }

  if (body.id === "moon" || body.id === "mars" || body.id === "mercury") {
    if (orbit.isEscape) {
      return `Lintasan flyby ${body.name}: Aktifkan SAS RET dan nyalakan mesin di dekat Pe untuk masuk ke orbit ${body.name}!`;
    }
    if (orbit.isStableOrbit) {
      return `Orbit stabil di ${body.name}! Burn Retrograde untuk menurunkan Pe ke permukaan jika ingin mendarat (buka LEGS dengan G).`;
    }
    if (verticalSpeed < -10) {
      return `Mendekati permukaan ${body.name}: Buka LEGS (G), aktifkan SAS RET, dan rem halus hingga V/S < 12 m/s saat touchdown.`;
    }
  }

  return "Pantau AP/PE di Map View (M) dan gunakan SAS PRO/RET untuk manuver orbital presisi.";
}

/**
 * Main 60Hz real-world physics tick called from requestAnimationFrame.
 */
export function stepSimulation(
  sim: SimulationState,
  dtReal: number,
  controls: FlightControls,
  cheats: GameCheats
): FlightTelemetry {
  const craft = sim.craft;
  const body = getBody(craft.soiBodyId);
  const dtClamped = Math.min(0.05, Math.max(0.001, dtReal));

  if (controls.throttleUp) {
    craft.throttle = Math.min(1, craft.throttle + dtClamped * 0.75);
  }
  if (controls.throttleDown) {
    craft.throttle = Math.max(0, craft.throttle - dtClamped * 0.75);
  }

  let r = Math.hypot(craft.x, craft.y);
  let theta = Math.atan2(craft.y, craft.x);
  let localTheta = theta - body.rotationRate * sim.missionTime;
  let surfaceR = body.radius + terrainHeightAt(body, localTheta);
  let alt = craft.landed ? 0 : Math.max(0, r + lowestPartExtent(craft) - surfaceR);

  const anyEngineFueled = craft.parts.some(
    (p) =>
      !p.destroyed &&
      p.engineOn &&
      (getPartDef(p.defId).thrust ?? 0) > 0 &&
      engineHasFuel(craft, p, cheats)
  );
  const hasThrust =
    !craft.crashed &&
    craft.throttle > 0.005 &&
    craft.maxActiveThrust > 0 &&
    anyEngineFueled;

  if (hasThrust && sim.timeWarp > 5) sim.timeWarp = 5;
  if (alt < body.atmosphereHeight && sim.timeWarp > 5) sim.timeWarp = 5;

  const dtSim = dtClamped * sim.timeWarp;
  sim.missionTime += dtSim;

  // Air velocity for realistic parachute deployment check
  const initSurfVel = bodySurfaceVelocityAt(body, craft.x, craft.y);
  const initAirSpeed = Math.hypot(craft.vx - initSurfVel.vx, craft.vy - initSurfVel.vy);

  // Animate deployable parts (legs, chutes with realistic safe speed limit, solar)
  let chuteArmedWaiting = false;
  for (const p of craft.parts) {
    if (p.destroyed) continue;
    const def = getPartDef(p.defId);
    if (def.isParachute) {
      if (p.deployed && !craft.landed && body.atmosphereHeight > 0) {
        if (alt < CHUTE_MAX_ALT && initAirSpeed <= CHUTE_SAFE_SPEED) {
          // Two-stage opening: Drogue (0.38) above 1,400m -> Full Main Canopy (1.0) below 1,400m or < 110 m/s
          const target = alt < 1400 || initAirSpeed < 110 ? 1 : 0.38;
          p.deployProgress += (target - p.deployProgress) * Math.min(1, dtClamped * 3.8);
        } else {
          // Armed and waiting for safe altitude & speed so canopy doesn't rip
          chuteArmedWaiting = true;
          p.deployProgress += (0 - p.deployProgress) * Math.min(1, dtClamped * 4.5);
        }
      } else {
        p.deployProgress += (0 - p.deployProgress) * Math.min(1, dtClamped * 5.0);
      }
    } else if (def.isLandingLeg || def.isSolar) {
      const target = p.deployed ? 1 : 0;
      p.deployProgress += (target - p.deployProgress) * Math.min(1, dtClamped * 3.5);
    }
  }
  sim.lastChuteArmedWaiting = chuteArmedWaiting;

  // ── ON-RAILS KEPLER MODE (High Time Warp in Vacuum, No Thrust) ──
  const useRails =
    !craft.crashed &&
    !craft.landed &&
    !hasThrust &&
    !cheats.noGravity &&
    sim.timeWarp > 2 &&
    alt > body.atmosphereHeight;

  if (useRails) {
    const subSteps = Math.min(20, Math.max(1, Math.ceil(sim.timeWarp / 2500)));
    const subDt = dtSim / subSteps;
    for (let s = 0; s < subSteps; s++) {
      const curBody = getBody(craft.soiBodyId);
      const next = propagateOnRails(
        craft.x,
        craft.y,
        craft.vx,
        craft.vy,
        curBody,
        subDt
      );
      craft.x = next.x;
      craft.y = next.y;
      craft.vx = next.vx;
      craft.vy = next.vy;

      const nr = Math.hypot(craft.x, craft.y);
      if (nr < curBody.radius + curBody.atmosphereHeight + 250) {
        sim.timeWarp = 1;
        break;
      }
      if (checkSoiTransitions(sim, sim.missionTime - (subSteps - 1 - s) * subDt)) {
        sim.timeWarp = Math.min(sim.timeWarp, 25);
        break;
      }
    }
    for (const p of craft.parts) p.spool = 0;
    craft.currentThrust = 0;
    sim.lastGForce = 0;
    sim.lastDynPressure = 0;
    sim.lastMach = 0;
    sim.lastAoaDeg = 0;
    spaceAudio.updateThrust(0, 1);
  } else if (!craft.crashed) {
    // ── FULL REAL-WORLD NEWTONIAN + AERODYNAMIC PHYSICS SUBSTEPPED ──
    const subSteps = sim.timeWarp > 1 ? 8 : 4;
    const h = dtSim / subSteps;
    const simTimeStart = sim.missionTime - dtSim;
    let totalThrustKn = 0;
    let dynQ = 0;
    let gForce = 0;
    let curMach = 0;
    let curAoaDeg = 0;

    for (let step = 0; step < subSteps; step++) {
      const stepTime = simTimeStart + (step + 1) * h;
      const curBody = getBody(craft.soiBodyId);
      r = Math.hypot(craft.x, craft.y);
      theta = Math.atan2(craft.y, craft.x);
      localTheta = theta - curBody.rotationRate * stepTime;
      surfaceR = curBody.radius + terrainHeightAt(curBody, localTheta);
      alt = Math.max(0, r + lowestPartExtent(craft) - surfaceR);

      const radialX = craft.x / Math.max(r, 1);
      const radialY = craft.y / Math.max(r, 1);

      // Co-rotating atmosphere velocity & air-relative velocity
      const surfVel = bodySurfaceVelocityAt(curBody, craft.x, craft.y);
      const vAirX = craft.vx - surfVel.vx;
      const vAirY = craft.vy - surfVel.vy;
      const airSpeed = Math.hypot(vAirX, vAirY);

      const rho = atmosphereDensity(curBody, alt);
      const pAtm = atmospherePressureAtm(curBody, alt);
      const soundSpd = localSoundSpeed(curBody, alt);
      curMach = soundSpd > 1 ? airSpeed / soundSpd : 0;

      const alive = craft.parts.filter((p) => !p.destroyed);

      // ── THRUST, REAL PRESSURE-DEPENDENT NOZZLE PHYSICS, GIMBAL & OFF-CENTER TORQUE ──
      let thrustKn = 0;
      let gimbalTorqueAvail = 0;
      let thrustOffsetTorque = 0;
      let anyFuelConsumed = false;

      for (const p of alive) {
        const def = getPartDef(p.defId);
        if (!def.thrust) continue;
        const feedTanks = p.engineOn
          ? getEngineFeedTanks(alive, p).filter((t) => t.fuel > 0.0001)
          : [];
        const canFire =
          p.engineOn &&
          craft.throttle > 0.005 &&
          (cheats.infiniteFuel || feedTanks.length > 0);
        const targetSpool = canFire ? craft.throttle : 0;
        // Realistic liquid engine spool ramp (~0.13s response)
        p.spool += (targetSpool - p.spool) * Math.min(1, h * 11.0);
        if (p.spool < 0.002) {
          p.spool = 0;
          continue;
        }

        const ispVac = def.ispVac ?? 300;
        const ispAtm = def.ispAtm ?? 250;
        // Real nozzle pressure loss: Isp(p) = Isp_vac - (Isp_vac - Isp_atm) * pAtm
        const isp = Math.max(12, ispVac - (ispVac - ispAtm) * Math.min(2.2, pAtm));
        const nozzleEff = isp / Math.max(1, ispVac);
        const tKn = def.thrust * p.spool * nozzleEff;
        thrustKn += tKn;

        // Real physical Thrust-Vector-Control (TVC) gimbal torque:
        // tau = F_actual * sin(gimbalAngle) * leverArmFromCoM
        const gimbalRad = ((def.gimbalDeg ?? 5) * Math.PI) / 180;
        const leverArm = Math.max(3.5, Math.hypot(p.lx, p.ly));
        gimbalTorqueAvail += tKn * Math.sin(gimbalRad) * leverArm;

        // Asymmetric engine placement relative to CoM creates real rotational torque
        if (Math.abs(p.lx) > 0.05) {
          thrustOffsetTorque += p.lx * tKn * 0.25;
        }

        if (!cheats.infiniteFuel && feedTanks.length > 0) {
          const needTons = ((def.thrust * p.spool) / Math.max(50, ispVac * G0)) * h;
          const totalAvail = feedTanks.reduce((acc, t) => acc + t.fuel, 0);
          const ratio = Math.min(1, needTons / Math.max(1e-6, totalAvail));
          for (const t of feedTanks) {
            t.fuel = Math.max(0, t.fuel - t.fuel * ratio);
          }
          anyFuelConsumed = true;
        }
      }

      if (anyFuelConsumed) {
        recomputeCraftMassProps(craft);
      }

      const fwdX = Math.cos(craft.angle);
      const fwdY = Math.sin(craft.angle);
      const thrustAccX = (thrustKn / Math.max(0.1, craft.totalMass)) * fwdX;
      const thrustAccY = (thrustKn / Math.max(0.1, craft.totalMass)) * fwdY;
      totalThrustKn = thrustKn;

      // ── GRAVITY ──
      let gravAccX = 0;
      let gravAccY = 0;
      if (!cheats.noGravity) {
        const gMag = curBody.mu / Math.max(1, r * r);
        gravAccX = -gMag * radialX;
        gravAccY = -gMag * radialY;
      }

      // ── REAL AERODYNAMICS: DRAG, TRANSONIC WAVE DRAG, LIFT, CoP STABILITY & HEATING ──
      let dragAccX = 0;
      let dragAccY = 0;
      let aeroTorque = 0;
      dynQ = 0.5 * rho * airSpeed * airSpeed;
      if (dynQ / 1000 > sim.peakMaxQKpa) {
        sim.peakMaxQKpa = dynQ / 1000;
      }

      if (rho > 1e-6 && airSpeed > 0.2) {
        let dragArea = 0;
        let totalAeroArea = 0;
        let chuteDrag = 0;
        let bestShield: FlightPartState | null = null;

        for (const p of alive) {
          const def = getPartDef(p.defId);
          const solarBonus = def.isSolar ? 1 + p.deployProgress * 3.8 : 1;
          dragArea += def.width * def.dragCoeff * 0.21 * solarBonus;
          totalAeroArea += (def.aeroArea ?? def.width * def.height * 0.4) * solarBonus;
          if (def.isParachute && p.deployProgress > 0.03) {
            chuteDrag += p.deployProgress * 96;
          }
          if (def.isHeatShield && (!bestShield || p.ablator > bestShield.ablator)) {
            bestShield = p;
          }
        }

        const vxUnit = vAirX / airSpeed;
        const vyUnit = vAirY / airSpeed;
        const airAngle = Math.atan2(vAirY, vAirX);
        const errToAir = normalizeAngle(airAngle - craft.angle);
        const align = fwdX * vxUnit + fwdY * vyUnit;
        curAoaDeg = (Math.acos(Math.max(-1, Math.min(1, align))) * 180) / Math.PI;

        // Transonic Wave Drag peak around Mach 0.85 - 1.35
        const waveDragMult =
          curMach > 0.78
            ? 1 + 0.65 * Math.exp(-Math.pow((curMach - 1.04) / 0.22, 2))
            : 1;
        const aoaDrag = 1 + (1 - Math.abs(align)) * 1.65;

        const dragForceKn = (dynQ * (dragArea * aoaDrag * waveDragMult + chuteDrag)) / 1000;
        const dragAccel = Math.min(
          (airSpeed / Math.max(h, 0.001)) * 0.78,
          dragForceKn / Math.max(0.1, craft.totalMass)
        );

        // Aerodynamic crossflow lift perpendicular to airflow when flying at AoA
        const sin2Aoa = Math.sin(2 * errToAir);
        const liftKn = (dynQ * totalAeroArea * 0.065 * sin2Aoa) / 1000;
        const liftAccel = Math.max(
          -18,
          Math.min(18, liftKn / Math.max(0.1, craft.totalMass))
        );
        // Normal to airflow (90° CCW from velocity)
        const normX = -vyUnit;
        const normY = vxUnit;

        dragAccX = -dragAccel * vxUnit - liftAccel * normX;
        dragAccY = -dragAccel * vyUnit - liftAccel * normY;

        // Weathervane / Aerodynamic stability torque from CoP vs CoM!
        // Negative copLocalY (CoP aft of CoM) -> restoring torque back to airflow.
        // Positive copLocalY (CoP ahead of CoM) -> destabilizing aerodynamic flip!
        const rawAeroTorque =
          -craft.copLocalY * Math.sin(errToAir) * (dynQ / 1000) * Math.min(34, totalAeroArea) * 2.2;
        aeroTorque = Math.max(-950, Math.min(950, rawAeroTorque));

        // Parachute aligns craft upright (tail down) cleanly under canopy
        if (chuteDrag > 5 && !craft.landed) {
          const targetUp = Math.atan2(-vAirY, -vAirX);
          const err = normalizeAngle(targetUp - craft.angle);
          craft.omega += err * 4.2 * h;
          craft.omega *= Math.max(0, 1 - 2.6 * h);
        }

        // Real Re-entry Aerodynamic Heating & Ablative Heat Shield Physics
        const shieldActive =
          bestShield !== null && bestShield.ablator > 0.02 && align < -0.35;
        const heatRate =
          airSpeed > 360
            ? rho * Math.pow(airSpeed / 440, 3.1) * (shieldActive ? 34 : 155)
            : 0;

        if (shieldActive && bestShield && heatRate > 25) {
          bestShield.ablator = Math.max(
            0,
            bestShield.ablator - (heatRate / 28000) * h
          );
        }

        for (const p of alive) {
          const def = getPartDef(p.defId);
          const partMult = def.isHeatShield
            ? 0.24
            : shieldActive
              ? 0.12
              : 1.0;
          const cool = (p.temp - 290) * (0.28 + rho * 0.45);
          p.temp = Math.max(290, p.temp + (heatRate * partMult - cool) * h);
          p.heatLoad = Math.max(0, Math.min(1, (p.temp - 550) / (def.maxTemp - 550)));
          if (p.temp > def.maxTemp && !cheats.noHeatDamage && !cheats.unbreakableParts) {
            p.destroyed = true;
            if (def.isCommand) {
              crashCraft(
                sim,
                `Terbakar saat re-entry atmosfer (${Math.round(p.temp)} K — arahkan Heat Shield ke Retrograde!)`
              );
              break;
            }
          }
        }
      } else {
        curAoaDeg = 0;
        for (const p of alive) {
          p.temp = Math.max(290, p.temp - (p.temp - 290) * 0.22 * h);
          p.heatLoad = Math.max(0, Math.min(1, (p.temp - 550) / 1000));
        }
      }

      if (craft.crashed) break;

      // ── ATTITUDE DYNAMICS (REAL TVC GIMBAL + REACTION WHEELS + LEVER-ARM RCS + AERO + THRUST TORQUE) ──
      let reactionTorque = 0;
      let rcsTorque = 0;
      const hasActiveGimbal = gimbalTorqueAvail > 1;
      for (const p of alive) {
        const def = getPartDef(p.defId);
        if (def.isCommand) {
          // Reaction wheel gyroscopic torque (scaled for responsive spacecraft attitude)
          reactionTorque += (def.torque ?? 18) * 6.5;
        }
        if (def.isRcs && craft.rcsOn) {
          const lever = Math.max(2.5, Math.hypot(p.lx, p.ly));
          rcsTorque += (def.torque ?? 22) * lever * 1.4;
        }
      }

      const controlTorqueMax = reactionTorque + rcsTorque + gimbalTorqueAvail;
      const moi = Math.max(12, craft.momentOfInertia);
      const alphaMax = Math.min(3.4, controlTorqueMax / moi);

      let controlAlpha = 0;
      let gimbalCmd = 0;
      if (craft.controllable && !craft.landed) {
        if (controls.turnLeft) {
          // Manual steering automatically releases PRO/RET lock into STAB so SAS doesn't snap back!
          if (craft.sas === "prograde" || craft.sas === "retrograde") {
            craft.sas = "stability";
          }
          controlAlpha = alphaMax;
          gimbalCmd = 1;
        } else if (controls.turnRight) {
          if (craft.sas === "prograde" || craft.sas === "retrograde") {
            craft.sas = "stability";
          }
          controlAlpha = -alphaMax;
          gimbalCmd = -1;
        } else if (craft.sas !== "off") {
          const inAtmNav = curBody.atmosphereHeight > 0 && alt < curBody.atmosphereHeight * 0.7;
          const navVx = inAtmNav ? vAirX : craft.vx;
          const navVy = inAtmNav ? vAirY : craft.vy;
          const navSpeed = Math.hypot(navVx, navVy);

          let targetAngle: number | null = null;
          if (craft.sas === "prograde" && navSpeed > 5) {
            targetAngle = Math.atan2(navVy, navVx);
          } else if (craft.sas === "retrograde" && navSpeed > 5) {
            targetAngle = Math.atan2(-navVy, -navVx);
          }
          if (targetAngle !== null) {
            const err = normalizeAngle(targetAngle - craft.angle);
            controlAlpha = Math.max(
              -alphaMax,
              Math.min(alphaMax, err * 4.2 - craft.omega * 3.0)
            );
          } else {
            // Stability Assist counters spin & external disturbance up to available gimbal/wheel torque
            const externalAlpha = (aeroTorque + thrustOffsetTorque) / moi;
            controlAlpha = Math.max(
              -alphaMax,
              Math.min(alphaMax, -craft.omega * 5.2 - externalAlpha * 0.8)
            );
          }
          gimbalCmd = alphaMax > 0.01 ? Math.max(-1, Math.min(1, controlAlpha / alphaMax)) : 0;
        }
      }
      craft.gimbalCmd = hasActiveGimbal ? gimbalCmd : 0;

      if (!craft.landed) {
        const externalAlpha = (aeroTorque + thrustOffsetTorque) / moi;
        const totalAlpha = controlAlpha + externalAlpha;
        craft.omega += totalAlpha * h;
        const aeroDamp = rho > 0.001 ? Math.min(0.85, rho * 0.25) : 0;
        const manualTurn = controls.turnLeft || controls.turnRight;
        // When actively steering, keep rotational damping light so rocket turns crisply up to ~1.6 rad/s
        const damp = manualTurn ? 0.45 + aeroDamp * 0.35 : (hasActiveGimbal ? 0.3 : 0.12) + aeroDamp;
        craft.omega *= Math.max(0, 1 - damp * h);
        craft.omega = Math.max(-2.6, Math.min(2.6, craft.omega));
        craft.angle = normalizeAngle(craft.angle + craft.omega * h);
      }

      const ax = thrustAccX + gravAccX + dragAccX;
      const ay = thrustAccY + gravAccY + dragAccY;
      gForce = Math.hypot(thrustAccX + dragAccX, thrustAccY + dragAccY) / G0;

      // ── LANDED (ROTATING WITH PLANET) VS FREE FLIGHT INTEGRATION ──
      if (craft.landed) {
        const netRadialAcc = ax * radialX + ay * radialY;
        if (netRadialAcc > 0.15) {
          craft.landed = false;
          craft.vx += ax * h;
          craft.vy += ay * h;
          craft.x += craft.vx * h;
          craft.y += craft.vy * h;
        } else {
          // Stay cleanly pinned to rotating surface spot
          const worldTheta = craft.landedLocalTheta + curBody.rotationRate * stepTime;
          const padSurf = curBody.radius + terrainHeightAt(curBody, craft.landedLocalTheta);
          const minY = lowestPartExtent(craft);
          const targetR = padSurf - minY + 0.02;
          craft.x = targetR * Math.cos(worldTheta);
          craft.y = targetR * Math.sin(worldTheta);
          const rotV = bodySurfaceVelocityAt(curBody, craft.x, craft.y);
          craft.vx = rotV.vx;
          craft.vy = rotV.vy;
          craft.omega = 0;
          craft.angle = worldTheta;
        }
      } else {
        craft.vx += ax * h;
        craft.vy += ay * h;
        craft.x += craft.vx * h;
        craft.y += craft.vy * h;

        const nr = Math.hypot(craft.x, craft.y);
        const nTheta = Math.atan2(craft.y, craft.x);
        const nLocalTheta = nTheta - curBody.rotationRate * stepTime;
        const nSurf = curBody.radius + terrainHeightAt(curBody, nLocalTheta);
        const minY = lowestPartExtent(craft);
        const clearance = nr + minY - nSurf;

        if (clearance <= 0) {
          const groundV = bodySurfaceVelocityAt(curBody, craft.x, craft.y);
          const impactSpeed = Math.hypot(craft.vx - groundV.vx, craft.vy - groundV.vy);
          const hasDeployedLegs = alive.some(
            (p) => getPartDef(p.defId).isLandingLeg && p.deployProgress > 0.6
          );
          const safeThreshold = hasDeployedLegs ? 24 : 15;
          if (impactSpeed > safeThreshold && !cheats.unbreakableParts) {
            crashCraft(
              sim,
              `Benturan permukaan terlalu keras di ${curBody.name} (${impactSpeed.toFixed(1)} m/s — batas aman ${safeThreshold} m/s)`
            );
            break;
          } else {
            craft.landed = true;
            craft.landedLocalTheta = nLocalTheta;
            craft.omega = 0;
            craft.throttle = 0;
            for (const p of alive) p.spool = 0;
            const clampR = nSurf - minY + 0.02;
            craft.x = clampR * Math.cos(nTheta);
            craft.y = clampR * Math.sin(nTheta);
            const rotV = bodySurfaceVelocityAt(curBody, craft.x, craft.y);
            craft.vx = rotV.vx;
            craft.vy = rotV.vy;
            craft.angle = nTheta;
            for (const p of alive) {
              if (getPartDef(p.defId).isParachute) {
                p.deployed = false;
                p.deployProgress = 0;
              }
            }
            if (curBody.id === "moon") awardMilestone(sim, "moon_land");
            if (curBody.id === "earth" && sim.milestones.find((m) => m.id === "space")?.achievedAt) {
              awardMilestone(sim, "earth_return");
            }
          }
        }
      }

      if (step === subSteps - 1) {
        checkSoiTransitions(sim, stepTime);
      }
    }

    craft.currentThrust = totalThrustKn;
    sim.lastGForce = gForce;
    sim.lastDynPressure = dynQ;
    sim.lastMach = curMach;
    sim.lastAoaDeg = curAoaDeg;

    const curBody = getBody(craft.soiBodyId);
    const curAlt = Math.max(0, Math.hypot(craft.x, craft.y) - curBody.radius);
    const vacFactor =
      curBody.atmosphereHeight > 0
        ? Math.min(1, Math.max(0, curAlt / curBody.atmosphereHeight))
        : 1;
    const thrustRatio =
      craft.maxActiveThrust > 0 ? totalThrustKn / craft.maxActiveThrust : 0;
    spaceAudio.updateThrust(thrustRatio, vacFactor);

    if (totalThrustKn > 1 && sim.timeWarp <= 5) {
      spawnExhaustParticles(sim, curAlt, vacFactor, cheats);
    }
  } else {
    craft.currentThrust = 0;
    spaceAudio.updateThrust(0, 1);
  }

  // Update detached tumbling debris
  const curBody = getBody(craft.soiBodyId);
  for (let i = sim.debris.length - 1; i >= 0; i--) {
    const d = sim.debris[i];
    d.ttl -= dtClamped;
    if (d.ttl <= 0 || d.soiBodyId !== craft.soiBodyId) {
      sim.debris.splice(i, 1);
      continue;
    }
    const dr = Math.hypot(d.x, d.y);
    if (dr <= curBody.radius) {
      sim.debris.splice(i, 1);
      continue;
    }
    if (!cheats.noGravity) {
      const g = curBody.mu / (dr * dr);
      d.vx += (-g * (d.x / dr)) * dtSim;
      d.vy += (-g * (d.y / dr)) * dtSim;
    }
    d.x += d.vx * dtSim;
    d.y += d.vy * dtSim;
    d.angle += d.omega * dtSim;
  }

  // Update visual exhaust/smoke/spark particles
  for (let i = sim.particles.length - 1; i >= 0; i--) {
    const pt = sim.particles[i];
    pt.life += dtClamped;
    if (pt.life >= pt.maxLife) {
      sim.particles.splice(i, 1);
      continue;
    }
    pt.x += pt.vx * dtClamped;
    pt.y += pt.vy * dtClamped;
    if (pt.kind === "smoke") {
      // Damp launch smoke toward the local co-rotating atmosphere velocity (not 0 inertial!)
      const airV = bodySurfaceVelocityAt(curBody, pt.x, pt.y);
      pt.vx = airV.vx + (pt.vx - airV.vx) * 0.94;
      pt.vy = airV.vy + (pt.vy - airV.vy) * 0.94;
    }
  }

  // ── TELEMETRY, FRAME SWITCHING (SURF vs ORBIT), & MILESTONES ──
  const finalBody = getBody(craft.soiBodyId);
  const fr = Math.hypot(craft.x, craft.y);
  const fTheta = Math.atan2(craft.y, craft.x);
  const fLocalTheta = fTheta - finalBody.rotationRate * sim.missionTime;
  const finalAlt = craft.landed
    ? 0
    : Math.max(
        0,
        fr + lowestPartExtent(craft) - (finalBody.radius + terrainHeightAt(finalBody, fLocalTheta))
      );

  const fSurfVel = bodySurfaceVelocityAt(finalBody, craft.x, craft.y);
  const surfVx = craft.vx - fSurfVel.vx;
  const surfVy = craft.vy - fSurfVel.vy;
  const surfaceSpeed = craft.landed ? 0 : Math.hypot(surfVx, surfVy);
  const orbitalSpeed = Math.hypot(craft.vx, craft.vy);

  const inSurfaceFrame =
    craft.landed ||
    (finalBody.atmosphereHeight > 0 && finalAlt < finalBody.atmosphereHeight * 0.72);
  const speedFrame: "SURF" | "ORBIT" = inSurfaceFrame ? "SURF" : "ORBIT";
  const speed = inSurfaceFrame ? surfaceSpeed : orbitalSpeed;

  const radX = craft.x / Math.max(fr, 1);
  const radY = craft.y / Math.max(fr, 1);
  const verticalSpeed = craft.landed ? 0 : surfVx * radX + surfVy * radY;
  const horizontalSpeed = craft.landed
    ? 0
    : Math.abs(craft.vx * -radY + craft.vy * radX);

  const orbit = computeOrbit(craft.x, craft.y, craft.vx, craft.vy, finalBody);
  const maxTemp = craft.parts.reduce((m, p) => Math.max(m, p.temp), 290);
  const dynQKpa = sim.lastDynPressure / 1000;
  const atmPressureAtm = atmospherePressureAtm(finalBody, finalAlt);
  const isTransonic = sim.lastMach >= 0.85 && sim.lastMach <= 1.35 && atmPressureAtm > 0.01;

  // Check flight milestones
  if (!craft.crashed) {
    if (!craft.landed && finalBody.id === "earth" && finalAlt > 20) {
      awardMilestone(sim, "liftoff");
    }
    if (finalBody.id === "earth" && sim.lastMach >= 1.0 && atmPressureAtm > 0.01) {
      awardMilestone(sim, "mach1");
    }
    if (finalBody.id === "earth" && finalAlt >= 10_000) {
      awardMilestone(sim, "alt_10km");
    }
    if (finalBody.id === "earth" && finalAlt >= 30_000) {
      awardMilestone(sim, "space");
    }
    if (finalBody.id === "earth" && orbit.isStableOrbit) {
      awardMilestone(sim, "leo");
    }
    if (finalBody.id === "moon") {
      awardMilestone(sim, "moon_soi");
      if (orbit.isStableOrbit && orbit.periapsisAlt > 2_000) {
        awardMilestone(sim, "moon_orbit");
      }
    }
    if (finalBody.id === "mars") {
      awardMilestone(sim, "mars_soi");
    }
  }

  // Target closest approach & phase angle
  let targetClosestApproach: number | undefined;
  let targetPhaseAngleDeg: number | undefined;
  if (craft.targetBodyId && !craft.landed) {
    const targetBody = getBody(craft.targetBodyId);
    if (targetBody.parentId === finalBody.id) {
      const tbState = bodyRelativeState(targetBody, sim.missionTime);
      const tAng = Math.atan2(tbState.y, tbState.x);
      const cAng = Math.atan2(craft.y, craft.x);
      targetPhaseAngleDeg = (normalizeAngle(tAng - cAng) * 180) / Math.PI;
    }
    const est = estimateTargetApproach(
      craft.x,
      craft.y,
      craft.vx,
      craft.vy,
      finalBody,
      targetBody,
      sim.missionTime
    );
    if (est) targetClosestApproach = est.closestDist;
  }

  const advisorTip = computeAdvisorTip(
    sim,
    finalAlt,
    surfaceSpeed,
    verticalSpeed,
    orbit,
    sim.lastMach,
    dynQKpa,
    sim.lastChuteArmedWaiting,
    maxTemp
  );

  return {
    altitude: finalAlt,
    speed,
    surfaceSpeed,
    orbitalSpeed,
    speedFrame,
    verticalSpeed,
    horizontalSpeed,
    gForce: sim.lastGForce,
    dynamicPressure: sim.lastDynPressure,
    dynamicPressureKpa: dynQKpa,
    peakMaxQKpa: sim.peakMaxQKpa,
    mach: sim.lastMach,
    isTransonic,
    aoaDeg: sim.lastAoaDeg,
    atmPressureAtm,
    aeroStable: craft.copLocalY <= 0.25,
    chuteArmedWaiting: sim.lastChuteArmedWaiting,
    maxTemp,
    soiBodyName: finalBody.name,
    orbit,
    missionTime: sim.missionTime,
    timeWarp: sim.timeWarp,
    targetClosestApproach,
    targetPhaseAngleDeg,
    advisorTip
  };
}

function lowestPartExtent(craft: CraftState): number {
  let minY = -1;
  for (const p of craft.parts) {
    if (p.destroyed) continue;
    const def = getPartDef(p.defId);
    const { h } = getEffectiveDims(def, p.rotation);
    const legExt = def.isLandingLeg ? p.deployProgress * 2.1 : 0;
    minY = Math.min(minY, p.ly - h / 2 - legExt);
  }
  return minY;
}

function crashCraft(sim: SimulationState, reason: string): void {
  const craft = sim.craft;
  if (craft.crashed) return;
  craft.crashed = true;
  craft.crashReason = reason;
  craft.throttle = 0;
  craft.vx = 0;
  craft.vy = 0;
  for (const p of craft.parts) p.spool = 0;
  spaceAudio.updateThrust(0, 1);
  spaceAudio.playExplosion();
  sim.recentToast = {
    text: `Mission Lost: ${reason}`,
    color: "#EF4444",
    until: sim.missionTime + 12
  };
  for (let i = 0; i < 42; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = 6 + Math.random() * 48;
    sim.particles.push({
      x: craft.x,
      y: craft.y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      size: 2.5 + Math.random() * 3,
      maxSize: 10,
      life: 0,
      maxLife: 0.9 + Math.random() * 0.9,
      color: i % 2 === 0 ? "#F97316" : "#EF4444",
      kind: "flame"
    });
  }
}

function checkSoiTransitions(sim: SimulationState, t: number): boolean {
  const craft = sim.craft;
  const curBody = getBody(craft.soiBodyId);

  for (const child of getChildrenOf(curBody.id)) {
    const cs = bodyRelativeState(child, t);
    const dx = craft.x - cs.x;
    const dy = craft.y - cs.y;
    if (Math.hypot(dx, dy) < child.soiRadius * 0.985) {
      craft.soiBodyId = child.id;
      craft.x = dx;
      craft.y = dy;
      craft.vx -= cs.vx;
      craft.vy -= cs.vy;
      sim.recentToast = {
        text: `Memasuki Sphere of Influence ${child.name}`,
        color: "#38BDF8",
        until: sim.missionTime + 5
      };
      return true;
    }
  }

  if (curBody.parentId && Math.hypot(craft.x, craft.y) > curBody.soiRadius * 1.015) {
    const cs = bodyRelativeState(curBody, t);
    craft.soiBodyId = curBody.parentId;
    craft.x += cs.x;
    craft.y += cs.y;
    craft.vx += cs.vx;
    craft.vy += cs.vy;
    const parent = getBody(curBody.parentId);
    sim.recentToast = {
      text: `Keluar dari ${curBody.name} → ${parent.name} SOI`,
      color: "#38BDF8",
      until: sim.missionTime + 5
    };
    return true;
  }

  return false;
}

function spawnExhaustParticles(
  sim: SimulationState,
  alt: number,
  vacFactor: number,
  cheats: GameCheats
): void {
  const craft = sim.craft;
  const cosA = Math.cos(craft.angle);
  const sinA = Math.sin(craft.angle);

  for (const p of craft.parts) {
    if (p.destroyed || !p.engineOn || p.spool < 0.04) continue;
    const def = getPartDef(p.defId);
    if (!def.thrust) continue;
    if (!engineHasFuel(craft, p, cheats)) continue;
    const nozLocalY = p.ly - def.height * 0.55;
    const wx = craft.x + nozLocalY * cosA + p.lx * sinA;
    const wy = craft.y + nozLocalY * sinA - p.lx * cosA;

    if (alt < 120 && Math.random() < 0.65) {
      const spread = (Math.random() - 0.5) * 34;
      sim.particles.push({
        x: wx + (Math.random() - 0.5) * 2,
        y: wy - 1.5,
        vx: craft.vx - cosA * 18 + spread * sinA,
        vy: craft.vy - sinA * 18 - spread * cosA,
        size: 1.8 + def.width * 0.4,
        maxSize: 9 + def.width * 1.8,
        life: 0,
        maxLife: 1.1 + Math.random() * 0.8,
        color: "#CBD5E1",
        kind: "smoke"
      });
    }

    if (Math.random() < 0.45 && sim.particles.length < 180) {
      const jitter = (Math.random() - 0.5) * (6 + vacFactor * 14);
      const speed = 42 + p.spool * 55;
      sim.particles.push({
        x: wx,
        y: wy,
        vx: craft.vx - cosA * speed + sinA * jitter,
        vy: craft.vy - sinA * speed - cosA * jitter,
        size: 1.1 + def.width * 0.25,
        maxSize: 3.5 + vacFactor * 4,
        life: 0,
        maxLife: 0.22 + Math.random() * 0.2,
        color:
          def.plumeStyle === "ion"
            ? "#22D3EE"
            : def.plumeStyle === "methalox" || def.plumeStyle === "vacuum"
              ? "#7DD3FC"
              : "#FB923C",
        kind: "flame"
      });
    }
  }
}
