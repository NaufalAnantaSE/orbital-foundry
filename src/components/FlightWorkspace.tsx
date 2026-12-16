import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  BookOpen,
  ChevronDown,
  Compass,
  Flame,
  Gauge,
  Globe2,
  Info,
  Layers,
  Map as MapIcon,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  Sliders,
  Sun,
  Target,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
  X,
  Zap
} from "lucide-react";
import type {
  CelestialBody,
  FlightTelemetry,
  GameCheats,
  RocketBlueprint,
  SasMode
} from "../engine/types";
import { getPartDef } from "../engine/parts";
import { drawPart } from "../engine/partRenderer";
import {
  CELESTIAL_BODIES,
  bodyHeliocentricState,
  bodySurfaceVelocityAt,
  getBody,
  terrainHeightAt
} from "../engine/solarSystem";
import { normalizeAngle, sampleOrbitPath } from "../engine/orbit";
import {
  TIME_WARP_STEPS,
  createSimulationFromBlueprint,
  getActiveStageFuel,
  stepSimulation,
  toggleAllPartsOfType,
  triggerNextStage,
  type FlightControls,
  type SimulationState
} from "../engine/physics";
import { METRIC_HELP, type GuideSection } from "../engine/guideData";
import { spaceAudio } from "../engine/audio";

interface FlightWorkspaceProps {
  blueprint: RocketBlueprint;
  cheats: GameCheats;
  onToggleCheat: (key: keyof GameCheats) => void;
  onOpenGuide: (tab?: GuideSection["id"]) => void;
  onExitToVab: () => void;
}

interface StarPoint {
  angle: number;
  dist: number;
  size: number;
  alpha: number;
  tint: string;
}

const STARS: StarPoint[] = Array.from({ length: 240 }, (_, i) => {
  const s1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  const s2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
  const s3 = Math.sin(i * 419.2 + 91.1) * 43758.5453;
  const r1 = s1 - Math.floor(s1);
  const r2 = s2 - Math.floor(s2);
  const r3 = s3 - Math.floor(s3);
  const tints = ["#F8FAFC", "#E0F2FE", "#FEF3C7", "#CBD5E1"];
  return {
    angle: r1 * Math.PI * 2,
    dist: 0.08 + Math.sqrt(r2) * 0.92,
    size: 0.7 + r3 * 1.6,
    alpha: 0.35 + (1 - r3) * 0.65,
    tint: tints[i % tints.length]
  };
});

