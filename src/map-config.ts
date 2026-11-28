/** Shared dimensions for rendering, construction and the initial camera. Metres. */
export const MAP = {
  width: 600,
  depth: 500,
  centerZ: 3,
  buildMargin: 10,
  riverX: 28,
  riverWidth: 15,
  riverBankWidth: 19,
};

export function insideMap(x: number, z: number, margin = MAP.buildMargin) {
  return Math.abs(x) <= MAP.width / 2 - margin
    && Math.abs(z - MAP.centerZ) <= MAP.depth / 2 - margin;
}
