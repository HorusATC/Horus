import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";
import { GLOBAL_SETTINGS } from "@/utility/globals/settings";
import { toRadians } from "@/utility/measure/rangeBearing";

/** Keep ticks/labels inside the canvas edge without crowding side panels. */
export const COMPASS_ROSE_MARGIN_PX = 24;
export const COMPASS_ROSE_MIN_RADIUS_PX = 40;
export const COMPASS_ROSE_TICK_STEP_DEG = 10;
export const COMPASS_ROSE_MAJOR_STEP_DEG = 30;
export const COMPASS_ROSE_MINOR_TICK_LEN_PX = 6;
export const COMPASS_ROSE_MAJOR_TICK_LEN_PX = 12;
export const COMPASS_ROSE_LABEL_INSET_PX = 14;
export const COMPASS_ROSE_TRUE_MARKER_INSET_PX = 12;
export const COMPASS_ROSE_TRUE_MARKER = "T";

export function compassRoseRadiusPx(
  canvasWidth: number,
  canvasHeight: number,
  marginPx: number = COMPASS_ROSE_MARGIN_PX
): number {
  return Math.min(canvasWidth, canvasHeight) / 2 - marginPx;
}

export function formatCompassBearingLabel(deg: number): string {
  return String(deg).padStart(3, "0");
}

export function drawCompassRose(
  ctx: CanvasRenderingContext2D,
  enabled: boolean
): void {
  if (!enabled) return;

  const canvasWidth = GLOBAL_SETTINGS.canvasWidth;
  const canvasHeight = GLOBAL_SETTINGS.canvasHeight;
  const radius = compassRoseRadiusPx(canvasWidth, canvasHeight);
  if (radius < COMPASS_ROSE_MIN_RADIUS_PX) return;

  const centerX = canvasWidth / 2;
  const centerY = canvasHeight / 2;

  ctx.save();
  ctx.strokeStyle = "#30363d";
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1;
  ctx.fillStyle = "#8b949e";
  ctx.font = GLOBAL_CONSTANTS.FONT_STYLE_IN_CANVAS;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let deg = 0; deg < 360; deg += COMPASS_ROSE_TICK_STEP_DEG) {
    const isMajor = deg % COMPASS_ROSE_MAJOR_STEP_DEG === 0;
    const tickLen = isMajor
      ? COMPASS_ROSE_MAJOR_TICK_LEN_PX
      : COMPASS_ROSE_MINOR_TICK_LEN_PX;
    const rad = toRadians(deg);
    const sin = Math.sin(rad);
    const cos = Math.cos(rad);
    const outerX = centerX + radius * sin;
    const outerY = centerY - radius * cos;
    const innerX = centerX + (radius - tickLen) * sin;
    const innerY = centerY - (radius - tickLen) * cos;

    ctx.beginPath();
    ctx.moveTo(innerX, innerY);
    ctx.lineTo(outerX, outerY);
    ctx.stroke();

    if (isMajor) {
      ctx.globalAlpha = 0.8;
      const labelR =
        radius - COMPASS_ROSE_MAJOR_TICK_LEN_PX - COMPASS_ROSE_LABEL_INSET_PX;
      const labelX = centerX + labelR * sin;
      const labelY = centerY - labelR * cos;
      ctx.fillText(formatCompassBearingLabel(deg), labelX, labelY);

      if (deg === 0) {
        // Screen offset (not sin/cos of 0°) so true-marker placement stays mutation-visible.
        const trueY = centerY - (labelR - COMPASS_ROSE_TRUE_MARKER_INSET_PX);
        ctx.fillText(COMPASS_ROSE_TRUE_MARKER, centerX, trueY);
      }
      ctx.globalAlpha = 0.6;
    }
  }

  ctx.restore();
}
