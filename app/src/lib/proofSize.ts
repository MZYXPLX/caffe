/** The server takes up to 4096 px a side. A phone's screenshot stays readable at this width. */
const WIDEST = 1440;
const HIGHEST = 4000;

/** The size a screenshot is sent in: its own shape, never bigger than it is. */
export function proofSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, WIDEST / width, HIGHEST / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
