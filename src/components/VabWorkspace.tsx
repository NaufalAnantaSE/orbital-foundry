import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  FlipHorizontal2,
  FolderOpen,
  Infinity as InfinityIcon,
  Info,
  Layers,
  Maximize2,
  Minus,
  Plus,
  Rocket,
  RotateCw,
  Save,
  ShieldCheck,
  Sliders,
  Trash2,
  Undo2,
  X
} from "lucide-react";
import type {
  GameCheats,
  PartCategory,
  PlacedPart,
  RocketBlueprint
} from "../engine/types";
import {
  PART_CATEGORIES,
  PARTS,
  getEffectiveDims,
  getPartDef
} from "../engine/parts";
import { drawPart } from "../engine/partRenderer";
import { analyzeBlueprint } from "../engine/physics";
import { PRESET_BLUEPRINTS } from "../engine/blueprints";
import { METRIC_HELP, type GuideSection } from "../engine/guideData";
import { PartThumbnail } from "./PartThumbnail";

interface VabWorkspaceProps {
  blueprint: RocketBlueprint;
  savedBlueprints: RocketBlueprint[];
  cheats: GameCheats;
  onChangeBlueprint: (bp: RocketBlueprint) => void;
  onSaveBlueprint: (bp: RocketBlueprint) => void;
  onDeleteSavedBlueprint: (id: string) => void;
  onToggleCheat: (key: keyof GameCheats) => void;
  onOpenGuide: (tab?: GuideSection["id"]) => void;
  onLaunch: (bp: RocketBlueprint) => void;
}

const STANDARD_LIMIT_HALF_W = 7;
const STANDARD_LIMIT_MIN_Y = -4;
const STANDARD_LIMIT_MAX_Y = 30;

function snapCoord(val: number): number {
  return Math.round(val * 2) / 2;
}

