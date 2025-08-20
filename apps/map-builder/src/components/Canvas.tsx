import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { io } from 'socket.io-client';
import Toolbar from './Toolbar';
import stoneFloor from '../assets/cobblestone/cobblestone.png';
import dirtFloor from '../assets/dirt/Dirt_Pebbles_02_Brown_1.png';
import sandFloor from '../assets/sand/Sand_01_Yellow_1.png';
import waterFloor from '../assets/water/Water_01_Blue_2.png';
import grassFloor from '../assets/grass/Grass_01_Green_2.png';
import snowFloor from '../assets/snow/Snow_01_White_1.png';
import { roomHasOpenDoor } from '../utils/geometry';
import woodTexture from '../assets/wood/Wood_Planks_01_Brown_2.png';
import wallTexture from '../assets/bricks/Bricks/Bricks_02_Grey_4.png';
import doorTexture from '../assets/stickers/door1.png';

import treeSheet from '../assets/Trees/Tree.png';
import campfireSheet from '../assets/items/campfireon.png'
import rooftopTexture from '../assets//Roofing/Roof_Tiles_01_Grey_1.png';
import { generateRandomMap } from './mapgenerator';
import smallLHouse1 from '../assets/prefabs/smalllhouse1.json';
import smallsquareHouse1 from '../assets/prefabs/smallsquarehouse1.json';
import smallsquarehouse2 from '../assets/prefabs/smallsquarehouse2.json';
import bigbuilding1 from '../assets/prefabs/bigbuilding1.json';
import buttonImage from '../assets/ui/banner.png'
import { getHeightAtCell, setNoiseSeed } from './NoiseGenerator';
import Peer from 'simple-peer';
import releaseNotesImage from '../assets/ui/release_notes.png';
import { CATEGORIES } from './ItemCatalogue';

import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabaseClient';
// Stripe price ID (hardcoded)
const PRICE_ID = 'price_1RJF0FCa2yuSpNJsQLbwmTIi';
// Auto-load addon and sticker images
// @ts-ignore
const addonContext = require.context('../assets/addons', false, /\.(png|jpe?g|webp)$/);
// @ts-ignore
const stickerContext = require.context('../assets/stickers', false, /\.(png|jpe?g|svg)$/);
const dynamicIcons: Record<string,string> = [
  ...addonContext.keys().map((key: string) => ({ key, fn: addonContext })),
  ...stickerContext.keys().map((key: string) => ({ key, fn: stickerContext }))
].reduce((acc: Record<string,string>, { key, fn }) => {
  const name = key.replace('./','').replace(/\.(png|jpe?g|svg|webp)$/, '');
  const url = fn(key);
  acc[name] = url.default || url;
  return acc;
}, {} as Record<string,string>);
// Preload into HTMLImageElements
const iconElements: Record<string,HTMLImageElement> = {};
Object.entries(dynamicIcons).forEach(([type, url]) => {
  const img = new Image();
  img.src = url;
  iconElements[type] = img;
});

const sealedOverrideTypes: string[] = [
  ...CATEGORIES.Furniture,
  ...CATEGORIES.Decorations,
  ...CATEGORIES.Trees,
  ...CATEGORIES.Stickers,
];
// Style for the Time‑of‑Day slider
const timeSliderStyle: React.CSSProperties = {
  width: '100%',
  height: '8px',
  borderRadius: '4px',
  accentColor: 'transparent',
  background: 'rgba(255, 255, 255, 0.2)',
  appearance: 'none',
  outline: 'none',
  cursor: 'pointer'
};

const texturedButtonStyle: React.CSSProperties = {
  backgroundImage: `url(${buttonImage})`,
  backgroundSize: 'cover',
  backgroundRepeat: 'no-repeat',
  backgroundColor: 'transparent',
  alignContent: 'center',
  alignItems: 'center',
  alignSelf: 'center',
  color: '#fff',
  border: 'none',
  padding: '8px 20px',
  cursor: 'pointer'
};


// Device detection for mobile threshold
function isMobile(): boolean {
  return /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

// LOD thresholds for desktop and mobile
const DESKTOP_RENDER_LOD_THRESHOLD = 0.2;
const MOBILE_RENDER_LOD_THRESHOLD = 0.4;

// Use a lower threshold on mobile devices
const RENDER_LOD_THRESHOLD = isMobile()
  ? MOBILE_RENDER_LOD_THRESHOLD
  : DESKTOP_RENDER_LOD_THRESHOLD;

// Map floor types to solid colors for LOD fallback
const FLOOR_SOLID_COLORS: Record<'stone'|'dirt'|'sand'|'grass'|'water' | 'snow', string> = {
  stone: '#888888',
  dirt:  '#9b7653',
  sand:  '#f4a460', 
  grass: '#66aa66',
  water: '#3399ff',
  snow: '#ffffff'
};

// ---- Room caching for polygons ----
// (Removed: lastWallsJson, cachedRooms, getRooms)

// ---- Visibility memoization ----
const visibilityCache: Record<string, { x: number; y: number }[]> = {};


function getCachedVisibility(
  x: number,
  y: number,
  walls: Wall[],
  doors: Wall[],
  openDoors: Set<string>,
  radiusOverride?: number
): { x: number; y: number }[] {
  const key = JSON.stringify([
    x, y, radiusOverride,
    walls, doors,
    Array.from(openDoors)
  ]);
  if (visibilityCache[key]) return visibilityCache[key];
  const poly = getVisibilityPolygon(x, y, walls, doors, openDoors, radiusOverride);
  visibilityCache[key] = poly;
  return poly;
}

function computeRooms(walls: Wall[], doors: Wall[]): { x: number; y: number }[][] {
  // This duplicates the room tracing logic from draw()
  const polygons: { x: number, y: number }[][] = [];
  const endpoints = new Set<string>();
  [...walls, ...doors].forEach(w => {
    endpoints.add(`${w.x1},${w.y1}`);
    endpoints.add(`${w.x2},${w.y2}`);
  });
  function traceRoom(start: string, path: string[], coords: { x: number, y: number }[], visitedPaths: Set<string>): void {
    if (path.includes(start)) {
      const loopStart = path.indexOf(start);
      const loop = coords.slice(loopStart);
      if (loop.length >= 3) polygons.push(loop);
      return;
    }
    const extendedPathKey = [...path, start].join('->');
    if (visitedPaths.has(extendedPathKey)) return;
    visitedPaths.add(extendedPathKey);
    path.push(start);
    const [x, y] = start.split(',').map(Number);
    coords.push({ x, y });
    const nextWalls = [...walls, ...doors].filter(w => {
      return `${w.x1},${w.y1}` === start || `${w.x2},${w.y2}` === start;
    });
    for (const wall of nextWalls) {
      const next = `${wall.x1},${wall.y1}` === start ? `${wall.x2},${wall.y2}` : `${wall.x1},${wall.y1}`;
      traceRoom(next, path.slice(), coords.slice(), visitedPaths);
    }
  }
  const visitedPaths = new Set<string>();
  for (const point of Array.from(endpoints)) {
      traceRoom(point, [], [], visitedPaths);
  }
  return polygons;
}


    // Helper function to find intersection between two lines
    function getIntersection(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, x4: number, y4: number) {
      const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
      if (Math.abs(denom) < 0.00001) return null;
 
      const px = ((x1 * y2 - y1 * x2) * (x3 - x4) - (x1 - x2) * (x3 * y4 - y3 * x4)) / denom;
      const py = ((x1 * y2 - y1 * x2) * (y3 - y4) - (y1 - y2) * (x3 * y4 - y3 * x4)) / denom;
 
      const within1 = Math.min(x1, x2) - 0.001 <= px && px <= Math.max(x1, x2) + 0.001 &&
                      Math.min(y1, y2) - 0.001 <= py && py <= Math.max(y1, y2) + 0.001;
      const within2 = Math.min(x3, x4) - 0.001 <= px && px <= Math.max(x3, x4) + 0.001 &&
                      Math.min(y3, y4) - 0.001 <= py && py <= Math.max(y3, y4) + 0.001;
 
      if (within1 && within2) {
        return { x: px, y: py };
      }
 
      return null;
    }

    function isInSealedRoom(
        x: number, y: number,
        polygons: { x: number, y: number }[][],
        tokens: Token[],
        doors: Wall[],
        openDoors: Set<string>
      ): boolean {
        // Reuse the same logic as in polygons.forEach(...) for deciding if a room is sealed.
        // 1. If item is inside a polygon
        // 2. AND that polygon has all doors closed AND no token inside
        // => The item is in a sealed room.
      
        // A small helper to determine if a point is inside a polygon:
        const pointInPoly = (px: number, py: number, poly: { x: number; y: number }[]) => {
          let inside = false;
          for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const xi = poly[i].x, yi = poly[i].y;
            const xj = poly[j].x, yj = poly[j].y;
            const intersect = ((yi > py) !== (yj > py)) &&
              (px < (xj - xi) * (py - yi) / (yj - yi) + xi);
            if (intersect) inside = !inside;
          }
         return inside;
        };
      
        for (const room of polygons) {
          if (!room.length) continue;
          // Check if the item is in this room polygon
          if (pointInPoly(x, y, room)) {
            // 1. Check if any token is inside this room
            const tokenInside = tokens.some(token => {
              let inside = false;
              for (let i = 0, j = room.length - 1; i < room.length; j = i++) {
                const xi = room[i].x, yi = room[i].y;
                const xj = room[j].x, yj = room[j].y;
                const intersect = ((yi > token.y) !== (yj > token.y)) &&
                  (token.x < (xj - xi) * (token.y - yi) / (yj - yi) + xi);
                if (intersect) inside = !inside;
              }
              return inside;
            });
      
            // 2. Find all doors in this room
            const doorsInRoom = doors.filter(d => {
              const mx = (d.x1 + d.x2) / 2;
              const my = (d.y1 + d.y2) / 2;
              // We'll reuse your doorIsInsideRoom logic or a quick pointInPoly check:
              // If d.x1/d.y1/d.x2/d.y2 or midpoint is inside the polygon => door belongs to this room.
              // For simplicity, let's do midpoint check:
              let doorInside = false;
              let corners = [{x: d.x1, y: d.y1}, {x: d.x2, y: d.y2}];
              // If midpoint or either endpoint is inside, consider it in the room
              if (pointInPoly(mx, my, room)) doorInside = true;
              else {
                for (const c of corners) {
                  if (pointInPoly(c.x, c.y, room)) {
                    doorInside = true;
                    break;
                  }
                }
              }
              return doorInside;
            });
            const anyDoorOpen = doorsInRoom.some(d => openDoors.has(d.id));
      
            // If this polygon is fully sealed (no token, no open door), item is hidden
            if (!tokenInside && !anyDoorOpen) {
              return true; 
            }
          }
        }
        return false;
      }



      function getVisibilityPolygon(x: number, y: number, walls: Wall[], doors: Wall[], openDoors: Set<string>, radiusOverride?: number): { x: number, y: number }[] {
        // Use a radius based on time-of-day if provided; otherwise default to 400 (night)
        const radius = radiusOverride !== undefined ? radiusOverride : 400;
        
        const rays: { x: number, y: number }[] = [];
        const allWalls = [...walls, ...doors.filter(d => !openDoors.has(d.id))];
        const endpoints: { x: number, y: number }[] = [];
        allWalls.forEach(w => {
          endpoints.push({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 });
        });
      
        const jitter = 0.0002;
        const seenAngles = new Set<number>();
      
        const addRay = (angle: number) => {
          const key = Math.round(angle / jitter);
          if (seenAngles.has(key)) return;
          seenAngles.add(key);
      
          let rayX = x + radius * Math.cos(angle);
          let rayY = y + radius * Math.sin(angle);
      
          for (const wall of allWalls) {
            const intersect = getIntersection(
              x, y, rayX, rayY,
              wall.x1, wall.y1, wall.x2, wall.y2
            );
            if (intersect) {
              rayX = intersect.x;
              rayY = intersect.y;
            }
          }
      
          rays.push({ x: rayX, y: rayY });
        };
      
        endpoints.forEach(pt => {
          const angle = Math.atan2(pt.y - y, pt.x - x);
          addRay(angle - jitter);
          addRay(angle);
          addRay(angle + jitter);
        });
      
        // For smoothness, add additional rays
        const resolution = 10;
        for (let angle = 0; angle < 2 * Math.PI; angle += (2 * Math.PI) / resolution) {
          addRay(angle);
        }
      
        rays.sort((a, b) => {
          const angleA = Math.atan2(a.y - y, a.x - x);
          const angleB = Math.atan2(b.y - y, b.x - x);
          return angleA - angleB;
        });
      
        return rays;
      }




function distancePointToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const A = px - x1;
  const B = py - y1;
  const C = x2 - x1;
  const D = y2 - y1;
  const dot = A * C + B * D;
  const len_sq = C * C + D * D;
  let param = -1;
  if (len_sq !== 0) param = dot / len_sq;
  let xx: number, yy: number;
  if (param < 0) {
    xx = x1;
    yy = y1;
  } else if (param > 1) {
    xx = x2;
    yy = y2;
  } else {
    xx = x1 + param * C;
    yy = y1 + param * D;
  }
  const dx = px - xx;
  const dy = py - yy;
  return Math.sqrt(dx * dx + dy * dy);
}

function boundingOverlap(
  ax1: number, ay1: number, ax2: number, ay2: number,
  bx1: number, by1: number, bx2: number, by2: number
): boolean {
  const aMinX = Math.min(ax1, ax2);
  const aMaxX = Math.max(ax1, ax2);
  const aMinY = Math.min(ay1, ay2);
  const aMaxY = Math.max(ay1, ay2);

  const bMinX = Math.min(bx1, bx2);
  const bMaxX = Math.max(bx1, bx2);
  const bMinY = Math.min(by1, by2);
  const bMaxY = Math.max(by1, by2);

  return (
    aMaxX >= bMinX &&
    aMinX <= bMaxX &&
    aMaxY >= bMinY &&
    aMinY <= bMaxY
  );
}

/**
 * Returns true if any of the door's key points (midpoint and endpoints),
 * slightly offset inward (toward the room), are inside the room polygon.
 */
function doorIsInsideRoom(d: Wall, room: { x: number, y: number }[], epsilon: number = 0.5): boolean {
  // Compute room bounding box for quick rejection
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of room) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  minX -= epsilon; minY -= epsilon; maxX += epsilon; maxY += epsilon;

  // Door segment midpoint and normal
  const midX = (d.x1 + d.x2) * 0.5;
  const midY = (d.y1 + d.y2) * 0.5;
  const dx = d.x2 - d.x1;
  const dy = d.y2 - d.y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  // Helper to test a single point against the polygon
  const test = (x: number, y: number): boolean => {
    if (x < minX || x > maxX || y < minY || y > maxY) return false;
    return isPointInPolygon(x, y, room, epsilon);
  };

  // Test critical points: midpoint, endpoints, and offset normals
  if (test(midX, midY)) return true;
  if (test(d.x1, d.y1)) return true;
  if (test(d.x2, d.y2)) return true;
  if (test(midX + nx * epsilon, midY + ny * epsilon)) return true;
  if (test(midX - nx * epsilon, midY - ny * epsilon)) return true;
  if (test(d.x1 + nx * epsilon, d.y1 + ny * epsilon)) return true;
  if (test(d.x2 + nx * epsilon, d.y2 + ny * epsilon)) return true;
  if (test(d.x1 - nx * epsilon, d.y1 - ny * epsilon)) return true;
  if (test(d.x2 - nx * epsilon, d.y2 - ny * epsilon)) return true;

  return false;
}
/**
 * Unified point-in-polygon test with optional edge epsilon.
 */
function isPointInPolygon(
  x: number,
  y: number,
  polygon: { x: number; y: number }[],
  epsilon: number = 0
): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    if (epsilon > 0) {
      const dist = distancePointToSegment(x, y, xi, yi, xj, yj);
      if (dist <= epsilon) return true;
    }
    const intersect =
      (yi > y) !== (yj > y) &&
      x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function renderStickers(
  ctx: CanvasRenderingContext2D,
  scale: number,
  offset: { x: number; y: number },
  stickers: Sticker[]
) {
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, offset.x, offset.y);
  stickers.forEach((sticker: Sticker) => {
    const img = iconElements[sticker.type];
    if (img.complete) {
      const s = sticker.scale ?? 1;
      const w = img.width * s;
      const h = img.height * s;
      ctx.drawImage(img, sticker.x - w/2, sticker.y - h/2, w, h);
    }
  });
  ctx.restore();
}

// Remove this from the top level of the file

interface Token {
  x: number;
  y: number;
  id: string;
}
interface Light {
  id: string;
  x: number;
  y: number;
}

