import { useEffect, useRef } from "react";
import type { PartDefinition } from "../engine/types";
import { drawPart } from "../engine/partRenderer";

interface PartThumbnailProps {
  part: PartDefinition;
  size?: number;
}

export function PartThumbnail({ part, size = 44 }: PartThumbnailProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const maxDim = Math.max(part.width, part.height, 2);
    const ppm = (size * 0.72) / maxDim;

    ctx.save();
    ctx.translate(size / 2, size / 2);
    drawPart(ctx, part, {
      ppm,
      deployProgress: part.isSolar || part.isLandingLeg ? 0.55 : 0
    });
    ctx.restore();
  }, [part, size]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size }}
      className="shrink-0"
    />
  );
}