function makeUid(): string {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function VabWorkspace({
  blueprint,
  savedBlueprints,
  cheats,
  onChangeBlueprint,
  onSaveBlueprint,
  onDeleteSavedBlueprint,
  onToggleCheat,
  onOpenGuide,
  onLaunch
}: VabWorkspaceProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [activeCategory, setActiveCategory] = useState<PartCategory>("tanks");
  const [brushPartId, setBrushPartId] = useState<string | null>(null);
  const [brushRot, setBrushRot] = useState<number>(0);
  const [brushFlip, setBrushFlip] = useState<boolean>(false);
  const [symmetryX, setSymmetryX] = useState<boolean>(false);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [inspectedPartId, setInspectedPartId] = useState<string | null>(null);
  const [activeMetricHelp, setActiveMetricHelp] = useState<string | null>(null);
  const [history, setHistory] = useState<PlacedPart[][]>([]);
  const [showBlueprints, setShowBlueprints] = useState(false);
  const [showCheats, setShowCheats] = useState(false);
  const [showStaging, setShowStaging] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [confirmDeleteBpId, setConfirmDeleteBpId] = useState<string | null>(null);
  const [undoToast, setUndoToast] = useState<string | null>(null);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  // Camera state (meters centered at (camX, camY), pixels per meter `ppm`)
  const camRef = useRef({ x: 0, y: 12, ppm: 24 });
  const [, setCamVersion] = useState(0);
  const hoverGridRef = useRef<{ x: number; y: number } | null>(null);
  const dragRef = useRef<
    | null
    | {
        mode: "pan";
        startScreenX: number;
        startScreenY: number;
        origCamX: number;
        origCamY: number;
      }
    | {
        mode: "part";
        uid: string;
        mirrorUid?: string;
        offsetX: number;
        offsetY: number;
        moved: boolean;
      }
  >(null);

  const stats = useMemo(() => analyzeBlueprint(blueprint.parts), [blueprint.parts]);
  const disconnectedSet = useMemo(
    () => new Set(stats.disconnectedUids),
    [stats.disconnectedUids]
  );
  const hasDisconnected = stats.hasCommand && stats.disconnectedUids.length > 0;
  const canLaunch =
    stats.hasCommand && blueprint.parts.length > 0 && !hasDisconnected;
  const selectedPart = useMemo(
    () => blueprint.parts.find((p) => p.uid === selectedUid) ?? null,
    [blueprint.parts, selectedUid]
  );

  const pushParts = useCallback(
    (nextParts: PlacedPart[], recordUndo = true) => {
      if (recordUndo) {
        setHistory((prev) => [...prev.slice(-24), blueprint.parts]);
      }
      const maxStage = nextParts.reduce(
        (acc, p) => (p.stage !== undefined ? Math.max(acc, p.stage) : acc),
        -1
      );
      onChangeBlueprint({
        ...blueprint,
        parts: nextParts,
        stagesCount: Math.max(blueprint.stagesCount, maxStage + 1, 1),
        updatedAt: Date.now()
      });
    },
    [blueprint, onChangeBlueprint]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const last = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    onChangeBlueprint({ ...blueprint, parts: last, updatedAt: Date.now() });
  }, [history, blueprint, onChangeBlueprint]);

  const screenToGrid = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const { x: cx, y: cy, ppm } = camRef.current;
    return {
      x: cx + (sx - rect.width / 2) / ppm,
      y: cy - (sy - rect.height / 2) / ppm
    };
  }, []);

  const fitViewToRocket = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (blueprint.parts.length === 0) {
      camRef.current = { x: 0, y: 12, ppm: 24 };
      setCamVersion((v) => v + 1);
      return;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const part of blueprint.parts) {
      const def = getPartDef(part.defId);
      const { w, h } = getEffectiveDims(def, part.rotation);
      minX = Math.min(minX, part.x - w / 2);
      maxX = Math.max(maxX, part.x + w / 2);
      minY = Math.min(minY, part.y - h / 2);
      maxY = Math.max(maxY, part.y + h / 2);
    }
    const rect = canvas.getBoundingClientRect();
    const rw = Math.max(8, maxX - minX + 6);
    const rh = Math.max(12, maxY - minY + 8);
    const ppm = Math.max(
      8,
      Math.min(48, Math.min(rect.width / rw, rect.height / rh) * 0.78)
    );
    camRef.current = {
      x: (minX + maxX) / 2,
      y: (minY + maxY) / 2,
      ppm
    };
    setCamVersion((v) => v + 1);
  }, [blueprint.parts]);

  useEffect(() => {
    fitViewToRocket();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blueprint.id]);

  // Check if placement violates bounds or clipping when cheats are off
  const canPlaceAt = useCallback(
    (
      defId: string,
      gx: number,
      gy: number,
      rot: number,
      ignoreUids: Set<string> = new Set()
    ): boolean => {
      const def = getPartDef(defId);
      const { w, h } = getEffectiveDims(def, rot);
      if (!cheats.infiniteBuildArea) {
        if (
          gx - w / 2 < -STANDARD_LIMIT_HALF_W ||
          gx + w / 2 > STANDARD_LIMIT_HALF_W ||
          gy - h / 2 < STANDARD_LIMIT_MIN_Y ||
          gy + h / 2 > STANDARD_LIMIT_MAX_Y
        ) {
          return false;
        }
      }
      if (!cheats.partClipping) {
        for (const other of blueprint.parts) {
          if (ignoreUids.has(other.uid)) continue;
          const odef = getPartDef(other.defId);
          const od = getEffectiveDims(odef, other.rotation);
          const overlapX = Math.abs(gx - other.x) < (w + od.w) / 2 - 0.1;
          const overlapY = Math.abs(gy - other.y) < (h + od.h) / 2 - 0.1;
          if (overlapX && overlapY) return false;
        }
      }
      return true;
    },
    [blueprint.parts, cheats.infiniteBuildArea, cheats.partClipping]
  );

  const hitTestPart = useCallback(
    (gx: number, gy: number): PlacedPart | null => {
      for (let i = blueprint.parts.length - 1; i >= 0; i--) {
        const part = blueprint.parts[i];
        const def = getPartDef(part.defId);
        const { w, h } = getEffectiveDims(def, part.rotation);
        if (
          Math.abs(gx - part.x) <= w / 2 + 0.15 &&
          Math.abs(gy - part.y) <= h / 2 + 0.15
        ) {
          return part;
        }
      }
      return null;
    },
    [blueprint.parts]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === "Escape") {
        setBrushPartId(null);
        setSelectedUid(null);
      } else if (e.key === "r" || e.key === "R") {
        if (brushPartId) {
          setBrushRot((r) => (r + 90) % 360);
        } else if (selectedPart) {
          pushParts(
            blueprint.parts.map((p) =>
              p.uid === selectedPart.uid
                ? { ...p, rotation: (p.rotation + 90) % 360 }
                : p
            )
          );
        }
      } else if (e.key === "f" || e.key === "F") {
        if (brushPartId) {
          setBrushFlip((fl) => !fl);
        } else if (selectedPart) {
          pushParts(
            blueprint.parts.map((p) =>
              p.uid === selectedPart.uid ? { ...p, flipX: !p.flipX } : p
            )
          );
        }
      } else if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedPart
      ) {
        e.preventDefault();
        pushParts(blueprint.parts.filter((p) => p.uid !== selectedPart.uid));
        setSelectedUid(null);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [blueprint.parts, brushPartId, handleUndo, pushParts, selectedPart]);

  // Main Canvas 60fps render loop
  useEffect(() => {
    let rafId = 0;
    const render = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        if (
          canvas.width !== Math.round(rect.width * dpr) ||
          canvas.height !== Math.round(rect.height * dpr)
        ) {
          canvas.width = Math.round(rect.width * dpr);
          canvas.height = Math.round(rect.height * dpr);
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const { width, height } = rect;
          const { x: cx, y: cy, ppm } = camRef.current;

          // Blueprint void background
          ctx.fillStyle = "#080D18";
          ctx.fillRect(0, 0, width, height);

          // Infinite grid lines (1m minor, 5m major)
          const minGX = Math.floor(cx - width / (2 * ppm)) - 1;
          const maxGX = Math.ceil(cx + width / (2 * ppm)) + 1;
          const minGY = Math.floor(cy - height / (2 * ppm)) - 1;
          const maxGY = Math.ceil(cy + height / (2 * ppm)) + 1;

          const toSX = (gx: number) => width / 2 + (gx - cx) * ppm;
          const toSY = (gy: number) => height / 2 - (gy - cy) * ppm;

          if (ppm >= 10) {
            ctx.strokeStyle = "rgba(56, 189, 248, 0.055)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let gx = minGX; gx <= maxGX; gx++) {
              const sx = toSX(gx);
              ctx.moveTo(sx, 0);
              ctx.lineTo(sx, height);
            }
            for (let gy = minGY; gy <= maxGY; gy++) {
              const sy = toSY(gy);
              ctx.moveTo(0, sy);
              ctx.lineTo(width, sy);
            }
            ctx.stroke();
          }

          // Major 5m grid lines
          ctx.strokeStyle = "rgba(56, 189, 248, 0.13)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let gx = Math.floor(minGX / 5) * 5; gx <= maxGX; gx += 5) {
            const sx = toSX(gx);
            ctx.moveTo(sx, 0);
            ctx.lineTo(sx, height);
          }
          for (let gy = Math.floor(minGY / 5) * 5; gy <= maxGY; gy += 5) {
            const sy = toSY(gy);
            ctx.moveTo(0, sy);
            ctx.lineTo(width, sy);
          }
          ctx.stroke();

          // Center symmetry axis (X = 0)
          const axisX = toSX(0);
          ctx.strokeStyle = symmetryX
            ? "rgba(56, 189, 248, 0.5)"
            : "rgba(148, 163, 184, 0.25)";
          ctx.lineWidth = symmetryX ? 1.5 : 1;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(axisX, 0);
          ctx.lineTo(axisX, height);
          ctx.stroke();
          ctx.setLineDash([]);

          // Standard build envelope box ONLY when Infinite Build Area is OFF
          if (!cheats.infiniteBuildArea) {
            const bx = toSX(-STANDARD_LIMIT_HALF_W);
            const by = toSY(STANDARD_LIMIT_MAX_Y);
            const bw = STANDARD_LIMIT_HALF_W * 2 * ppm;
            const bh = (STANDARD_LIMIT_MAX_Y - STANDARD_LIMIT_MIN_Y) * ppm;
            ctx.strokeStyle = "rgba(245, 158, 11, 0.55)";
            ctx.lineWidth = 1.5;
            ctx.setLineDash([8, 6]);
            ctx.strokeRect(bx, by, bw, bh);
            ctx.setLineDash([]);
            ctx.fillStyle = "rgba(245, 158, 11, 0.7)";
            ctx.font = "11px 'JetBrains Mono', monospace";
            ctx.fillText("STANDARD BUILD LIMIT (14m × 34m)", bx + 6, by - 6);
          }

          // Launchpad reference floor line
          const padY = toSY(-2);
          ctx.strokeStyle = "rgba(100, 116, 139, 0.35)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(toSX(-18), padY);
          ctx.lineTo(toSX(18), padY);
          ctx.stroke();

          // Placed parts
          for (const part of blueprint.parts) {
            const def = getPartDef(part.defId);
            const isUnattached = hasDisconnected && disconnectedSet.has(part.uid);
            ctx.save();
            ctx.translate(toSX(part.x), toSY(part.y));
            drawPart(ctx, def, {
              ppm,
              rotation: part.rotation,
              flipX: part.flipX,
              selected: part.uid === selectedUid,
              alpha: isUnattached ? 0.72 : 1,
              deployProgress: def.isLandingLeg ? 0.15 : 0
            });
            // Highlight floating / unattached parts clearly in crimson
            if (isUnattached) {
              const { w, h } = getEffectiveDims(def, part.rotation);
              ctx.strokeStyle = "#F43F5E";
              ctx.lineWidth = 2;
              ctx.setLineDash([4, 3]);
              ctx.strokeRect(
                (-w * ppm) / 2 - 3,
                (-h * ppm) / 2 - 3,
                w * ppm + 6,
                h * ppm + 6
              );
              ctx.setLineDash([]);
              if (ppm >= 12) {
                ctx.font = '700 8px "JetBrains Mono", monospace';
                ctx.textAlign = "center";
                ctx.fillStyle = "#FDA4AF";
                ctx.fillText("UNATTACHED", 0, (-h * ppm) / 2 - 7);
              }
            }
            // Tiny stage badge on staged parts
            if (part.stage !== undefined && ppm >= 14) {
              ctx.fillStyle = "#0F172A";
              ctx.strokeStyle = "#F59E0B";
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.arc(0, 0, 8, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = "#F59E0B";
              ctx.font = "bold 9px 'JetBrains Mono', monospace";
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText(String(part.stage + 1), 0, 0.5);
            }
            ctx.restore();
          }

          // Brush preview ghost(s)
          if (brushPartId && hoverGridRef.current) {
            const def = getPartDef(brushPartId);
            const gx = snapCoord(hoverGridRef.current.x);
            const gy = snapCoord(hoverGridRef.current.y);
            const ok = canPlaceAt(brushPartId, gx, gy, brushRot);

            const drawGhost = (x: number, flip: boolean) => {
              ctx.save();
              ctx.translate(toSX(x), toSY(gy));
              drawPart(ctx, def, {
                ppm,
                rotation: brushRot,
                flipX: flip,
                alpha: ok ? 0.72 : 0.32
              });
              if (!ok) {
                const { w, h } = getEffectiveDims(def, brushRot);
                ctx.strokeStyle = "#EF4444";
                ctx.lineWidth = 2;
                ctx.strokeRect((-w * ppm) / 2, (-h * ppm) / 2, w * ppm, h * ppm);
              }
              ctx.restore();
            };

            drawGhost(gx, brushFlip);
            if (symmetryX && Math.abs(gx) >= 0.5) {
              drawGhost(-gx, !brushFlip);
            }
          }

          // Live Center-of-Mass marker
          if (blueprint.parts.length > 0) {
            const comSX = toSX(stats.comX);
            const comSY = toSY(stats.comY);
            ctx.save();
            ctx.translate(comSX, comSY);
            ctx.strokeStyle = "#F59E0B";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(0, 0, 7, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = "#F59E0B";
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, 7, 0, Math.PI / 2);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, 7, Math.PI, (3 * Math.PI) / 2);
            ctx.closePath();
            ctx.fill();
            ctx.font = '600 9px "JetBrains Mono", monospace';
            ctx.fillStyle = "#FBBF24";
            ctx.fillText("CoM", 10, 3);
            ctx.restore();

            // Center of Pressure (CoP) aerodynamic reticle (cyan)
            const copSx = toSX(stats.copX);
            const copSy = toSY(stats.copY);
            ctx.save();
            ctx.translate(copSx, copSy);
            ctx.strokeStyle = "#38BDF8";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-9, 0);
            ctx.lineTo(9, 0);
            ctx.moveTo(0, -9);
            ctx.lineTo(0, 9);
            ctx.stroke();
            ctx.font = '600 9px "JetBrains Mono", monospace';
            ctx.fillStyle = "#38BDF8";
            ctx.fillText("CoP", -30, 3);
            ctx.restore();
          }
        }
      }
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [
    blueprint.parts,
    brushFlip,
    brushPartId,
    brushRot,
    canPlaceAt,
    cheats.infiniteBuildArea,
    disconnectedSet,
    hasDisconnected,
    selectedUid,
    stats.comX,
    stats.comY,
    stats.copX,
    stats.copY,
    symmetryX
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    // Right click or middle click -> pan
    if (e.button === 1 || e.button === 2 || e.altKey) {
      dragRef.current = {
        mode: "pan",
        startScreenX: e.clientX,
        startScreenY: e.clientY,
        origCamX: camRef.current.x,
        origCamY: camRef.current.y
      };
      return;
    }

    const g = screenToGrid(e.clientX, e.clientY);
    const gx = snapCoord(g.x);
    const gy = snapCoord(g.y);

    // Placing with active brush
    if (brushPartId) {
      if (!canPlaceAt(brushPartId, gx, gy, brushRot)) return;
      const def = getPartDef(brushPartId);
      const defaultStage = def.stageable
        ? def.thrust
          ? 0
          : def.isSeparator
            ? 1
            : def.isParachute
              ? Math.max(2, blueprint.stagesCount - 1)
              : 2
        : undefined;

      const created: PlacedPart[] = [
        {
          uid: makeUid(),
          defId: brushPartId,
          x: gx,
          y: gy,
          rotation: brushRot,
          ...(brushFlip ? { flipX: true } : {}),
          ...(defaultStage !== undefined ? { stage: defaultStage } : {})
        }
      ];

      if (symmetryX && Math.abs(gx) >= 0.5) {
        if (canPlaceAt(brushPartId, -gx, gy, brushRot)) {
          created.push({
            uid: makeUid(),
            defId: brushPartId,
            x: -gx,
            y: gy,
            rotation: brushRot,
            ...(!brushFlip ? { flipX: true } : {}),
            ...(defaultStage !== undefined ? { stage: defaultStage } : {})
          });
        }
      }
      pushParts([...blueprint.parts, ...created]);
      setSelectedUid(created[0].uid);
      return;
    }

    // Check clicking existing part -> select & drag
    const hit = hitTestPart(g.x, g.y);
    if (hit) {
      setSelectedUid(hit.uid);
      setInspectedPartId((cur) => (cur ? hit.defId : cur));
      // Find mirror twin if symmetry is on
      let mirrorUid: string | undefined;
      if (symmetryX && Math.abs(hit.x) >= 0.5) {
        const twin = blueprint.parts.find(
          (p) =>
            p.uid !== hit.uid &&
            p.defId === hit.defId &&
            Math.abs(p.x + hit.x) < 0.05 &&
            Math.abs(p.y - hit.y) < 0.05
        );
        mirrorUid = twin?.uid;
      }
      dragRef.current = {
        mode: "part",
        uid: hit.uid,
        mirrorUid,
        offsetX: hit.x - g.x,
        offsetY: hit.y - g.y,
        moved: false
      };
      return;
    }

    // Empty grid drag -> pan!
    setSelectedUid(null);
    dragRef.current = {
      mode: "pan",
      startScreenX: e.clientX,
      startScreenY: e.clientY,
      origCamX: camRef.current.x,
      origCamY: camRef.current.y
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const g = screenToGrid(e.clientX, e.clientY);
    hoverGridRef.current = g;

    const drag = dragRef.current;
    if (!drag) return;

    if (drag.mode === "pan") {
      const dx = (e.clientX - drag.startScreenX) / camRef.current.ppm;
      const dy = (e.clientY - drag.startScreenY) / camRef.current.ppm;
      camRef.current.x = drag.origCamX - dx;
      camRef.current.y = drag.origCamY + dy;
      return;
    }

    if (drag.mode === "part") {
      const target = blueprint.parts.find((p) => p.uid === drag.uid);
      if (!target) return;
      const nx = snapCoord(g.x + drag.offsetX);
      const ny = snapCoord(g.y + drag.offsetY);
      if (nx === target.x && ny === target.y) return;
      const ignore = new Set([drag.uid]);
      if (drag.mirrorUid) ignore.add(drag.mirrorUid);
      if (!canPlaceAt(target.defId, nx, ny, target.rotation, ignore)) return;

      if (!drag.moved) {
        setHistory((prev) => [...prev.slice(-24), blueprint.parts]);
        drag.moved = true;
      }
      onChangeBlueprint({
        ...blueprint,
        parts: blueprint.parts.map((p) => {
          if (p.uid === drag.uid) return { ...p, x: nx, y: ny };
          if (drag.mirrorUid && p.uid === drag.mirrorUid) {
            return { ...p, x: -nx, y: ny };
          }
          return p;
        }),
        updatedAt: Date.now()
      });
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
    camRef.current.ppm = Math.max(
      5,
      Math.min(72, camRef.current.ppm * factor)
    );
    setCamVersion((v) => v + 1);
  };

  const filteredParts = useMemo(
    () => PARTS.filter((p) => p.category === activeCategory),
    [activeCategory]
  );

  const stageGroups = useMemo(() => {
    const groups: Map<number, PlacedPart[]> = new Map();
    for (let i = 0; i < Math.max(1, blueprint.stagesCount); i++) {
      groups.set(i, []);
    }
    for (const part of blueprint.parts) {
      if (part.stage !== undefined) {
        const list = groups.get(part.stage) ?? [];
        list.push(part);
        groups.set(part.stage, list);
      }
    }
    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0]);
  }, [blueprint.parts, blueprint.stagesCount]);

  const handleSave = () => {
    const toSave: RocketBlueprint = {
      ...blueprint,
      id: blueprint.id.startsWith("preset-")
        ? `custom-${Date.now().toString(36)}`
        : blueprint.id,
      updatedAt: Date.now()
    };
    onSaveBlueprint(toSave);
    setSaveToast("Blueprint saved");
    setTimeout(() => setSaveToast(null), 2200);
  };

  return (
    <div className="relative flex flex-col w-full h-full bg-[#070B14] overflow-hidden">
      {/* ── TOP HEADER BAR ─────────────────────────────────────── */}
      <header className="z-20 flex items-center justify-between gap-1.5 sm:gap-2 px-2 sm:px-3 py-2 bg-[#0C1322]/95 border-b border-[#1E2B44] shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1 sm:flex-none">
          <div className="flex items-center gap-1.5 text-sky-400 font-semibold tracking-wider text-xs uppercase shrink-0">
            <Rocket className="w-4 h-4" />
            <span className="hidden sm:inline">Orbital Foundry</span>
          </div>
          <span className="text-slate-600 hidden sm:inline">/</span>
          <input
            type="text"
            value={blueprint.name}
            onChange={(e) =>
              onChangeBlueprint({ ...blueprint, name: e.target.value })
            }
            aria-label="Rocket Name"
            className="bg-[#111A2E] border border-[#243450] rounded px-2 py-1 text-xs font-medium text-slate-100 w-full max-w-[110px] sm:max-w-none sm:w-48 min-w-0 focus:outline-none focus:border-sky-400"
          />
          {cheats.infiniteBuildArea && (
            <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 text-[10px] font-mono-num uppercase tracking-wider">
              <InfinityIcon className="w-3 h-3" />
              Infinite Area
            </span>
          )}
        </div>

        {/* Center live engineering telemetry strip (click any metric for explanation) */}
        <div className="hidden lg:flex items-center gap-1 text-[11px] font-mono-num text-slate-300 bg-[#0A101D] border border-[#1B2840] rounded px-1.5 py-0.5 whitespace-nowrap">
          <button
            type="button"
            onClick={() => setActiveMetricHelp((m) => (m === "mass" ? null : "mass"))}
            className="px-1.5 py-0.5 rounded hover:bg-[#152238] cursor-pointer transition-colors whitespace-nowrap"
            title="Klik untuk penjelasan Massa"
          >
            <span className="text-slate-500 mr-1">MASS</span>
            <span>{stats.wetMass.toFixed(1)}t</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveMetricHelp((m) => (m === "twr" ? null : "twr"))}
            className="px-1.5 py-0.5 rounded hover:bg-[#152238] cursor-pointer transition-colors whitespace-nowrap"
            title="Klik untuk penjelasan TWR (Sea-Level)"
          >
            <span className="text-slate-500 mr-1">TWR</span>
            <span
              className={
                stats.twr >= 1.2
                  ? "text-emerald-400 font-semibold"
                  : stats.twr >= 1.0
                    ? "text-amber-400 font-semibold"
                    : "text-rose-400 font-semibold"
              }
            >
              {stats.twr.toFixed(2)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveMetricHelp((m) => (m === "dv" ? null : "dv"))}
            className="px-1.5 py-0.5 rounded hover:bg-[#152238] cursor-pointer transition-colors whitespace-nowrap"
            title="Klik untuk penjelasan Delta-v"
          >
            <span className="text-slate-500 mr-1">Δv</span>
            <span className="text-sky-400 font-semibold">
              {Math.round(stats.estimatedDeltaV).toLocaleString()} m/s
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveMetricHelp((m) => (m === "aero" ? null : "aero"))}
            className={`flex items-center gap-1 px-1.5 py-0.5 rounded cursor-pointer transition-colors whitespace-nowrap ${
              stats.aeroStable
                ? "text-emerald-400 hover:bg-emerald-500/15"
                : "text-rose-400 bg-rose-500/10 hover:bg-rose-500/20"
            }`}
            title="Klik untuk penjelasan Stabilitas Aerodinamis (CoM vs CoP)"
          >
            {stats.aeroStable ? (
              <ShieldCheck className="w-3 h-3" />
            ) : (
              <AlertTriangle className="w-3 h-3" />
            )}
            <span>{stats.aeroStable ? "AERO OK" : "UNSTABLE"}</span>
          </button>
        </div>

        {/* Right actions */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            onClick={() => onOpenGuide("vab")}
            className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-xs text-sky-300 cursor-pointer"
            title="Panduan Bermain & Fisika Roket"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Panduan</span>
          </button>
          <button
            onClick={() => setShowBlueprints(true)}
            className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded bg-[#131E34] hover:bg-[#1C2B48] border border-[#243450] text-xs text-slate-200 cursor-pointer"
            title="Load Presets & Saved Blueprints"
          >
            <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">Blueprints</span>
          </button>
          <button
            onClick={handleSave}
            className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded bg-[#131E34] hover:bg-[#1C2B48] border border-[#243450] text-xs text-slate-200 cursor-pointer"
            title="Save Blueprint"
          >
            {saveToast ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Save className="w-3.5 h-3.5 text-slate-300" />
            )}
            <span className="hidden md:inline">
              {saveToast ? "Saved" : "Save"}
            </span>
          </button>
          <button
            onClick={() => setShowStaging((s) => !s)}
            className={`flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded border text-xs cursor-pointer ${
              showStaging
                ? "bg-amber-500/20 border-amber-500/50 text-amber-300"
                : "bg-[#131E34] hover:bg-[#1C2B48] border-[#243450] text-slate-200"
            }`}
            title="Stage Sequence Editor"
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Stages</span>
          </button>
          <button
            onClick={() => setShowCheats((s) => !s)}
            className={`flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded border text-xs cursor-pointer ${
              showCheats
                ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300"
                : "bg-[#131E34] hover:bg-[#1C2B48] border-[#243450] text-slate-200"
            }`}
            title="Cheats & Build Area Settings"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Cheats</span>
          </button>
          <button
            disabled={!canLaunch}
            onClick={() => onLaunch(blueprint)}
            title={
              !stats.hasCommand
                ? "Tambahkan Capsule Mk1 atau Avionics Probe dulu"
                : hasDisconnected
                  ? "Ada part yang belum tersambung ke modul Command"
                  : "Luncurkan Roket ke Launchpad"
            }
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed text-slate-950 font-semibold text-xs tracking-wide uppercase cursor-pointer transition-colors"
          >
            <Rocket className="w-3.5 h-3.5" />
            Launch
          </button>
        </div>
      </header>

      {/* ── MAIN WORKSPACE ─────────────────────────────────────── */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Left Parts Palette */}
        <aside className="z-10 flex flex-col w-36 sm:w-56 bg-[#0B1120]/95 border-r border-[#1E2B44] shrink-0">
          {/* Category tabs */}
          <div className="grid grid-cols-2 gap-1 p-2 border-b border-[#1A263D]">
            {PART_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-2 py-1 rounded text-[11px] font-medium text-left truncate cursor-pointer transition-colors ${
                  activeCategory === cat.id
                    ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                    : "bg-[#111A2E] text-slate-400 border border-transparent hover:text-slate-200"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Active category explanation */}
          <div className="px-2.5 py-1.5 border-b border-[#1A263D] bg-[#0A101E] text-[10px] leading-snug text-slate-400">
            {PART_CATEGORIES.find((c) => c.id === activeCategory)?.summary}
          </div>

          {/* Part list with dedicated Info button */}
          <div className="flex-1 overflow-y-auto p-1.5 sm:p-2 space-y-1.5">
            {filteredParts.map((part) => {
              const active = brushPartId === part.id;
              const inspected = inspectedPartId === part.id;
              return (
                <div
                  key={part.id}
                  className={`w-full flex items-center gap-1 p-1 sm:p-1.5 rounded border transition-colors ${
                    active
                      ? "bg-sky-500/20 border-sky-400 text-slate-100"
                      : inspected
                        ? "bg-[#131F36] border-sky-500/50 text-slate-100"
                        : "bg-[#10182B] border-[#1D2B45] hover:border-slate-600 text-slate-200"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setBrushPartId(active ? null : part.id);
                      setBrushRot(0);
                      setBrushFlip(false);
                      setSelectedUid(null);
                      if (!active) setInspectedPartId(part.id);
                    }}
                    className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <PartThumbnail part={part} size={34} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] sm:text-xs font-medium truncate">
                        {part.shortName}
                      </div>
                      <div className="text-[9px] sm:text-[10px] font-mono-num text-slate-400 truncate">
                        {part.dryMass}t
                        {part.fuelCapacity ? ` +${part.fuelCapacity}t` : ""}
                        {part.thrust ? ` · ${part.thrust}kN` : ""}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setInspectedPartId((cur) => (cur === part.id ? null : part.id))
                    }
                    className={`shrink-0 p-1 rounded border transition-colors cursor-pointer ${
                      inspected
                        ? "bg-sky-500/25 border-sky-400/60 text-sky-200"
                        : "border-transparent text-slate-400 hover:bg-slate-800 hover:text-sky-300"
                    }`}
                    title={`Lihat deskripsi & spesifikasi ${part.name}`}
                    aria-label={`Lihat deskripsi ${part.name}`}
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Bottom compact mobile stats (clickable for metric explanations) */}
          <div className="lg:hidden p-2 border-t border-[#1A263D] bg-[#090E1A] text-[10px] font-mono-num space-y-1 text-slate-300">
            <button
              type="button"
              onClick={() => setActiveMetricHelp((m) => (m === "twr" ? null : "twr"))}
              className="w-full flex justify-between hover:text-white cursor-pointer"
            >
              <span className="text-slate-500">MASS / TWR</span>
              <span>
                {stats.wetMass.toFixed(1)}t ·{" "}
                <b
                  className={
                    stats.twr >= 1.2
                      ? "text-emerald-400"
                      : stats.twr >= 1.0
                        ? "text-amber-400"
                        : "text-rose-400"
                  }
                >
                  {stats.twr.toFixed(2)}
                </b>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveMetricHelp((m) => (m === "dv" ? null : "dv"))}
              className="w-full flex justify-between hover:text-white cursor-pointer"
            >
              <span className="text-slate-500">EST Δv</span>
              <span className="text-sky-400">
                {Math.round(stats.estimatedDeltaV).toLocaleString()} m/s
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveMetricHelp((m) => (m === "aero" ? null : "aero"))}
              className="w-full flex justify-between hover:text-white cursor-pointer"
            >
              <span className="text-slate-500">AERO CoM/CoP</span>
              <span className={stats.aeroStable ? "text-emerald-400" : "text-rose-400"}>
                {stats.aeroStable ? "STABLE" : "UNSTABLE"}
              </span>
            </button>
          </div>
        </aside>

        {/* Infinite Blueprint Canvas */}
        <div className="relative flex-1 min-w-0">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => {
              hoverGridRef.current = null;
              dragRef.current = null;
            }}
            onWheel={handleWheel}
            onContextMenu={(e) => e.preventDefault()}
            className="w-full h-full block cursor-crosshair"
          />

          {/* Floating bottom VAB toolbar */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-0.5 sm:gap-1.5 max-w-[calc(100%-12px)] overflow-x-auto px-1.5 sm:px-2.5 py-1.5 rounded-lg bg-[#0C1322]/95 border border-[#243450] shadow-lg">
            <button
              onClick={() => setSymmetryX((s) => !s)}
              className={`flex items-center gap-1 px-2 py-1 rounded text-xs cursor-pointer ${
                symmetryX
                  ? "bg-sky-500/25 text-sky-300 border border-sky-400/50"
                  : "text-slate-300 hover:bg-[#16233B]"
              }`}
              title="Toggle X-Axis Mirror Symmetry"
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mirror X</span>
            </button>
            <button
              onClick={() => {
                if (brushPartId) setBrushRot((r) => (r + 90) % 360);
                else if (selectedPart) {
                  pushParts(
                    blueprint.parts.map((p) =>
                      p.uid === selectedPart.uid
                        ? { ...p, rotation: (p.rotation + 90) % 360 }
                        : p
                    )
                  );
                }
              }}
              className="flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-300 hover:bg-[#16233B] cursor-pointer"
              title="Rotate Part (R)"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            {selectedPart && (
              <>
                <button
                  onClick={() => {
                    const dup: PlacedPart = {
                      ...selectedPart,
                      uid: makeUid(),
                      x: selectedPart.x + 2
                    };
                    pushParts([...blueprint.parts, dup]);
                    setSelectedUid(dup.uid);
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-300 hover:bg-[#16233B] cursor-pointer"
                  title="Duplicate Selected Part"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    pushParts(
                      blueprint.parts.filter((p) => p.uid !== selectedPart.uid)
                    );
                    setSelectedUid(null);
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded text-xs text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                  title="Delete Selected Part (Del)"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            <div className="w-px h-4 bg-[#243450]" />
            <button
              onClick={handleUndo}
              disabled={history.length === 0}
              className="p-1 rounded text-slate-300 hover:bg-[#16233B] disabled:opacity-30 cursor-pointer"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                camRef.current.ppm = Math.max(5, camRef.current.ppm / 1.25);
                setCamVersion((v) => v + 1);
              }}
              className="p-1 rounded text-slate-300 hover:bg-[#16233B] cursor-pointer"
              title="Zoom Out"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                camRef.current.ppm = Math.min(72, camRef.current.ppm * 1.25);
                setCamVersion((v) => v + 1);
              }}
              className="p-1 rounded text-slate-300 hover:bg-[#16233B] cursor-pointer"
              title="Zoom In"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={fitViewToRocket}
              className="p-1 rounded text-slate-300 hover:bg-[#16233B] cursor-pointer"
              title="Center Camera on Rocket"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-[#243450]" />
            <button
              disabled={blueprint.parts.length === 0}
              onClick={() => setShowClearConfirm(true)}
              className="px-2 py-1 rounded text-xs text-rose-400 hover:bg-rose-500/15 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              title="Kosongkan Canvas (dengan konfirmasi)"
            >
              Clear
            </button>
          </div>

          {/* Active brush / selected part info & full Part Inspector card */}
          <div className="absolute top-3 left-3 z-20 flex flex-col gap-1.5 max-w-[calc(100%-24px)] sm:max-w-xs pointer-events-none">
            {brushPartId && (
              <div className="pointer-events-auto flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#0C1322]/95 border border-sky-400/50 text-xs text-sky-200">
                <span className="truncate">
                  Memasang: <strong>{getPartDef(brushPartId).name}</strong>
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setInspectedPartId((cur) =>
                        cur === brushPartId ? null : brushPartId
                      )
                    }
                    className="rounded border border-sky-500/40 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                  >
                    {inspectedPartId === brushPartId ? "Tutup Info" : "Deskripsi"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrushPartId(null)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Batal Pasang"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
            {selectedPart && !brushPartId && (
              <div className="pointer-events-auto flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded bg-[#0C1322]/95 border border-[#243450] text-xs">
                <span className="font-medium text-slate-100">
                  {getPartDef(selectedPart.defId).name}
                </span>
                {getPartDef(selectedPart.defId).stageable && (
                  <label className="flex items-center gap-1 text-amber-300 font-mono-num">
                    <span>Stage</span>
                    <select
                      value={selectedPart.stage ?? -1}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        pushParts(
                          blueprint.parts.map((p) =>
                            p.uid === selectedPart.uid
                              ? { ...p, stage: val < 0 ? undefined : val }
                              : p
                          )
                        );
                      }}
                      className="bg-[#131E34] border border-amber-500/40 rounded px-1 py-0.5 text-xs text-amber-200"
                    >
                      <option value={-1}>None</option>
                      {Array.from(
                        { length: Math.max(6, blueprint.stagesCount + 1) },
                        (_, i) => (
                          <option key={i} value={i}>
                            {i + 1}
                          </option>
                        )
                      )}
                    </select>
                  </label>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setInspectedPartId((cur) =>
                      cur === selectedPart.defId ? null : selectedPart.defId
                    )
                  }
                  className="flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                >
                  <Info className="w-3 h-3" />
                  <span>
                    {inspectedPartId === selectedPart.defId
                      ? "Tutup Info"
                      : "Lihat Deskripsi"}
                  </span>
                </button>
              </div>
            )}

            {/* Full Part Description & Engineering Spec Panel */}
            {inspectedPartId && (() => {
              const def = getPartDef(inspectedPartId);
              const atmThrust =
                def.thrust && def.ispVac && def.ispAtm
                  ? Math.round(def.thrust * (def.ispAtm / def.ispVac))
                  : null;
              return (
                <div className="pointer-events-auto rounded-xl border border-sky-500/40 bg-[#0A1222]/96 p-3 shadow-2xl backdrop-blur-md space-y-2.5 max-h-[65vh] overflow-y-auto">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <PartThumbnail part={def} size={42} />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-100 truncate">
                          {def.name}
                        </div>
                        <div className="text-[10px] font-semibold text-sky-300">
                          {def.roleLabel}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectedPartId(null)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                      aria-label="Tutup Deskripsi Part"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <p className="text-[11px] leading-relaxed text-slate-200">
                    {def.description}
                  </p>

                  {/* Key Engineering Specs */}
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#1B2942] bg-[#070D19] p-2 text-[10px] font-mono-num">
                    <div>
                      <span className="text-slate-500 block">UKURAN</span>
                      <span className="text-slate-200">
                        {def.width}m × {def.height}m
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">DRY MASS</span>
                      <span className="text-slate-200">{def.dryMass} ton</span>
                    </div>
                    {def.fuelCapacity !== undefined && (
                      <div>
                        <span className="text-slate-500 block">PROPELLANT</span>
                        <span className="text-emerald-300">
                          +{def.fuelCapacity} ton
                        </span>
                      </div>
                    )}
                    {def.thrust !== undefined && (
                      <div>
                        <span className="text-slate-500 block">THRUST (1atm / Vac)</span>
                        <span className="text-amber-300">
                          {atmThrust ?? def.thrust} / {def.thrust} kN
                        </span>
                      </div>
                    )}
                    {def.ispVac !== undefined && (
                      <div>
                        <span className="text-slate-500 block">ISP (1atm / Vac)</span>
                        <span className="text-sky-300">
                          {def.ispAtm ?? def.ispVac} / {def.ispVac} s
                        </span>
                      </div>
                    )}
                    {def.torque !== undefined && (
                      <div>
                        <span className="text-slate-500 block">TORSI / GIMBAL</span>
                        <span className="text-slate-200">
                          {def.torque} kN·m
                          {def.gimbalDeg ? ` (±${def.gimbalDeg}°)` : ""}
                        </span>
                      </div>
                    )}
                    <div>
                      <span className="text-slate-500 block">DRAG Cd</span>
                      <span className="text-slate-200">{def.dragCoeff}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">MAX TEMP</span>
                      <span className="text-orange-300">{def.maxTemp} K</span>
                    </div>
                  </div>

                  {/* Usage Guide */}
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/8 p-2 space-y-0.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      Cara Pakai
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-300">
                      {def.usageTip}
                    </p>
                  </div>

                  {/* Real-World Physics Note */}
                  <div className="rounded-lg border border-amber-500/25 bg-amber-500/8 p-2 space-y-0.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      Fisika Nyata
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-300">
                      {def.physicsNote}
                    </p>
                  </div>
                </div>
              );
            })()}

            {/* Clickable Engineering Metric Explanation Popover */}
            {activeMetricHelp && METRIC_HELP[activeMetricHelp] && (
              <div className="pointer-events-auto rounded-xl border border-amber-500/40 bg-[#0A1222]/96 p-3 shadow-2xl backdrop-blur-md space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-num rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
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
                    <X className="w-3.5 h-3.5" />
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

            {!stats.hasCommand && blueprint.parts.length > 0 && (
              <div className="pointer-events-auto px-2.5 py-1.5 rounded-lg bg-rose-500/20 border border-rose-500/50 text-xs text-rose-200">
                Tambahkan <strong>Capsule Mk1</strong> atau <strong>Avionics Probe</strong> untuk meluncur.
              </div>
            )}
            {hasDisconnected && (
              <div className="pointer-events-auto flex flex-col gap-1.5 px-2.5 py-2 rounded-lg bg-rose-950/90 border border-rose-500/60 text-xs text-rose-200 shadow-lg">
                <div className="flex items-center gap-1.5 font-semibold text-rose-300">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {stats.disconnectedUids.length} part tidak tersambung ke modul Command!
                  </span>
                </div>
                <p className="text-[11px] leading-snug text-rose-200/85">
                  Tempelkan part bertanda <span className="font-mono-num font-bold">UNATTACHED</span> ke badan roket, atau hapus sebelum meluncur.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    pushParts(
                      blueprint.parts.filter((p) => !disconnectedSet.has(p.uid))
                    );
                    setSelectedUid(null);
                    setUndoToast("Part melayang dihapus — klik Undo jika perlu dikembalikan.");
                    setTimeout(() => setUndoToast(null), 6000);
                  }}
                  className="self-start rounded border border-rose-400/60 bg-rose-500/20 px-2 py-1 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/35 cursor-pointer"
                >
                  Hapus Part Lepas ({stats.disconnectedUids.length})
                </button>
              </div>
            )}
            {undoToast && (
              <div className="pointer-events-auto flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#0C1322]/96 border border-amber-400/50 text-xs text-amber-200 shadow-lg">
                <span>{undoToast}</span>
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      handleUndo();
                      setUndoToast(null);
                    }}
                    className="rounded bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                  >
                    Undo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setUndoToast(null)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Right Slide-Over: Stage Sequence Editor */}
          {showStaging && (
            <div className="absolute top-3 right-3 w-64 max-h-[82%] flex flex-col rounded-lg bg-[#0C1322]/95 border border-[#243450] shadow-xl overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-[#1D2B45]">
                <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                  Staging Sequence
                </span>
                <button
                  onClick={() => setShowStaging(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-2">
                {stageGroups.map(([stageIdx, list]) => (
                  <div
                    key={stageIdx}
                    className="rounded border border-[#1E2B44] bg-[#0A101E] p-2"
                  >
                    <div className="text-[11px] font-mono-num font-semibold text-amber-300 mb-1">
                      STAGE {stageIdx + 1}
                      {stageIdx === 0 ? " (LIFTOFF)" : ""}
                    </div>
                    {list.length === 0 ? (
                      <div className="text-[10px] text-slate-500 italic">
                        Empty stage
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {list.map((part) => (
                          <div
                            key={part.uid}
                            onClick={() => setSelectedUid(part.uid)}
                            className="flex items-center justify-between text-[11px] px-1.5 py-1 rounded bg-[#131E34] hover:bg-[#1B2A47] cursor-pointer"
                          >
                            <span className="truncate text-slate-200">
                              {getPartDef(part.defId).shortName}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  pushParts(
                                    blueprint.parts.map((p) =>
                                      p.uid === part.uid
                                        ? { ...p, stage: Math.max(0, stageIdx - 1) }
                                        : p
                                    )
                                  );
                                }}
                                className="px-1 text-slate-400 hover:text-white"
                              >
                                -
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  pushParts(
                                    blueprint.parts.map((p) =>
                                      p.uid === part.uid
                                        ? { ...p, stage: stageIdx + 1 }
                                        : p
                                    )
                                  );
                                }}
                                className="px-1 text-slate-400 hover:text-white"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Right Slide-Over: Cheats & Infinite Build Area Drawer */}
          {showCheats && (
            <div className="absolute top-3 right-3 w-64 rounded-lg bg-[#0C1322]/95 border border-[#243450] shadow-xl overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-[#1D2B45]">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Cheats & Build Rules
                </span>
                <button
                  onClick={() => setShowCheats(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="p-2.5 space-y-2 text-xs">
                {(
                  [
                    ["infiniteBuildArea", "Infinite Build Area", "Unlimited pan/zoom grid"],
                    ["partClipping", "Part Clipping", "Allow overlapping parts"],
                    ["infiniteFuel", "Infinite Fuel", "Zero propellant drain"],
                    ["noHeatDamage", "No Heat Damage", "Disable re-entry burnup"],
                    ["unbreakableParts", "Unbreakable Parts", "Survive hard landings"],
                    ["noGravity", "No Gravity", "Zero-G sandbox mode"]
                  ] as const
                ).map(([key, label, desc]) => (
                  <button
                    key={key}
                    onClick={() => onToggleCheat(key)}
                    className="w-full flex items-center justify-between gap-2 p-2 rounded bg-[#10192D] hover:bg-[#172440] border border-[#1E2B44] text-left cursor-pointer"
                  >
                    <div>
                      <div className="font-medium text-slate-100">{label}</div>
                      <div className="text-[10px] text-slate-400">{desc}</div>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono-num text-[10px] font-semibold ${
                        cheats[key]
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          : "bg-slate-800 text-slate-500 border border-slate-700"
                      }`}
                    >
                      {cheats[key] ? "ON" : "OFF"}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── BLUEPRINTS MODAL ───────────────────────────────────── */}
      {showBlueprints && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-xl bg-[#0D1526] border border-[#243450] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#1E2B44]">
              <h2 className="text-sm font-semibold text-slate-100 uppercase tracking-wider">
                Rocket Blueprints
              </h2>
              <button
                onClick={() => setShowBlueprints(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
              <div>
                <div className="text-[11px] font-mono-num uppercase text-sky-400 mb-2">
                  Ready-to-Fly Presets
                </div>
                <div className="space-y-2">
                  {PRESET_BLUEPRINTS.map((preset) => {
                    const s = analyzeBlueprint(preset.parts);
                    return (
                      <button
                        key={preset.id}
                        onClick={() => {
                          if (blueprint.parts.length > 0) {
                            setHistory((h) => [
                              ...h.slice(-29),
                              blueprint.parts.map((pt) => ({ ...pt }))
                            ]);
                            setUndoToast(
                              `Preset "${preset.name}" dimuat — klik Undo untuk kembali ke rakitan sebelumnya.`
                            );
                            setTimeout(() => setUndoToast(null), 6500);
                          }
                          onChangeBlueprint({
                            ...preset,
                            parts: preset.parts.map((pt) => ({ ...pt }))
                          });
                          setSelectedUid(null);
                          setBrushPartId(null);
                          setShowBlueprints(false);
                        }}
                        className="w-full p-3 rounded-lg bg-[#111C33] hover:bg-[#192847] border border-[#233454] text-left cursor-pointer"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-slate-100">
                            {preset.name}
                          </span>
                          <span className="text-[11px] font-mono-num text-emerald-400">
                            TWR {s.twr.toFixed(2)} · {Math.round(s.estimatedDeltaV)} m/s
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">
                          {preset.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {savedBlueprints.length > 0 && (
                <div>
                  <div className="text-[11px] font-mono-num uppercase text-amber-400 mb-2">
                    Saved Custom Rockets
                  </div>
                  <div className="space-y-2">
                    {savedBlueprints.map((bp) => {
                      const s = analyzeBlueprint(bp.parts);
                      return (
                        <div
                          key={bp.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#111C33] border border-[#233454]"
                        >
                          <button
                            onClick={() => {
                              if (blueprint.parts.length > 0) {
                                setHistory((h) => [
                                  ...h.slice(-29),
                                  blueprint.parts.map((pt) => ({ ...pt }))
                                ]);
                                setUndoToast(
                                  `Blueprint "${bp.name}" dimuat — klik Undo untuk kembali.`
                                );
                                setTimeout(() => setUndoToast(null), 6500);
                              }
                              onChangeBlueprint({
                                ...bp,
                                parts: bp.parts.map((pt) => ({ ...pt }))
                              });
                              setShowBlueprints(false);
                            }}
                            className="flex-1 text-left cursor-pointer"
                          >
                            <div className="text-xs font-semibold text-slate-100">
                              {bp.name}
                            </div>
                            <div className="text-[10px] font-mono-num text-slate-400">
                              {bp.parts.length} parts · {s.wetMass.toFixed(1)}t ·{" "}
                              {Math.round(s.estimatedDeltaV)} m/s
                            </div>
                          </button>
                          {confirmDeleteBpId === bp.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteSavedBlueprint(bp.id);
                                  setConfirmDeleteBpId(null);
                                }}
                                className="px-2 py-1 rounded bg-rose-500 text-slate-950 text-[10px] font-bold hover:bg-rose-400 cursor-pointer"
                              >
                                Hapus?
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBpId(null)}
                                className="px-1.5 py-1 rounded border border-slate-700 text-[10px] text-slate-300 hover:bg-slate-800 cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBpId(bp.id)}
                              className="p-1.5 rounded text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                              title="Hapus Blueprint Tersimpan"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* ── CLEAR CANVAS CONFIRMATION MODAL ───────────────────── */}
      {showClearConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Kosongkan Canvas"
        >
          <div className="w-full max-w-sm rounded-xl bg-[#0D1526] border border-rose-500/45 shadow-2xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-sm font-bold tracking-wide uppercase">
                Kosongkan Canvas Rakitan?
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              Rakitan <strong className="text-slate-100">{blueprint.name}</strong> memiliki{" "}
              <strong className="font-mono-num text-amber-300">
                {blueprint.parts.length} part
              </strong>
              . Yakin ingin menghapus seluruh part di canvas?
            </p>
            <p className="text-[11px] text-slate-400">
              Jika berubah pikiran, kamu tetap bisa mengembalikannya dengan 1 klik tombol{" "}
              <strong className="text-sky-300">Undo (Ctrl+Z)</strong>.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  pushParts([]);
                  setSelectedUid(null);
                  setBrushPartId(null);
                  setShowClearConfirm(false);
                  setUndoToast("Canvas dikosongkan — klik Undo untuk membatalkan.");
                  setTimeout(() => setUndoToast(null), 7000);
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-500 text-xs font-bold text-slate-950 hover:bg-rose-400 cursor-pointer"
              >
                Ya, Kosongkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