interface Wall {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface Enemy {
  x: number;
  y: number;
  id: string;
}

interface Item {
  id: string;
  x: number;
  y: number;
  type: string; // e.g. 'chest', 'bed', 'table', 'chair'
  scale?: number;
  rotation?: number;
  frame?: number; // 🔧 Add this line
}

interface Sticker {
  id: string;
  type: string;
  x: number;
  y: number;
  scale?: number;
  rotation?: number;
}



const Canvas: React.FC = () => {

  const { session, subscription, signOut } = useAuth();

  const [showReleasePopup, setShowReleasePopup] = useState<boolean>(false);

useEffect(() => {
  const last = localStorage.getItem('lastReleasePopup');
  const now = Date.now();
  // show if never shown, or if >12h have passed
  if (!last || now - parseInt(last, 10) > 12 * 60 * 60 * 1000) {
    setShowReleasePopup(true);
  }
}, []);

  const handleSubscribe = async () => {
    if (!session?.access_token) {
      console.error('No access token.');
      return;
    }
    try {
      const res = await fetch(
        'https://mmakfckeshghxwmkgeid.supabase.co/functions/v1/create-checkout-session',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ priceId: PRICE_ID }),
        }
      );
      if (!res.ok) {
        const text = await res.text();
        console.error('Server error:', text);
        return;
      }
      const { url, error } = await res.json();
      if (error) {
        console.error('Subscription error:', error);
        return;
      }
      window.location.href = url;
    } catch (err) {
      console.error('Subscription request failed:', err);
    }
  };


  // Place items on click when Item tool is active
  // simple WebSocket-based signaling

  // Helper: axis-aligned bounding-box hit test for items
  const isPointInItem = (item: Item, px: number, py: number): boolean => {
    // Determine the correct texture for this item
    const texture = item.type === 'table'
      ? textures['tableSprite']
      : item.type === 'bar'
        ? textures['barSprite']
        : textures[item.type];
    if (!texture || !texture.complete) return false;
    // Compute scaled dimensions
    const w = texture.width * (item.scale ?? 1);
    const h = texture.height * (item.scale ?? 1);
    // Treat item.x, item.y as the center of the image
    const left = item.x - w / 2;
    const top = item.y - h / 2;
    // Axis-aligned bounding box test
    return px >= left && px <= left + w && py >= top && py <= top + h;
  };


  



  // Inject global CSS for .time-slider thumb hiding
  useEffect(() => {
    const styleEl = document.createElement('style');
    styleEl.innerHTML = `
      .time-slider {
        -webkit-appearance: none;
        width: 100%;
        height: 8px;
        background: rgba(255, 255, 255, 0.2);
        touch-action: pan-x;
        border-radius: 4px;
        cursor: pointer;
      }
      .time-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 16px;
        height: 16px;
        background: #f1c40f;
        border: none;
        border-radius: 50%;
        cursor: pointer;
      }
      .time-slider::-moz-range-thumb {
        width: 16px;
        height: 16px;
        background: #f1c40f;
        border: none;
        border-radius: 50%;
        cursor: pointer;
      }
    `;
    document.head.appendChild(styleEl);
    return () => {
      document.head.removeChild(styleEl);
    };
  }, []);
  // ---- Grid size must be declared before any use ----
  const gridSize = 30;
  // Spatial partition constants (use gridSize above)
  const CHUNK_SIZE = gridSize * 10;
  const [textures, setTextures] = useState<Record<string, HTMLImageElement | null>>({
    stone: null,
    grass: null,
    snow: null,
    water: null,
    dirt: null,
    sand: null,
    chest: null,
    bed: null,
    tableSprite: null,
    chair: null,
    tree: null,
    mushroom: null,
    rock: null,
    bush: null,
    bone1: null,
    bone2: null,
    cactus: null,
    barSprite: null,
    rug: null,
    barrel: null,
    campfireon: null,
    shopback: null,
    statue: null,
    stickers: null,
  });
  const doorPatternRef = useRef<CanvasPattern | null>(null);
  const wallPatternRef = useRef<CanvasPattern | null>(null);
  // Keep a reference to the raw wall image for alignment math
  const doorTextureImageRef = useRef<HTMLImageElement | null>(null);
  const wallTextureImageRef = useRef<HTMLImageElement | null>(null);
  // Cache a Path2D for fast wall redraw
  const wallsPathRef = useRef<Path2D>(new Path2D());
  // Rooftop pattern cache
  const rooftopPatternRef = useRef<CanvasPattern | null>(null);
  const woodPatternRef = useRef<CanvasPattern | null>(null);
  // Rooftop pattern creation (only once, after rooftop texture loads)
  useEffect(() => {
    const img = textures.rooftop;
    const ctx = canvasRef.current?.getContext('2d');
    if (img && img.complete && ctx) {
      // Downscale rooftop texture before creating pattern
      const scale = 0.5; // reduce texture resolution by 50%
      const offCanvas = document.createElement('canvas');
      offCanvas.width = img.width * scale;
      offCanvas.height = img.height * scale;
      const offCtx = offCanvas.getContext('2d');
      if (offCtx) {
        offCtx.drawImage(img, 0, 0, offCanvas.width, offCanvas.height);
        rooftopPatternRef.current = ctx.createPattern(offCanvas, 'repeat');
      }
    }
  }, [textures.rooftop]);

useEffect(() => {
  const img = textures.wood;
  const ctx = canvasRef.current?.getContext('2d');
  if (img && img.complete && ctx) {
    // Downscale wood texture before creating pattern
    const scale = 0.5; // reduce texture resolution by 50%
    const offCanvas = document.createElement('canvas');
    offCanvas.width = img.width * scale;
    offCanvas.height = img.height * scale;
    const offCtx = offCanvas.getContext('2d');
    if (offCtx) {
      offCtx.drawImage(img, 0, 0, offCanvas.width, offCanvas.height);
      woodPatternRef.current = ctx.createPattern(offCanvas, 'repeat');
    }
  }
}, [textures.wood]);



useEffect(() => {
    const img = new Image();
    img.src = wallTexture;
    img.onload = () => {
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        // Downscale wall texture before creating the pattern
        const scale = 0.5; // reduce texture resolution by 50%
        const offCanvas = document.createElement('canvas');
        offCanvas.width = img.width * scale;
        offCanvas.height = img.height * scale;
        const offCtx = offCanvas.getContext('2d');
        if (offCtx) {
          offCtx.drawImage(img, 0, 0, offCanvas.width, offCanvas.height);
          wallPatternRef.current = ctx.createPattern(offCanvas, 'repeat');
        }
        wallTextureImageRef.current = img;
      }
    };
  }, []);

  useEffect(() => {
    const img = new Image();
    img.src = doorTexture;
    img.onload = () => {
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        // Downscale door texture before creating the pattern
        const scale = 1;
        const offCanvas = document.createElement('canvas');
        offCanvas.width = img.width * scale;
        offCanvas.height = img.height * scale;
        const offCtx = offCanvas.getContext('2d');
        if (offCtx) {
          offCtx.drawImage(img, 0, 0, offCanvas.width, offCanvas.height);
          doorPatternRef.current = ctx.createPattern(offCanvas, 'no-repeat');
        }
        doorTextureImageRef.current = img;
      }
    };
  }, []);

  // --- Floor patterns for stone/dirt/sand/grass/water ---
  const floorPatternsRef = useRef<Record<string, CanvasPattern | null>>({
    stone: null, dirt: null, sand: null, grass: null, water: null, snow: null,
  });

  

useEffect(() => {
  const ctx = canvasRef.current?.getContext('2d');
  if (!ctx) return;
  const baseTileSize = gridSize;
  const scale = 0.5; // reduce texture resolution by 50%
  ['stone', 'dirt', 'sand', 'grass', 'water', 'snow'].forEach(key => {
    const img = textures[key];
    if (img && img.complete && !floorPatternsRef.current[key]) {
      // Create a smaller offscreen canvas
      const offCanvas = document.createElement('canvas');
      offCanvas.width = baseTileSize * scale;
      offCanvas.height = baseTileSize * scale;
      const offCtx = offCanvas.getContext('2d');
      if (offCtx) {
        offCtx.drawImage(img, 0, 0, offCanvas.width, offCanvas.height);
        const pattern = ctx.createPattern(offCanvas, 'repeat');
        if (pattern && 'setTransform' in pattern) {
          // Scale pattern back to full tile size
          const matrix = new DOMMatrix().scale(1 / scale, 1 / scale);
          pattern.setTransform(matrix);
        }
        floorPatternsRef.current[key] = pattern;
      }
    }
  });
}, [textures.stone, textures.dirt, textures.sand, textures.grass, textures.water, textures.snow, gridSize]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const [timeHour, setTimeHour] = useState<number>(12);    // 0…24 hours
  const timeOfDay: 'day' | 'night' = (timeHour >= 6 && timeHour < 18) ? 'day' : 'night';
    const [tokens, setTokens] = useState<Token[]>([]);
const [enemies, setEnemies] = useState<Enemy[]>([]);
const [menuOpen, setMenuOpen] = useState(false);
const [items, setItems] = useState<Item[]>([]);
  // Stickers state
  const [stickers, setStickers] = useState<Sticker[]>([]);
  // Helper for hit-testing stickers
  const isPointInSticker = (sticker: Sticker, px: number, py: number): boolean => {
    const img = iconElements[sticker.type];
    if (!img.complete) return false;
    const w = img.width * (sticker.scale ?? 1);
    const h = img.height * (sticker.scale ?? 1);
    const left = sticker.x - w / 2;
    const top = sticker.y - h / 2;
    return px >= left && px <= left + w && py >= top && py <= top + h;
  };


const movingToken = useRef<Token | null>(null);
const isDraggingSticker = useRef(false);
// state to control whether all UI elements are shown
const [uiVisible, setUIVisible] = useState(true);
const itemDragStartPos = useRef<{ x: number; y: number } | null>(null);
const [pickedUpTokenId, setPickedUpTokenId] = useState<string | null>(null);
// Peer-to-peer room support
const [peer,    setPeer]     = useState<InstanceType<typeof Peer> | null>(null);
const [connPeer, setConnPeer] = useState<InstanceType<typeof Peer> | null>(null);
const [lights, setLights] = useState<Light[]>([]);
  const [walls, setWalls] = useState<Wall[]>([]);
const [doors, setDoors] = useState<Wall[]>([]);
// near your other useState calls:
const [noiseSeedState, setNoiseSeedState] = useState<number>(0);
const [openDoors, setOpenDoors] = useState<Set<string>>(new Set());
// Rebuild the walls path only when walls change
useEffect(() => {
  const path = new Path2D();
  walls.forEach(w => {
    path.moveTo(w.x1, w.y1);
    path.lineTo(w.x2, w.y2);
  });
  wallsPathRef.current = path;
}, [walls]);
  // Clear visibility cache whenever walls, doors, or openDoors change
  useEffect(() => {
    Object.keys(visibilityCache).forEach(key => { delete visibilityCache[key]; });
  }, [walls, doors, openDoors]);
  // Memoize room polygons so we only compute once per walls/doors change
  const polygons = useMemo(() => computeRooms(walls, doors), [walls, doors]);

  // Memoize visibility polygons to avoid recalculation on every frame
  const tokenVisibilityPolygons = useMemo(() => {
    const map: Record<string, { x: number; y: number }[]> = {};
    tokens.forEach(token => {
      map[token.id] = getCachedVisibility(token.x, token.y, walls, doors, openDoors);
    });
    return map;
  }, [tokens, walls, doors, openDoors]);


const createRoom = () => {
  const roomId = Math.floor(1e9 + Math.random() * 9e9).toString();
  prompt('Share this room ID:', roomId);
  console.log(`createRoom: roomId=${roomId}`);

  // connect only after generating roomId
  const socket = io('http://localhost:5004', { query: { roomId, role: 'host' } });
  socket.on('connect', () => console.log(`Socket connected as host: id=${socket.id}`));

  let latestOffer: any = null;
  const peer = new Peer({ initiator: true, trickle: false });
  setPeer(peer);

  // tell server “I have an offer for roomId”
  peer.on('signal', (offer: any) => {
    latestOffer = offer;
    console.log('Sending offer:', offer);
    socket.emit('offer', { roomId, offer });
  });
  // when an answer comes back from server
  socket.on('answer', ({ answer }) => peer.signal(answer));

  // notify host when a peer joins and re-send offer if needed
  socket.on('peer-joined', () => {
    console.log('Peer joined, re-sending stored offer');
    if (latestOffer) {
      socket.emit('offer', { roomId, offer: latestOffer });
    }
  });

  const seed = Math.random();
  setNoiseSeed(seed);
  setNoiseSeedState(seed);

  // once peers connect, announce host status and forward state updates
  peer.on('connect', () => {
    console.log('👑 You are hosting the room');
    peer.send(JSON.stringify({
      walls, tokens, items, doors, openDoors: Array.from(openDoors),
      lights, terrain, floorTextures,
      noiseSeed: seed         // use the generated seed directly
    }));
  });
  peer.on('data', (raw: any) => {
    const state = JSON.parse(raw.toString());
    if (state.walls)     setWalls(state.walls);
    if (state.tokens)    setTokens(state.tokens);
    if (state.items)     setItems(state.items);
    if (state.doors)     setDoors(state.doors);
    if (state.openDoors) setOpenDoors(new Set(state.openDoors));
    if (state.lights)    setLights(state.lights);
    if (state.terrain) setTerrain(state.terrain);
    if (state.floorTextures) setFloorTextures(state.floorTextures);
  });
};

const joinRoom = () => {
  const roomId = prompt('Enter the 10-digit room ID:');
  console.log(`joinRoom: roomId=${roomId}`);
  
  if (!roomId) return;

  // connect only after entering roomId
  const socket = io('http://localhost:5004', { query: { roomId, role: 'peer' } });
  socket.on('connect', () => console.log(`Socket connected as peer: id=${socket.id}`));

  // Listen for room-closed event
  socket.on('room-closed', () => {
    alert('The host has closed the room. Press OK to reload.');
    window.location.reload();
  });

  const peer = new Peer({ initiator: false, trickle: false });
  setConnPeer(peer);

  // ask server to notify us of the host’s offer
  socket.on('offer', ({ offer }) => {
    console.log('Received offer from host:', offer);
    peer.signal(offer);
  });
  // when we have our answer, send it back
  peer.on('signal', (answer: any) => {
    console.log('Sending answer:', answer);
    socket.emit('answer', { roomId, answer });
  });

  // once connected, send current state and handle incoming updates
  peer.on('connect', () => {
    console.log('🤝 Connected to host');
    peer.send(JSON.stringify({
      walls, tokens, items, doors, openDoors: Array.from(openDoors),
      lights, terrain, floorTextures,
      noiseSeed: noiseSeedState
    }));
  });
  peer.on('data', (raw: any) => {
    const state = JSON.parse(raw.toString());
    if (state.walls)     setWalls(state.walls);
    if (state.tokens)    setTokens(state.tokens);
    if (state.items)     setItems(state.items);
    if (state.doors)     setDoors(state.doors);
    if (state.openDoors) setOpenDoors(new Set(state.openDoors));
    if (state.lights)    setLights(state.lights);
    if (state.terrain) setTerrain(state.terrain);
    if (state.floorTextures) setFloorTextures(state.floorTextures);
    if (state.noiseSeed !== undefined) {
      setNoiseSeed(state.noiseSeed);       // sets the same Perlin seed
      setNoiseSeedState(state.noiseSeed);  // in case you broadcast back
    }
  });
};

const [floorTextures, setFloorTextures] = useState<Record<string,string>>({});

const [terrain, setTerrain] = useState<Record<string, number>>({});



// Broadcast any local changes to whichever peer we have
useEffect(() => {
  const broadcast = (p: InstanceType<typeof Peer> | null) => {
    if (p && p.connected) {
      p.send(JSON.stringify({
        walls,
        tokens,
        items,
        doors,
        openDoors: Array.from(openDoors),
        lights,
        terrain,
        floorTextures,
        noiseSeed: noiseSeedState
      }));
    }
  };
  broadcast(peer);
  broadcast(connPeer);
}, [walls, tokens, items, doors, openDoors, lights, terrain, floorTextures, noiseSeedState]);

  const lightVisibilityPolygons = useMemo(() => {
    const map: Record<string, { x: number; y: number }[]> = {};
    lights.forEach(light => {
      map[light.id] = getCachedVisibility(light.x, light.y, walls, doors, openDoors);
    });
    return map;
  }, [lights, walls, doors, openDoors]);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [scale, setScale] = useState(1);
  // ——— Pointer-based pinch-to-zoom & pan ———
const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
const prevDistRef = useRef<number>(0);
const isPointerPanning = useRef(false);
const pointerLast = useRef<{ x: number; y: number } | null>(null);

  // Long-press timeout for mobile pick-up
  const longPressTimeoutRef = useRef<number | null>(null);
  // Track last tap for double-tap rotation
  const lastTapRef = useRef<{ id: string; time: number } | null>(null);

function distance(
  p1: { x: number; y: number },
  p2: { x: number; y: number }
) {
  return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
  if (selectedTool === 'hand' && pointersRef.current.size === 1 && !movingToken.current) {
    const rect = canvasRef.current!.getBoundingClientRect();
    const worldX = (e.clientX - rect.left - offset.x) / scale;
    const worldY = (e.clientY - rect.top  - offset.y) / scale;
    const hitSticker = stickers.find(st => isPointInSticker(st, worldX, worldY));
    if (hitSticker) {
      longPressTimeoutRef.current = window.setTimeout(() => {
        isDraggingSticker.current = true;
        movingToken.current = { ...hitSticker };
        setPickedUpTokenId(hitSticker.id);
        itemDragStartPos.current = { x: worldX, y: worldY };
      }, 1000);
      return;
    }
  }
  const cv = canvasRef.current;
  if (!cv) return;
  cv.setPointerCapture(e.pointerId);
  pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  // Two-finger tap to undo last action
  if (e.pointerType === 'touch' && pointersRef.current.size === 3) {
    window.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'z',
      ctrlKey: true
    }));
  }
  // Long-press detection for mobile pick-up
  if (e.pointerType === 'touch' && selectedTool === 'hand') {
    const rect = canvasRef.current!.getBoundingClientRect();
    const worldX = (e.clientX - rect.left - offset.x) / scale;
    const worldY = (e.clientY - rect.top  - offset.y) / scale;
    const hitItem = items.find(it => isPointInItem(it, worldX, worldY));
    if (hitItem) {
      longPressTimeoutRef.current = window.setTimeout(() => {
        movingToken.current = { ...hitItem };
        setPickedUpTokenId(hitItem.id);
        itemDragStartPos.current = { x: worldX, y: worldY };
      }, 1000);
    }
  }
  // after
  if (
    selectedTool === 'hand' &&
    pointersRef.current.size === 1 &&
    !movingToken.current
  ) {
    // Only pan if not clicking on a draggable object
    const rect = canvasRef.current!.getBoundingClientRect();
    const worldX = (e.clientX - rect.left - offset.x) / scale;
    const worldY = (e.clientY - rect.top - offset.y) / scale;
    const overDraggable =
      tokens.some(t => Math.hypot(t.x - worldX, t.y - worldY) < 12) ||
      enemies.some(en => Math.hypot(en.x - worldX, en.y - worldY) < 12) ||
      items.some(it => Math.hypot(it.x - worldX, it.y - worldY) < 12) ||
      lights.some(l => Math.hypot(l.x - worldX, l.y - worldY) < 12);

    if (!overDraggable) {
      isPointerPanning.current = true;
      pointerLast.current = { x: e.clientX, y: e.clientY };
    }
  }
  if (pointersRef.current.size === 2) {
    const [p1, p2] = Array.from(pointersRef.current.values());
    prevDistRef.current = distance(p1, p2);
  }
};

