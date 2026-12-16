export type PartCategory = "command" | "tanks" | "engines" | "staging" | "aero";

export type PartShape =
  | "capsule"
  | "probe"
  | "rcs"
  | "tank"
  | "nosecone"
  | "sidecone"
  | "engine"
  | "separator"
  | "sidesep"
  | "truss"
  | "heatshield"
  | "parachute"
  | "leg"
  | "solar";

export interface PartDefinition {
  id: string;
  name: string;
  shortName: string;
  category: PartCategory;
  shape: PartShape;
  /** Width in meters (1 grid unit = 1m) */
  width: number;
  /** Height in meters */
  height: number;
  /** Dry mass in metric tons */
  dryMass: number;
  /** Liquid fuel capacity in metric tons */
  fuelCapacity?: number;
  /** Vacuum thrust in kN */
  thrust?: number;
  /** Specific impulse in vacuum (seconds) */
  ispVac?: number;
  /** Specific impulse at 1 atm sea level (seconds) */
  ispAtm?: number;
  /** Engine visual plume color scheme */
  plumeStyle?: "kerolox" | "methalox" | "vacuum" | "ion";
  /** Engine gimbal angle in degrees (visual/spec) */
  gimbalDeg?: number;
  /** Attitude control torque (kN·m) */
  torque?: number;
  /** Aerodynamic drag coefficient multiplier */
  dragCoeff: number;
  /** Aerodynamic stabilizing/crossflow surface weight (affects CoP) */
  aeroArea?: number;
  /** Max survival temperature (K) */
  maxTemp: number;
  /** Whether part can be activated in a stage */
  stageable?: boolean;
  /** Whether part is a decoupler */
  isSeparator?: boolean;
  isSideSeparator?: boolean;
  /** Whether part is deployable (parachute, leg, solar) */
  isParachute?: boolean;
  isLandingLeg?: boolean;
  isSolar?: boolean;
  isHeatShield?: boolean;
  isCommand?: boolean;
  isRcs?: boolean;
  /** Paint accent color */
  accent: string;
  /** Short tagline */
  description: string;
  /** Detailed role label (Indonesian) */
  roleLabel: string;
  /** Detailed usage instructions for players */
  usageTip: string;
  /** Real-world physics behavior note */
  physicsNote: string;
}

export interface PlacedPart {
  uid: string;
  defId: string;
  /** Center X in VAB grid meters */
  x: number;
  /** Center Y in VAB grid meters */
  y: number;
  /** Rotation in 90-degree increments (0, 90, 180, 270) */
  rotation: number;
  /** Horizontal mirror flag (for side cones, legs, side separators) */
  flipX?: boolean;
  /** 0-indexed stage assignment (undefined = not staged) */
  stage?: number;
}

export interface RocketBlueprint {
  id: string;
  name: string;
  description: string;
  parts: PlacedPart[];
  stagesCount: number;
  updatedAt: number;
}

export interface GameCheats {
  infiniteBuildArea: boolean;
  partClipping: boolean;
  infiniteFuel: boolean;
  noHeatDamage: boolean;
  noGravity: boolean;
  unbreakableParts: boolean;
}

export interface CelestialBody {
  id: string;
  name: string;
  parentId: string | null;
  /** Surface radius in meters */
  radius: number;
  /** Gravitational parameter GM (m^3 / s^2) */
  mu: number;
  /** Surface gravity (m/s^2) */
  surfaceGravity: number;
  /** Semi-major axis around parent in meters (0 for Sun) */
  orbitRadius: number;
  /** Initial orbital phase in radians */
  initialAngle: number;
  /** Angular velocity rad/s (computed from parent mu) */
  angularSpeed: number;
  /** Axial rotation rate in rad/s (negative = eastward clockwise at north pad) */
  rotationRate: number;
  /** Sphere of Influence radius in meters */
  soiRadius: number;
  /** Atmosphere height in meters (0 if vacuum) */
  atmosphereHeight: number;
  /** Scale height H in meters for exponential atmosphere */
  scaleHeight: number;
  /** Sea-level atmospheric density (kg/m^3) */
  seaLevelDensity: number;
  /** Surface pressure in Earth atmospheres (atm) */
  surfacePressureAtm: number;
  /** Local sea-level speed of sound (m/s, 0 if vacuum) */
  soundSpeed: number;
  /** Visual colors */
  surfaceColor: string;
  surfaceAccent: string;
  atmosphereColor: string;
  atmosphereEdgeColor: string;
  mapColor: string;
  terrainAmplitude: number;
  terrainFreq: number;
  /** Short planetary brief for Map View & Guide */
  summary: string;
}

export type SasMode = "off" | "stability" | "prograde" | "retrograde";

