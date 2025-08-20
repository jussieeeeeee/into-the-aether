import smallLHouse1 from '../assets/prefabs/smalllhouse1.json';
import smallsquareHouse1 from '../assets/prefabs/smallsquarehouse1.json';
import smallsquarehouse2 from '../assets/prefabs/smallsquarehouse2.json';
import bigbuilding1 from '../assets/prefabs/bigbuilding1.json';
import temple1 from '../assets/prefabs/temple1.json';




export const prefabLibrary = [
  smallLHouse1,
  smallsquareHouse1,
  smallsquarehouse2,
  bigbuilding1,
  temple1
  // Add more prefabs as you create them
];

function rotatePoint(x: number, y: number, angle: number): { x: number; y: number } {
  const radians = (angle * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    x: Math.round(x * cos - y * sin),
    y: Math.round(x * sin + y * cos)
  };
}

function placePrefab(
  prefab: Prefab,
  offsetX: number,
  offsetY: number,
  rotation: number = 0
): { walls: Wall[]; doors: Wall[] } {
  const transformWall = (w: Wall) => {
    const p1 = rotatePoint(w.x1, w.y1, rotation);
    const p2 = rotatePoint(w.x2, w.y2, rotation);
    return {
      ...w,
      x1: p1.x + offsetX,
      y1: p1.y + offsetY,
      x2: p2.x + offsetX,
      y2: p2.y + offsetY,
      id: `${w.id}_${Date.now()}`
    };
  };

  const shiftedWalls = prefab.walls.map(transformWall);
  const shiftedDoors = prefab.doors.map(transformWall);

  return { walls: shiftedWalls, doors: shiftedDoors };
}

function isOverlapping(
  placed: { walls: Wall[] },
  existing: { walls: Wall[] }
): boolean {
  const getBounds = (walls: Wall[]) => {
    const xs = walls.flatMap(w => [w.x1, w.x2]);
    const ys = walls.flatMap(w => [w.y1, w.y2]);
    return {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys)
    };
  };

  const a = getBounds(placed.walls);
  for (const bWalls of existing.walls) {
    const b = getBounds([bWalls]);
    const overlap =
      a.minX < b.maxX &&
      a.maxX > b.minX &&
      a.minY < b.maxY &&
      a.maxY > b.minY;
    if (overlap) return true;
  }
  return false;
}

export function generateRandomMap(prefabs: Prefab[], count: number): { walls: Wall[], doors: Wall[] } {  
  const resultWalls: Wall[] = [];
  const resultDoors: Wall[] = [];

  let attempts = 0;
  while (resultWalls.length < count * 4 && attempts < count * 10) {
    const prefab = prefabs[Math.floor(Math.random() * prefabs.length)];
    const x = Math.floor(Math.random() * 1000);
    const y = Math.floor(Math.random() * 1000);
    const rotation = [0, 90, 180, 270][Math.floor(Math.random() * 4)];
    const placed = placePrefab(prefab, x, y, rotation);

    if (!isOverlapping(placed, { walls: resultWalls })) {
      resultWalls.push(...placed.walls);
      resultDoors.push(...placed.doors);
    }

    attempts++;
  }

  return { walls: resultWalls, doors: resultDoors };
}
// If you have Wall and Prefab types defined elsewhere, import them here:
// import type { Wall, Prefab } from '../types';
// Otherwise, define them here:
interface Wall {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface Prefab {
  walls: Wall[];
  doors: Wall[];
}