const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
  // Cancel long-press if finger moves
  if (longPressTimeoutRef.current) {
    clearTimeout(longPressTimeoutRef.current);
    longPressTimeoutRef.current = null;
  }
  // If dragging an item, update its temporary position and skip pan/zoom
  if (movingToken.current && selectedTool === 'hand' && pickedUpTokenId) {
    const rect = canvasRef.current!.getBoundingClientRect();
    const worldX = (e.clientX - rect.left - offset.x) / scale;
    const worldY = (e.clientY - rect.top  - offset.y) / scale;
    setStickers(prev =>
      prev.map(st =>
        st.id === pickedUpTokenId ? { ...st, x: worldX, y: worldY } : st
      )
    );
    return;
  }
  if (!pointersRef.current.has(e.pointerId)) return;
  pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

  // Handle one-finger pan
  if (pointersRef.current.size === 1 && isPointerPanning.current && pointerLast.current) {
    const p = pointersRef.current.get(e.pointerId)!;
    const dx = p.x - pointerLast.current.x;
    const dy = p.y - pointerLast.current.y;
    setOffset(prev => ({ x: prev.x + dx, y: prev.y + dy }));
    pointerLast.current = { x: p.x, y: p.y };
    return;
  }

  if (pointersRef.current.size === 2) {
    const [p1, p2] = Array.from(pointersRef.current.values());
    const newDist = distance(p1, p2);
    const zoomFactor = newDist / prevDistRef.current;

    // Compute midpoint in screen coordinates
    const centerX = (p1.x + p2.x) / 2;
    const centerY = (p1.y + p2.y) / 2;

    // Adjust offset so the zoom centers on the pinch midpoint
    setOffset(prev => {
      // Convert midpoint to world coordinates based on previous offset/scale
      const worldX = (centerX - prev.x) / scale;
      const worldY = (centerY - prev.y) / scale;
      const newScale = scale * zoomFactor;
      return {
        x: centerX - newScale * worldX,
        y: centerY - newScale * worldY
      };
    });

    // Apply the new scale
    setScale(s => s * zoomFactor);
    prevDistRef.current = newDist;
  }
};

const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
  // Clear long-press timer on release
  if (longPressTimeoutRef.current) {
    clearTimeout(longPressTimeoutRef.current);
    longPressTimeoutRef.current = null;
  }
  const cv = canvasRef.current;
  if (!cv) return;
  cv.releasePointerCapture(e.pointerId);
  pointersRef.current.delete(e.pointerId);
  // End one-finger pan
  if (pointersRef.current.size === 0) {
    isPointerPanning.current = false;
    pointerLast.current = null;
  }
  // Double-tap to rotate rotatable items via frame cycling
  if (isDraggingSticker.current) {
    movingToken.current = null;
    setPickedUpTokenId(null);
    isDraggingSticker.current = false;
  }
  if (e.pointerType === 'touch' && selectedTool === 'hand' ) {
    const rect = canvasRef.current!.getBoundingClientRect();
    const worldX = (e.clientX - rect.left - offset.x) / scale;
    const worldY = (e.clientY - rect.top  - offset.y) / scale;
    const hit = items.find(i => isPointInItem(i, worldX, worldY));
    const rotatable = ['chest','bed','chair','table'];
    if (hit && rotatable.includes(hit.type)) {
      const now = Date.now();
      if (lastTapRef.current && lastTapRef.current.id === hit.id && now - lastTapRef.current.time < 300) {
        // on double-tap, cycle through frames
        setItems(prev =>
          prev.map(item => {
            if (item.id !== hit.id) return item;
            switch (item.type) {
              case 'chest':
                return { ...item, frame: item.frame === 49 ? 0 : 49 };
              case 'bed':
                return { ...item, frame: ((item.frame || 0) + 1) % 3 };
              case 'chair':
                return { ...item, frame: ((item.frame || 0) + 1) % 4 };
              case 'table':
                return { ...item, frame: ((item.frame || 0) + 1) % 2 };
              default:
                return item;
            }
          })
        );
        lastTapRef.current = null;
      } else {
        // record tap for next detection
        lastTapRef.current = { id: hit.id, time: now };
      }
    }
  }
};

/**
 * Reduce the number of points in a polygon.
 * @param points original polygon points
 * @param epsilon tolerance (larger = more simplification)
 */
function simplifyPolygon(
  points: { x: number; y: number }[],
  epsilon: number
): { x: number; y: number }[] {
  if (points.length < 3) return points;
  const sqDist = (p1: any, p2: any) => {
    const dx = p1.x - p2.x, dy = p1.y - p2.y;
    return dx*dx + dy*dy;
  };
  // perpendicular distance squared from point to line segment [p1,p2]
  const perpSqDist = (pt: any, p1: any, p2: any) => {
    const l2 = sqDist(p1, p2);
    if (l2 === 0) return sqDist(pt, p1);
    let t = ((pt.x - p1.x)*(p2.x - p1.x) + (pt.y - p1.y)*(p2.y - p1.y)) / l2;
    t = Math.max(0, Math.min(1, t));
    return sqDist(pt, { x: p1.x + t*(p2.x-p1.x), y: p1.y + t*(p2.y-p1.y) });
  };
  const douglasPeucker = (pts: any[], epsSq: number): any[] => {
    let maxDist = 0, index = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = perpSqDist(pts[i], pts[0], pts[pts.length-1]);
      if (d > maxDist) { maxDist = d; index = i; }
    }
    if (maxDist > epsSq) {
      const left = douglasPeucker(pts.slice(0, index+1), epsSq);
      const right = douglasPeucker(pts.slice(index), epsSq);
      return left.slice(0, -1).concat(right);
    } else {
      return [pts[0], pts[pts.length-1]];
    }
  };
  return douglasPeucker(points, epsilon * epsilon);
}
  const [floorColor, setFloorColor] = useState<'stone' | 'dirt' | 'sand' | 'grass' | 'snow' | 'water'>('dirt');
  const [paintTexture, setPaintTexture] = useState<'stone' | 'dirt' | 'sand' | 'grass' | 'snow' | 'water'>('stone');
    const isPanning = useRef(false);
  const lastPan = useRef({ x: 0, y: 0 });
  const didPan = useRef(false); // New ref to track panning
  const skipDoorDrag = useRef(false);
  const wallCanvasRef = useRef<HTMLCanvasElement>(null);
  // Binary buffer for compact wall segment storage
  // Spatial partitioning: chunk walls into buckets
  const chunkBuffersRef = useRef<Map<string, Uint16Array>>(new Map());
  const [selectedTool, setSelectedTool] = useState<'token'|'wall'|'door'|'light'|'eraser'|'hand'|'enemy'|'item'|'tree'|'decoration'|'paint'|'terrain'>('hand');  const [draggedEndpoint, setDraggedEndpoint] = useState<{ wallId: string; endpoint: 'x1y1' | 'x2y2' } | null>(null);
const isTerrainDrawing = useRef(false);
const widthInCells  = Math.ceil(window.innerWidth  / gridSize);
const heightInCells = Math.ceil(window.innerHeight / gridSize);

// Tracks the cells & their previous heights for the current terrain drag
const currentTerrainAction = useRef<{ cells: string[]; previous: (number|undefined)[] } | null>(null);
  
  const drawingPaint = useRef(false);
  const currentPaintAction = useRef<{ cells: string[]; previous: (string|undefined)[] } | null>(null);
 // near your other useState calls
const [brushSize, setBrushSize] = useState<number>(2);
  const setActionHistory = useState<any[]>([])[1]; // New state for action history
  const [spacePressed, setSpacePressed] = useState(false);
  const [selectedItemType, setSelectedItemType] = useState<string>('chest');
  const [fogCanvas, setFogCanvas] = useState<HTMLCanvasElement | null>(null);
    const [fogEnabled, setFogEnabled] = useState(false);
    const [activeWall, setActiveWall] = useState<Wall | null>(null);
    // Electron main-process code removed
    const [currentFloor, setCurrentFloor] = useState(1);
  const generateMapFromPrefabs = () => {
    // reseed the dynamic terrain noise for a fresh map each time
    setNoiseSeed(Math.random());
    // clear any manual height overrides so the entire world regenerates
    setTerrain({});
    const { walls: newWalls, doors: newDoors } = generateRandomMap([smallLHouse1, smallsquareHouse1, smallsquarehouse2, bigbuilding1,], 5); // You can change the number
    setWalls(newWalls);
    setDoors(newDoors);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '[') setBrushSize(bs => Math.max(1, bs - 1));
      if (e.key === ']') setBrushSize(bs => bs + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Only show custom cursor when Paint or Terrain tool is active
    if (selectedTool !== 'paint' && selectedTool !== 'terrain') {
      canvas.style.cursor = 'default';
      return;
    }

    const diameter = brushSize * gridSize * scale;
    const cursorSize = Math.ceil(diameter + 4); // +4 for stroke width
    const off = document.createElement('canvas');
    off.width = cursorSize;
    off.height = cursorSize;
    const offCtx = off.getContext('2d');
    if (offCtx) {
      offCtx.strokeStyle = 'rgba(241,196,15,0.8)';
      offCtx.lineWidth = 2;
      offCtx.beginPath();
      offCtx.arc(cursorSize / 2, cursorSize / 2, diameter / 2, 0, 2 * Math.PI);
      offCtx.stroke();
      const dataUrl = off.toDataURL('image/png');
      canvas.style.cursor = `url(${dataUrl}) ${cursorSize / 2} ${cursorSize / 2}, auto`;
    }
  }, [brushSize, scale, selectedTool]);

// toggle all UI on/off when the user presses 'H'
useEffect(() => {
  const handleToggleUI = (e: KeyboardEvent) => {
    if (e.key.toLowerCase() === 'h') {
      setUIVisible(v => !v);
    }
  };
  window.addEventListener('keydown', handleToggleUI);
  return () => window.removeEventListener('keydown', handleToggleUI);
}, []);
  useEffect(() => {
    const loadTextures = async () => {
      const stone = new Image();
      stone.src = stoneFloor;
      stone.onload = () => setTextures(prev => ({ ...prev, stone }));

      const dirt = new Image();
      dirt.src = dirtFloor;
      dirt.onload = () => setTextures(prev => ({ ...prev, dirt }));

      const sand = new Image();
      sand.src = sandFloor;
      sand.onload = () => setTextures(prev => ({ ...prev, sand }));

      const grass = new Image();
      grass.src = grassFloor;
      grass.onload = () => setTextures(prev => ({ ...prev, grass }));

      const snow = new Image();
      snow.src = snowFloor;
      snow.onload = () => setTextures(prev => ({ ...prev, snow }));

      const water = new Image();
      water.src = waterFloor;
      water.onload = () => setTextures(prev => ({ ...prev, water }));

      const chest = new Image();
      chest.src = require('../assets/items/chest.png');
      chest.onload = () => setTextures(prev => ({ ...prev, chest }));

      const rug = new Image();
      rug.src = require('../assets/items/rug.png');
      rug.onload = () => setTextures(prev => ({ ...prev, rug }));

      const bed = new Image();
      bed.src = require('../assets/items/Fantasy_Bed.png');
      bed.onload = () => setTextures(prev => ({ ...prev, bed }));

      const barrel = new Image();
      barrel.src = require('../assets/items/barrel.png');
      barrel.onload = () => setTextures(prev => ({ ...prev, barrel }));

      const pillar = new Image();
      pillar.src = require('../assets/items/Pillar.png');
      pillar.onload = () => setTextures(prev => ({ ...prev, pillar }));

      const column = new Image();
      column.src = require('../assets/items/column.png');
      column.onload = () => setTextures(prev => ({ ...prev, column }));

      const tableSprite = new Image();
      tableSprite.src = require('../assets/items/Fantasy_Table.png');
      tableSprite.onload = () => setTextures(prev => ({ ...prev, tableSprite }));

      const bookshelf = new Image();
      bookshelf.src = require('../assets/items/bookshelf.png');
      bookshelf.onload = () => setTextures(prev => ({ ...prev, bookshelf }));

      const barSprite = new Image();
      barSprite.src = require('../assets/items/Fantasy_Bar.png');
      barSprite.onload = () => setTextures(prev => ({ ...prev, barSprite }));

      const chair = new Image();
      chair.src = require('../assets/items/14.png');
      chair.onload = () => setTextures(prev => ({ ...prev, chair }));

      const tree = new Image();
      tree.src = treeSheet;
      tree.onload = () => setTextures(prev => ({ ...prev, tree }));
      
      const rooftop = new Image();
      rooftop.src = rooftopTexture;
      rooftop.onload = () => setTextures(prev => ({ ...prev, rooftop }));

      const wood = new Image();
      wood.src = woodTexture;
      wood.onload = () => setTextures(prev => ({ ...prev, wood }));
      
      const mushroom = new Image();
      mushroom.src = require('../assets/Deco/02.png');
      mushroom.onload = () => setTextures(prev => ({ ...prev, mushroom }));

      const rock = new Image();
      rock.src = require('../assets/Deco/05.png');
      rock.onload = () => setTextures(prev => ({ ...prev, rock }));

      const bush = new Image();
      bush.src = require('../assets/Deco/09.png');
      bush.onload = () => setTextures(prev => ({ ...prev, bush }));

      const bone1 = new Image();
      bone1.src = require('../assets/Deco/14.png');
      bone1.onload = () => setTextures(prev => ({ ...prev, bone1 }));

      const campfireon = new Image();
      campfireon.src = campfireSheet;
      campfireon.onload = () => setTextures(prev => ({
        ...prev,
        campfireon,
        campfire: campfireon
      }));
      const bone2 = new Image();
      bone2.src = require('../assets/Deco/15.png');
      bone2.onload = () => setTextures(prev => ({ ...prev, bone2 }));

      const cactus = new Image();
      cactus.src = require('../assets/Deco/11.png');
      cactus.onload = () => setTextures(prev => ({ ...prev, cactus }));

      const chestSprite = new Image();
      chestSprite.src = require('../assets/items/Fantasy_chest.png');
      chestSprite.onload = () => setTextures(prev => ({ ...prev, chestSprite }));
      
      const bedSprite = new Image();
      bedSprite.src = require('../assets/items/Fantasy_Bed.png');
      bedSprite.onload = () => setTextures(prev => ({ ...prev, bedSprite }));

      const chairSprite = new Image();
      chairSprite.src = require('../assets/items/Fantasy_Chairs.png');
      chairSprite.onload = () => setTextures(prev => ({ ...prev, chairSprite }));

      const statue = new Image();
      statue.src = require('../assets/items/statue.png');
      statue.onload = () => setTextures(prev => ({ ...prev, statue }));

      const shopback = new Image();
      shopback.src = require('../assets/items/shopback.png');
      shopback.onload = () => setTextures(prev => ({ ...prev, shopback }));
    };

    loadTextures();
  }, []);

// Build buffers only for chunks currently (or nearly) in view
useEffect(() => {
  // Compute world-space view bounds
  const viewMinX = -offset.x / scale;
  const viewMinY = -offset.y / scale;
  const viewMaxX = viewMinX + window.innerWidth / scale;
  const viewMaxY = viewMinY + window.innerHeight / scale;
  const minCx = Math.floor(viewMinX / CHUNK_SIZE) - 1;
  const maxCx = Math.floor(viewMaxX / CHUNK_SIZE) + 1;
  const minCy = Math.floor(viewMinY / CHUNK_SIZE) - 1;
  const maxCy = Math.floor(viewMaxY / CHUNK_SIZE) + 1;

  // Memoize chunkBuffers based only on walls, closed doors, and view parameters
  // This dependency list is more selective and stable
  // (walls, doors filtered to closed, their ids, offset, scale)
  const closedDoorIds = doors.filter(d => !openDoors.has(d.id)).map(d => d.id).join(',');

  const segments = [
    ...walls,
    ...doors.filter(d => !openDoors.has(d.id))
  ];
  const groups: Record<string, number[]> = {};

  segments.forEach(w => {
    const midX = (w.x1 + w.x2) / 2;
    const midY = (w.y1 + w.y2) / 2;
    const cx = Math.floor(midX / CHUNK_SIZE);
    const cy = Math.floor(midY / CHUNK_SIZE);
    // Skip segments outside view window
    if (cx < minCx || cx > maxCx || cy < minCy || cy > maxCy) return;
    const key = `${cx},${cy}`;
    if (!groups[key]) groups[key] = [];
    // Quantize endpoints to grid units
    const qx1 = Math.round(w.x1 / gridSize);
    const qy1 = Math.round(w.y1 / gridSize);
    const qx2 = Math.round(w.x2 / gridSize);
    const qy2 = Math.round(w.y2 / gridSize);
    groups[key].push(qx1, qy1, qx2, qy2);
  });

  // Precompute door buffers too
  const doorSegments = doors.filter(d => !openDoors.has(d.id));
  const doorGroups: Record<string, number[]> = {};
  doorSegments.forEach(d => {
    const midX = (d.x1 + d.x2) / 2;
    const midY = (d.y1 + d.y2) / 2;
    const cx = Math.floor(midX / CHUNK_SIZE);
    const cy = Math.floor(midY / CHUNK_SIZE);
    if (cx < minCx || cx > maxCx || cy < minCy || cy > maxCy) return;
    const key = `door-${cx},${cy}`;
    if (!doorGroups[key]) doorGroups[key] = [];
    const qx1 = Math.round(d.x1 / gridSize);
    const qy1 = Math.round(d.y1 / gridSize);
    const qx2 = Math.round(d.x2 / gridSize);
    const qy2 = Math.round(d.y2 / gridSize);
    doorGroups[key].push(qx1, qy1, qx2, qy2);
  });

  

  const map = new Map<string, Uint16Array>();
  Object.entries(groups).forEach(([key, arr]) => {
    map.set(key, new Uint16Array(arr));
  });
  Object.entries(doorGroups).forEach(([key, arr]) => {
    map.set(key, new Uint16Array(arr));
  });
  chunkBuffersRef.current = map;
  // eslint-disable-next-line
}, [
  walls,
  // only closed doors affect walls
  doors.filter(d => !openDoors.has(d.id)).map(d => d.id).join(','),
  offset.x,
  offset.y,
  scale,
  CHUNK_SIZE
]);

