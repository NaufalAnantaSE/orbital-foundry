import type { PartDefinition } from "./types";

export interface PartDrawOptions {
  /** Pixels per meter */
  ppm: number;
  rotation?: number;
  flipX?: boolean;
  /** 0..1 animation progress for legs / chutes / solar */
  deployProgress?: number;
  /** 0..1 thermal glow intensity */
  heatLoad?: number;
  /** Active throttle 0..1 (for engines) */
  engineThrottle?: number;
  /** 0 (sea level) to 1 (vacuum) for plume expansion */
  vacuumFactor?: number;
  /** Fuel ratio 0..1 for subtle tank fill bar in VAB/Flight */
  fuelRatio?: number;
  /** Selected highlight in VAB */
  selected?: boolean;
  /** Ghost/preview alpha */
  alpha?: number;
  /** Time in seconds for flame flicker */
  time?: number;
}

/**
 * Draws a machined aerospace rocket part centered at (0, 0) in local screen space
 * (where -Y is UP along the rocket nose, +X is right).
 */
export function drawPart(
  ctx: CanvasRenderingContext2D,
  def: PartDefinition,
  opts: PartDrawOptions
): void {
  const {
    ppm,
    rotation = 0,
    flipX = false,
    deployProgress = 0,
    heatLoad = 0,
    engineThrottle = 0,
    vacuumFactor = 0,
    selected = false,
    alpha = 1,
    time = 0
  } = opts;

  const w = def.width * ppm;
  const h = def.height * ppm;
  const hw = w / 2;
  const hh = h / 2;

  ctx.save();
  ctx.globalAlpha = alpha;
  if (rotation !== 0) ctx.rotate((rotation * Math.PI) / 180);
  if (flipX) ctx.scale(-1, 1);

  switch (def.shape) {
    case "capsule": {
      // Truncated aerospace command cone
      const topW = hw * 0.42;
      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      grad.addColorStop(0, "#64748B");
      grad.addColorStop(0.28, "#E2E8F0");
      grad.addColorStop(0.55, "#F8FAFC");
      grad.addColorStop(0.85, "#94A3B8");
      grad.addColorStop(1, "#475569");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-topW, -hh);
      ctx.lineTo(topW, -hh);
      ctx.lineTo(hw, hh);
      ctx.lineTo(-hw, hh);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = Math.max(1, ppm * 0.05);
      ctx.stroke();

      // Dark thermal trim band at base
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(-hw + 1, hh - h * 0.14, w - 2, h * 0.14);

      // Porthole window
      ctx.fillStyle = "#0EA5E9";
      ctx.beginPath();
      ctx.arc(0, hh * 0.05, Math.max(2, w * 0.14), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = Math.max(1, ppm * 0.04);
      ctx.stroke();

      // Glint on window
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.beginPath();
      ctx.arc(-w * 0.04, hh * 0.01, Math.max(1, w * 0.045), 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case "probe": {
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(-hw, -hh, w, h);
      // Gold foil thermal core
      const foil = ctx.createLinearGradient(-hw, 0, hw, 0);
      foil.addColorStop(0, "#92400E");
      foil.addColorStop(0.45, "#F59E0B");
      foil.addColorStop(0.75, "#D97706");
      foil.addColorStop(1, "#78350F");
      ctx.fillStyle = foil;
      ctx.fillRect(-hw * 0.78, -hh * 0.72, w * 0.78, h * 0.72);
      // Sensor LED
      ctx.fillStyle = "#38BDF8";
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1.5, h * 0.22), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = Math.max(1, ppm * 0.04);
      ctx.strokeRect(-hw, -hh, w, h);
      break;
    }

    case "rcs": {
      ctx.fillStyle = "#CBD5E1";
      ctx.fillRect(-hw * 0.45, -hh * 0.45, w * 0.9, h * 0.9);
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = Math.max(1, ppm * 0.04);
      ctx.strokeRect(-hw * 0.45, -hh * 0.45, w * 0.9, h * 0.9);
      // Micro nozzles (up, down, out)
      ctx.fillStyle = "#475569";
      ctx.fillRect(-hw * 0.16, -hh * 0.85, w * 0.32, h * 0.4);
      ctx.fillRect(-hw * 0.16, hh * 0.45, w * 0.32, h * 0.4);
      ctx.fillRect(hw * 0.35, -hh * 0.18, w * 0.5, h * 0.36);
      break;
    }

    case "tank": {
      // Cylindrical shaded aerospace fuselage
      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      grad.addColorStop(0, "#64748B");
      grad.addColorStop(0.22, "#CBD5E1");
      grad.addColorStop(0.48, "#F8FAFC");
      grad.addColorStop(0.78, "#94A3B8");
      grad.addColorStop(1, "#475569");
      ctx.fillStyle = grad;
      ctx.fillRect(-hw, -hh, w, h);

      // Accent engineering band
      ctx.fillStyle = def.accent === "#F59E0B" ? "#D97706" : "#1E293B";
      ctx.fillRect(-hw, -hh + h * 0.1, w, Math.max(2, h * 0.08));
      if (def.height >= 4) {
        ctx.fillStyle = "#334155";
        ctx.fillRect(-hw, hh - h * 0.16, w, Math.max(2, h * 0.06));
      }

      // Panel seam lines
      ctx.strokeStyle = "rgba(15,23,42,0.45)";
      ctx.lineWidth = Math.max(1, ppm * 0.03);
      ctx.strokeRect(-hw, -hh, w, h);
      if (def.height >= 4) {
        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(hw, 0);
        ctx.stroke();
      }
      // Vertical stringer seam for 4w tanks
      if (def.width >= 4) {
        ctx.beginPath();
        ctx.moveTo(0, -hh);
        ctx.lineTo(0, hh);
        ctx.stroke();
      }
      break;
    }

    case "nosecone": {
      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      grad.addColorStop(0, "#64748B");
      grad.addColorStop(0.3, "#E2E8F0");
      grad.addColorStop(0.55, "#F8FAFC");
      grad.addColorStop(1, "#475569");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.quadraticCurveTo(hw * 0.9, -hh * 0.1, hw, hh);
      ctx.lineTo(-hw, hh);
      ctx.quadraticCurveTo(-hw * 0.9, -hh * 0.1, 0, -hh);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = Math.max(1, ppm * 0.04);
      ctx.stroke();
      // Tip cap
      ctx.fillStyle = "#1E293B";
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw * 0.24, -hh + h * 0.2);
      ctx.lineTo(-hw * 0.24, -hh + h * 0.2);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case "sidecone": {
      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      grad.addColorStop(0, "#64748B");
      grad.addColorStop(0.4, "#F1F5F9");
      grad.addColorStop(1, "#475569");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.65, -hh);
      ctx.lineTo(hw, hh);
      ctx.lineTo(-hw, hh);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = Math.max(1, ppm * 0.04);
      ctx.stroke();
      break;
    }

    case "engine": {
      // Exhaust plume FIRST (behind nozzle)
      if (engineThrottle > 0.01) {
        drawEnginePlume(ctx, def, w, h, engineThrottle, vacuumFactor, time);
      }

      // Upper mounting collar / turbopump housing
      ctx.fillStyle = "#334155";
      ctx.fillRect(-hw * 0.78, -hh, w * 0.78, h * 0.32);
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = Math.max(1, ppm * 0.04);
      ctx.strokeRect(-hw * 0.78, -hh, w * 0.78, h * 0.32);

      // Bell nozzle(s)
      const nozzleCount = def.id === "engine_titan" ? 3 : 1;
      for (let i = 0; i < nozzleCount; i++) {
        const offsetX =
          nozzleCount === 1 ? 0 : (i - 1) * (w * 0.29);
        const bellTopW = nozzleCount === 1 ? w * 0.28 : w * 0.12;
        const bellBotW = nozzleCount === 1 ? w * 0.44 : w * 0.17;
        const bellTopY = -hh + h * 0.28;
        const bellBotY = hh;

        const bellGrad = ctx.createLinearGradient(
          offsetX - bellBotW,
          0,
          offsetX + bellBotW,
          0
        );
        bellGrad.addColorStop(0, "#1E293B");
        bellGrad.addColorStop(0.35, "#64748B");
        bellGrad.addColorStop(0.55, "#94A3B8");
        bellGrad.addColorStop(1, "#0F172A");

        ctx.fillStyle = bellGrad;
        ctx.beginPath();
        ctx.moveTo(offsetX - bellTopW, bellTopY);
        ctx.lineTo(offsetX + bellTopW, bellTopY);
        ctx.quadraticCurveTo(
          offsetX + bellBotW * 0.95,
          (bellTopY + bellBotY) * 0.55,
          offsetX + bellBotW,
          bellBotY
        );
        ctx.lineTo(offsetX - bellBotW, bellBotY);
        ctx.quadraticCurveTo(
          offsetX - bellBotW * 0.95,
          (bellTopY + bellBotY) * 0.55,
          offsetX - bellTopW,
          bellTopY
        );
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#090D16";
        ctx.lineWidth = Math.max(1, ppm * 0.035);
        ctx.stroke();

        // Glowing nozzle throat when burning
        if (engineThrottle > 0.05) {
          ctx.fillStyle =
            def.plumeStyle === "ion"
              ? `rgba(34, 211, 238, ${0.85 * engineThrottle})`
              : `rgba(254, 240, 138, ${0.9 * engineThrottle})`;
          ctx.fillRect(
            offsetX - bellBotW * 0.72,
            bellBotY - Math.max(1.5, h * 0.08),
            bellBotW * 1.44,
            Math.max(1.5, h * 0.08)
          );
        }
      }
      break;
    }

    case "separator": {
      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      grad.addColorStop(0, "#475569");
      grad.addColorStop(0.5, "#CBD5E1");
      grad.addColorStop(1, "#334155");
      ctx.fillStyle = grad;
      ctx.fillRect(-hw, -hh, w, h);
      // Amber hazard stripe in center
      ctx.fillStyle = "#F59E0B";
      ctx.fillRect(-hw, -h * 0.16, w, h * 0.32);
      // Upward chevron indicator
      ctx.fillStyle = "#0F172A";
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.36);
      ctx.lineTo(Math.min(w * 0.14, h * 0.5), h * 0.22);
      ctx.lineTo(-Math.min(w * 0.14, h * 0.5), h * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = Math.max(1, ppm * 0.04);
      ctx.strokeRect(-hw, -hh, w, h);
      break;
    }

    case "sidesep": {
      ctx.fillStyle = "#475569";
      ctx.fillRect(-hw * 0.65, -hh * 0.85, w * 0.65, h * 0.85);
      // Radial decoupler pistons
      ctx.fillStyle = "#F59E0B";
      ctx.fillRect(-hw, -hh * 0.55, w, h * 0.22);
      ctx.fillRect(-hw, hh * 0.33, w, h * 0.22);
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = Math.max(1, ppm * 0.04);
      ctx.strokeRect(-hw * 0.65, -hh * 0.85, w * 0.65, h * 0.85);
      break;
    }

    case "truss": {
      ctx.strokeStyle = "#94A3B8";
      ctx.lineWidth = Math.max(1.2, ppm * 0.09);
      ctx.strokeRect(-hw + 1, -hh + 1, w - 2, h - 2);
      ctx.beginPath();
      ctx.moveTo(-hw + 1, -hh + 1);
      ctx.lineTo(hw - 1, hh - 1);
      ctx.moveTo(hw - 1, -hh + 1);
      ctx.lineTo(-hw + 1, hh - 1);
      ctx.stroke();
      break;
    }

    case "heatshield": {
      // Curved ablative carbon-phenolic shield
      ctx.fillStyle = "#334155";
      ctx.fillRect(-hw, -hh, w, h * 0.45);
      const shieldGrad = ctx.createLinearGradient(-hw, 0, hw, 0);
      shieldGrad.addColorStop(0, "#78350F");
      shieldGrad.addColorStop(0.5, "#D97706");
      shieldGrad.addColorStop(1, "#78350F");
      ctx.fillStyle = shieldGrad;
      ctx.beginPath();
      ctx.moveTo(-hw * 1.03, -hh + h * 0.4);
      ctx.lineTo(hw * 1.03, -hh + h * 0.4);
      ctx.quadraticCurveTo(0, hh * 1.35, -hw * 1.03, -hh + h * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = Math.max(1, ppm * 0.04);
      ctx.stroke();
      break;
    }

    case "parachute": {
      // Deployed canopy!
      if (deployProgress > 0.02) {
        const canopySpan = w * (1.2 + 2.6 * deployProgress);
        const riserLen = h * (2.5 + 4.5 * deployProgress);
        ctx.strokeStyle = "rgba(226, 232, 240, 0.75)";
        ctx.lineWidth = Math.max(1, ppm * 0.03);
        ctx.beginPath();
        ctx.moveTo(-hw * 0.3, -hh);
        ctx.lineTo(-canopySpan * 0.5, -hh - riserLen);
        ctx.moveTo(0, -hh);
        ctx.lineTo(0, -hh - riserLen - canopySpan * 0.15);
        ctx.moveTo(hw * 0.3, -hh);
        ctx.lineTo(canopySpan * 0.5, -hh - riserLen);
        ctx.stroke();

        // Striped orange/white dome
        ctx.fillStyle = "#EF4444";
        ctx.beginPath();
        ctx.arc(0, -hh - riserLen, canopySpan * 0.5, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#F8FAFC";
        ctx.beginPath();
        ctx.arc(0, -hh - riserLen, canopySpan * 0.5, Math.PI * 1.33, Math.PI * 1.67);
        ctx.lineTo(0, -hh - riserLen);
        ctx.closePath();
        ctx.fill();
      }
      // Housing cap
      ctx.fillStyle = "#DC2626";
      ctx.beginPath();
      ctx.moveTo(-hw * 0.55, -hh);
      ctx.lineTo(hw * 0.55, -hh);
      ctx.lineTo(hw * 0.9, hh);
      ctx.lineTo(-hw * 0.9, hh);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = Math.max(1, ppm * 0.04);
      ctx.stroke();
      break;
    }

    case "leg": {
      // Folded housing on side of rocket
      ctx.fillStyle = "#475569";
      ctx.fillRect(-hw * 0.55, -hh * 0.9, w * 0.6, h * 0.9);
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = Math.max(1, ppm * 0.04);
      ctx.strokeRect(-hw * 0.55, -hh * 0.9, w * 0.6, h * 0.9);

      // Telescoping strut extending outward & down
      const ext = deployProgress;
      const tipX = hw * 0.4 + ext * w * 1.8;
      const tipY = hh * 0.8 + ext * h * 0.95;
      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = Math.max(1.5, ppm * 0.14);
      ctx.beginPath();
      ctx.moveTo(0, -hh * 0.4);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      // Hydraulic brace
      ctx.strokeStyle = "#10B981";
      ctx.lineWidth = Math.max(1, ppm * 0.08);
      ctx.beginPath();
      ctx.moveTo(0, hh * 0.5);
      ctx.lineTo(tipX * 0.65, tipY * 0.65);
      ctx.stroke();
      // Footpad
      ctx.fillStyle = "#94A3B8";
      ctx.fillRect(tipX - w * 0.45, tipY - h * 0.06, w * 0.9, h * 0.14);
      break;
    }

    case "solar": {
      ctx.fillStyle = "#334155";
      ctx.fillRect(-hw * 0.5, -hh * 0.8, w * 0.6, h * 0.8);
      if (deployProgress > 0.02) {
        const wingW = w * 5.2 * deployProgress;
        const wingH = h * 0.72;
        ctx.fillStyle = "#0284C7";
        ctx.fillRect(hw * 0.1, -wingH / 2, wingW, wingH);
        ctx.strokeStyle = "#7DD3FC";
        ctx.lineWidth = Math.max(0.8, ppm * 0.03);
        ctx.strokeRect(hw * 0.1, -wingH / 2, wingW, wingH);
        // Cell grid lines
        const cols = 4;
        for (let c = 1; c < cols; c++) {
          const x = hw * 0.1 + (wingW * c) / cols;
          ctx.beginPath();
          ctx.moveTo(x, -wingH / 2);
          ctx.lineTo(x, wingH / 2);
          ctx.stroke();
        }
      }
      break;
    }
  }

  // Thermal heating overlay during atmospheric re-entry
  if (heatLoad > 0.08) {
    ctx.fillStyle = `rgba(239, 68, 68, ${Math.min(0.65, heatLoad * 0.75)})`;
    ctx.fillRect(-hw, -hh, w, h);
  }

  // VAB selection highlight
  if (selected) {
    ctx.strokeStyle = "#38BDF8";
    ctx.lineWidth = Math.max(1.5, ppm * 0.08);
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(-hw - 2, -hh - 2, w + 4, h + 4);
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function drawEnginePlume(
  ctx: CanvasRenderingContext2D,
  def: PartDefinition,
  w: number,
  h: number,
  throttle: number,
  vacuumFactor: number,
  time: number
): void {
  const flicker = 0.92 + 0.16 * Math.sin(time * 58 + w);
  const length = h * (1.8 + 4.4 * throttle) * flicker * (1 + vacuumFactor * 0.45);
  const spread = (0.36 + vacuumFactor * 0.42) * w * (0.65 + 0.35 * throttle);
  const startY = h * 0.48;

  const isIon = def.plumeStyle === "ion";
  const isMetha = def.plumeStyle === "methalox" || def.plumeStyle === "vacuum";

  const outerGrad = ctx.createLinearGradient(0, startY, 0, startY + length);
  if (isIon) {
    outerGrad.addColorStop(0, "rgba(34, 211, 238, 0.9)");
    outerGrad.addColorStop(0.5, "rgba(56, 189, 248, 0.45)");
    outerGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
  } else if (isMetha) {
    outerGrad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    outerGrad.addColorStop(0.35, "rgba(125, 211, 252, 0.72)");
    outerGrad.addColorStop(0.75, "rgba(99, 102, 241, 0.25)");
    outerGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
  } else {
    outerGrad.addColorStop(0, "rgba(254, 249, 195, 0.98)");
    outerGrad.addColorStop(0.3, "rgba(251, 146, 60, 0.82)");
    outerGrad.addColorStop(0.75, "rgba(239, 68, 68, 0.32)");
    outerGrad.addColorStop(1, "rgba(239, 68, 68, 0)");
  }

  ctx.fillStyle = outerGrad;
  ctx.beginPath();
  ctx.moveTo(-spread * 0.65, startY);
  ctx.lineTo(spread * 0.65, startY);
  ctx.quadraticCurveTo(spread * 0.9, startY + length * 0.45, 0, startY + length);
  ctx.quadraticCurveTo(-spread * 0.9, startY + length * 0.45, -spread * 0.65, startY);
  ctx.closePath();
  ctx.fill();

  // Inner hot shock core
  ctx.fillStyle = isIon ? "rgba(224, 242, 254, 0.85)" : "rgba(255, 255, 255, 0.9)";
  ctx.beginPath();
  ctx.moveTo(-spread * 0.28, startY);
  ctx.lineTo(spread * 0.28, startY);
  ctx.lineTo(0, startY + length * 0.48);
  ctx.closePath();
  ctx.fill();
}
