export function nextDoubleBufferIndex(current: 0 | 1): 0 | 1 {
  return current === 0 ? 1 : 0;
}

export function applyDoubleBufferDisplay(
  front: HTMLCanvasElement | null | undefined,
  back: HTMLCanvasElement | null | undefined
): void {
  if (back) back.style.display = "none";
  if (front) front.style.display = "block";
}
