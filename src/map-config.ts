/** Shared dimensions for rendering, construction and the initial camera. Metres. */
export const MAP = {
  width: 4000,
  depth: 3000,
  centerZ: 3,
  buildMargin: 10,
  riverX: 28,
  riverWidth: 15,
  riverBankWidth: 19,
  // Open at neighbourhood scale; the whole region remains accessible by zooming out.
  initialSpan: 300,
  tileSize: 240,
};

export function insideMap(x: number, z: number, margin = MAP.buildMargin) {
  return Math.abs(x) <= MAP.width / 2 - margin
    && Math.abs(z - MAP.centerZ) <= MAP.depth / 2 - margin;
}
