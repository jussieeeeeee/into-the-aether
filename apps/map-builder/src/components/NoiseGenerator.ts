// @ts-ignore: noisejs has no bundled type declarations
import { Noise } from 'noisejs';

// Cache for computed heights to improve performance
let heightCache: Record<string, number> = {};

let noise = new Noise(Math.random());  // random seed for dynamic terrain

/**
 * Re-seed the global noise generator for dynamic terrain.
 * @param seed A numeric seed (e.g., Math.random()).
 */
export function setNoiseSeed(seed: number) {
  noise = new Noise(seed);
  // Clear cached heights when reseeding
  heightCache = {};
}


const GRID_SIZE = 30;  // must match your Canvas.tsx gridSize

/**
 * Generates a 2D heightmap using Perlin noise (fBM).
 * @param width  Number of cells horizontally
 * @param height Number of cells vertically
 * @param scale  Controls noise zoom (higher = smoother, lower = more detail)
 * @param octaves Number of fBM layers (more = more detail)
 * @param persistence How each octave’s amplitude decays (0–1)
 */


export function fbm(nx: number, ny: number, octaves = 50, persistence = 0.5): number {
  let total = 0, amplitude = 1, frequency = 1, max = 0;
  for (let o = 0; o < octaves; o++) {
    total   += noise.perlin2(nx * frequency, ny * frequency) * amplitude;
    max     += amplitude;
    amplitude *= persistence;
    frequency *= 2;
  }
  return total / max;  // in approx [-1,1]
}

/**
 * Get height at a grid cell using multi-scale Perlin noise and simple river carving.
 * @param i Cell column index
 * @param j Cell row index
 * @returns  Integer height between roughly -5 and +5
 */
export function getHeightAtCell(i: number, j: number): number {
  const key = `${i},${j}`;
  if (heightCache[key] !== undefined) {
    return heightCache[key];
  }
  // Large-scale mountains
  const large = fbm(i / 150, j / 150, 4, 0.6);
  // Small-scale hills/details
  const small = fbm(i / 40, j / 40, 6, 0.5) * 0.3;
  let v = large + small;
  // Simple river carving from very low-frequency noise
  const river = fbm(i / 300, j / 300, 2, 0.5);
  if (river > 0.7) {
    // Carve a deeper valley for rivers
    v = Math.min(v, (river - 0.7) * -5);
  }
  // Map combined noise to integer height
  const height = Math.round(v * 5);
  heightCache[key] = height;
  return height;
}


export function generateTerrainNoise(
  width: number,
  height: number,
  scale = 100,
  octaves = 4,
  persistence = 0.5
): Record<string, number> {
  const noise = new Noise(Math.random());
  const terrain: Record<string, number> = {};

  // Fractional Brownian Motion
  const fbm = (nx: number, ny: number) => {
    let total = 0, amplitude = 1, frequency = 1, max = 0;
    for (let o = 0; o < octaves; o++) {
      total += noise.perlin2(nx * frequency, ny * frequency) * amplitude;
      max     += amplitude;
      amplitude *= persistence;
      frequency *= 2;
    }
    return total / max;      // now in approx [-1,1]
  };

  for (let i = 0; i < width; i++) {
    for (let j = 0; j < height; j++) {
      const x = i * GRID_SIZE;
      const y = j * GRID_SIZE;
      const v = fbm(i / scale, j / scale);
      // map to e.g. –5…+5 integer heights
      terrain[`${x},${y}`] = Math.round(v * 5);
    }
  }
  return terrain;
}