function formatDist(meters: number): string {
  if (!Number.isFinite(meters)) return "INF";
  const sign = meters < 0 ? "-" : "";
  const abs = Math.abs(meters);
  if (abs < 1_000) return `${sign}${Math.round(abs)} m`;
  if (abs < 1_000_000) return `${sign}${(abs / 1_000).toFixed(abs < 100_000 ? 2 : 1)} km`;
  if (abs < 1_000_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)} Mm`;
  return `${sign}${(abs / 1_000_000_000).toFixed(2)} Gm`;
}

function formatMet(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  if (d > 0) return `T+${d}d ${pad(h)}:${pad(m)}:${pad(s)}`;
  return `T+${pad(h)}:${pad(m)}:${pad(s)}`;
}

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function blendHex(hexA: string, hexB: string, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const pa = parseInt(hexA.slice(1), 16);
  const pb = parseInt(hexB.slice(1), 16);
  const r = lerpChannel((pa >> 16) & 255, (pb >> 16) & 255, k);
  const g = lerpChannel((pa >> 8) & 255, (pb >> 8) & 255, k);
  const b = lerpChannel(pa & 255, pb & 255, k);
  return `rgb(${r}, ${g}, ${b})`;
}

interface HudSnapshot {
  telemetry: FlightTelemetry;
  throttle: number;
  sas: SasMode;
  rcsOn: boolean;
  landed: boolean;
  crashed: boolean;
  crashReason?: string;
  soiBodyId: string;
  targetBodyId: string | null;
  craftAngle: number;
  radialAngle: number;
  progradeAngle: number | null;
  stageFuelRatio: number;
  stageFuelEmpty: boolean;
  totalFuelRatio: number;
  isStageSpecificFuel: boolean;
  nextStageNumber: number | null;
  nextStageSummary: string;
  hasMoreStages: boolean;
  hasChutes: boolean;
  chutesDeployed: boolean;
  hasLegs: boolean;
  legsDeployed: boolean;
  hasSolar: boolean;
  solarDeployed: boolean;
  hasRcs: boolean;
  milestonesDone: number;
  milestonesTotal: number;
  toast: { text: string; color: string } | null;
  currentThrust: number;
  totalMass: number;
}

function buildHudSnapshot(sim: SimulationState, telemetry: FlightTelemetry): HudSnapshot {
  const craft = sim.craft;
  const body = getBody(craft.soiBodyId);
  const alive = craft.parts.filter((p) => !p.destroyed);

  const stageFuel = getActiveStageFuel(craft);
  const stageFuelRatio =
    stageFuel.capacity > 0 ? stageFuel.fuel / stageFuel.capacity : 0;
  const totalFuelRatio =
    craft.fuelCapacity > 0 ? craft.fuelMass / craft.fuelCapacity : 0;

  const remainingStages = Array.from(
    new Set(
      alive
        .map((p) => p.stage)
        .filter((s): s is number => s !== undefined && s >= craft.nextStageIndex)
    )
  ).sort((a, b) => a - b);

  const nextStageIdx = remainingStages[0];
  let nextStageSummary = "All Fired";
  if (nextStageIdx !== undefined) {
    const names = Array.from(
      new Set(
        alive
          .filter((p) => p.stage === nextStageIdx)
          .map((p) => getPartDef(p.defId).shortName)
      )
    );
    nextStageSummary = names.slice(0, 2).join(" + ") + (names.length > 2 ? "…" : "");
  } else if (alive.some((p) => getPartDef(p.defId).thrust && !p.engineOn)) {
    nextStageSummary = "Ignite Engines";
  }

  const chutes = alive.filter((p) => getPartDef(p.defId).isParachute);
  const legs = alive.filter((p) => getPartDef(p.defId).isLandingLeg);
  const solars = alive.filter((p) => getPartDef(p.defId).isSolar);
  const hasRcs = alive.some((p) => getPartDef(p.defId).isRcs);

  const radialAngle = Math.atan2(craft.y, craft.x);

  // Match navball Prograde marker with current speed frame (SURF in atmosphere, ORBIT in space)
  let navVx = craft.vx;
  let navVy = craft.vy;
  if (telemetry.speedFrame === "SURF") {
    const sv = bodySurfaceVelocityAt(body, craft.x, craft.y);
    navVx -= sv.vx;
    navVy -= sv.vy;
  }
  const spd = Math.hypot(navVx, navVy);
  const progradeAngle = !craft.landed && spd > 4 ? Math.atan2(navVy, navVx) : null;

  const toast =
    sim.recentToast && sim.missionTime <= sim.recentToast.until
      ? { text: sim.recentToast.text, color: sim.recentToast.color }
      : null;

  return {
    telemetry,
    throttle: craft.throttle,
    sas: craft.sas,
    rcsOn: craft.rcsOn,
    landed: craft.landed,
    crashed: craft.crashed,
    crashReason: craft.crashReason,
    soiBodyId: craft.soiBodyId,
    targetBodyId: craft.targetBodyId,
    craftAngle: craft.angle,
    radialAngle,
    progradeAngle,
    stageFuelRatio,
    stageFuelEmpty:
      stageFuel.isStageSpecific && stageFuel.capacity > 0 && stageFuel.fuel < 0.01,
    totalFuelRatio,
    isStageSpecificFuel: stageFuel.isStageSpecific,
    nextStageNumber: nextStageIdx !== undefined ? nextStageIdx + 1 : null,
    nextStageSummary,
    hasMoreStages: remainingStages.length > 0,
    hasChutes: chutes.length > 0,
    chutesDeployed: chutes.some((p) => p.deployed),
    hasLegs: legs.length > 0,
    legsDeployed: legs.some((p) => p.deployed),
    hasSolar: solars.length > 0,
    solarDeployed: solars.some((p) => p.deployed),
    hasRcs,
    milestonesDone: sim.milestones.filter((m) => m.achievedAt !== undefined).length,
    milestonesTotal: sim.milestones.length,
    toast,
    currentThrust: craft.currentThrust,
    totalMass: craft.totalMass
  };
}

export function FlightWorkspace({
  blueprint,
  cheats,
  onToggleCheat,
  onOpenGuide,
  onExitToVab
}: FlightWorkspaceProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<SimulationState>(createSimulationFromBlueprint(blueprint));
  const cheatsRef = useRef<GameCheats>(cheats);
  cheatsRef.current = cheats;

  const controlsRef = useRef<FlightControls>({
    turnLeft: false,
    turnRight: false,
    throttleUp: false,
    throttleDown: false
  });

  const [viewMode, setViewMode] = useState<"flight" | "map">("flight");
  const viewModeRef = useRef<"flight" | "map">("flight");
  viewModeRef.current = viewMode;

  const [muted, setMuted] = useState(spaceAudio.isMuted());
  const [showMilestones, setShowMilestones] = useState(false);
  const [showCheats, setShowCheats] = useState(false);
  const [showAdvisor, setShowAdvisor] = useState(true);
  const [activeMetricHelp, setActiveMetricHelp] = useState<string | null>(null);
  const [mapFocusId, setMapFocusId] = useState<string>("craft");
  const mapFocusRef = useRef<string>("craft");
  mapFocusRef.current = mapFocusId;

  const flightPpmRef = useRef<number>(10.5);
  const mapScaleRef = useRef<number>(0.00028);
  const mapPanRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    panX0: number;
    panY0: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, panX0: 0, panY0: 0 });

  const mapBodyHitsRef = useRef<Array<{ id: string; sx: number; sy: number; r: number }>>([]);

  const [hud, setHud] = useState<HudSnapshot>(() => {
    const initial = stepSimulation(
      simRef.current,
      0.001,
      controlsRef.current,
      cheatsRef.current
    );
    return buildHudSnapshot(simRef.current, initial);
  });

  const handleRevert = useCallback(() => {
    spaceAudio.unlock();
    spaceAudio.updateThrust(0, 1);
    simRef.current = createSimulationFromBlueprint(blueprint);
    flightPpmRef.current = Math.max(
      4.5,
      Math.min(13, 210 / Math.max(14, simRef.current.craft.boundingRadius * 2.2))
    );
    mapPanRef.current = { x: 0, y: 0 };
    const t = stepSimulation(
      simRef.current,
      0.001,
      controlsRef.current,
      cheatsRef.current
    );
    setHud(buildHudSnapshot(simRef.current, t));
  }, [blueprint]);

  useEffect(() => {
    flightPpmRef.current = Math.max(
      4.5,
      Math.min(13, 220 / Math.max(14, simRef.current.craft.boundingRadius * 2.2))
    );
    return () => {
      spaceAudio.updateThrust(0, 1);
    };
  }, []);

  const handleStage = useCallback(() => {
    spaceAudio.unlock();
    triggerNextStage(simRef.current);
  }, []);

  const handleSetThrottle = useCallback((val: number) => {
    spaceAudio.unlock();
    simRef.current.craft.throttle = Math.max(0, Math.min(1, val));
  }, []);

  const handleSetSas = useCallback((mode: SasMode) => {
    spaceAudio.unlock();
    simRef.current.craft.sas = mode;
  }, []);

  const handleToggleRcs = useCallback(() => {
    spaceAudio.unlock();
    simRef.current.craft.rcsOn = !simRef.current.craft.rcsOn;
  }, []);

  const handleToggleUtility = useCallback((kind: "parachute" | "leg" | "solar") => {
    spaceAudio.unlock();
    toggleAllPartsOfType(simRef.current, kind);
  }, []);

  const handleWarpStep = useCallback((delta: number) => {
    spaceAudio.unlock();
    const cur = simRef.current.timeWarp;
    let idx = TIME_WARP_STEPS.indexOf(cur);
    if (idx === -1) {
      idx = TIME_WARP_STEPS.findIndex((v) => v >= cur);
      if (idx === -1) idx = 0;
    }
    const nextIdx = Math.max(0, Math.min(TIME_WARP_STEPS.length - 1, idx + delta));
    simRef.current.timeWarp = TIME_WARP_STEPS[nextIdx];
  }, []);

  const handleToggleMute = useCallback(() => {
    spaceAudio.unlock();
    const next = !spaceAudio.isMuted();
    spaceAudio.setMuted(next);
    setMuted(next);
  }, []);

  const handleSetTarget = useCallback((bodyId: string | null) => {
    simRef.current.craft.targetBodyId = bodyId;
    if (bodyId) {
      const b = getBody(bodyId);
      simRef.current.recentToast = {
        text: `Target Navigasi Terkunci: ${b.name}`,
        color: "#38BDF8",
        until: simRef.current.missionTime + 3.2
      };
    }
  }, []);

  const handleFocusMap = useCallback((target: string) => {
    setMapFocusId(target);
    mapPanRef.current = { x: 0, y: 0 };
    if (target === "sun") {
      mapScaleRef.current = 0.000000024;
    } else if (target === "earth") {
      mapScaleRef.current = 0.000025;
    } else if (target === "craft") {
      const b = getBody(simRef.current.craft.soiBodyId);
      mapScaleRef.current = Math.min(0.00045, 110 / Math.max(b.radius, 50_000));
    } else {
      const b = getBody(target);
      mapScaleRef.current = Math.min(0.0008, 120 / Math.max(b.radius, 20_000));
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLInputElement && e.target.type !== "range")
      ) {
        return;
      }
      spaceAudio.unlock();
      const key = e.key.toLowerCase();

      if (key === "a" || key === "arrowleft") {
        if (key === "arrowleft") e.preventDefault();
        controlsRef.current.turnLeft = true;
      } else if (key === "d" || key === "arrowright") {
        if (key === "arrowright") e.preventDefault();
        controlsRef.current.turnRight = true;
      } else if (key === "w" || key === "arrowup" || key === "shift") {
        if (key === "arrowup") e.preventDefault();
        controlsRef.current.throttleUp = true;
      } else if (key === "s" || key === "arrowdown" || key === "control") {
        if (key === "arrowdown") e.preventDefault();
        controlsRef.current.throttleDown = true;
      } else if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        triggerNextStage(simRef.current);
      } else if (key === "z" && !e.repeat) {
        simRef.current.craft.throttle = 1;
      } else if (key === "x" && !e.repeat) {
        simRef.current.craft.throttle = 0;
      } else if (key === "m" && !e.repeat) {
        setViewMode((prev) => (prev === "flight" ? "map" : "flight"));
      } else if (key === "." && !e.repeat) {
        handleWarpStep(1);
      } else if (key === "," && !e.repeat) {
        handleWarpStep(-1);
      } else if (key === "p" && !e.repeat) {
        toggleAllPartsOfType(simRef.current, "parachute");
      } else if (key === "g" && !e.repeat) {
        toggleAllPartsOfType(simRef.current, "leg");
      } else if (key === "r" && !e.repeat) {
        simRef.current.craft.rcsOn = !simRef.current.craft.rcsOn;
      } else if (key === "t" && !e.repeat) {
        const order: SasMode[] = ["off", "stability", "prograde", "retrograde"];
        const idx = order.indexOf(simRef.current.craft.sas);
        simRef.current.craft.sas = order[(idx + 1) % order.length];
      } else if ((key === "=" || key === "+") && !e.repeat) {
        if (viewModeRef.current === "flight") {
          flightPpmRef.current = Math.min(34, flightPpmRef.current * 1.25);
        } else {
          mapScaleRef.current = Math.min(0.02, mapScaleRef.current * 1.4);
        }
      } else if (key === "-" && !e.repeat) {
        if (viewModeRef.current === "flight") {
          flightPpmRef.current = Math.max(0.18, flightPpmRef.current / 1.25);
        } else {
          mapScaleRef.current = Math.max(1e-9, mapScaleRef.current / 1.4);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === "a" || key === "arrowleft") controlsRef.current.turnLeft = false;
      if (key === "d" || key === "arrowright") controlsRef.current.turnRight = false;
      if (key === "w" || key === "arrowup" || key === "shift") {
        controlsRef.current.throttleUp = false;
      }
      if (key === "s" || key === "arrowdown" || key === "control") {
        controlsRef.current.throttleDown = false;
      }
    };

    const onBlur = () => {
      controlsRef.current = {
        turnLeft: false,
        turnRight: false,
        throttleUp: false,
        throttleDown: false
      };
    };

    const onGlobalPointerRelease = () => {
      controlsRef.current.turnLeft = false;
      controlsRef.current.turnRight = false;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("pointerup", onGlobalPointerRelease);
    window.addEventListener("pointercancel", onGlobalPointerRelease);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("pointerup", onGlobalPointerRelease);
      window.removeEventListener("pointercancel", onGlobalPointerRelease);
    };
  }, [handleWarpStep]);

  // ── MAIN 60Hz SIMULATION + CANVAS RENDERING LOOP ──────────────────
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let lastHudSync = 0;

    const drawFlightView = (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      sim: SimulationState,
      telemetry: FlightTelemetry,
      timeSec: number
    ) => {
      const craft = sim.craft;
      const body = getBody(craft.soiBodyId);
      const ppm = flightPpmRef.current;
      const cx = w * 0.5;
      const cy = h * 0.52;

      const rCraft = Math.hypot(craft.x, craft.y);
      const theta = Math.atan2(craft.y, craft.x);
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const uRightX = sinT;
      const uRightY = -cosT;

      const worldToScreen = (wx: number, wy: number) => {
        const dx = wx - craft.x;
        const dy = wy - craft.y;
        return {
          sx: cx + (dx * uRightX + dy * uRightY) * ppm,
          sy: cy - (dx * cosT + dy * sinT) * ppm
        };
      };

      // 1. Atmospheric Sky Gradient -> Space Void
      const atmFrac =
        body.atmosphereHeight > 0
          ? Math.max(0, Math.min(1, 1 - telemetry.altitude / body.atmosphereHeight))
          : 0;
      const skyAlpha = Math.pow(atmFrac, 0.72);

      let zenithAtm = "#09214A";
      let horizonAtm = "#6AB8EB";
      if (body.id === "mars") {
        zenithAtm = "#24110B";
        horizonAtm = "#C26A41";
      } else if (body.id === "venus") {
        zenithAtm = "#322208";
        horizonAtm = "#D69E2E";
      }

      const skyTop = blendHex("#04070F", zenithAtm, skyAlpha);
      const skyBot = blendHex("#070D1C", horizonAtm, skyAlpha);
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, skyTop);
      skyGrad.addColorStop(0.65, blendHex("#050914", horizonAtm, skyAlpha * 0.62));
      skyGrad.addColorStop(1, skyBot);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Parallax Starfield
      const starOpacity = Math.max(0, 1 - skyAlpha * 1.18);
      if (starOpacity > 0.03) {
        const diag = Math.hypot(w, h) * 0.62;
        ctx.save();
        for (const st of STARS) {
          const a = st.angle + theta;
          const sx = cx + Math.cos(a) * st.dist * diag;
          const sy = cy + Math.sin(a) * st.dist * diag;
          if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue;
          ctx.globalAlpha = st.alpha * starOpacity;
          ctx.fillStyle = st.tint;
          ctx.fillRect(sx, sy, st.size, st.size);
        }
        ctx.restore();
      }

      // 3. Atmospheric Rim Glow
      const bodyCenterSy = cy + rCraft * ppm;
      const bodyPixelR = body.radius * ppm;
      if (body.atmosphereHeight > 0 && telemetry.altitude > body.atmosphereHeight * 0.25) {
        const atmOuterR = (body.radius + body.atmosphereHeight * 1.25) * ppm;
        if (bodyCenterSy - atmOuterR < h + 200) {
          const halo = ctx.createRadialGradient(
            cx,
            bodyCenterSy,
            Math.max(1, bodyPixelR * 0.995),
            cx,
            bodyCenterSy,
            Math.max(2, atmOuterR)
          );
          halo.addColorStop(0, body.atmosphereColor);
          halo.addColorStop(1, body.atmosphereEdgeColor);
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(cx, bodyCenterSy, atmOuterR, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Curved Rotating Planetary Terrain Surface
      const bodyRotOffset = body.rotationRate * sim.missionTime;
      const horizonHalfSpan = Math.min(
        Math.PI * 0.48,
        Math.max(0.0035, (w * 0.95) / Math.max(1, rCraft * ppm))
      );
      const samples = 96;
      const firstAngle = theta - horizonHalfSpan;
      const firstR = body.radius + terrainHeightAt(body, firstAngle - bodyRotOffset);
      const p0 = worldToScreen(firstR * Math.cos(firstAngle), firstR * Math.sin(firstAngle));

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      for (let i = 1; i <= samples; i++) {
        const a = theta - horizonHalfSpan + (i / samples) * (horizonHalfSpan * 2);
        const tr = body.radius + terrainHeightAt(body, a - bodyRotOffset);
        const pt = worldToScreen(tr * Math.cos(a), tr * Math.sin(a));
        ctx.lineTo(pt.sx, pt.sy);
      }
      const lastAngle = theta + horizonHalfSpan;
      const lastR = body.radius + terrainHeightAt(body, lastAngle - bodyRotOffset);
      const pLast = worldToScreen(lastR * Math.cos(lastAngle), lastR * Math.sin(lastAngle));
      ctx.lineTo(pLast.sx + 200, Math.max(h + 200, pLast.sy + 400));
      ctx.lineTo(p0.sx - 200, Math.max(h + 200, p0.sy + 400));
      ctx.closePath();

      const surfGrad = ctx.createLinearGradient(0, cy, 0, h);
      surfGrad.addColorStop(0, body.surfaceColor);
      surfGrad.addColorStop(1, body.surfaceAccent);
      ctx.fillStyle = surfGrad;
      ctx.fill();

      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      // 5. Rotating Earth Launchpad & Umbilical Tower
      if (body.id === "earth" && telemetry.altitude < 6000) {
        const padWorldTheta = Math.PI / 2 + bodyRotOffset;
        const padPt = worldToScreen(
          body.radius * Math.cos(padWorldTheta),
          body.radius * Math.sin(padWorldTheta)
        );
        if (padPt.sx > -300 && padPt.sx < w + 300 && padPt.sy > -200 && padPt.sy < h + 250) {
          ctx.save();
          ctx.translate(padPt.sx, padPt.sy);
          ctx.rotate(theta - padWorldTheta);

          const padW = 48 * ppm;
          const padH = 3.2 * ppm;
          ctx.fillStyle = "#334155";
          ctx.fillRect(-padW / 2, 0, padW, padH);
          ctx.fillStyle = "#475569";
          ctx.fillRect(-padW * 0.42, -0.5 * ppm, padW * 0.84, 0.9 * ppm);

          ctx.fillStyle = "#0F172A";
          ctx.fillRect(-5 * ppm, 0.3 * ppm, 10 * ppm, 2.2 * ppm);

          ctx.fillStyle = "#F59E0B";
          ctx.fillRect(-14 * ppm, -0.5 * ppm, 2.5 * ppm, 0.5 * ppm);
          ctx.fillRect(11.5 * ppm, -0.5 * ppm, 2.5 * ppm, 0.5 * ppm);

          const tx = -12.5 * ppm;
          const tw = 2.6 * ppm;
          const th = 36 * ppm;
          ctx.strokeStyle = "#94A3B8";
          ctx.lineWidth = Math.max(1, ppm * 0.14);
          ctx.strokeRect(tx - tw / 2, -th, tw, th);
          const bays = 8;
          ctx.beginPath();
          for (let b = 0; b < bays; b++) {
            const y0 = -(b / bays) * th;
            const y1 = -((b + 1) / bays) * th;
            ctx.moveTo(tx - tw / 2, y0);
            ctx.lineTo(tx + tw / 2, y1);
            ctx.moveTo(tx + tw / 2, y0);
            ctx.lineTo(tx - tw / 2, y1);
          }
          ctx.stroke();

          ctx.fillStyle = "#64748B";
          ctx.fillRect(tx + tw / 2, -20 * ppm, 8.5 * ppm, 0.9 * ppm);
          const blink = Math.sin(timeSec * 4) > 0;
          ctx.fillStyle = blink ? "#EF4444" : "#7F1D1D";
          ctx.beginPath();
          ctx.arc(tx, -th - 0.8 * ppm, Math.max(1.8, 0.45 * ppm), 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
        }
      }

      // 6. Particles
      for (const pt of sim.particles) {
        const s = worldToScreen(pt.x, pt.y);
        if (s.sx < -40 || s.sx > w + 40 || s.sy < -40 || s.sy > h + 40) continue;
        const frac = pt.life / pt.maxLife;
        const rad = (pt.size + (pt.maxSize - pt.size) * frac) * ppm * 0.5;
        ctx.save();
        ctx.globalAlpha = Math.max(0, (1 - frac) * (pt.kind === "smoke" ? 0.45 : 0.85));
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(s.sx, s.sy, Math.max(1.2, rad), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 7. Detached Tumbling Debris
      const vacFactor =
        body.atmosphereHeight > 0
          ? Math.min(1, Math.max(0, telemetry.altitude / body.atmosphereHeight))
          : 1;

      for (const d of sim.debris) {
        const ds = worldToScreen(d.x, d.y);
        if (ds.sx < -180 || ds.sx > w + 180 || ds.sy < -180 || ds.sy > h + 180) continue;
        ctx.save();
        ctx.translate(ds.sx, ds.sy);
        ctx.rotate(theta - d.angle);
        for (const p of d.parts) {
          const def = getPartDef(p.defId);
          ctx.save();
          ctx.translate(p.lx * ppm, -p.ly * ppm);
          drawPart(ctx, def, {
            ppm,
            rotation: p.rotation,
            flipX: p.flipX,
            deployProgress: p.deployProgress,
            heatLoad: p.heatLoad,
            engineThrottle: 0,
            vacuumFactor: vacFactor,
            time: timeSec
          });
          ctx.restore();
        }
        ctx.restore();
      }

      // 8. Active Player Craft + Mach Vapor Cone + Re-entry Plasma
      if (!craft.crashed) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(theta - craft.angle);

        for (const p of craft.parts) {
          if (p.destroyed) continue;
          const def = getPartDef(p.defId);
          // Visual engine gimbal deflection when steering (matches real TVC direction!)
          const gimbalTiltDeg =
            def.thrust && p.spool > 0.04
              ? craft.gimbalCmd * (def.gimbalDeg ?? 5) * 1.4
              : 0;
          ctx.save();
          ctx.translate(p.lx * ppm, -p.ly * ppm);
          drawPart(ctx, def, {
            ppm,
            rotation: p.rotation + gimbalTiltDeg,
            flipX: p.flipX,
            deployProgress: p.deployProgress,
            heatLoad: p.heatLoad,
            engineThrottle: def.thrust ? p.spool : 0,
            vacuumFactor: vacFactor,
            time: timeSec
          });

          if (
            def.isRcs &&
            craft.rcsOn &&
            !craft.landed &&
            (controlsRef.current.turnLeft || controlsRef.current.turnRight)
          ) {
            const dir = p.flipX ? -1 : 1;
            ctx.fillStyle = "rgba(224, 242, 254, 0.72)";
            ctx.beginPath();
            ctx.moveTo(dir * def.width * ppm * 0.45, 0);
            ctx.lineTo(dir * (def.width * ppm * 0.45 + 2.2 * ppm), -0.45 * ppm);
            ctx.lineTo(dir * (def.width * ppm * 0.45 + 2.2 * ppm), 0.45 * ppm);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }

        // Prandtl-Glauert Transonic Mach Vapor Cone (~Mach 0.92 - 1.12 in humid atmosphere)
        if (
          telemetry.mach >= 0.92 &&
          telemetry.mach <= 1.12 &&
          telemetry.atmPressureAtm > 0.08 &&
          !craft.landed
        ) {
          const peak = 1 - Math.abs(telemetry.mach - 1.01) / 0.11;
          const coneAlpha = Math.max(0, Math.min(0.45, peak * 0.42 * Math.min(1, telemetry.atmPressureAtm * 1.6)));
          const rCone = Math.max(14, craft.boundingRadius * ppm * 0.75);
          ctx.save();
          const grad = ctx.createLinearGradient(0, -rCone * 0.4, 0, rCone * 1.1);
          grad.addColorStop(0, `rgba(241, 245, 249, ${coneAlpha})`);
          grad.addColorStop(1, "rgba(241, 245, 249, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, -rCone * 0.35);
          ctx.lineTo(-rCone * 1.35, rCone * 0.9);
          ctx.lineTo(rCone * 1.35, rCone * 0.9);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // Re-entry plasma bow-shock aligned to air-relative velocity
        if (telemetry.maxTemp > 640 && atmFrac > 0.02) {
          const intensity = Math.min(1, (telemetry.maxTemp - 640) / 850);
          const sv = bodySurfaceVelocityAt(body, craft.x, craft.y);
          const vAngle = Math.atan2(craft.vy - sv.vy, craft.vx - sv.vx);
          const localVelAng = craft.angle - vAngle;
          ctx.save();
          ctx.rotate(localVelAng);
          const rShock = Math.max(18, craft.boundingRadius * ppm * 1.05);
          ctx.strokeStyle = `rgba(251, 146, 60, ${0.45 + intensity * 0.45})`;
          ctx.lineWidth = Math.max(3, 5 * intensity);
          ctx.beginPath();
          ctx.arc(0, 0, rShock, -Math.PI * 0.82, -Math.PI * 0.18);
          ctx.stroke();
          ctx.strokeStyle = `rgba(254, 240, 138, ${0.35 + intensity * 0.5})`;
          ctx.lineWidth = Math.max(1.5, 2.5 * intensity);
          ctx.beginPath();
          ctx.arc(0, 0, rShock * 0.94, -Math.PI * 0.78, -Math.PI * 0.22);
          ctx.stroke();
          ctx.restore();
        }

        ctx.restore();

        if (ppm < 0.7) {
          ctx.save();
          ctx.strokeStyle = "#38BDF8";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(cx, cy - 8);
          ctx.lineTo(cx + 8, cy);
          ctx.lineTo(cx, cy + 8);
          ctx.lineTo(cx - 8, cy);
          ctx.closePath();
          ctx.stroke();
          ctx.restore();
        }
      }
    };

    const drawMapView = (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      sim: SimulationState,
      telemetry: FlightTelemetry
    ) => {
      const craft = sim.craft;
      const soiBody = getBody(craft.soiBodyId);
      const t = sim.missionTime;
      const scale = mapScaleRef.current;
      const cx = w * 0.5;
      const cy = h * 0.5;

      ctx.fillStyle = "#050912";
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      for (let i = 0; i < 90; i++) {
        const st = STARS[i];
        const sx = ((Math.cos(st.angle) * 0.5 + 0.5) * w) % w;
        const sy = ((Math.sin(st.angle) * 0.5 + 0.5) * h) % h;
        ctx.globalAlpha = st.alpha * 0.35;
        ctx.fillStyle = st.tint;
        ctx.fillRect(sx, sy, st.size, st.size);
      }
      ctx.restore();

      const soiHelio = bodyHeliocentricState(soiBody, t);
      const craftHelioX = soiHelio.x + craft.x;
      const craftHelioY = soiHelio.y + craft.y;

      let focusX = craftHelioX;
      let focusY = craftHelioY;
      if (mapFocusRef.current !== "craft") {
        const fb = getBody(mapFocusRef.current);
        const fh = bodyHeliocentricState(fb, t);
        focusX = fh.x;
        focusY = fh.y;
      }

      const camX = focusX + mapPanRef.current.x;
      const camY = focusY + mapPanRef.current.y;

      const helioToScreen = (hx: number, hy: number) => ({
        sx: cx + (hx - camX) * scale,
        sy: cy - (hy - camY) * scale
      });

      const hits: Array<{ id: string; sx: number; sy: number; r: number }> = [];

      for (const body of CELESTIAL_BODIES) {
        if (!body.parentId || body.orbitRadius <= 0) continue;
        const parent = getBody(body.parentId);
        const pHelio = bodyHeliocentricState(parent, t);
        const ps = helioToScreen(pHelio.x, pHelio.y);
        const orbR = body.orbitRadius * scale;
        if (orbR < 3 || orbR > 120_000) continue;

        ctx.save();
        const isTarget = craft.targetBodyId === body.id;
        ctx.strokeStyle = isTarget
          ? "rgba(245, 158, 11, 0.55)"
          : "rgba(148, 163, 184, 0.16)";
        ctx.lineWidth = isTarget ? 1.5 : 1;
        if (isTarget) ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(ps.sx, ps.sy, orbR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (const body of CELESTIAL_BODIES) {
        const bh = bodyHeliocentricState(body, t);
        const bs = helioToScreen(bh.x, bh.y);
        const pixR = body.radius * scale;
        const soiPixR = Number.isFinite(body.soiRadius) ? body.soiRadius * scale : 0;

        const cullPad = Math.max(pixR, soiPixR) + 80;
        if (
          bs.sx < -cullPad ||
          bs.sx > w + cullPad ||
          bs.sy < -cullPad ||
          bs.sy > h + cullPad
        ) {
          continue;
        }

        const isSoi = body.id === craft.soiBodyId;
        const isTarget = body.id === craft.targetBodyId;

        if (soiPixR > 12 && soiPixR < 40_000) {
          ctx.save();
          ctx.strokeStyle = isTarget
            ? "rgba(245, 158, 11, 0.42)"
            : isSoi
              ? "rgba(56, 189, 248, 0.32)"
              : "rgba(148, 163, 184, 0.14)";
          ctx.lineWidth = isSoi || isTarget ? 1.25 : 1;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.arc(bs.sx, bs.sy, soiPixR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        if (body.atmosphereHeight > 0 && pixR > 4) {
          const atmR = (body.radius + body.atmosphereHeight) * scale;
          const halo = ctx.createRadialGradient(
            bs.sx,
            bs.sy,
            Math.max(1, pixR * 0.96),
            bs.sx,
            bs.sy,
            Math.max(pixR + 2, atmR)
          );
          halo.addColorStop(0, body.atmosphereColor);
          halo.addColorStop(1, body.atmosphereEdgeColor);
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(bs.sx, bs.sy, Math.max(pixR + 2, atmR), 0, Math.PI * 2);
          ctx.fill();
        }

        const drawR = Math.max(body.id === "sun" ? 8 : 4.5, pixR);
        ctx.save();
        ctx.fillStyle = body.mapColor;
        ctx.beginPath();
        ctx.arc(bs.sx, bs.sy, drawR, 0, Math.PI * 2);
        ctx.fill();

        if (isTarget) {
          ctx.strokeStyle = "#F59E0B";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(bs.sx, bs.sy, drawR + 4, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.font = '600 11px "Inter", system-ui, sans-serif';
        ctx.fillStyle = isTarget ? "#FBBF24" : isSoi ? "#7DD3FC" : "#94A3B8";
        ctx.textAlign = "center";
        ctx.fillText(body.name.toUpperCase(), bs.sx, bs.sy - drawR - 7);
        ctx.restore();

        hits.push({ id: body.id, sx: bs.sx, sy: bs.sy, r: Math.max(16, drawR + 6) });
      }
      mapBodyHitsRef.current = hits;

      if (!craft.landed && !craft.crashed) {
        const sample = sampleOrbitPath(telemetry.orbit, soiBody, 200);
        if (sample.points.length > 1) {
          ctx.save();
          ctx.strokeStyle = telemetry.orbit.isEscape
            ? "#F59E0B"
            : telemetry.orbit.isStableOrbit
              ? "#38BDF8"
              : "#F97316";
          ctx.lineWidth = 2;
          if (telemetry.orbit.isEscape || telemetry.orbit.isSuborbital) {
            ctx.setLineDash([7, 5]);
          }
          ctx.beginPath();
          sample.points.forEach((pt, idx) => {
            const s = helioToScreen(soiHelio.x + pt.x, soiHelio.y + pt.y);
            if (idx === 0) ctx.moveTo(s.sx, s.sy);
            else ctx.lineTo(s.sx, s.sy);
          });
          ctx.stroke();
          ctx.restore();

          if (sample.apoapsisPos) {
            const ap = helioToScreen(
              soiHelio.x + sample.apoapsisPos.x,
              soiHelio.y + sample.apoapsisPos.y
            );
            drawOrbitMarker(
              ctx,
              ap.sx,
              ap.sy,
              `Ap ${formatDist(telemetry.orbit.apoapsisAlt)}`,
              "#38BDF8"
            );
          }

          if (sample.periapsisPos && telemetry.orbit.periapsisAlt > 0) {
            const pe = helioToScreen(
              soiHelio.x + sample.periapsisPos.x,
              soiHelio.y + sample.periapsisPos.y
            );
            drawOrbitMarker(
              ctx,
              pe.sx,
              pe.sy,
              `Pe ${formatDist(telemetry.orbit.periapsisAlt)}`,
              telemetry.orbit.isStableOrbit ? "#10B981" : "#F59E0B"
            );
          }

          if (sample.impactPos) {
            const imp = helioToScreen(
              soiHelio.x + sample.impactPos.x,
              soiHelio.y + sample.impactPos.y
            );
            ctx.save();
            ctx.strokeStyle = "#EF4444";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(imp.sx - 5, imp.sy - 5);
            ctx.lineTo(imp.sx + 5, imp.sy + 5);
            ctx.moveTo(imp.sx + 5, imp.sy - 5);
            ctx.lineTo(imp.sx - 5, imp.sy + 5);
            ctx.stroke();
            ctx.font = '600 10px "JetBrains Mono", monospace';
            ctx.fillStyle = "#FCA5A5";
            ctx.fillText("IMPACT", imp.sx + 8, imp.sy + 3);
            ctx.restore();
          }
        }
      }

      const cs = helioToScreen(craftHelioX, craftHelioY);
      ctx.save();
      ctx.translate(cs.sx, cs.sy);
      ctx.rotate(Math.PI / 2 - craft.angle);
      ctx.fillStyle = craft.crashed ? "#EF4444" : "#F8FAFC";
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(6, 7);
      ctx.lineTo(0, 3.5);
      ctx.lineTo(-6, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = "rgba(56, 189, 248, 0.7)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cs.sx, cs.sy, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };

    const tick = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const sim = simRef.current;
      const telemetry = stepSimulation(sim, dt, controlsRef.current, cheatsRef.current);

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = canvas.getBoundingClientRect();
        const cw = Math.max(1, Math.floor(rect.width * dpr));
        const ch = Math.max(1, Math.floor(rect.height * dpr));
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          if (viewModeRef.current === "flight") {
            drawFlightView(ctx, rect.width, rect.height, sim, telemetry, ts / 1000);
          } else {
            drawMapView(ctx, rect.width, rect.height, sim, telemetry);
          }
          ctx.restore();
        }
      }

      if (ts - lastHudSync >= 65) {
        lastHudSync = ts;
        setHud(buildHudSnapshot(sim, telemetry));
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleWheel = useCallback((e: React.WheelEvent<HTMLCanvasElement>) => {
    const zoomFactor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    if (viewModeRef.current === "flight") {
      flightPpmRef.current = Math.max(
        0.18,
        Math.min(34, flightPpmRef.current * zoomFactor)
      );
    } else {
      mapScaleRef.current = Math.max(
        1e-9,
        Math.min(0.02, mapScaleRef.current * zoomFactor)
      );
    }
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    spaceAudio.unlock();
    if (viewModeRef.current !== "map") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      panX0: mapPanRef.current.x,
      panY0: mapPanRef.current.y
    };
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || viewModeRef.current !== "map") return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;
    const scale = mapScaleRef.current;
    mapPanRef.current = {
      x: dragRef.current.panX0 - dx / scale,
      y: dragRef.current.panY0 + dy / scale
    };
  }, []);

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!dragRef.current.active) return;
      const wasClick = !dragRef.current.moved;
      dragRef.current.active = false;
      if (wasClick && viewModeRef.current === "map") {
        const rect = e.currentTarget.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        for (const hit of mapBodyHitsRef.current) {
          if (Math.hypot(px - hit.sx, py - hit.sy) <= hit.r) {
            if (hit.id !== "sun") {
              handleSetTarget(hit.id);
            }
            return;
          }
        }
      }
    },
    [handleSetTarget]
  );

  const pitchFromVerticalDeg = useMemo(() => {
    const rel = normalizeAngle(hud.radialAngle - hud.craftAngle);
    return (rel * 180) / Math.PI;
  }, [hud.radialAngle, hud.craftAngle]);

  const progradeFromVerticalDeg = useMemo(() => {
    if (hud.progradeAngle === null) return null;
    const rel = normalizeAngle(hud.radialAngle - hud.progradeAngle);
    return (rel * 180) / Math.PI;
  }, [hud.radialAngle, hud.progradeAngle]);

  const targetBody: CelestialBody | null = hud.targetBodyId
    ? getBody(hud.targetBodyId)
    : null;

  const isEncounter =
    targetBody !== null &&
    hud.telemetry.targetClosestApproach !== undefined &&
    hud.telemetry.targetClosestApproach < targetBody.soiRadius;

  const currentTwr =
    hud.totalMass > 0
      ? hud.currentThrust / (hud.totalMass * getBody(hud.soiBodyId).surfaceGravity)
      : 0;

  const toggleMetricHelp = (id: string) =>
    setActiveMetricHelp((cur) => (cur === id ? null : id));

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#04070F] text-slate-100 select-none">
      {/* ── FULLSCREEN FLIGHT / MAP CANVAS ── */}
      <canvas
        ref={canvasRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`block h-full w-full touch-none ${
          viewMode === "map" ? "cursor-grab active:cursor-grabbing" : "cursor-default"
        }`}
      />

      {/* ── TOP MISSION TELEMETRY BAR (CLICK ANY METRIC FOR EXPLANATION) ── */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/80 bg-[#080E1B]/90 px-2.5 py-1.5 backdrop-blur-md">
        {/* Left: Back to VAB, Revert, SOI */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              spaceAudio.updateThrust(0, 1);
              onExitToVab();
            }}
            className="flex items-center gap-1 rounded border border-slate-700 bg-slate-900/90 px-2 py-1 text-xs font-medium text-slate-200 transition hover:border-sky-500/60 hover:text-white cursor-pointer"
            title="Kembali ke VAB (Bengkel Roket)"
          >
            <Wrench className="h-3.5 w-3.5 text-amber-400" />
            <span>VAB</span>
          </button>

          <button
            type="button"
            onClick={handleRevert}
            className="flex items-center gap-1 rounded border border-slate-700 bg-slate-900/90 px-2 py-1 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-white cursor-pointer"
            title="Ulangi dari Launchpad"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Revert</span>
          </button>

          <div className="hidden items-center gap-1.5 rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold tracking-wider text-sky-300 uppercase md:flex">
            <Globe2 className="h-3 w-3" />
            <span>{hud.telemetry.soiBodyName}</span>
          </div>
        </div>

        {/* Center: Clickable Real-World Telemetry Strip */}
        <div className="pointer-events-auto flex flex-1 items-center justify-start gap-1.5 overflow-x-auto px-1 text-[11px] sm:justify-center sm:gap-2.5">
          <TelemetryCell
            label="ALT"
            value={formatDist(hud.telemetry.altitude)}
            active={activeMetricHelp === "alt"}
            onClick={() => toggleMetricHelp("alt")}
          />
          <TelemetryCell
            label={hud.telemetry.speedFrame}
            value={`${Math.round(hud.telemetry.speed).toLocaleString()} m/s`}
            active={activeMetricHelp === "vel"}
            onClick={() => toggleMetricHelp("vel")}
          />
          <TelemetryCell
            label="V/S"
            value={`${hud.telemetry.verticalSpeed >= 0 ? "+" : ""}${hud.telemetry.verticalSpeed.toFixed(1)}`}
            accent={
              hud.telemetry.verticalSpeed > 1
                ? "text-emerald-400"
                : hud.telemetry.verticalSpeed < -15
                  ? "text-amber-400"
                  : "text-slate-200"
            }
            active={activeMetricHelp === "vs"}
            onClick={() => toggleMetricHelp("vs")}
          />
          <TelemetryCell
            label="AP"
            value={
              hud.landed
                ? "PAD"
                : hud.telemetry.orbit.isEscape
                  ? "ESCAPE"
                  : formatDist(hud.telemetry.orbit.apoapsisAlt)
            }
            accent="text-sky-300"
            active={activeMetricHelp === "ap"}
            onClick={() => toggleMetricHelp("ap")}
          />
          <TelemetryCell
            label="PE"
            value={
              hud.landed
                ? "—"
                : hud.telemetry.orbit.periapsisAlt <= 0
                  ? "SUBORB"
                  : formatDist(hud.telemetry.orbit.periapsisAlt)
            }
            accent={
              hud.telemetry.orbit.isStableOrbit ? "text-emerald-400" : "text-amber-300"
            }
            active={activeMetricHelp === "pe"}
            onClick={() => toggleMetricHelp("pe")}
          />

          {/* Real Aerodynamics: Mach & Dynamic Pressure Q (visible in atmosphere on sm+) */}
          {hud.telemetry.atmPressureAtm > 0.005 && (
            <div className="hidden items-center gap-2 md:flex">
              <TelemetryCell
                label="MACH"
                value={hud.telemetry.mach.toFixed(2)}
                accent={hud.telemetry.isTransonic ? "text-amber-300" : "text-slate-200"}
                active={activeMetricHelp === "mach"}
                onClick={() => toggleMetricHelp("mach")}
              />
              <TelemetryCell
                label="Q"
                value={`${hud.telemetry.dynamicPressureKpa.toFixed(1)} kPa`}
                accent={
                  hud.telemetry.dynamicPressureKpa > 22 ? "text-orange-300" : "text-slate-200"
                }
                active={activeMetricHelp === "dynq"}
                onClick={() => toggleMetricHelp("dynq")}
              />
            </div>
          )}

          {/* G-Force */}
          <div className="hidden lg:block">
            <TelemetryCell
              label="G"
              value={`${hud.telemetry.gForce.toFixed(1)}G`}
              accent={hud.telemetry.gForce > 8 ? "text-rose-400" : "text-slate-200"}
              active={activeMetricHelp === "gforce"}
              onClick={() => toggleMetricHelp("gforce")}
            />
          </div>

          {/* Stage Propellant Meter */}
          <button
            type="button"
            onClick={() => toggleMetricHelp("fuel")}
            className={`flex shrink-0 flex-col items-start gap-0.5 rounded px-1.5 py-0.5 transition cursor-pointer ${
              activeMetricHelp === "fuel" ? "bg-sky-500/20 ring-1 ring-sky-400/50" : "hover:bg-slate-800/70"
            }`}
            title="Klik untuk penjelasan Stage Fuel"
          >
            <div className="flex items-center gap-1.5 text-[9px] font-semibold tracking-wider text-slate-400 uppercase">
              <span>{hud.isStageSpecificFuel ? "STG FUEL" : "FUEL"}</span>
              <span className="font-mono-num text-slate-200">
                {cheats.infiniteFuel
                  ? "INF"
                  : `${Math.round(hud.stageFuelRatio * 100)}%`}
              </span>
            </div>
            <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-800 sm:w-18">
              <div
                className={`h-full transition-all duration-100 ${
                  cheats.infiniteFuel
                    ? "bg-sky-400"
                    : hud.stageFuelRatio < 0.15
                      ? "bg-amber-500"
                      : "bg-emerald-400"
                }`}
                style={{
                  width: `${cheats.infiniteFuel ? 100 : Math.max(0, Math.min(100, hud.stageFuelRatio * 100))}%`
                }}
              />
            </div>
          </button>

          <div className="hidden xl:block">
            <TelemetryCell label="MET" value={formatMet(hud.telemetry.missionTime)} />
          </div>
        </div>

        {/* Right: Time Warp, Map, Guide, Advisor, Milestones, Audio, Cheats */}
        <div className="pointer-events-auto flex items-center gap-1">
          <div className="flex items-center rounded border border-slate-700 bg-slate-900/90">
            <button
              type="button"
              onClick={() => handleWarpStep(-1)}
              className="px-1.5 py-1 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              title="Perlambat Time Warp (,)"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span
              className={`font-mono-num min-w-[40px] px-1 text-center text-[11px] font-semibold ${
                hud.telemetry.timeWarp > 1 ? "text-amber-400" : "text-slate-200"
              }`}
            >
              {hud.telemetry.timeWarp >= 1000
                ? `${hud.telemetry.timeWarp / 1000}k×`
                : `${hud.telemetry.timeWarp}×`}
            </span>
            <button
              type="button"
              onClick={() => handleWarpStep(1)}
              className="px-1.5 py-1 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              title="Percepat Time Warp (.)"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              setViewMode((prev) => (prev === "flight" ? "map" : "flight"))
            }
            className={`flex items-center gap-1 rounded border px-2 py-1 text-xs font-semibold transition cursor-pointer ${
              viewMode === "map"
                ? "border-sky-400 bg-sky-500/20 text-sky-200"
                : "border-slate-700 bg-slate-900/90 text-slate-200 hover:border-sky-500/60"
            }`}
            title="Pindah Flight View / Peta Tata Surya (M)"
          >
            <MapIcon className="h-3.5 w-3.5" />
            <span>{viewMode === "map" ? "Flight" : "Map"}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenGuide("orbit")}
            className="flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/15 px-2 py-1 text-xs font-medium text-sky-300 transition hover:bg-sky-500/25 cursor-pointer"
            title="Buka Panduan Terbang & Fisika"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Panduan</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAdvisor((v) => !v)}
            className={`rounded border p-1.5 transition cursor-pointer ${
              showAdvisor
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                : "border-slate-700 bg-slate-900/90 text-slate-400 hover:text-white"
            }`}
            title={showAdvisor ? "Sembunyikan Flight Advisor" : "Tampilkan Flight Advisor"}
          >
            <Compass className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowMilestones((v) => !v);
              setShowCheats(false);
            }}
            className="flex items-center gap-1 rounded border border-slate-700 bg-slate-900/90 px-2 py-1 text-xs font-medium text-emerald-300 transition hover:border-emerald-500/50 cursor-pointer"
            title="Mission Milestones"
          >
            <Award className="h-3.5 w-3.5" />
            <span className="font-mono-num text-[11px]">
              {hud.milestonesDone}/{hud.milestonesTotal}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            className="rounded border border-slate-700 bg-slate-900/90 p-1.5 text-slate-300 hover:border-slate-500 hover:text-white cursor-pointer"
            title={muted ? "Nyalakan Suara" : "Matikan Suara"}
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowCheats((v) => !v);
              setShowMilestones(false);
            }}
            className={`rounded border p-1.5 transition cursor-pointer ${
              showCheats
                ? "border-amber-400 bg-amber-500/15 text-amber-300"
                : "border-slate-700 bg-slate-900/90 text-slate-300 hover:border-slate-500 hover:text-white"
            }`}
            title="Sandbox Cheats"
          >
            <Sliders className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* ── FLOATING ADVISOR, METRIC POPOVER, TOAST & PHYSICS WARNINGS ── */}
      <div className="pointer-events-none absolute inset-x-0 top-24 z-20 flex flex-col items-center gap-1.5 px-3 sm:top-14">
        {/* Clickable Telemetry Explanation Popover */}
        {activeMetricHelp && METRIC_HELP[activeMetricHelp] && (
          <div className="pointer-events-auto w-full max-w-md rounded-xl border border-sky-400/50 bg-[#0A1222]/96 p-3 shadow-2xl backdrop-blur-md space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Info className="h-3.5 w-3.5 text-sky-400" />
                <span className="font-mono-num rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                  {METRIC_HELP[activeMetricHelp].label}
                </span>
                <span className="text-xs font-bold text-slate-100">
                  {METRIC_HELP[activeMetricHelp].title}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveMetricHelp(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-300">
              {METRIC_HELP[activeMetricHelp].summary}
            </p>
            <p className="text-[11px] leading-relaxed text-emerald-300">
              Tips: {METRIC_HELP[activeMetricHelp].tip}
            </p>
          </div>
        )}

        {/* Contextual Live Flight Advisor */}
        {showAdvisor && !hud.crashed && viewMode === "flight" && (
          <div className="pointer-events-auto flex max-w-xl items-center gap-2 rounded-lg border border-slate-700/80 bg-[#0A1222]/85 px-3 py-1.5 text-[11px] text-slate-200 shadow backdrop-blur">
            <Compass className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span className="leading-snug">{hud.telemetry.advisorTip}</span>
            <button
              type="button"
              onClick={() => setShowAdvisor(false)}
              className="shrink-0 text-slate-500 hover:text-slate-200 cursor-pointer"
              title="Sembunyikan Advisor"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {hud.toast && (
          <div
            className="rounded-md border bg-[#0A1222]/92 px-3.5 py-1.5 text-xs font-medium tracking-wide shadow-lg backdrop-blur"
            style={{ borderColor: `${hud.toast.color}66`, color: hud.toast.color }}
          >
            {hud.toast.text}
          </div>
        )}

        {/* Physics Warnings Row */}
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {hud.telemetry.isTransonic && !hud.crashed && (
            <div className="rounded border border-sky-400/50 bg-sky-950/85 px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-sky-200">
              TRANSONIC · MACH {hud.telemetry.mach.toFixed(2)}
            </div>
          )}
          {hud.telemetry.dynamicPressureKpa > 22 && !hud.crashed && (
            <div className="rounded border border-amber-400/60 bg-amber-950/85 px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-amber-200">
              MAX-Q {hud.telemetry.dynamicPressureKpa.toFixed(1)} kPa
            </div>
          )}
          {hud.telemetry.chuteArmedWaiting && !hud.crashed && (
            <div className="rounded border border-emerald-400/60 bg-emerald-950/85 px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-emerald-200">
              CHUTE ARMED — TUNGGU &lt; 285 m/s &amp; 3.5 km
            </div>
          )}
          {hud.telemetry.maxTemp > 640 && !hud.crashed && (
            <div className="flex items-center gap-1 rounded border border-orange-500/60 bg-orange-950/85 px-2.5 py-0.5 text-[10px] font-semibold text-orange-300">
              <Flame className="h-3 w-3 animate-pulse" />
              <span className="font-mono-num">
                THERMAL {Math.round(hud.telemetry.maxTemp)} K
              </span>
            </div>
          )}
          {hud.stageFuelEmpty && hud.hasMoreStages && !hud.crashed && (
            <div className="rounded border border-amber-400/60 bg-amber-950/85 px-2.5 py-0.5 text-[10px] font-semibold text-amber-300">
              Stage Propellant Habis — Tekan STAGE (Space)
            </div>
          )}
        </div>
      </div>

      {/* ── MAP VIEW TOOLBAR (SOLAR SYSTEM FOCUS, TARGETING & PLANET BRIEF) ── */}
      {viewMode === "map" && (
        <div className="pointer-events-auto absolute top-24 left-3 z-20 flex max-w-[92vw] flex-col gap-2 sm:top-14">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#0A1222]/90 p-1.5 backdrop-blur">
            <span className="px-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Focus
            </span>
            <button
              type="button"
              onClick={() => handleFocusMap("craft")}
              className={`rounded px-2 py-0.5 text-[11px] font-medium transition cursor-pointer ${
                mapFocusId === "craft"
                  ? "bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/60"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              Craft
            </button>
            {CELESTIAL_BODIES.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => handleFocusMap(b.id)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition cursor-pointer ${
                  mapFocusId === b.id
                    ? "bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/60"
                    : "text-slate-300 hover:bg-slate-800"
                }`}
              >
                {b.name}
              </button>
            ))}
          </div>

          {targetBody && (
            <div className="max-w-sm rounded-lg border border-amber-500/35 bg-[#0A1222]/94 p-2.5 text-xs backdrop-blur space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Target className="h-3.5 w-3.5 text-amber-400" />
                <span className="text-slate-300">
                  Target: <strong className="text-amber-300">{targetBody.name}</strong>
                </span>
                {hud.telemetry.targetPhaseAngleDeg !== undefined && (
                  <span className="font-mono-num rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-sky-300">
                    Phase {hud.telemetry.targetPhaseAngleDeg >= 0 ? "+" : ""}
                    {Math.round(hud.telemetry.targetPhaseAngleDeg)}°
                  </span>
                )}
                {hud.telemetry.targetClosestApproach !== undefined && (
                  <span
                    className={`font-mono-num rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      isEncounter
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-slate-800 text-slate-200"
                    }`}
                  >
                    {isEncounter
                      ? `ENCOUNTER (${formatDist(hud.telemetry.targetClosestApproach)})`
                      : `CA ${formatDist(hud.telemetry.targetClosestApproach)}`}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleSetTarget(null)}
                  className="ml-auto text-slate-500 hover:text-slate-200 cursor-pointer"
                  title="Hapus Target"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-[10px] leading-snug text-slate-400">
                {targetBody.summary}
              </p>
            </div>
          )}
        </div>
      )}

      {/* ── BOTTOM-CENTER ZOOM & LIVE AERODYNAMIC STATUS ── */}
      <div className="pointer-events-auto absolute bottom-3 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-1 rounded-lg border border-slate-800 bg-[#0A1222]/85 px-2 py-1 text-[11px] text-slate-400 backdrop-blur sm:flex">
        <button
          type="button"
          onClick={() => {
            if (viewMode === "flight") {
              flightPpmRef.current = Math.max(0.18, flightPpmRef.current / 1.35);
            } else {
              mapScaleRef.current = Math.max(1e-9, mapScaleRef.current / 1.5);
            }
          }}
          className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
          title="Zoom Out (-)"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="font-mono-num px-1.5 text-[10px] tracking-wide">
          {viewMode === "map"
            ? "Drag untuk Geser • Klik Planet untuk Lock Target"
            : `TWR ${currentTwr.toFixed(2)} • ${hud.totalMass.toFixed(1)}t${
                hud.telemetry.atmPressureAtm > 0.01
                  ? ` • AoA ${Math.round(hud.telemetry.aoaDeg)}°`
                  : " • VACUUM"
              }`}
        </span>
        <button
          type="button"
          onClick={() => {
            if (viewMode === "flight") {
              flightPpmRef.current = Math.min(34, flightPpmRef.current * 1.35);
            } else {
              mapScaleRef.current = Math.min(0.02, mapScaleRef.current * 1.5);
            }
          }}
          className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
          title="Zoom In (+)"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* ── LEFT FLIGHT DOCK: THROTTLE + STAGE TRIGGER ── */}
      <aside className="pointer-events-auto absolute bottom-3 left-2.5 z-20 flex flex-col-reverse items-start gap-2 sm:bottom-4 sm:left-4 sm:flex-row sm:items-end">
        <div className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0A1222]/90 p-1.5 backdrop-blur-md sm:p-2">
          <div className="flex items-center gap-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
            <Gauge className="h-3 w-3 text-amber-400" />
            <span className="font-mono-num text-slate-100">
              {Math.round(hud.throttle * 100)}%
            </span>
          </div>

          <button
            type="button"
            onClick={() => handleSetThrottle(1)}
            className="w-full rounded border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[10px] font-semibold text-amber-300 hover:border-amber-400/60 cursor-pointer"
            title="Full Throttle (Z)"
          >
            MAX
          </button>

          <div className="relative flex h-28 w-8 items-center justify-center sm:h-40 sm:w-9">
            <input
              type="range"
              aria-label="Engine Throttle"
              min={0}
              max={100}
              step={1}
              value={Math.round(hud.throttle * 100)}
              onChange={(e) => handleSetThrottle(Number(e.target.value) / 100)}
              onPointerUp={(e) => e.currentTarget.blur()}
              className="h-2 w-24 -rotate-90 cursor-pointer accent-amber-500 sm:w-36"
            />
          </div>

          <button
            type="button"
            onClick={() => handleSetThrottle(0)}
            className="w-full rounded border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[10px] font-semibold text-slate-300 hover:border-red-400/60 hover:text-red-300 cursor-pointer"
            title="Matikan Mesin (X)"
          >
            CUT
          </button>
        </div>

        <button
          type="button"
          disabled={hud.crashed}
          onClick={handleStage}
          className={`flex min-w-[94px] flex-col items-start gap-0.5 rounded-xl border px-2.5 py-2 text-left shadow-lg transition active:scale-[0.98] disabled:opacity-40 cursor-pointer sm:min-w-[126px] sm:px-3 sm:py-2.5 ${
            hud.stageFuelEmpty && hud.hasMoreStages
              ? "border-amber-400 bg-amber-500/25 text-amber-100 ring-2 ring-amber-400/50"
              : "border-amber-500/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
          }`}
          title="Aktifkan Stage Berikutnya (Space)"
        >
          <div className="flex w-full items-center justify-between gap-1.5">
            <span className="flex items-center gap-1 text-[11px] font-bold tracking-wider uppercase sm:text-xs">
              <Layers className="h-3.5 w-3.5" />
              STAGE {hud.nextStageNumber ?? "—"}
            </span>
            <span className="hidden rounded bg-black/40 px-1 py-0.5 font-mono-num text-[9px] text-amber-300 sm:inline">
              SPC
            </span>
          </div>
          <span className="max-w-[96px] truncate text-[10px] text-amber-200/85 sm:max-w-[116px]">
            {hud.nextStageSummary}
          </span>
        </button>
      </aside>

      {/* ── RIGHT FLIGHT DOCK: NAVBALL, SAS, ATTITUDE & UTILITIES ── */}
      <aside className="pointer-events-auto absolute right-2.5 bottom-3 z-20 flex flex-col items-end gap-2 sm:right-4 sm:bottom-4">
        <div className="flex flex-wrap justify-end gap-1">
          {hud.hasRcs && (
            <UtilityPill
              label="RCS"
              active={hud.rcsOn}
              onClick={handleToggleRcs}
              icon={<Zap className="h-3 w-3" />}
            />
          )}
          {hud.hasLegs && (
            <UtilityPill
              label="LEGS"
              active={hud.legsDeployed}
              onClick={() => handleToggleUtility("leg")}
              icon={<ChevronDown className="h-3 w-3" />}
            />
          )}
          {hud.hasChutes && (
            <UtilityPill
              label={hud.telemetry.chuteArmedWaiting ? "ARMED" : "CHUTE"}
              active={hud.chutesDeployed}
              onClick={() => handleToggleUtility("parachute")}
              icon={<Wind className="h-3 w-3" />}
            />
          )}
          {hud.hasSolar && (
            <UtilityPill
              label="SOLAR"
              active={hud.solarDeployed}
              onClick={() => handleToggleUtility("solar")}
              icon={<Sun className="h-3 w-3" />}
            />
          )}
        </div>

        <div className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-[#0A1222]/90 p-2 backdrop-blur-md">
          <div className="flex flex-col items-center gap-1">
            <svg
              width="72"
              height="72"
              viewBox="-40 -40 80 80"
              className="overflow-visible"
              aria-label="Attitude Navball"
            >
              <defs>
                <clipPath id="navball-clip">
                  <circle cx="0" cy="0" r="34" />
                </clipPath>
              </defs>
              <g clipPath="url(#navball-clip)">
                <rect x="-40" y="-40" width="80" height="40" fill="#0F294A" />
                <rect x="-40" y="0" width="80" height="40" fill="#2A1F18" />
                <line x1="-36" y1="0" x2="36" y2="0" stroke="#94A3B8" strokeWidth="1" />
                <line
                  x1="0"
                  y1="-36"
                  x2="0"
                  y2="36"
                  stroke="rgba(148,163,184,0.28)"
                  strokeWidth="1"
                  strokeDasharray="2 3"
                />

                {progradeFromVerticalDeg !== null && (
                  <>
                    <g transform={`rotate(${progradeFromVerticalDeg})`}>
                      <circle
                        cx="0"
                        cy="-24"
                        r="4.2"
                        fill="none"
                        stroke="#10B981"
                        strokeWidth="1.6"
                      />
                      <circle cx="0" cy="-24" r="1.2" fill="#10B981" />
                    </g>
                    <g transform={`rotate(${progradeFromVerticalDeg + 180})`}>
                      <circle
                        cx="0"
                        cy="-24"
                        r="4.2"
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="1.5"
                      />
                      <line
                        x1="-2.5"
                        y1="-26.5"
                        x2="2.5"
                        y2="-21.5"
                        stroke="#F59E0B"
                        strokeWidth="1.3"
                      />
                      <line
                        x1="2.5"
                        y1="-26.5"
                        x2="-2.5"
                        y2="-21.5"
                        stroke="#F59E0B"
                        strokeWidth="1.3"
                      />
                    </g>
                  </>
                )}

                <g transform={`rotate(${pitchFromVerticalDeg})`}>
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="-28"
                    stroke="#38BDF8"
                    strokeWidth="2"
                  />
                  <polygon points="0,-32 -4,-23 4,-23" fill="#38BDF8" />
                </g>
              </g>

              <circle
                cx="0"
                cy="0"
                r="34"
                fill="none"
                stroke="#334155"
                strokeWidth="2"
              />
              <circle cx="0" cy="0" r="2.2" fill="#F8FAFC" />
            </svg>
            <span className="font-mono-num text-[10px] text-slate-400">
              HDG {Math.round(pitchFromVerticalDeg)}°
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  { id: "off", label: "SAS OFF", tip: "Matikan bantuan stabilitas" },
                  { id: "stability", label: "STAB", tip: "Tahan arah roket stabil" },
                  { id: "prograde", label: "PRO", tip: "Arahkan searah gerak (percepat orbit)" },
                  { id: "retrograde", label: "RET", tip: "Arahkan lawan gerak (rem / re-entry)" }
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSetSas(m.id)}
                  title={m.tip}
                  className={`rounded border px-2 py-1 text-[10px] font-semibold transition cursor-pointer ${
                    hud.sas === m.id
                      ? m.id === "prograde"
                        ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                        : m.id === "retrograde"
                          ? "border-amber-400 bg-amber-500/20 text-amber-200"
                          : m.id === "stability"
                            ? "border-sky-400 bg-sky-500/20 text-sky-200"
                            : "border-slate-500 bg-slate-700/60 text-slate-100"
                      : "border-slate-800 bg-slate-900/90 text-slate-400 hover:border-slate-600 hover:text-slate-200"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  spaceAudio.unlock();
                  controlsRef.current.turnLeft = true;
                }}
                onPointerUp={() => {
                  controlsRef.current.turnLeft = false;
                }}
                onPointerCancel={() => {
                  controlsRef.current.turnLeft = false;
                }}
                className={`flex items-center justify-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold transition select-none touch-none cursor-pointer ${
                  controlsRef.current.turnLeft
                    ? "border-sky-400 bg-sky-500/30 text-sky-100"
                    : "border-slate-700 bg-slate-800/90 text-slate-100 hover:border-slate-500"
                }`}
                title="Putar Kiri / CCW (A atau Panah Kiri)"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>A</span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  spaceAudio.unlock();
                  controlsRef.current.turnRight = true;
                }}
                onPointerUp={() => {
                  controlsRef.current.turnRight = false;
                }}
                onPointerCancel={() => {
                  controlsRef.current.turnRight = false;
                }}
                className={`flex items-center justify-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold transition select-none touch-none cursor-pointer ${
                  controlsRef.current.turnRight
                    ? "border-sky-400 bg-sky-500/30 text-sky-100"
                    : "border-slate-700 bg-slate-800/90 text-slate-100 hover:border-slate-500"
                }`}
                title="Putar Kanan / CW (D atau Panah Kanan)"
              >
                <span>D</span>
                <RotateCw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* ── MILESTONES DRAWER ── */}
      {showMilestones && (
        <div className="pointer-events-auto absolute top-24 right-3 z-30 w-72 rounded-xl border border-slate-700 bg-[#0A1222]/96 p-3.5 shadow-2xl backdrop-blur-md sm:top-14">
          <div className="mb-2.5 flex items-center justify-between border-b border-slate-800 pb-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-emerald-300 uppercase">
              <Award className="h-4 w-4" />
              <span>Mission Milestones</span>
            </div>
            <button
              type="button"
              onClick={() => setShowMilestones(false)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex max-h-72 flex-col gap-1.5 overflow-y-auto pr-1">
            {simRef.current.milestones.map((m) => {
              const done = m.achievedAt !== undefined;
              return (
                <div
                  key={m.id}
                  className={`flex items-start justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                    done
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-100"
                      : "border-slate-800 bg-slate-900/60 text-slate-400"
                  }`}
                >
                  <div>
                    <div className="font-semibold">{m.title}</div>
                    <div className="text-[10px] opacity-80">{m.subtitle}</div>
                  </div>
                  {done && (
                    <span className="font-mono-num shrink-0 text-[10px] text-emerald-300">
                      {formatMet(m.achievedAt!)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── FLIGHT CHEATS DRAWER ── */}
      {showCheats && (
        <div className="pointer-events-auto absolute top-24 right-3 z-30 w-68 rounded-xl border border-slate-700 bg-[#0A1222]/96 p-3.5 shadow-2xl backdrop-blur-md sm:top-14">
          <div className="mb-2.5 flex items-center justify-between border-b border-slate-800 pb-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-amber-300 uppercase">
              <Sliders className="h-4 w-4" />
              <span>Sandbox Cheats</span>
            </div>
            <button
              type="button"
              onClick={() => setShowCheats(false)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-col gap-2">
            {(
              [
                {
                  key: "infiniteFuel",
                  label: "Infinite Fuel",
                  desc: "Bahan bakar tidak berkurang"
                },
                {
                  key: "noHeatDamage",
                  label: "No Heat Damage",
                  desc: "Tahan panas ekstrem re-entry"
                },
                {
                  key: "unbreakableParts",
                  label: "Unbreakable Parts",
                  desc: "Abaikan batas kecepatan benturan"
                },
                {
                  key: "noGravity",
                  label: "Zero Gravity",
                  desc: "Matikan tarikan gravitasi planet"
                }
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onToggleCheat(item.key)}
                className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left transition cursor-pointer ${
                  cheats[item.key]
                    ? "border-amber-400/60 bg-amber-500/15 text-amber-100"
                    : "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700"
                }`}
              >
                <div>
                  <div className="text-xs font-semibold">{item.label}</div>
                  <div className="text-[10px] text-slate-400">{item.desc}</div>
                </div>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                    cheats[item.key]
                      ? "bg-amber-400 text-slate-950"
                      : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {cheats[item.key] ? "ON" : "OFF"}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── CRASH / MISSION LOSS MODAL ── */}
      {hud.crashed && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-red-500/40 bg-[#0B1222] p-5 shadow-2xl">
            <div className="mb-3 flex items-center gap-2 text-red-400">
              <ShieldAlert className="h-5 w-5" />
              <h2 className="text-base font-bold tracking-wide uppercase">
                Mission Lost
              </h2>
            </div>
            <p className="mb-4 text-xs leading-relaxed text-slate-300">
              {hud.crashReason ?? "Wahana mengalami kerusakan struktural fatal."}
            </p>
            <div className="mb-4 grid grid-cols-3 gap-2 rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 text-xs">
              <div>
                <div className="text-[10px] text-slate-500 uppercase">MET</div>
                <div className="font-mono-num font-semibold text-slate-200">
                  {formatMet(hud.telemetry.missionTime)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase">Peak Max-Q</div>
                <div className="font-mono-num font-semibold text-amber-300">
                  {hud.telemetry.peakMaxQKpa.toFixed(1)} kPa
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase">Milestones</div>
                <div className="font-mono-num font-semibold text-emerald-300">
                  {hud.milestonesDone}/{hud.milestonesTotal}
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleRevert}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Revert to Pad</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  spaceAudio.updateThrust(0, 1);
                  onExitToVab();
                }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:bg-slate-700 cursor-pointer"
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>Edit in VAB</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TelemetryCell({
  label,
  value,
  accent = "text-slate-100",
  active = false,
  onClick
}: {
  label: string;
  value: string;
  accent?: string;
  active?: boolean;
  onClick?: () => void;
}) {
  if (!onClick) {
    return (
      <div className="flex shrink-0 flex-col px-1">
        <span className="text-[9px] font-semibold tracking-wider text-slate-400 uppercase">
          {label}
        </span>
        <span className={`font-mono-num text-xs font-semibold ${accent}`}>{value}</span>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex shrink-0 flex-col rounded px-1.5 py-0.5 text-left transition cursor-pointer ${
        active
          ? "bg-sky-500/20 ring-1 ring-sky-400/50"
          : "hover:bg-slate-800/75"
      }`}
      title={`Klik untuk melihat penjelasan ${label}`}
    >
      <span className="text-[9px] font-semibold tracking-wider text-slate-400 uppercase">
        {label}
      </span>
      <span className={`font-mono-num text-xs font-semibold ${accent}`}>{value}</span>
    </button>
  );
}

function UtilityPill({
  label,
  active,
  onClick,
  icon
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold tracking-wide transition cursor-pointer ${
        active
          ? "border-emerald-400/70 bg-emerald-500/20 text-emerald-200"
          : "border-slate-700 bg-[#0A1222]/90 text-slate-300 hover:border-slate-500 hover:text-white"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function drawOrbitMarker(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  text: string,
  color: string
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(sx, sy, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '600 10px "JetBrains Mono", monospace';
  const tw = ctx.measureText(text).width;
  const bx = sx + 8;
  const by = sy - 9;
  ctx.fillStyle = "rgba(8, 14, 27, 0.88)";
  ctx.strokeStyle = `${color}88`;
  ctx.lineWidth = 1;
  ctx.fillRect(bx, by, tw + 10, 17);
  ctx.strokeRect(bx, by, tw + 10, 17);
  ctx.fillStyle = color;
  ctx.fillText(text, bx + 5, by + 12);
  ctx.restore();
}