export interface FlightPartState {
  uid: string;
  defId: string;
  /** Local position relative to craft CoM (recomputed on separation) */
  lx: number;
  ly: number;
  rotation: number;
  flipX?: boolean;
  stage?: number;
  fuel: number;
  fuelMax: number;
  engineOn: boolean;
  /** Smoothed real engine spool factor 0..1 */
  spool: number;
  deployed: boolean;
  deployProgress: number; // 0..1 animation
  /** Heat shield ablator remaining 0..1 */
  ablator: number;
  temp: number; // Kelvin (ambient ~290K)
  heatLoad: number; // 0..1 normalized warning
  destroyed: boolean;
}

export interface OrbitalElements {
  bodyId: string;
  eccentricity: number;
  semiMajorAxis: number; // negative for hyperbolic
  apoapsisAlt: number; // meters above surface (Infinity if escape)
  periapsisAlt: number; // meters above surface
  argumentOfPeriapsis: number; // rad
  trueAnomaly: number; // rad
  meanAnomaly: number; // rad
  period: number; // seconds (Infinity if hyperbolic)
  specificEnergy: number;
  angularMomentum: number; // signed h = rx*vy - ry*vx
  isEscape: boolean;
  isSuborbital: boolean;
  isStableOrbit: boolean;
}

export interface CraftState {
  id: string;
  name: string;
  /** Position relative to current SOI body center (meters) */
  x: number;
  y: number;
  /** Inertial velocity relative to current SOI body (m/s) */
  vx: number;
  vy: number;
  /** Heading angle in radians (PI/2 = straight up at launchpad) */
  angle: number;
  /** Angular velocity in rad/s */
  omega: number;
  /** Current dominant SOI body ID */
  soiBodyId: string;
  /** Target throttle 0..1 */
  throttle: number;
  /** Active SAS mode */
  sas: SasMode;
  /** RCS enabled */
  rcsOn: boolean;
  /** Whether resting on terrain */
  landed: boolean;
  /** Local body-fixed surface angle where craft is resting (for rotating bodies) */
  landedLocalTheta: number;
  /** Parts on this vehicle */
  parts: FlightPartState[];
  /** Remaining stages (sorted 0 = next to fire) */
  nextStageIndex: number;
  totalStages: number;
  /** Computed live mass properties */
  totalMass: number;
  dryMass: number;
  fuelMass: number;
  fuelCapacity: number;
  /** Exact physical moment of inertia around CoM (t·m²) */
  momentOfInertia: number;
  comOffsetX: number;
  comOffsetY: number;
  /** Local Center of Pressure Y offset relative to CoM (negative = aft = stable!) */
  copLocalY: number;
  boundingRadius: number;
  /** Current visual gimbal deflection -1..1 (for plume tilt feedback) */
  gimbalCmd: number;
  /** Active thrust magnitude in kN (after atmospheric pressure loss!) */
  currentThrust: number;
  /** Max available vacuum thrust from active engines in kN */
  maxActiveThrust: number;
  /** Target celestial body ID for navigation */
  targetBodyId: string | null;
  /** Whether craft has active command capability */
  controllable: boolean;
  /** Destroyed status */
  crashed: boolean;
  crashReason?: string;
}

export interface DebrisPiece {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  omega: number;
  soiBodyId: string;
  parts: FlightPartState[];
  ttl: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  maxSize: number;
  life: number;
  maxLife: number;
  color: string;
  kind: "flame" | "smoke" | "spark" | "plasma" | "rcs";
}

export interface Milestone {
  id: string;
  title: string;
  subtitle: string;
  achievedAt?: number;
}

export interface FlightTelemetry {
  altitude: number;
  /** Primary displayed speed (surface-relative in atmosphere, orbital in space) */
  speed: number;
  /** Speed relative to rotating planetary surface / air */
  surfaceSpeed: number;
  /** Inertial orbital velocity relative to SOI body center */
  orbitalSpeed: number;
  /** Whether speed display is in surface or orbit reference frame */
  speedFrame: "SURF" | "ORBIT";
  verticalSpeed: number;
  horizontalSpeed: number;
  gForce: number;
  /** Dynamic pressure q = 0.5 * rho * v_air^2 in Pascals */
  dynamicPressure: number;
  /** Dynamic pressure in kPa */
  dynamicPressureKpa: number;
  /** Peak dynamic pressure encountered this flight (kPa) */
  peakMaxQKpa: number;
  /** Local Mach number (0 in vacuum) */
  mach: number;
  /** True when flying through transonic wave drag zone (Mach 0.85..1.35) */
  isTransonic: boolean;
  /** Angle of attack relative to airflow in degrees */
  aoaDeg: number;
  /** Atmospheric pressure ratio relative to Earth sea level (atm) */
  atmPressureAtm: number;
  /** True if CoP is behind CoM (aerodynamically stable in atmosphere) */
  aeroStable: boolean;
  /** True if parachute is armed by player but waiting for safe speed/altitude */
  chuteArmedWaiting: boolean;
  maxTemp: number;
  soiBodyName: string;
  orbit: OrbitalElements;
  missionTime: number;
  timeWarp: number;
  targetClosestApproach?: number;
  targetPhaseAngleDeg?: number;
  /** Contextual real-time guidance message for the player */
  advisorTip: string;
}