// Pre‑render walls into a static buffer whenever walls or doors change
useEffect(() => {
  const cv = wallCanvasRef.current;
  if (!cv) return;
  const wctx = cv.getContext('2d');
  if (!wctx) return;
  cv.width = window.innerWidth;
  cv.height = window.innerHeight;
  // Drawing in world-space pixel coordinates (no pan/zoom transform)
  wctx.clearRect(0, 0, cv.width, cv.height);
  wctx.strokeStyle = '#666';
  wctx.lineWidth = 10;
  // Determine view bounds in world coords
  // Since we are drawing in world-space, the view bounds are as before
  const viewMinX = -offset.x / scale;
  const viewMinY = -offset.y / scale;
  const viewMaxX = viewMinX + cv.width / scale;
  const viewMaxY = viewMinY + cv.height / scale;
  const minCx = Math.floor(viewMinX / CHUNK_SIZE) - 1;
  const maxCx = Math.floor(viewMaxX / CHUNK_SIZE) + 1;
  const minCy = Math.floor(viewMinY / CHUNK_SIZE) - 1;
  const maxCy = Math.floor(viewMaxY / CHUNK_SIZE) + 1;
  // Draw only visible chunks, batch using direct moveTo/lineTo for performance
  for (let cx = minCx; cx <= maxCx; cx++) {
    for (let cy = minCy; cy <= maxCy; cy++) {
      const key = `${cx},${cy}`;
      const buf = chunkBuffersRef.current.get(key);
      if (buf) {
        wctx.beginPath();
        for (let i = 0; i < buf.length; i += 4) {
          const x1 = buf[i] * gridSize;
          const y1 = buf[i + 1] * gridSize;
          const x2 = buf[i + 2] * gridSize;
          const y2 = buf[i + 3] * gridSize;
          // Skip segments that are fully offscreen (in world coords)
          if ((x1 < viewMinX && x2 < viewMinX) || (x1 > viewMaxX && x2 > viewMaxX) ||
              (y1 < viewMinY && y2 < viewMinY) || (y1 > viewMaxY && y2 > viewMaxY)) continue;
          wctx.moveTo(x1, y1);
          wctx.lineTo(x2, y2);
        }
        wctx.stroke();
      }
    }
  }
  // Draw doors from buffer (batched, state set once before loop)
  // Highly optimized: batch all doors into one path and stroke once
  const batchDrawDoorsOptimized = (doorBufs: Uint16Array[], ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    for (const buf of doorBufs) {
      for (let i = 0; i < buf.length; i += 4) {
        const x1 = buf[i] * gridSize;
        const y1 = buf[i + 1] * gridSize;
        const x2 = buf[i + 2] * gridSize;
        const y2 = buf[i + 3] * gridSize;
        if ((x1 < viewMinX && x2 < viewMinX) || (x1 > viewMaxX && x2 > viewMaxX) ||
            (y1 < viewMinY && y2 < viewMinY) || (y1 > viewMaxY && y2 > viewMaxY)) continue;
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
      }
    }
    ctx.stroke();
  };

  wctx.strokeStyle = '#000';
  wctx.lineWidth = 10;
  const allDoorBufs: Uint16Array[] = [];
  for (let cx = minCx; cx <= maxCx; cx++) {
    for (let cy = minCy; cy <= maxCy; cy++) {
      const doorKey = `door-${cx},${cy}`;
      const buf = chunkBuffersRef.current.get(doorKey);
      if (buf) {
        allDoorBufs.push(buf);
      }
    }
  }
  if (allDoorBufs.length > 0) {
    batchDrawDoorsOptimized(allDoorBufs, wctx);
  }
}, [
  // Only re-draw when wall buffers or relevant door state changes
  walls,
  doors.filter(d => !openDoors.has(d.id)).map(d => d.id).join(','),
  CHUNK_SIZE,
  offset.x,
  offset.y,
  scale
]);



  
  useEffect(() => {
    const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const extrudeHeight = 60; // same depth as used for wall extrusion

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };

    resize();
    window.addEventListener('resize', resize);
    const fog = document.createElement('canvas');
    fog.width = canvas.width;
    fog.height = canvas.height;
    setFogCanvas(fog);
  

    const draw = () => {
    if (!ctx) return;
    const useSimpleRender = scale < RENDER_LOD_THRESHOLD;
    if (useSimpleRender) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // Fill floor or water based on height for zoomed-out view
      const viewMinX = -offset.x / scale;
      const viewMinY = -offset.y / scale;
      const viewMaxX = viewMinX + canvas.width / scale;
      const viewMaxY = viewMinY + canvas.height / scale;
      const startCol = Math.floor(viewMinX / gridSize);
      const endCol   = Math.ceil(viewMaxX  / gridSize);
      const startRow = Math.floor(viewMinY / gridSize);
      const endRow   = Math.ceil(viewMaxY  / gridSize);

      ctx.save();
      ctx.translate(offset.x, offset.y);
      ctx.scale(scale, scale);
      for (let i = startCol; i <= endCol; i++) {
        for (let j = startRow; j <= endRow; j++) {
          const cellX = i * gridSize;
          const cellY = j * gridSize;
          const key = `${cellX},${cellY}`;
          const manual = terrain[key];
          const h = manual !== undefined ? manual : getHeightAtCell(i, j);
          ctx.fillStyle = h < -1
            ? FLOOR_SOLID_COLORS['water']
            : FLOOR_SOLID_COLORS[floorColor];
          ctx.fillRect(cellX, cellY, gridSize, gridSize);
        }
      }

      // Draw simplified building footprints
      ctx.fillStyle = 'rgba(100, 100, 100, 0.5)';  // adjust color/opacity as desired
      polygons.forEach(room => {
        if (room.length < 3) return;
        ctx.beginPath();
        ctx.moveTo(room[0].x, room[0].y);
        room.slice(1).forEach(p => ctx.lineTo(p.x, p.y));
        ctx.closePath();
        ctx.fill();
      });


      // Outline standalone walls and closed doors
      ctx.strokeStyle = '#555';
      ctx.lineWidth = 4;
      walls.forEach(w => {
        ctx.beginPath();
        ctx.moveTo(w.x1, w.y1);
        ctx.lineTo(w.x2, w.y2);
        ctx.stroke();
      });
      doors.forEach(d => {
        if (openDoors.has(d.id)) return;
        ctx.beginPath();
        ctx.moveTo(d.x1, d.y1);
        ctx.lineTo(d.x2, d.y2);
        ctx.stroke();
      });

      ctx.restore();

      return;
    }
    const useHighResTextures = scale >= RENDER_LOD_THRESHOLD;
    // Lower image smoothing quality when zoomed out
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = scale < RENDER_LOD_THRESHOLD ? 'low' : 'high';

    // Compute sun parameters based on timeOfDay
// Convert hour into an angle where  0h→-90°  6h→0°  12h→90°  18h→180°  24h→270°
const sunAngle = (timeHour / 24) * 2 * Math.PI - Math.PI/2;
// Elevation peaks at noon (sin=1) and is at horizon at 6h/18h (sin=0)
const sunElevation = Math.max(0, Math.sin(sunAngle));
// Then everything else (shadowLen, tint, etc.) uses these values              // higher sun in day, low at night
    const shadowLen = Math.max(2, 20 * (1 - sunElevation));                  // longer shadows at low elevation

    // Draw pre‑rendered walls buffer under pan/zoom with consistent transform
    if (wallCanvasRef.current) {
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, offset.x, offset.y);
      ctx.drawImage(wallCanvasRef.current, 0, 0);
      ctx.restore();
    }
    // Removed duplicate gridSize declaration; using global gridSize
    // Apply color tint based on time of day
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = timeOfDay === 'day'
      ? 'rgba(255, 240, 200, 0.5)'  // warm morning/day tint
      : 'rgba(20, 30, 80, 0.5)';     // cool night tint
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
      if (['stone','dirt','sand','grass','water', 'snow'].includes(floorColor)) {
        const pattern = floorPatternsRef.current[floorColor];
        if (useHighResTextures && pattern && !(isMobile() && floorColor === 'water')) {
          // lower-res tiling at high LOD
          ctx.save();
          const tileSize = gridSize * scale;
          ctx.translate(offset.x % tileSize, offset.y % tileSize);
          ctx.setTransform(scale, 0, 0, scale, offset.x, offset.y);
          ctx.fillStyle = pattern;
          ctx.fillRect(-offset.x / scale, -offset.y / scale, canvas.width / scale, canvas.height / scale);
          ctx.restore();
        } else {
          // solid-color fallback at low LOD
          const color = FLOOR_SOLID_COLORS[floorColor];
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
      } else {
        // non-textured fallback
        const color = FLOOR_SOLID_COLORS[floorColor as keyof typeof FLOOR_SOLID_COLORS] || floorColor;
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      // Overlay painted cells
      ctx.save();
      ctx.translate(offset.x, offset.y);
      ctx.scale(scale, scale);
      for (const [key, tex] of Object.entries(floorTextures)) {
        const [xStr, yStr] = key.split(',');
        const cellX = Number(xStr), cellY = Number(yStr);
        const img = textures[tex];
        if (img && img.complete) {
          ctx.drawImage(img, cellX, cellY, gridSize, gridSize);
        }
      }
      ctx.restore();

      // compute world-space view bounds
      const startX = -offset.x / scale;
      const startY = -offset.y / scale;
      const endX = startX + canvas.width / scale;
      const endY = startY + canvas.height / scale;

      // LOD tile coordinate bounds
      const startCol = Math.floor(startX / gridSize);
      const endCol   = Math.ceil(endX   / gridSize);
      const startRow = Math.floor(startY / gridSize);
      const endRow   = Math.ceil(endY   / gridSize);

      // LOD: always flood negative terrain with water at low resolution
      if (!useHighResTextures) {
        ctx.save();
        ctx.translate(offset.x, offset.y);
        ctx.scale(scale, scale);
        for (let i = startCol; i <= endCol; i++) {
          for (let j = startRow; j <= endRow; j++) {
            const cellX = i * gridSize;
            const cellY = j * gridSize;
            const key = `${cellX},${cellY}`;
            const manual = terrain[key];
            const h = manual !== undefined ? manual : getHeightAtCell(i, j);
            if (h < -1) {
              // LOD: solid blue fill for water
              ctx.fillStyle = FLOOR_SOLID_COLORS['water'];
              ctx.fillRect(cellX, cellY, gridSize, gridSize);
            }
          }
        }
        ctx.restore();
      }

      if (useHighResTextures) {
      // ————— Dynamic terrain shading layer —————
      // compute world-space view extents in terms of grid-indices
      const startCol = Math.floor(startX / gridSize);
      const endCol   = Math.ceil(endX  / gridSize);
      const startRow = Math.floor(startY / gridSize);
      const endRow   = Math.ceil(endY  / gridSize);

      ctx.save();
      ctx.translate(offset.x, offset.y);
      ctx.scale(scale, scale);

      for (let i = startCol; i <= endCol; i++) {
        for (let j = startRow; j <= endRow; j++) {
          const cellX = i * gridSize;
          const cellY = j * gridSize;
          const key = `${cellX},${cellY}`;
          const manual = terrain[key];
          const h = manual !== undefined
            ? manual
            : getHeightAtCell(i, j);

          if (h < -1 ) {
            // On mobile, always render water as solid blue
            if (isMobile()) {
              ctx.fillStyle = FLOOR_SOLID_COLORS['water'];
            } else {
              const waterPattern = floorPatternsRef.current['water'];
              if (waterPattern) {
                ctx.fillStyle = waterPattern;
              } else {
                ctx.fillStyle = FLOOR_SOLID_COLORS['water'];
              }
            }
            ctx.fillRect(cellX, cellY, gridSize, gridSize);
            continue;
          }

          const alpha = Math.abs(h) / 15;
          ctx.fillStyle = h > 0
            ? `rgba(255,255,255,${alpha})`
            : `rgba(0,0,0,${alpha})`;
          ctx.fillRect(cellX, cellY, gridSize, gridSize);
        }
      }

      ctx.restore();
      }

          if (useHighResTextures) {
          // ————— Terrain contour outlines —————
   ctx.save();
   ctx.translate(offset.x, offset.y);
   ctx.scale(scale, scale);
   // shadow offset if you want a raised look
   const shadowDx = -Math.cos(sunAngle) * shadowLen;
   const shadowDy = -Math.sin(sunAngle) * shadowLen;
   ctx.strokeStyle = 'rgba(0,0,0,0.3)';
   ctx.lineWidth   = 1 / scale;
   ctx.shadowColor = 'rgba(0,0,0,0.0)';
   ctx.shadowOffsetX = shadowDx;
   ctx.shadowOffsetY = shadowDy;

   for (let i = startCol; i <= endCol; i++) {
     for (let j = startRow; j <= endRow; j++) {
       const cellX = i * gridSize;
       const cellY = j * gridSize;
       // Use manual override for height if present
       const key = `${cellX},${cellY}`;
       const manualH = terrain[key];
       const h = manualH !== undefined ? manualH : getHeightAtCell(i, j);

       // check the four neighbors
       const neighbors = [
         { nx: i+1, ny: j, x1: cellX+gridSize, y1: cellY,        x2: cellX+gridSize, y2: cellY+gridSize },
         { nx: i-1, ny: j, x1: cellX,            y1: cellY+gridSize, x2: cellX,            y2: cellY       },
         { nx: i,   ny: j+1, x1: cellX+gridSize, y1: cellY+gridSize, x2: cellX,            y2: cellY+gridSize },
         { nx: i,   ny: j-1, x1: cellX,            y1: cellY,            x2: cellX+gridSize, y2: cellY       },
       ];

       neighbors.forEach(({ nx, ny, x1, y1, x2, y2 }) => {
         // --- Only draw edges whose normal faces away from the sun ---
         const dirX = nx - i;
         const dirY = ny - j;
         const sunDirX = Math.cos(sunAngle);
         const sunDirY = Math.sin(sunAngle);
         if (sunDirX * dirX + sunDirY * dirY >= 0) {
           return; // skip edges facing the sun
         }
         // Use manual override for neighbor height if present
         const neighborKey = `${nx * gridSize},${ny * gridSize}`;
         const manualNH = terrain[neighborKey];
         const nh = manualNH !== undefined ? manualNH : getHeightAtCell(nx, ny);
         // only cast shadow when this cell is higher than its neighbor
         if (h > nh) {
           // draw filled shadow quad behind contour edge
           ctx.beginPath();
           ctx.moveTo(x1, y1);
           ctx.lineTo(x2, y2);
           ctx.lineTo(x2 + shadowDx, y2 + shadowDy);
           ctx.lineTo(x1 + shadowDx, y1 + shadowDy);
           ctx.closePath();
           // shadow fill; adjust opacity/timeOfDay as needed
           ctx.fillStyle = timeOfDay === 'day'
             ? 'rgba(0,0,0,0.1)'
             : 'rgba(0,0,0,0.1)';
           ctx.fill();
         }
       });
     }
   }

   ctx.restore();
          }
      
      
      ctx.save();
      ctx.translate(offset.x, offset.y);
      ctx.scale(scale, scale);
      
      // Scalable and pannable grid
      // const gridSize = 30; // Removed duplicate declaration
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 1 / scale;
      
      for (let x = Math.floor(startX / gridSize) * gridSize; x < endX; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, startY);
        ctx.lineTo(x, endY);
        ctx.stroke();
      }
      
      for (let y = Math.floor(startY / gridSize) * gridSize; y < endY; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(startX, y);
        ctx.lineTo(endX, y);
        ctx.stroke();
      }
      
      ctx.fillStyle = 'rgba(200, 200, 200, 0.5)';
      // Use cached polygons
      // const polygons = getRooms(walls, doors);
      // Room simplification tolerance constant
      const ROOM_SIMPLIFY_EPSILON = gridSize * 0.25;
      // --- Collect roof rooms for deferred drawing ---
      const roofRooms: { x: number; y: number }[][] = [];
      // Draw rooms sorted by size descending (biggest behind)
      polygons.forEach(originalRoom => {

        // simplify polygon to reduce vertex count
        const room = simplifyPolygon(originalRoom, ROOM_SIMPLIFY_EPSILON);
        // Compute axis-aligned bounding box for this room
        const xs = room.map(pt => pt.x);
        const ys = room.map(pt => pt.y);
        const minX = Math.min(...xs), maxX = Math.max(...xs);
        const minY = Math.min(...ys), maxY = Math.max(...ys);
        // 1. Check if any token is inside the room
        const tokenInside = tokens.some(token => {
          let inside = false;
          for (let i = 0, j = room.length - 1; i < room.length; j = i++) {
            const xi = room[i].x, yi = room[i].y;
            const xj = room[j].x, yj = room[j].y;
            const intersect = ((yi > token.y) !== (yj > token.y)) &&
              (token.x < (xj - xi) * (token.y - yi) / (yj - yi) + xi);
            if (intersect) inside = !inside;
          }
          return inside;
        });
        // 2. Find all doors in the room
        // Filter doors by midpoint inside room bounding box
        const doorsInRoom = doors.filter(d => doorIsInsideRoom(d, room));
        // 3. Determine whether any door in the room is open
        const allDoorsOpen = doorsInRoom.some(d => openDoors.has(d.id));
        // 3.5: Treat any sticker inside the polygon as opening the room
        const stickerInside = stickers.some(sticker => {
          let inside = false;
          for (let i = 0, j = room.length - 1; i < room.length; j = i++) {
            const xi = room[i].x, yi = room[i].y;
            const xj = room[j].x, yj = room[j].y;
            const intersect = ((yi > sticker.y) !== (yj > sticker.y)) &&
              (sticker.x < (xj - xi) * (sticker.y - yi) / (yj - yi) + xi);
            if (intersect) inside = !inside;
          }
          return inside;
        });
        // 4. Decide which texture to draw
        if (tokenInside || allDoorsOpen || stickerInside) {
          const pattern = woodPatternRef.current;
          ctx.save();
          ctx.setTransform(scale, 0, 0, scale, offset.x, offset.y + extrudeHeight * scale);
          ctx.beginPath();
          ctx.moveTo(room[0].x, room[0].y);
          for (let i = 1; i < room.length; i++) {
            ctx.lineTo(room[i].x, room[i].y);
          }
          ctx.closePath();
          if (pattern) {
            ctx.fillStyle = pattern;
            ctx.fill();
          } else {
            ctx.fillStyle = '#ffffff';
            ctx.fill();
          }
          ctx.restore();
        } else {
          // Defer rooftop drawing until after wall shadows
          roofRooms.push(room);
        }
      });

      // Overlay grid on wooden floors inside rooms
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, offset.x, offset.y);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 1 / scale;
      for (let x = Math.floor(startX / gridSize) * gridSize; x < endX; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, startY);
        ctx.lineTo(x, endY);
        ctx.stroke();
      }
      for (let y = Math.floor(startY / gridSize) * gridSize; y < endY; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(startX, y);
        ctx.lineTo(endX, y);
        ctx.stroke();
      }
      ctx.restore();




      
   




      // Enhanced light rendering with line of sight and time-based dimming
      lights.forEach((light) => {
        const rays = lightVisibilityPolygons[light.id];
        if (!rays || rays.length < 3) return;

        const fogCtx = fogCanvas?.getContext('2d');
        if (!fogCtx) return;

        // Light radius for gradient effect
// Light gradient radius & intensity interpolate over the day/night cycle
const lightMinHour = 6, lightMaxHour = 23;
const lightClamped = Math.min(Math.max(timeHour, lightMinHour), lightMaxHour);
const lightT = (lightClamped - lightMinHour) / (lightMaxHour - lightMinHour);
const radius = 20 * (1 - lightT) + 80 * lightT;
const opacity = 0.1 * (1 - lightT) + 0.5 * lightT;

        // Draw light gradient
        const gradient = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, radius);
        gradient.addColorStop(0, `rgba(255, 220, 150, ${opacity})`);
        gradient.addColorStop(1, 'rgba(255, 220, 150, 0)');
      

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(rays[0].x, rays[0].y);
        for (let i = 1; i < rays.length; i++) {
          ctx.lineTo(rays[i].x, rays[i].y);
        }
        ctx.closePath();
        ctx.fillStyle = gradient;
        ctx.fill();

        // Draw small light source indicator
        ctx.beginPath();
        ctx.arc(light.x, light.y, 3, 0, Math.PI * 2);
        ctx.fillStyle = 'transparent';
        ctx.fill();
        ctx.restore();
      });


      // Manual wall shadows cast onto the floor
      if (useHighResTextures && walls.length) {
        // Dynamic shadows based on time of day
        ctx.save();
        ctx.setTransform(scale, 0, 0, scale, offset.x, offset.y);
        const wallShadowFactor = 3; // adjust to change dynamic shadow length
        const shadowDx = -Math.cos(sunAngle) * shadowLen * wallShadowFactor;
        const shadowDy = -Math.sin(sunAngle) * shadowLen * wallShadowFactor;
        ctx.fillStyle = timeOfDay === 'day'
          ? 'rgba(0, 0, 0, 0.2)'
          : 'rgba(0, 0, 0, 0.1)';
        walls.forEach(wall => {
          ctx.beginPath();
          ctx.moveTo(wall.x1, wall.y1);
          ctx.lineTo(wall.x2, wall.y2);
          ctx.lineTo(wall.x2 + shadowDx, wall.y2 + shadowDy);
          ctx.lineTo(wall.x1 + shadowDx, wall.y1 + shadowDy);
          ctx.closePath();
          ctx.fill();
        });
        ctx.restore();

        // Fixed drop shadow for walls to always appear on the floor
        ctx.save();
        ctx.setTransform(scale, 0, 0, scale, offset.x, offset.y);
        const staticOffset = gridSize * 0.2; // adjust to change static shadow distance
        const dx = staticOffset;
        const dy = staticOffset;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
        walls.forEach(wall => {
          ctx.beginPath();
          ctx.moveTo(wall.x1, wall.y1);
          ctx.lineTo(wall.x2, wall.y2);
          ctx.lineTo(wall.x2 + dx, wall.y2 + dy);
          ctx.lineTo(wall.x1 + dx, wall.y1 + dy);
          ctx.closePath();
          ctx.fill();
        });
        ctx.restore();
      }

      if (useHighResTextures) {
        // Door shadows (floor-level) before drawing rooftops
        ctx.save();
        ctx.setTransform(scale, 0, 0, scale, offset.x, offset.y);
        ctx.shadowColor = timeOfDay === 'day' ? 'rgba(0, 0, 0, 0.3)' : 'transparent';
        ctx.shadowBlur = shadowLen * 0.5;
        ctx.shadowOffsetX = -Math.cos(sunAngle) * shadowLen;
        ctx.shadowOffsetY = -Math.sin(sunAngle) * shadowLen;
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 10;
        doors.forEach((door) => {
          if (!openDoors.has(door.id)) {
            ctx.beginPath();
            ctx.moveTo(door.x1, door.y1);
            ctx.lineTo(door.x2, door.y2);
            ctx.stroke();
          }
        });
        ctx.restore();
      }

      // Extrude all walls downward for 3D effect
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, offset.x, offset.y);
      ctx.fillStyle = wallPatternRef.current || 'rgba(0, 0, 0, 1)';

      walls.forEach(w => {
        ctx.beginPath();
        ctx.moveTo(w.x1, w.y1);
        ctx.lineTo(w.x2, w.y2);
        ctx.lineTo(w.x2, w.y2 + extrudeHeight);
        ctx.lineTo(w.x1, w.y1 + extrudeHeight);
        ctx.closePath();
        ctx.fill();

        // Overlay depth gradient
        const grad = ctx.createLinearGradient(0, w.y1, 0, w.y1 + extrudeHeight);
        grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
        ctx.fillStyle = grad;
        ctx.fill();

        // Restore wall texture for next extrusion
        ctx.fillStyle = wallPatternRef.current || 'rgba(0, 0, 0, 1)';
      });

      // Extrude horizontal doors downward (unchanged)
      const sideExtrude = gridSize / 50;
      doors.forEach(d => {
        if (openDoors.has(d.id)) return;
        if (d.y1 === d.y2) {
          ctx.beginPath();
          ctx.moveTo(d.x1 - sideExtrude, d.y1);
          ctx.lineTo(d.x2 + sideExtrude, d.y2);
          ctx.lineTo(d.x2 + sideExtrude, d.y2 + extrudeHeight);
          ctx.lineTo(d.x1 - sideExtrude, d.y1 + extrudeHeight);
          ctx.closePath();
          // Fill extrusion face with the door texture image
          ctx.save();
          ctx.clip();
          const img = doorTextureImageRef.current;
          if (img) {
            const x = d.x1 - sideExtrude;
            const y = d.y1;
            const width = (d.x2 + sideExtrude) - (d.x1 - sideExtrude);
            const height = extrudeHeight;
            ctx.drawImage(img, x, y, width, height);
          }
          ctx.restore();
          // Overlay depth gradient on door extrusion
          const doorGrad = ctx.createLinearGradient(d.x1, d.y1, d.x1, d.y1 + extrudeHeight);
          doorGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
          doorGrad.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
          ctx.fillStyle = doorGrad;
          ctx.fill();
        }
      });

      ctx.restore();

      if (!doorPatternRef.current && textures.door) {
        doorPatternRef.current = ctx.createPattern(textures.door, 'repeat');
      }

      // Draw all walls via cached Path2D for much faster redraw
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, offset.x, offset.y);
      // Use wall texture pattern if available, otherwise fallback to solid gray
      ctx.strokeStyle = wallPatternRef.current || '#666';
      ctx.lineWidth = 10;
      ctx.stroke(wallsPathRef.current);
      ctx.restore();
      // Disable shadows for door outlines above rooftops
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 10;
      doors.forEach((door) => {
        if (openDoors.has(door.id)) return;
        ctx.beginPath();
        ctx.moveTo(door.x1, door.y1);
        ctx.lineTo(door.x2, door.y2);
        ctx.stroke();
      });
      // Snap points for doors
      ctx.fillStyle = '#f1c40f';
      doors.forEach((door) => {
        if (openDoors.has(door.id)) return;
        ctx.beginPath();
        ctx.arc(door.x1, door.y1, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(door.x2, door.y2, 6, 0, Math.PI * 2);
        ctx.fill();
      });

      // --- Draw deferred rooftops after wall shadows ---
      if (roofRooms.length) {
        ctx.save();
        ctx.setTransform(scale, 0, 0, scale, offset.x, offset.y);
        roofRooms.forEach(room => {
          ctx.beginPath();
          ctx.moveTo(room[0].x, room[0].y);
          room.slice(1).forEach(pt => ctx.lineTo(pt.x, pt.y));
          ctx.closePath();
          ctx.save();
          ctx.globalAlpha = timeOfDay === 'day' ? 1 : 0.6;
          if (useHighResTextures && rooftopPatternRef.current) {
            ctx.fillStyle = rooftopPatternRef.current;
          } else {
            // solid fallback for rooftops at low LOD
            ctx.fillStyle = '#888';
          }
          ctx.fill();
          ctx.restore();
        });
        ctx.restore();
      }

      // Reset shadow and stroke settings after drawing doors
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      ctx.lineWidth = 10;
      
      // Reset shadow settings after drawing walls
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;  

      if (activeWall) {
        ctx.lineWidth = selectedTool === 'door' ? 6 : 10;
        if (selectedTool === 'wall') {
          // Use cached wall texture pattern for performance
          const pattern = wallPatternRef.current;
          ctx.strokeStyle = pattern ? pattern : '#666';
        } else {
          ctx.strokeStyle = selectedTool === 'door' ? '#000' : '#666';
        }
        ctx.beginPath();
        ctx.moveTo(activeWall.x1, activeWall.y1);
        ctx.lineTo(activeWall.x2, activeWall.y2);
        ctx.stroke();
      }


      


// Render all items (trees, decorations, other items) sorted by their y coordinate
    const sortedItems = [...items].sort((a, b) => a.y - b.y);
    const itemsInFog = sortedItems.filter(item =>
      // not seen by any token
      !tokens.some(t => isPointInPolygon(item.x, item.y, tokenVisibilityPolygons[t.id]))
    );
    const itemsOutFog = sortedItems.filter(item =>
      // seen by at least one token
      tokens.some(t => isPointInPolygon(item.x, item.y, tokenVisibilityPolygons[t.id]))
    );

     
    function drawSprite(
      ctx: CanvasRenderingContext2D,
      texture: HTMLImageElement,
      frame: number,
      cols: number,
      rows: number,
      x: number,
      y: number,
      scale: number = 1
    ) {
      const frameWidth = texture.width / cols;
      const frameHeight = texture.height / rows;
      const frameX = frame % cols;
      const frameY = Math.floor(frame / cols);
      ctx.drawImage(
        texture,
        frameX * frameWidth,
        frameY * frameHeight,
        frameWidth,
        frameHeight,
        x - (frameWidth * scale) / 2,
        y - (frameHeight * scale) / 2,
        frameWidth * scale,
        frameHeight * scale
      );
    }
    /**
     * Reduce the number of points in a polygon.
     * @param points original polygon points
     * @param epsilon tolerance (larger = more simplification)
     */
   

    // Draw items that are in fog (underneath)
    itemsInFog.forEach((item) => {
      // Don’t draw the original while dragging this item
      if (pickedUpTokenId === item.id) return;
      // If the item is in a sealed room...
          if (isInSealedRoom(item.x, item.y, polygons, tokens, doors, openDoors)) {
              if (
                sealedOverrideTypes.includes(item.type)
                && roomHasOpenDoor(item.x, item.y, polygons, doors, openDoors)
              ) {
                // Continue…
              } else {
                return; // do not render
              }
            }
      // Render any new icon dropped into assets/icons/
      const iconImg = iconElements[item.type];
      if (iconImg) {
        const s = item.scale ?? 1;
        const w = iconImg.width * s;
        const h = iconImg.height * s;
        ctx.drawImage(iconImg, item.x - w / 2, item.y - h / 2, w, h);
        return; // skip the old draw logic
      }

      // Fog check removed: all items and decorations are always rendered, even under fog

      const texture = item.type === 'table'
        ? textures['tableSprite']
        : item.type === 'bar'
          ? textures['barSprite']
          : textures[item.type];
      if (!texture || !texture.complete) return;

      if (item.type === 'tree') {
        const texture = textures.tree;
        if (!texture || !texture.complete) return;
        const cols = 4, rows = 1;
        const frame = Math.floor(performance.now() / 200) % (cols * rows);
        drawSprite(ctx, texture, frame, cols, rows, item.x, item.y, item.scale ?? 1);
      } else if (item.type === 'campfireon') {
        const texture = textures.campfireon;
        if (!texture || !texture.complete) return;
        const cols = 3, rows = 1;
        const frame = Math.floor(performance.now() / 200) % (cols * rows);
        drawSprite(ctx, texture, frame, cols, rows, item.x, item.y, item.scale ?? 0.2);
      } else if (['mushroom', 'rock', 'bush', 'bone1', 'bone2', 'cactus', 'campfireon'].includes(item.type)) {
        // Draw decoration items with fixed dimensions
        const scale = item.scale ?? 1;
        const width = 30;
        const height = 30;
        ctx.drawImage(texture, item.x - (width * scale) / 2, item.y - (height * scale) / 2, width * scale, height * scale);
      } else if (['chest', 'bed', 'chair', 'table', 'bookshelf', 'bar', 'rug', 'barrel', 'column', 'pillar', 'statue', 'shopback', 'sticker'].includes(item.type)) {
        ctx.save();
        ctx.translate(item.x, item.y);
        ctx.rotate((item.rotation || 0) * Math.PI / 180); 
        switch (item.type) {
          case 'chest':
            drawSprite(ctx, textures['chestSprite']!, item.frame ?? 0, 12, 8, 0, 0, item.scale ?? 1);
            break;
          case 'bed':
            drawSprite(ctx, textures['bed']!, item.frame ?? 0, 3, 1, 0, 0, item.scale ?? 1);
            break;
          case 'chair':
            drawSprite(ctx, textures['chairSprite']!, item.frame ?? 0, 4, 1, 0, 0, item.scale ?? 1);
            break;
          case 'table':
            drawSprite(ctx, textures['tableSprite']!, item.frame ?? 0, 2, 1, 0, 0, item.scale ?? 1);
            break;
          case 'barrel':
            drawSprite(ctx, textures['barrel']!, item.frame ?? 0, 1, 1, 0, 0, item.scale ?? 1);
            break;
          case 'bookshelf':
            drawSprite(ctx, textures['bookshelf']!, item.frame ?? 0, 1, 1, 0, 0, item.scale ?? 1);
            break;
          case 'column':
            drawSprite(ctx, textures['column']!, item.frame ?? 0, 1, 1, 0, 0, item.scale ?? 1);
            break;
          case 'pillar':
            drawSprite(ctx, textures['pillar']!, item.frame ?? 0, 1, 1, 0, 0, item.scale ?? 1);
            break;
          case 'rug':
            drawSprite(ctx, textures['rug']!, item.frame ?? 0, 1, 1, 0, 0, item.scale ?? 1);
            break;
          case 'statue':
              drawSprite(ctx, textures['statue']!, item.frame ?? 0, 1, 1, 0, 0, item.scale ?? 1);
              break;
          case 'shopback':
                drawSprite(ctx, textures['shopback']!, item.frame ?? 0, 1, 1, 0, 0, item.scale ?? 1);
                break;
                case 'sticker':
                  drawSprite(ctx, textures['sticker']!, item.frame ?? 0, 1, 1, 0, 0, item.scale ?? 1);
                  break;      
          
          case 'bar':
            drawSprite(ctx, textures['barSprite']!, item.frame ?? 0, 3, 1, 0, 0, item.scale ?? 1);
            break;
        }
        ctx.restore();
      }
    });
      // Draw every sticker on top of items and roofs
      renderStickers(ctx, scale, offset, stickers);

    // Draw the item being dragged on top at its temporary position
    if (movingToken.current && selectedTool === 'hand' && pickedUpTokenId) {
      const dragItem = items.find(i => i.id === pickedUpTokenId);
      if (dragItem) {
        ctx.save();
        ctx.globalAlpha = 0.7;
        if (dragItem.type === 'tree') {
          const texture = textures.tree!;
          const cols = 4, rows = 1;
          const frame = Math.floor(performance.now() / 200) % (cols * rows);
          drawSprite(
            ctx,
            texture,
            frame,
            cols,
            rows,
            movingToken.current.x,
            movingToken.current.y,
            dragItem.scale ?? 1
          );
        } else if (dragItem.type === 'table') {
          const texture = textures['tableSprite']!;
          drawSprite(
            ctx,
            texture,
            dragItem.frame ?? 0,
            2,
            1,
            movingToken.current.x,
            movingToken.current.y,
            dragItem.scale ?? 1
          );
        } else if (dragItem.type === 'bar') {
          const texture = textures['barSprite']!;
          drawSprite(
            ctx,
            texture,
            dragItem.frame ?? 0,
            3,
            1,
            movingToken.current.x,
            movingToken.current.y,
            dragItem.scale ?? 1
          );
        } else if (dragItem.type === 'chest') {
          const texture = textures['chestSprite']!;
          drawSprite(
            ctx,
            texture,
            dragItem.frame ?? 0,
            12,
            8,
            movingToken.current.x,
            movingToken.current.y,
            dragItem.scale ?? 1
          );
        } else if (dragItem.type === 'chair') {
          const texture = textures['chairSprite']!;
          drawSprite(
            ctx,
            texture,
            dragItem.frame ?? 0,
            4,
            1,
            movingToken.current.x,
            movingToken.current.y,
            dragItem.scale ?? 1
          );
        } else if (dragItem.type === 'bed') {
          const texture = textures['bedSprite']!;
          drawSprite(
            ctx,
            texture,
            dragItem.frame ?? 0,
            3,
            1,
            movingToken.current.x,
            movingToken.current.y,
            dragItem.scale ?? 1
          );
        } else if (dragItem.type === 'campfireon') {
          const texture = textures['campfireon']!;
          const cols = 3, rows = 1;
          const frame = Math.floor(performance.now() / 200) % (cols * rows);
          drawSprite(
            ctx,
            texture,
            frame,
            cols,
            rows,
            movingToken.current.x,
            movingToken.current.y,
            dragItem.scale ?? 0.2
          );
        } else {
          const texture = textures[dragItem.type];
          if (texture && texture.complete) {
            const imgW = ['mushroom','rock'].includes(dragItem.type)
                ? 30
                : texture.width * (dragItem.scale ?? 1);
            const imgH = ['mushroom','rock'].includes(dragItem.type)
                ? 30
                : texture.height * (dragItem.scale ?? 1);
            ctx.drawImage(
              texture,
              movingToken.current.x - imgW / 2,
              movingToken.current.y - imgH / 2,
              imgW,
              imgH
            );
          }
        }
        ctx.restore();
      }
    }
      
ctx.restore();



      
if (fogEnabled && fogCanvas) {
  const fogCtx = fogCanvas.getContext('2d');
  if (!fogCtx) return;

  // clear and darken with gradual day→night transition
  fogCtx.clearRect(0, 0, fogCanvas.width, fogCanvas.height);
  // Interpolate between 6:00 (day) and 23:00 (night)
  const fogMinHour = 6, fogMaxHour = 23;
  const fogClamped = Math.min(Math.max(timeHour, fogMinHour), fogMaxHour);
  const fogT = (fogClamped - fogMinHour) / (fogMaxHour - fogMinHour);
  // Interpolate fog color
  const r = 0;
  const g = 1 * fogT;
  const b = 11 * fogT;
  const alpha = 0.6 + (0.2 * fogT);
  fogCtx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
  fogCtx.globalCompositeOperation = 'source-over';
  fogCtx.fillRect(0, 0, fogCanvas.width, fogCanvas.height);

  // now set up for cutting holes
  fogCtx.globalCompositeOperation = 'destination-out';

  // 1) Shared data
  const resolution = 10;
  // Token field-of-view shrinks from 1200 at 6:00 to 100 at 23:00
  const visMinHour = 6, visMaxHour = 23;
  const visClamped = Math.min(Math.max(timeHour, visMinHour), visMaxHour);
  const visT = (visClamped - visMinHour) / (visMaxHour - visMinHour);
  const maxRadius = 1200, minRadius = 100;
  const radiusToken = maxRadius * (1 - visT) + minRadius * visT;
  // Only tokens reveal fog now
  const allWalls     = [...walls, ...doors.filter(d => !openDoors.has(d.id))];
  const endpoints: { x: number; y: number }[] = [];
  allWalls.forEach(w =>
    endpoints.push({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 })
  );

  // 2) Build sources array with only tokens
  const visionSources = tokens.map(t => ({ x: t.x, y: t.y, radius: radiusToken }));

  // 3) Cast rays once for every source
  visionSources.forEach(({ x: vx, y: vy, radius }) => {
    const rays: { x: number; y: number }[] = [];
    const seen = new Set<number>();
    const jitter = 0.0002;

    const addRay = (angle: number) => {
      const key = Math.round(angle / jitter);
      if (seen.has(key)) return;
      seen.add(key);

      let rx = vx + radius * Math.cos(angle);
      let ry = vy + radius * Math.sin(angle);
      for (const w of allWalls) {
        const hit = getIntersection(vx, vy, rx, ry, w.x1, w.y1, w.x2, w.y2);
        if (hit) { rx = hit.x; ry = hit.y; }
      }
      rays.push({ x: rx, y: ry });
    };

    // shoot toward each wall endpoint
    endpoints.forEach(pt => {
      const ang = Math.atan2(pt.y - vy, pt.x - vx);
      addRay(ang - jitter);
      addRay(ang);
      addRay(ang + jitter);
    });
    // plus a full circle
    for (let a = 0; a < 2 * Math.PI; a += (2 * Math.PI) / resolution) {
      addRay(a);
    }

    if (rays.length < 3) return;
    rays.sort((A, B) =>
      Math.atan2(A.y - vy, A.x - vx) - Math.atan2(B.y - vy, B.x - vx)
    );

    fogCtx.beginPath();
    fogCtx.moveTo(rays[0].x * scale + offset.x, rays[0].y * scale + offset.y);
    for (let i = 1; i < rays.length; i++) {
      fogCtx.lineTo(rays[i].x * scale + offset.x, rays[i].y * scale + offset.y);
    }
    fogCtx.closePath();
    fogCtx.fill();
  });

  // finally, draw that to the main canvas
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(fogCanvas, 0, 0);
  ctx.restore();
  
}

// Draw items visible to vision above the fog
ctx.save();
ctx.translate(offset.x, offset.y);
ctx.scale(scale, scale);

itemsOutFog.forEach((item) => {
  // Don’t draw the original while dragging this item
  if (pickedUpTokenId === item.id) return;
  // If the item is in a sealed room...
      if (isInSealedRoom(item.x, item.y, polygons, tokens, doors, openDoors)) {
          if (
            sealedOverrideTypes.includes(item.type)
            && roomHasOpenDoor(item.x, item.y, polygons, doors, openDoors)
          ) {
            // Continue…
          } else {
            return; // do not render
          }
        }
  // Render any new icon dropped into assets/icons/
  const iconImg = iconElements[item.type];
  if (iconImg) {
    const s = item.scale ?? 1;
    const w = iconImg.width * s;
    const h = iconImg.height * s;
    ctx.drawImage(iconImg, item.x - w / 2, item.y - h / 2, w, h);
    return; // skip the old draw logic
  }

  // Fog check removed: all items and decorations are always rendered, even under fog

  const texture = item.type === 'table'
    ? textures['tableSprite']
    : item.type === 'bar'
      ? textures['barSprite']
      : textures[item.type];
  if (!texture || !texture.complete) return;

  if (item.type === 'tree') {
    const texture = textures.tree!;
    const cols = 4, rows = 1;
    const frame = Math.floor(performance.now() / 200) % (cols * rows);
    drawSprite(ctx, texture, frame, cols, rows, item.x, item.y, item.scale ?? 1);
  } else if (item.type === 'campfireon') {
    const texture = textures.campfireon!;
    const cols = 3, rows = 1;
    const frame = Math.floor(performance.now() / 200) % (cols * rows);
    drawSprite(ctx, texture, frame, cols, rows, item.x, item.y, item.scale ?? 0.2);
  } else if (['mushroom', 'rock', 'bush', 'bone1', 'bone2', 'cactus', 'campfireon'].includes(item.type)) {
    // Draw decoration items with fixed dimensions
    const scale = item.scale ?? 1;
    const width = 30;
    const height = 30;
    ctx.drawImage(texture, item.x - (width * scale) / 2, item.y - (height * scale) / 2, width * scale, height * scale);
  } else if (['chest', 'bed', 'chair', 'table', 'bookshelf', 'bar', 'rug', 'barrel', 'column', 'pillar', 'statue', 'shopback', 'sticker'].includes(item.type)) {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate((item.rotation || 0) * Math.PI / 180);
    switch (item.type) {
      case 'chest':
        drawSprite(ctx, textures['chestSprite']!, item.frame ?? 0, 12, 8, 0, 0, item.scale ?? 1);
        break;
      case 'bed':
        drawSprite(ctx, textures['bed']!, item.frame ?? 0, 3, 1, 0, 0, item.scale ?? 1);
        break;
      case 'chair':
        drawSprite(ctx, textures['chairSprite']!, item.frame ?? 0, 4, 1, 0, 0, item.scale ?? 1);
        break;
      case 'table':
        drawSprite(ctx, textures['tableSprite']!, item.frame ?? 0, 2, 1, 0, 0, item.scale ?? 1);
        break;
      case 'barrel':
        drawSprite(ctx, textures['barrel']!, item.frame ?? 0, 1, 1, 0, 0, item.scale ?? 1);
        break;
      case 'bookshelf':
        drawSprite(ctx, textures['bookshelf']!, item.frame ?? 0, 1, 1, 0, 0, item.scale ?? 1);
        break;
      case 'column':
        drawSprite(ctx, textures['column']!, item.frame ?? 0, 1, 1, 0, 0, item.scale ?? 1);
        break;
      case 'pillar':
        drawSprite(ctx, textures['pillar']!, item.frame ?? 0, 1, 1, 0, 0, item.scale ?? 1);
        break;
      case 'rug':
        drawSprite(ctx, textures['rug']!, item.frame ?? 0, 1, 1, 0, 0, item.scale ?? 1);
        break;
      case 'statue':
        drawSprite(ctx, textures['statue']!, item.frame ?? 0, 1, 1, 0, 0, item.scale ?? 1);
        break;
      case 'shopback':
        drawSprite(ctx, textures['shopback']!, item.frame ?? 0, 1, 1, 0, 0, item.scale ?? 1);
        break;
      case 'bar':
        drawSprite(ctx, textures['barSprite']!, item.frame ?? 0, 3, 1, 0, 0, item.scale ?? 1);
        break;
        case 'sticker':
        drawSprite(ctx, textures['sticker']!, item.frame ?? 0, 3, 1, 0, 0, item.scale ?? 1);
        break;
    }
    ctx.restore();
  }
});


ctx.restore();




        
      

      // Draw tokens
      ctx.save();
      ctx.translate(offset.x, offset.y);
      ctx.scale(scale, scale);
      tokens.forEach((token) => {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(token.x, token.y, 10, 0, Math.PI * 2);
        ctx.fill();
      });
      
      enemies.forEach((enemy) => {
        const isVisible = tokens.some(token => {
          const polygon = getCachedVisibility(token.x, token.y, walls, doors, openDoors);
          return isPointInPolygon(enemy.x, enemy.y, polygon);
        });

        if (!isVisible) return;

        ctx.fillStyle = '#e74c3c';
        ctx.beginPath();
        ctx.arc(enemy.x, enemy.y, 10, 0, Math.PI * 2);
        ctx.fill();
      });

      // ————— Time‑of‑day dynamic tint overlay —————
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.4;
      // Key time/color stops
      interface OverlayStop { t: number; c: [number, number, number]; }
      const overlayStops: OverlayStop[] = [
        { t: 6,  c: [255, 200, 150] },  // Sunrise
        { t: 11, c: [255, 255, 255] },  // Midday blue
        { t: 16, c: [255, 180,  60] },  // Golden hour
        { t: 20, c: [ 20,  24,  82] },  // Evening dark blue
        { t: 22, c: [20, 24, 82] },  // Moonlight pale
        { t: 23, c: [ 20,  24,  82] }   // Late night back to dark
      ];
      // Interpolate between stops
      function interpColor(hour: number): [number, number, number] {
        for (let i = 0; i < overlayStops.length - 1; i++) {
          const cur = overlayStops[i], next = overlayStops[i+1];
          if (hour >= cur.t && hour <= next.t) {
            const f = (hour - cur.t) / (next.t - cur.t);
            return [
              cur.c[0] + (next.c[0] - cur.c[0]) * f,
              cur.c[1] + (next.c[1] - cur.c[1]) * f,
              cur.c[2] + (next.c[2] - cur.c[2]) * f
            ];
          }
        }
        return overlayStops[overlayStops.length - 1].c;
      }
      const [r, g, b] = interpColor(timeHour);
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();

      // Skip rendering discoveredPositions to make them completely transparent
      ctx.restore();



    if (selectedTool === 'wall' || selectedTool === 'door') {
        ctx.save();
        ctx.translate(offset.x, offset.y);
        ctx.scale(scale, scale);
        ctx.fillStyle = '#f1c40f';
        walls.forEach((wall) => {
          ctx.beginPath();
          ctx.arc(wall.x1, wall.y1, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(wall.x2, wall.y2, 6, 0, Math.PI * 2);
          ctx.fill();
        });
        if (activeWall) {
          ctx.beginPath();
          ctx.arc(activeWall.x1, activeWall.y1, 6, 0, Math.PI * 2);
          ctx.fill();
        }
        renderStickers(ctx, scale, offset, stickers);

ctx.restore();
      }
    };
    

    let animationFrameId: number;
    const render = () => {
      draw();
      animationFrameId = requestAnimationFrame(render);
    };
    render();

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(animationFrameId);
    };
  }, [
    tokens,
    walls,
    doors,
    lights,
    offset.x,
    offset.y,
    scale,
    polygons,
    activeWall,
    selectedTool,
    floorColor,
    setActionHistory,
    pickedUpTokenId,
    enemies,
    fogEnabled,
    items,
    openDoors,
    textures,
    timeHour,
    timeOfDay,
    currentFloor,
    floorTextures,
    terrain      // <-- add this
    
  ]);
  

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useEffect(() => {
    const handleUndo = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();  // stop browser's default undo

        setActionHistory(prev => {
          // clone history to avoid mutating state directly
          const history = [...prev];
          const last = history.pop();
          if (!last) return history;

          if (last.type === 'add_token') {
            setTokens(tokens => tokens.filter(t => t.id !== last.token.id));
          } else if (last.type === 'add_wall') {
            setWalls(walls => walls.filter(w => w.id !== last.wall.id));
          } else if (last.type === 'add_door') {
            setDoors(doors => doors.filter(d => d.id !== last.door.id));
          } else if (last.type === 'move_endpoint') {
            setWalls(walls => walls.map(w => {
              if (w.id !== last.wallId) return w;
              if (last.endpoint === 'x1y1') return { ...w, x1: last.previous.x, y1: last.previous.y };
              if (last.endpoint === 'x2y2') return { ...w, x2: last.previous.x, y2: last.previous.y };
              return w;
            }));
          } else if (last.type === 'add_light') {
            setLights(lights => lights.filter(l => l.id !== last.light.id));
          } else if (last.type === 'add_item') {
            setItems(items => items.filter(i => i.id !== last.item.id));
          } else if (last.type === 'paint') {
            setFloorTextures(prev => {
              const next = { ...prev };
              last.cells.forEach((cell: string, i: number) => {
                const prevTex = last.previous[i];
                if (prevTex === undefined) delete next[cell];
                else next[cell] = prevTex;
              });
              return next;
            });
          } else if (last.type === 'terrain') {
            setTerrain(prev => {
              const next = { ...prev };
              last.cells.forEach((cell: string, i: number) => {
                const prevHeight = last.previous[i];
                if (prevHeight === undefined) delete next[cell];
                else next[cell] = prevHeight;
              });
              
              return next;
            });
          }

          return history;  // new history without the undone action
        });

        return;  // exit early after handling undo
      }
    };

    

    window.addEventListener('keydown', handleUndo);
    return () => window.removeEventListener('keydown', handleUndo);
  }, [setActionHistory]);

  useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.code === 'ArrowUp') {
          setCurrentFloor(2);
        } else if (e.code === 'ArrowDown') {
          setCurrentFloor(1);
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    // Door face click detection: toggle open/close when clicking the extrusion
    {
      const rect = canvasRef.current!.getBoundingClientRect();
      const worldX = (e.clientX - rect.left - offset.x) / scale;
      const worldY = (e.clientY - rect.top - offset.y) / scale;
      const extrudeHeight = 60;      // must match the height used in draw
      const sideExtrude = gridSize / 50;
      for (const d of doors) {
        if (d.y1 === d.y2 && 
            worldY >= d.y1 && worldY <= d.y1 + extrudeHeight &&
            worldX >= d.x1 - sideExtrude && worldX <= d.x2 + sideExtrude) {
          setOpenDoors(prev => {
            const next = new Set(prev);
            if (next.has(d.id)) next.delete(d.id);
            else next.add(d.id);
            return next;
          });
          return; // consume click
        }
      }
    }
  // Alt-click to rotate items on desktop
  if (e.altKey && selectedTool === 'hand') {
    const rect = canvasRef.current!.getBoundingClientRect();
    const worldX = (e.clientX - rect.left - offset.x) / scale;
    const worldY = (e.clientY - rect.top - offset.y) / scale;
    const hit = items.find(i => Math.hypot(i.x - worldX, i.y - worldY) < 12);
    const rotatable = ['chest','bed','chair','table','bar'];
    if (hit && rotatable.includes(hit.type)) {
      setItems(prev =>
        prev.map(item => {
          if (item.id !== hit.id) return item;
          switch (item.type) {
            case 'chest':
              return { ...item, frame: item.frame === 49 ? 0 : 49 };
            case 'bed':
              return { ...item, frame: ((item.frame || 0) + 1) % 3 };
            case 'chair':
              return { ...item, frame: ((item.frame || 0) + 1) % 4 };
            case 'table':
              return { ...item, frame: ((item.frame || 0) + 1) % 2 };
            case 'bar':
              return { ...item, frame: ((item.frame || 0) + 1) % 3 };
            default:
              return item;
          }
        })
      );
    }
    return;
  }
  // Spacebar-held: always pan regardless of tool
  if (spacePressed) {
    isPanning.current = true;
    lastPan.current = { x: e.clientX, y: e.clientY };
    return;
  }
  if (selectedTool === 'terrain' && e.button === 0) {
    // start recording this drag for undo
currentTerrainAction.current = { cells: [], previous: [] };
    const rect = canvasRef.current!.getBoundingClientRect();
    const rawX = (e.clientX - rect.left - offset.x) / scale;
    const rawY = (e.clientY - rect.top  - offset.y) / scale;
    const half = (brushSize - 1) / 2;
    const startX = Math.round(rawX / gridSize - half) * gridSize;
    const startY = Math.round(rawY / gridSize - half) * gridSize;
    const cells: string[] = [];
    for (let dx = 0; dx < brushSize; dx++) {
      for (let dy = 0; dy < brushSize; dy++) {
        const x = startX + dx * gridSize;
        const y = startY + dy * gridSize;
        cells.push(`${x},${y}`);
      }
    }
    setTerrain(prev => {
      const next = { ...prev };
      cells.forEach(key => {
        // record for undo, only once per cell
if (currentTerrainAction.current && !currentTerrainAction.current.cells.includes(key)) {
  currentTerrainAction.current.cells.push(key);
  currentTerrainAction.current.previous.push(prev[key]);
}
        const curr = prev[key] || 0;
        if (e.altKey) {
          // Gradually relevel toward zero
          next[key] = curr > 0
            ? Math.max(0, curr - 1)
            : curr < 0
              ? Math.min(0, curr + 1)
              : 0;
        } else {
          next[key] = Math.max(-5, Math.min(2, curr + (e.shiftKey ? -1 : 1)));
        }
      });
      return next;
    });
    isTerrainDrawing.current = true;
    return;
  }
  // Paintbrush: start painting on mouse down
  if (selectedTool === 'paint') {
    drawingPaint.current = true;
    currentPaintAction.current = { cells: [], previous: [] };

    const rect = canvasRef.current!.getBoundingClientRect();
    const rawX = (e.clientX - rect.left - offset.x) / scale;
    const rawY = (e.clientY - rect.top - offset.y) / scale;
    const half = (brushSize - 1) / 2;
    const gridX = Math.round(rawX / gridSize - half) * gridSize;
    const gridY = Math.round(rawY / gridSize - half) * gridSize;

    const cells: string[] = [];
    for (let dx = 0; dx < brushSize; dx++) {
      for (let dy = 0; dy < brushSize; dy++) {
        cells.push(`${gridX + dx * gridSize},${gridY + dy * gridSize}`);
      }
    }

    setFloorTextures(prev => {
      const next = { ...prev };
      cells.forEach(key => {
        // record once per cell for undo
        if (currentPaintAction.current && !currentPaintAction.current.cells.includes(key)) {
          currentPaintAction.current.cells.push(key);
          currentPaintAction.current.previous.push(prev[key]);
        }
        // apply paint
        next[key] = paintTexture;
      });
      return next;
    });

    return;
  }
    if (selectedTool === 'token' || selectedTool === 'hand' || selectedTool === 'enemy') {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const mouseX = (e.clientX - rect.left - offset.x) / scale;
      const mouseY = (e.clientY - rect.top - offset.y) / scale;
    
    for (const token of tokens) {
      const dx = token.x - mouseX;
      const dy = token.y - mouseY;
      if (Math.sqrt(dx * dx + dy * dy) < 12) {
        movingToken.current = { ...token };
        setPickedUpTokenId(token.id);
        return;
      }

    }
    if (selectedTool === 'hand') {
      for (const enemy of enemies) {
        const dx = enemy.x - mouseX;
        const dy = enemy.y - mouseY;
        if (Math.sqrt(dx * dx + dy * dy) < 12) {
          movingToken.current = { ...enemy };
          setPickedUpTokenId(enemy.id);
          return;
        }
      }
      for (const item of items) {
        const dx = item.x - mouseX;
        const dy = item.y - mouseY;
        if (Math.sqrt(dx * dx + dy * dy) < 12) {
          movingToken.current = { ...item };
          setPickedUpTokenId(item.id);
          itemDragStartPos.current = { x: mouseX, y: mouseY };
          return;
        }
      }
      for (const light of lights) {
        const dx = light.x - mouseX;
        const dy = light.y - mouseY;
        if (Math.sqrt(dx * dx + dy * dy) < 12) {
          movingToken.current = { ...light };
          setPickedUpTokenId(light.id);
          return;
        }
      }
    }
    }
    didPan.current = false; // Reset didPan on mouse down

    if (e.metaKey || e.ctrlKey) {
      if (selectedTool === 'wall') {
        const x = (e.clientX - canvasRef.current!.getBoundingClientRect().left - offset.x) / scale;
        const y = (e.clientY - canvasRef.current!.getBoundingClientRect().top - offset.y) / scale;

        for (const wall of walls) {
          const points = [
            { x: wall.x1, y: wall.y1, endpoint: 'x1y1' as const },
            { x: wall.x2, y: wall.y2, endpoint: 'x2y2' as const },
          ];
          for (const pt of points) {
            const dx = pt.x - x;
            const dy = pt.y - y;
            if (Math.sqrt(dx * dx + dy * dy) < 12) {
              setDraggedEndpoint({ wallId: wall.id, endpoint: pt.endpoint });
              return;
            }
          }
        }
      }
    } else if (selectedTool === 'wall') {
      const x = (e.clientX - canvasRef.current!.getBoundingClientRect().left - offset.x) / scale;
      const y = (e.clientY - canvasRef.current!.getBoundingClientRect().top - offset.y) / scale;
 
      const gridX = Math.round(x / gridSize) * gridSize;
      const gridY = Math.round(y / gridSize) * gridSize;

      setActiveWall({
        id: Date.now().toString(),
        x1: gridX,
        y1: gridY,
        x2: gridX,
        y2: gridY,
      });
      isPanning.current = false;


    } else if (selectedTool === 'door') {
      const x = (e.clientX - canvasRef.current!.getBoundingClientRect().left - offset.x) / scale;
      const y = (e.clientY - canvasRef.current!.getBoundingClientRect().top - offset.y) / scale;
 
      const gridX = Math.round(x / gridSize) * gridSize;
      const gridY = Math.round(y / gridSize) * gridSize;
 
      setActiveWall({
        id: Date.now().toString(),
        x1: gridX,
        y1: gridY,
        x2: gridX,
        y2: gridY,
      });
      isPanning.current = false;
      skipDoorDrag.current = true;
      return;
    }
  };


  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    // If dragging an item and dropped near the item-tool area on mobile, remove it
    if (pickedUpTokenId && movingToken.current && items.some(i => i.id === pickedUpTokenId)) {
      const { clientY } = e;
      const toolbarAreaHeight = 100; // px from bottom of screen
      if (clientY > window.innerHeight - toolbarAreaHeight) {
        setItems(prev => prev.filter(i => i.id !== pickedUpTokenId));
        setActionHistory(hist => [...hist, { type: 'remove_item', itemId: pickedUpTokenId }]);
        movingToken.current = null;
        setPickedUpTokenId(null);
        return;
      }
    }
    if (selectedTool === 'terrain' && isTerrainDrawing.current) {
      isTerrainDrawing.current = false;
      const action = currentTerrainAction.current;
      if (action && action.cells.length) {
        setActionHistory(hist => [
          ...hist,
          { type: 'terrain', cells: action.cells.slice(), previous: action.previous.slice() }
        ]);
      }
      currentTerrainAction.current = null;
      return;
    }
    if (selectedTool === 'paint' && drawingPaint.current) {
      drawingPaint.current = false;
      const action = currentPaintAction.current;
      if (action && action.cells.length) {
        setActionHistory(hist => [
          ...hist,
          { type: 'paint', cells: action.cells.slice(), previous: action.previous.slice() }
        ]);
      }
      currentPaintAction.current = null;
      return;  // stop here for paint tool
    }

    // If a single-click door was placed, skip the drag-based door logic
    if (skipDoorDrag.current) {
      skipDoorDrag.current = false;
      setActiveWall(null);
      return;
    }
    isPanning.current = false; // End panning
    if (pickedUpTokenId && movingToken.current) {
      const { x, y } = movingToken.current;
      if (tokens.some(t => t.id === pickedUpTokenId)) {
        setTokens(prev =>
          prev.map(t =>
            t.id === pickedUpTokenId ? { ...t, x, y } : t
          )
        );
      } else if (enemies.some(e => e.id === pickedUpTokenId)) {
        setEnemies(prev =>
          prev.map(e =>
            e.id === pickedUpTokenId ? { ...e, x, y } : e
          )
        );
      } else if (items.some(i => i.id === pickedUpTokenId)) {
        setItems(prev =>
          prev.map(i =>
            i.id === pickedUpTokenId ? { ...i, x, y } : i
          )
        );
      } else if (lights.some(l => l.id === pickedUpTokenId)) {
        setLights(prev =>
          prev.map(l =>
            l.id === pickedUpTokenId ? { ...l, x, y } : l
          )
        );
      }
      movingToken.current = null;
      setPickedUpTokenId(null);
      return;
    }
    if (draggedEndpoint) {
      setDraggedEndpoint(null);
      return;
    }
    if ((selectedTool === 'wall' || selectedTool === 'door') && activeWall) {
      if (selectedTool === 'wall') {
        // Snap endpoints together if they are within snap distance
        if (Math.hypot(activeWall.x2 - activeWall.x1, activeWall.y2 - activeWall.y1) < 12) {
          activeWall.x2 = activeWall.x1;
          activeWall.y2 = activeWall.y1;
        }
        setWalls((prev) => {
          const updated = [...prev, activeWall];
          setActionHistory((hist) => [...hist, { type: 'add_wall', wall: activeWall }]);
          return updated;
        });
      } else if (selectedTool === 'door') {
        // Update walls to remove only the segment that will be occupied by the door.
        setWalls((prevWalls) => {
          const updatedWalls: Wall[] = [];
      
          for (const w of prevWalls) {
            // 1. Calculate wall's direction vector
            const dx = w.x2 - w.x1;
            const dy = w.y2 - w.y1;
            const wallLenSq = dx * dx + dy * dy;
      
            // 2. Projection helper: find t along the wall
            const proj = (x: number, y: number): number => {
              return ((x - w.x1) * dx + (y - w.y1) * dy) / wallLenSq;
            };
      
            // 3. Determine t-values for the door endpoints
            const t1 = proj(activeWall.x1, activeWall.y1);
            const t2 = proj(activeWall.x2, activeWall.y2);
            const minT = Math.min(t1, t2);
            const maxT = Math.max(t1, t2);
      
            // 4. Collinearity check via cross product
            const cross = Math.abs(dx * (activeWall.y2 - activeWall.y1) - dy * (activeWall.x2 - activeWall.x1));
            const doorSameLine = cross < 0.01;
      
            // 5. Overlap in [0,1]: means the door endpoints lie within this wall segment
            const doorWithinWall = minT < 1 && maxT > 0;
      
            // 6. Bounding box overlap: ensures we only cut the single wall that physically overlaps
            const boxesOverlap = boundingOverlap(
              w.x1, w.y1, w.x2, w.y2,
              activeWall.x1, activeWall.y1, activeWall.x2, activeWall.y2
            );
      
            // 7. If all checks pass, trim out the door portion
            if (doorSameLine && doorWithinWall && boxesOverlap) {
              // Segment before door
              if (minT > 0) {
                const segmentBefore: Wall = {
                  id: Date.now().toString() + '_1',
                  x1: w.x1,
                  y1: w.y1,
                  x2: w.x1 + dx * Math.max(0, minT),
                  y2: w.y1 + dy * Math.max(0, minT),
                };
                updatedWalls.push(segmentBefore);
              }
              // Segment after door
              if (maxT < 1) {
                const segmentAfter: Wall = {
                  id: Date.now().toString() + '_2',
                  x1: w.x1 + dx * Math.min(1, maxT),
                  y1: w.y1 + dy * Math.min(1, maxT),
                  x2: w.x2,
                  y2: w.y2,
                };
                updatedWalls.push(segmentAfter);
              }
            } else {
              // Keep the wall as-is
              updatedWalls.push(w);
            }
          }
 
          return updatedWalls;
        });
 
        setDoors((prev) => {
          const updated = [...prev, activeWall];
          setActionHistory((hist) => [...hist, { type: 'add_door', door: activeWall }]);
          return updated;
        });
      }
      setActiveWall(null);
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (selectedTool === 'terrain' && isTerrainDrawing.current) {
      const rect = canvasRef.current!.getBoundingClientRect();
      const rawX = (e.clientX - rect.left - offset.x) / scale;
      const rawY = (e.clientY - rect.top  - offset.y) / scale;
      const half = (brushSize - 1) / 2;
      const startX = Math.round(rawX / gridSize - half) * gridSize;
      const startY = Math.round(rawY / gridSize - half) * gridSize;
      const cells: string[] = [];
      for (let dx = 0; dx < brushSize; dx++) {
        for (let dy = 0; dy < brushSize; dy++) {
          const x = startX + dx * gridSize;
          const y = startY + dy * gridSize;
          cells.push(`${x},${y}`);
        }
      }
      setTerrain(prev => {
        const next = { ...prev };
        cells.forEach(key => {
          // record this cell once for undo
          if (currentTerrainAction.current && !currentTerrainAction.current.cells.includes(key)) {
            currentTerrainAction.current.cells.push(key);
            currentTerrainAction.current.previous.push(prev[key]);
          }
          const curr = prev[key] || 0;
          if (e.altKey) {
            // Gradually relevel toward zero
            next[key] = curr > 0
              ? Math.max(0, curr - 1)
              : curr < 0
                ? Math.min(0, curr + 1)
                : 0;
          } else {
            next[key] = Math.max(-5, Math.min(2, curr + (e.shiftKey ? -1 : 1)));
          }
        });
        return next;
      });
      return;
    }
    if (draggedEndpoint) {
      let x = (e.clientX - canvasRef.current!.getBoundingClientRect().left - offset.x) / scale;
      let y = (e.clientY - canvasRef.current!.getBoundingClientRect().top - offset.y) / scale;

      const targetWall = walls.find(w => w.id === draggedEndpoint.wallId);
      if (!targetWall) return;

      const targetX = draggedEndpoint.endpoint === 'x1y1' ? targetWall.x1 : targetWall.x2;
      const targetY = draggedEndpoint.endpoint === 'x1y1' ? targetWall.y1 : targetWall.y2;

      // Snap to other wall endpoints
      for (const wall of walls) {
        const points = [
          { x: wall.x1, y: wall.y1 },
          { x: wall.x2, y: wall.y2 },
        ];
        for (const pt of points) {
          const dx = pt.x - x;
          const dy = pt.y - y;
          if (Math.sqrt(dx * dx + dy * dy) < 12) {
            x = pt.x;
            y = pt.y;
          }
        }
      }

      x = Math.round(x / gridSize) * gridSize;
      y = Math.round(y / gridSize) * gridSize;

      const threshold = 0.1;
      const isSamePoint = (x1: number, y1: number, x2: number, y2: number) =>
        Math.abs(x1 - x2) < threshold && Math.abs(y1 - y2) < threshold;

      setWalls(prev =>
        prev.map(wall => {
          let newWall = { ...wall };
          if (isSamePoint(wall.x1, wall.y1, targetX, targetY)) {
            newWall.x1 = x;
            newWall.y1 = y;
          }
          if (isSamePoint(wall.x2, wall.y2, targetX, targetY)) {
            newWall.x2 = x;
            newWall.y2 = y;
          }
          return newWall;
        })
      );

      const previous = { x: targetX, y: targetY };
      setActionHistory((hist) => [...hist, { type: 'move_endpoint', wallId: draggedEndpoint.wallId, endpoint: draggedEndpoint.endpoint, previous }]);
      return;
    }

    if (selectedTool === 'paint' && drawingPaint.current) {
      const rect = canvasRef.current!.getBoundingClientRect();
      const rawX = (e.clientX - rect.left - offset.x) / scale;
      const rawY = (e.clientY - rect.top - offset.y) / scale;
      const half = (brushSize - 1) / 2;
      const gridX = Math.round(rawX / gridSize - half) * gridSize;
      const gridY = Math.round(rawY / gridSize - half) * gridSize;

      const cells: string[] = [];
      for (let dx = 0; dx < brushSize; dx++) {
        for (let dy = 0; dy < brushSize; dy++) {
          cells.push(`${gridX + dx * gridSize},${gridY + dy * gridSize}`);
        }
      }

      setFloorTextures(prev => {
        const next = { ...prev };
        cells.forEach(key => {
          // record once per cell for undo
          if (currentPaintAction.current && !currentPaintAction.current.cells.includes(key)) {
            currentPaintAction.current.cells.push(key);
            currentPaintAction.current.previous.push(prev[key]);
          }
          // apply paint
          next[key] = paintTexture;
        });
        return next;
      });

      return;
    }

    if ((selectedTool === 'wall' || selectedTool === 'door') && activeWall) {
      const x = (e.clientX - canvasRef.current!.getBoundingClientRect().left - offset.x) / scale;
      const y = (e.clientY - canvasRef.current!.getBoundingClientRect().top - offset.y) / scale;

      const gridX = Math.round(x / gridSize) * gridSize;
      const gridY = Math.round(y / gridSize) * gridSize;

      setActiveWall({ ...activeWall, x2: gridX, y2: gridY });

    }

    if (movingToken.current && pickedUpTokenId) {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const mouseX = (e.clientX - rect.left - offset.x) / scale;
      const mouseY = (e.clientY - rect.top - offset.y) / scale;
      movingToken.current.x = mouseX;
      movingToken.current.y = mouseY;
      return;
    }

    if (!isPanning.current || !spacePressed) return;
    didPan.current = true;
    const dx = e.clientX - lastPan.current.x;
    const dy = e.clientY - lastPan.current.y;
    setOffset((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
    lastPan.current = { x: e.clientX, y: e.clientY };
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    
 
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
 
    const mouseX = (e.clientX - rect.left - offset.x) / scale;
    const mouseY = (e.clientY - rect.top - offset.y) / scale;
 
    const zoomAmount = e.deltaY < 0 ? 1.1 : 0.9;
    const newScale = Math.max(0.1, Math.min(5, scale * zoomAmount));
 
    setScale(newScale);
    setOffset((prev) => ({
      x: e.clientX - rect.left - mouseX * newScale,
      y: e.clientY - rect.top - mouseY * newScale
    }));
  };

  const handleClick = (e: React.MouseEvent) => {

    
    if (isPanning.current || didPan.current) return;
    if (pickedUpTokenId || movingToken.current) return;

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = (e.clientX - rect.left - offset.x) / scale;
    const y = (e.clientY - rect.top - offset.y) / scale;
    
    // Single‐click door placement when the Door tool is active
    if (selectedTool === 'door') {
      const clickThreshold = gridSize / 2;
      for (const wall of walls) {
        const dx = wall.x2 - wall.x1;
        const dy = wall.y2 - wall.y1;
        const lenSq = dx * dx + dy * dy;
        if (lenSq === 0) continue;
        const t = ((x - wall.x1) * dx + (y - wall.y1) * dy) / lenSq;
        if (t < 0 || t > 1) continue;
        const projX = wall.x1 + t * dx;
        const projY = wall.y1 + t * dy;
        if (Math.hypot(projX - x, projY - y) > clickThreshold) continue;
        // Build a 2‐grid‐wide door centered at projection
        const doorHalfLen = gridSize;
        const wallLen = Math.sqrt(lenSq);
        const nx = dx / wallLen;
        const ny = dy / wallLen;
        const hx = doorHalfLen * nx;
        const hy = doorHalfLen * ny;
        const newDoor: Wall = {
          id: Date.now().toString(),
          x1: projX - hx,
          y1: projY - hy,
          x2: projX + hx,
          y2: projY + hy,
        };
        
        // Trim out the door segment from existing walls
        setWalls(prevWalls => {
          const updatedWalls: Wall[] = [];
          for (const w of prevWalls) {
            const dx = w.x2 - w.x1;
            const dy = w.y2 - w.y1;
            const wallLenSq = dx * dx + dy * dy;
            if (wallLenSq === 0) {
              updatedWalls.push(w);
              continue;
            }
            const proj = (px: number, py: number) =>
              ((px - w.x1) * dx + (py - w.y1) * dy) / wallLenSq;
            const t1 = proj(newDoor.x1, newDoor.y1);
            const t2 = proj(newDoor.x2, newDoor.y2);
            const minT = Math.min(t1, t2);
            const maxT = Math.max(t1, t2);
            const cross = Math.abs(
              dx * (newDoor.y2 - newDoor.y1) - dy * (newDoor.x2 - newDoor.x1)
            );
            const doorSameLine = cross < 0.01;
            const doorWithinWall = minT < 1 && maxT > 0;
            const boxesOverlap = boundingOverlap(
              w.x1, w.y1, w.x2, w.y2,
              newDoor.x1, newDoor.y1, newDoor.x2, newDoor.y2
            );
            if (doorSameLine && doorWithinWall && boxesOverlap) {
              // segment before door
              if (minT > 0) {
                updatedWalls.push({
                  id: w.id + '_1',
                  x1: w.x1,
                  y1: w.y1,
                  x2: w.x1 + dx * minT,
                  y2: w.y1 + dy * minT,
                });
              }
              // segment after door
              if (maxT < 1) {
                updatedWalls.push({
                  id: w.id + '_2',
                  x1: w.x1 + dx * maxT,
                  y1: w.y1 + dy * maxT,
                  x2: w.x2,
                  y2: w.y2,
                });
              }
            } else {
              updatedWalls.push(w);
            }
          }
          return updatedWalls;
        });
        
        setDoors(prev => {
          setActionHistory(hist => [...hist, { type: 'add_door', door: newDoor }]);
          return [...prev, newDoor];
        });
        return; // stop after placing one door
      }
    }

    if (selectedTool === 'hand') {
            // First, check if a door was clicked.
            for (const door of doors) {
              const midX = (door.x1 + door.x2) / 2;
              const midY = (door.y1 + door.y2) / 2;
              if (Math.hypot(midX - x, midY - y) < 12) {
                setOpenDoors(prev => {
                  const newSet = new Set(prev);
                  if (newSet.has(door.id)) {
                    newSet.delete(door.id);
                  } else {
                    newSet.add(door.id);
                  }
                  return newSet;
                });
                return;
              }
            }
            // (Rotation logic removed)
    }

    if (selectedTool === 'token') {
      const newToken: Token = {
        x,
        y,
        id: Date.now().toString(),
      };
      setTokens((prev) => {
        const updated = [...prev, newToken];
        setActionHistory((hist) => [...hist, { type: 'add_token', token: newToken }]);
        return updated;
      });
    } else if (selectedTool === 'light') {
      const newLight: Light = {
        x,
        y,
        id: Date.now().toString(),
      };
      setLights((prev) => {
        const updated = [...prev, newLight];
        setActionHistory((hist) => [...hist, { type: 'add_light', light: newLight }]);
        return updated;
      });
    }
    else if (selectedTool === 'enemy') {
      const newEnemy: Enemy = {
        x,
        y,
        id: Date.now().toString(),
      };
      setEnemies((prev) => [...prev, newEnemy]);
    }
    else if (selectedTool === 'tree') {
      const newItem: Item = {
        x,
        y,
        id: Date.now().toString(),
        type: 'tree',
        scale: 1,
      };
      setItems((prev) => {
        const updated = [...prev, newItem];
        setActionHistory((hist) => [...hist, { type: 'add_item', item: newItem }]);
        return updated;
      });
    }
    else if (selectedTool === 'item') {
      // Include both furniture and decoration types in one tool
      const decorationTypes = ['mushroom', 'rock', 'bush', 'bone1', 'bone2', 'cactus',  'campfireon',];
      const validTypes = ['chest', 'bed', 'table', 'chair', 'bar', 'barrel', 'rug',  'column', 'pillar', 'bookshelf', 'statue', 'shopback', 'sticker', 'tree', ...decorationTypes];
      // Handle stickers separately by adding to the stickers state
      if (!validTypes.includes(selectedItemType)) {
        const newSticker = {
          id: Date.now().toString(),
          type: selectedItemType,
          x,
          y,
          scale: 1,
        };
        setStickers(prev => [...prev, newSticker]);
        setActionHistory(hist => [...hist, { type: 'new_sticker', sticker: newSticker }]);
        return;
      }
      if (validTypes.includes(selectedItemType)) {
        const newItem: Item = {
          x,
          y,
          id: Date.now().toString(),
          type: selectedItemType,
          // Scale decorations slightly larger by default
          scale: decorationTypes.includes(selectedItemType) ? 1.5 : 1,
          frame: 0
        };
        setItems(prev => {
          const updated = [...prev, newItem];
          setActionHistory(hist => [...hist, { type: 'add_item', item: newItem }]);
          return updated;
        });
      } else {
        console.warn(`Invalid item type selected: ${selectedItemType}`);
      }
    }

    // Placeholder: In the future, add doors/etc to their own state arrays
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = (e.clientX - rect.left - offset.x) / scale;
    const y = (e.clientY - rect.top - offset.y) / scale;

    setTokens((prev) =>
      prev.filter((token) => {
        const dx = token.x - x;
        const dy = token.y - y;
        return Math.sqrt(dx * dx + dy * dy) > 20;
      })
    );
  
    setEnemies((prev) =>
      prev.filter((enemy) => {
        const dx = enemy.x - x;
        const dy = enemy.y - y;
        return Math.sqrt(dx * dx + dy * dy) > 20;
      })
    );
  
    setLights((prev) =>
      prev.filter((light) => {
        const dx = light.x - x;
        const dy = light.y - y;
        return Math.sqrt(dx * dx + dy * dy) > 20;
      })
    );

    setItems((prev) =>
      prev.filter((item) => {
        const dx = item.x - x;
        const dy = item.y - y;
        return Math.sqrt(dx * dx + dy * dy) > 20;
      })
    );
  
    setDoors((prev) =>
      prev.filter((door) => {
        if (openDoors.has(door.id)) return true; // skip open doors
        const midX = (door.x1 + door.x2) / 2;
        const midY = (door.y1 + door.y2) / 2;
        const dx = midX - x;
        const dy = midY - y;
        return Math.sqrt(dx * dx + dy * dy) > 20;
      })
    );

    setWalls((prev) =>
      prev.filter((wall) => {
        const px = x;
        const py = y;
        const x1 = wall.x1;
        const y1 = wall.y1;
        const x2 = wall.x2;
        const y2 = wall.y2;

        const A = px - x1;
        const B = py - y1;
        const C = x2 - x1;
        const D = y2 - y1;

        const dot = A * C + B * D;
        const len_sq = C * C + D * D;
        let param = -1;
        if (len_sq !== 0) param = dot / len_sq;

        let xx, yy;
        if (param < 0) {
          xx = x1;
          yy = y1;
        } else if (param > 1) {
          xx = x2;
          yy = y2;
        } else {
          xx = x1 + param * C;
          yy = y1 + param * D;
        }

        const dx = px - xx;
        const dy = py - yy;
        const distance = Math.sqrt(dx * dx + dy * dy);

        return distance > 10; // threshold to detect a hit on the wall
      })
    );
  };


  const handleSaveMap = async () => {
    const mapData = {
      tokens,
      enemies,
      items,
      walls,
      doors,
      lights,
      floorColor,
      floorTextures,
      terrain,
      noiseSeedState,
    };

    try {
      // Ask user where to save the file
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: 'MastersCanvas.json',
        types: [{
          description: 'JSON Files',
          accept: { 'application/json': ['.json'] }
        }]
      });

      const writable = await handle.createWritable();
      await writable.write(JSON.stringify(mapData, null, 2)); // nicely formatted
      await writable.close();
      alert('Map saved successfully!');
    } catch (err) {
      console.error('Error saving map:', err);
    }
  };
  
  const handleLoadMap = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
  
    const reader = new FileReader();
    reader.onload = () => {
      const contents = reader.result as string;
      const mapData = JSON.parse(contents);
      setTokens(mapData.tokens || []);
      setEnemies(mapData.enemies || []);
      setItems(mapData.items || []);
      setWalls(mapData.walls || []);
      setDoors(mapData.doors || []);
      setLights(mapData.lights || []);
      setFloorColor(mapData.floorColor || 'grey');
      setFloorTextures(mapData.floorTextures || {});
      setTerrain(mapData.terrain || []);
      setNoiseSeed(mapData.noiseSeedState|| []);
    };
    reader.readAsText(file);
  };

  const handleMapBrowser = async (name: string) => {
    const res = await fetch(`/maps/${name}.json`);
    const map = await res.json();
  
    setTokens(map.tokens || []);
    setEnemies(map.enemies || []);
    setItems(map.items || []);
    setWalls(map.walls || []);
    setDoors(map.doors || []);
    setLights(map.lights || []);
    setFloorColor(map.floorColor || 'dirt');
    setFloorTextures(map.floorTextures || {});
    setShowMapBrowser(false);
    setOffset({ x: 0, y: 0 });
    setScale(1);
  };
  const [showMapBrowser, setShowMapBrowser] = useState(false);

  const [showControls, setShowControls] = useState(false);




  const handleCanvasDrop = useCallback((e: React.DragEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const itemType = e.dataTransfer.getData('application/x-item');
    if (!itemType) return;
  
    // Figure out where on the canvas we dropped, in world coords:
    const rect = canvasRef.current!.getBoundingClientRect();
    const rawX = (e.clientX - rect.left - offset.x) / scale;
    const rawY = (e.clientY - rect.top  - offset.y) / scale;
    // Snap to your grid:
    const x = Math.round(rawX / gridSize) * gridSize;
    const y = Math.round(rawY / gridSize) * gridSize;
  
    // Create and add the item
    const newItem: Item = {
      id: Date.now().toString(),
      x, y,
      type: itemType,
      scale: 1,
      rotation: 0,
      frame: 0,
    };
    setItems(prev => [...prev, newItem]);
    setActionHistory(hist => [...hist, { type: 'add_item', item: newItem }]);
  }, [offset, scale, gridSize, setItems, setActionHistory]);

  // Undo button handler: triggers the existing keyboard undo handler
  const handleUndoClick = () => {
    // Trigger the existing keyboard undo handler
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
  };


