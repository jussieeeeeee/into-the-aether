export interface PolygonPoint { x: number; y: number; }
export interface Wall { id: string; x1: number; y1: number; x2: number; y2: number; }

interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

// Cache computed bounding boxes for each polygon
const polygonBBoxCache = new WeakMap<PolygonPoint[], BoundingBox>();

function getBoundingBox(polygon: PolygonPoint[]): BoundingBox {
  let bbox = polygonBBoxCache.get(polygon);
  if (!bbox) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of polygon) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    bbox = { minX, minY, maxX, maxY };
    polygonBBoxCache.set(polygon, bbox);
  }
  return bbox;
}

/** Distance from point to segment helper */
function distancePointToSegment(
  px: number, py: number,
  x1: number, y1: number,
  x2: number, y2: number
): number {
  const A = px - x1, B = py - y1;
  const C = x2 - x1, D = y2 - y1;
  const dot = A * C + B * D;
  const lenSq = C * C + D * D;
  let param = lenSq !== 0 ? dot / lenSq : -1;
  let xx: number, yy: number;
  if (param < 0) {
    xx = x1; yy = y1;
  } else if (param > 1) {
    xx = x2; yy = y2;
  } else {
    xx = x1 + param * C;
    yy = y1 + param * D;
  }
  const dx = px - xx, dy = py - yy;
  return Math.hypot(dx, dy);
}

/** Point-in-polygon test with optional epsilon for near-edge hits */
export function isPointInPolygon(
  x: number,
  y: number,
  polygon: PolygonPoint[],
  epsilon: number = 0
): boolean {
  // Early exit if point is outside the polygon’s bounding box (with epsilon margin)
  const { minX, minY, maxX, maxY } = getBoundingBox(polygon);
  if (x < minX - epsilon || x > maxX + epsilon || y < minY - epsilon || y > maxY + epsilon) {
    return false;
  }
  // Fast path when no epsilon: pure ray-cast
  if (epsilon === 0) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const xi = polygon[i].x, yi = polygon[i].y;
      const xj = polygon[j].x, yj = polygon[j].y;
      const intersect =
        (yi > y) !== (yj > y) &&
        x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }
  // Full version with near-edge epsilon checks
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    if (distancePointToSegment(x, y, xi, yi, xj, yj) <= epsilon) {
      return true;
    }
    const intersect =
      (yi > y) !== (yj > y) &&
      x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Checks if a door segment’s midpoint or endpoints (slightly nudged inward) lie in the room polygon */
export function doorIsInsideRoom(
  d: Wall,
  room: PolygonPoint[],
  epsilon: number = 0.5
): boolean {
  const midX = (d.x1 + d.x2) / 2, midY = (d.y1 + d.y2) / 2;
  const dx = d.x2 - d.x1, dy = d.y2 - d.y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  // Quick bounding-box check: if the door’s bbox (expanded by epsilon) doesn't overlap the room bbox, skip heavy checks
  const roomBbox = getBoundingBox(room);
  const doorMinX = Math.min(d.x1, d.x2) - epsilon;
  const doorMinY = Math.min(d.y1, d.y2) - epsilon;
  const doorMaxX = Math.max(d.x1, d.x2) + epsilon;
  const doorMaxY = Math.max(d.y1, d.y2) + epsilon;
  if (
    doorMaxX < roomBbox.minX ||
    doorMinX > roomBbox.maxX ||
    doorMaxY < roomBbox.minY ||
    doorMinY > roomBbox.maxY
  ) {
    return false;
  }
  if (isPointInPolygon(midX, midY, room, epsilon)) return true;
  if (isPointInPolygon(d.x1, d.y1, room, epsilon)) return true;
  if (isPointInPolygon(d.x2, d.y2, room, epsilon)) return true;
  if (isPointInPolygon(midX + nx * epsilon, midY + ny * epsilon, room, epsilon)) return true;
  if (isPointInPolygon(midX - nx * epsilon, midY - ny * epsilon, room, epsilon)) return true;
  return false;
}

/** Returns true if the point (x,y) lies in any room polygon that has at least one open door */
export function roomHasOpenDoor(
  x: number,
  y: number,
  polygons: PolygonPoint[][],
  doors: Wall[],
  openDoors: Set<string>
): boolean {
  // 1) figure out which room polygon holds the point
  const room = polygons.find(poly => isPointInPolygon(x, y, poly));
  if (!room) return false;

  // 2) check if any open door actually lies inside that room
  for (let i = 0; i < doors.length; ++i) {
    const door = doors[i];
    if (openDoors.has(door.id) && doorIsInsideRoom(door, room)) {
      return true;
    }
  }
  return false;
}