return (
  <>
    {showReleasePopup && (
      <div
        style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 1000
        }}
      >
        <div
          style={{
            position: 'relative',
            background: 'transparent',
            borderRadius: '8px',
            width: '40vw',
            padding: '20px',
            textAlign: 'center'
          }}
        >
          <img
            src={releaseNotesImage}
            alt="Release Notes"
            style={{ maxWidth: '100%', marginBottom: '16px' }}
          />
          <button
            style={{
              position: 'absolute',
              bottom: '60px',
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '8px 16px',
              cursor: 'pointer',
              fontSize: '1rem'
            }}
            onClick={() => {
              localStorage.setItem('lastReleasePopup', Date.now().toString());
              setShowReleasePopup(false);
            }}
          >
            Understood
          </button>
        </div>
      </div>
    )}
    {uiVisible && (
      <div style={{ position: 'relative' }}>
        <button
          onClick={() => setMenuOpen(on => !on)}
          style={{
            position: 'absolute',
            top: 'calc(env(safe-area-inset-top) + 10px)',
            left: 10,
            zIndex: 11,
            marginBottom: 10,
            color: 'white',
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            fontSize: '24px',
          }}
        >
          &#9776;
        </button>
        <button
          onClick={() => setFogEnabled(prev => !prev)}
          style={{
            position: 'absolute',
            top: 'calc(env(safe-area-inset-top) + 17px)',
            left: '50px',          // tweak this value to sit just to the right of the icon
            zIndex: 11,
            color: 'white',
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            fontSize: '16px',
          }}
        >
          {fogEnabled ? 'Disable Fog' : 'Enable Fog'}
        </button>
        <div style={{
          position: 'absolute',
          top: 'calc(env(safe-area-inset-top) + 17px)',
          left: '150px',
          zIndex: 11,
          display: 'none',
          gap: '8px'
        }}>
          <button onClick={createRoom}>Create Room</button>
          <button onClick={joinRoom}>Join Room</button>
        </div>

        {scale >= RENDER_LOD_THRESHOLD && (
          <div style={{
            position: 'absolute',
            marginTop: 'calc(env(safe-area-inset-top) + 50px)',
            left: 10,
            zIndex: 10,
            background: 'rgba(255,255,255,0)',
            borderRadius: '4px',
            padding: '5px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}>
            {menuOpen && (
              <div style={{ marginBottom: '5px' }}>
                <button
                  onClick={handleSaveMap}
                  style={texturedButtonStyle}
                >
                  Save Map
                </button>
                <button
                  onClick={() => document.getElementById('loadMapInput')?.click()}
                  style={texturedButtonStyle}
                >
                  Load Map
                </button>
                <input id="loadMapInput" type="file" accept=".json" onChange={handleLoadMap} style={{ display: 'none' }} />
                <button
                  onClick={() => setShowMapBrowser(true)}
                  style={texturedButtonStyle}
                >
                  Open Map Browser
                </button>
                <button
                  onClick={() => setShowControls(true)}
                  style={texturedButtonStyle}
                >
                  Controls
                </button>
                <button
                  onClick={generateMapFromPrefabs}
                  style={texturedButtonStyle}
                >
                  Generate Random Map
                </button>
                <button onClick={handleUndoClick} style={texturedButtonStyle}>
                  Undo
                </button>
    <>
    {subscription === false && (
  <button onClick={handleSubscribe}  style={texturedButtonStyle}>
    Subscribe
  </button>
)}      <button onClick={signOut} style={texturedButtonStyle}>Log Out</button>
    </>

)
              </div>
            )}
            <div style={{
              position: 'fixed',
              bottom: '50px',
              left: '50%',
              transform: 'translateX(-50%)',
              display: 'flex',
              flexDirection: 'row',
              flexWrap: 'nowrap',
              justifyContent: 'center',
              alignItems: 'center',
              gap: '10px',
              zIndex: 1000,
            }}>

              <Toolbar
                selectedTool={selectedTool}
                onSelectTool={(tool) => setSelectedTool(tool as typeof selectedTool)}
                selectedItemType={selectedItemType}
                onSelectItemType={setSelectedItemType}
              />
            </div>
            {selectedTool === 'paint' && (
              <div style={{
                position: 'relative',
                alignSelf: 'flex-start',
                marginTop: 10,
                left: 0,
                zIndex: 10,
                background: "white",
                borderRadius: '4px',
                padding: '10px',
                paddingRight: '5px'
              }}>
                <label style={{ marginRight: '5px' }}>Terrain:</label>
                <select value={floorColor} onChange={(e) => setFloorColor(e.target.value as any)}>
                  <option value="stone">Stone</option>
                  <option value="dirt">Dirt</option>
                  <option value="sand">Sand</option>
                  <option value="grass">Grass</option>
                  <option value="water">Water</option>
                  <option value="snow">Snow</option>
                </select>
                <div style={{ marginTop: '5px' }}>
                  <label style={{ marginRight: '5px' }}>Paint Texture:</label>
                  <select value={paintTexture} onChange={e => setPaintTexture(e.target.value as any)}>
                    <option value="stone">Stone</option>
                    <option value="dirt">Dirt</option>
                    <option value="sand">Sand</option>
                    <option value="grass">Grass</option>
                    <option value="water">Water</option>
                    <option value="snow">Snow</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Time-of-Day Control */}
        <div style={{
          position: 'fixed',
          top: 'calc(env(safe-area-inset-top) + 20px)',
          right: 20,
          width: 120,
          textAlign: 'center',
          zIndex: 1000,
          userSelect: 'none',
        }}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginBottom: 4,
            fontSize: 0
          }}>
            <span role="img" aria-label="Sun">Morning</span>
            <span role="img" aria-label="Moon">Night</span>
          </div>
          <div style={{ position: 'relative', width: '100%' }}>
            <input
              className="time-slider"
              type="range"
              min={6}
              max={23}
              step={0.1}
              value={timeHour}
              onChange={e => setTimeHour(parseFloat(e.target.value))}
              style={timeSliderStyle}
            />
            <span style={{
              position: 'absolute',
              top: '3px',
              left: `${((timeHour - 6) / (23 - 6)) * 100}%`,
              transform: 'translateX(-50%)',
              pointerEvents: 'none',
              fontSize: '16px',
              lineHeight: 1,
            }}>
              {timeHour < 18.75 ? '☀️' : '🌙'}
            </span>
          </div>
          <div style={{ fontSize: 0, marginTop: 2, }}>
            {Math.floor(timeHour)}:00
          </div>
        </div>

        <style>
          {`
            .time-slider::-webkit-slider-thumb {
              -webkit-appearance: none;
              appearance: none;
              width: 0;
              height: 0;
              background: transparent;
              border: none;
            }
            .time-slider::-moz-range-thumb {
              width: 0;
              height: 0;
              background: transparent;
              border: none;
            }
          `}
        </style>
      </div>
    )}

    <div
      className="canvas-container"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: '100vh',
        margin: 0,
        padding: 0,
        overflow: 'hidden'
      }}
    >
  <canvas
        ref={canvasRef}
        onPointerDown={e => {
          e.preventDefault();
          handlePointerDown(e);
          handleMouseDown(e as unknown as React.MouseEvent<HTMLCanvasElement>);
        }}
        onPointerMove={e => {
          handlePointerMove(e);
          handleMouseMove(e as unknown as React.MouseEvent<HTMLCanvasElement>);
        }}
        onPointerUp={e => {
          handlePointerUp(e);
          handleMouseUp(e as unknown as React.MouseEvent<HTMLCanvasElement>);
        }}
        onPointerCancel={e => {
          handlePointerUp(e);
          handleMouseUp(e as unknown as React.MouseEvent<HTMLCanvasElement>);
        }}
        style={{
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          WebkitTouchCallout: 'none',
          WebkitTapHighlightColor: 'transparent',
        } as React.CSSProperties}
        onContextMenu={e => {
          e.preventDefault();
          handleContextMenu(e as unknown as React.MouseEvent<HTMLCanvasElement>);
        }}
        onDragOver={e => e.preventDefault()}
        onDrop={handleCanvasDrop}
        onWheel={handleWheel}
        onClick={handleClick}
      />
    </div>
    {showMapBrowser && (
      <div style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0,0,0,0.8)',
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'column'
      }}>
        <div style={{ background: '#fff', padding: 20, borderRadius: 8 }}>
          <h2>Select a Map</h2>
          <button onClick={() => handleMapBrowser('Small Dungeon')}>Dungeon</button>
          <button onClick={() => handleMapBrowser('Small Tavern')}>Tavern</button>
          <button onClick={() => handleMapBrowser('Small Bridge')}>Bridge</button>

          <button onClick={() => setShowMapBrowser(false)} style={{ marginTop: 10 }}>
            Cancel
          </button>
        </div>
      </div>
    )}
    {showControls && (
      <div style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0,0,0,0.8)',
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'column'
      }}>
        <div style={{ background: '#fff', padding: 20, borderRadius: 8, maxWidth: '90vw', maxHeight: '90vh', overflowY: 'auto' }}>
          <h2>Controls</h2>
          <pre style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
{`Wall Tool:
- Left click and drag to draw wall
- Right click to delete wall
- CMD/CTRL + Click and drag to move wall
- CMD/CTRL + Z to undo

Hand Tool:
- Left click and drag on items to move them
- ALT/OPT + Left click to rotate some items

Token Tool:
- Left click to place token
- Right click to remove token

Light Tool:
- Left click to place light
- Right click to remove light

Enemy Tool:
- Left click to place enemy
- Right click to remove enemy

Item Tool:
- Left click to place selected item
- Right click to remove item

General:
- Mouse Wheel to Zoom
- Hold Spacebar + Drag to Pan
`}
          </pre>
          <button onClick={() => setShowControls(false)} style={{ marginTop: 10 }}>
            Close
          </button>
        </div>
      </div>
    )}
  </>
);
};

export default Canvas;