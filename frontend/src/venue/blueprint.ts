import type { VenueDocument } from "./layout";

export interface PlanPoint { x: number; y: number }
export interface PlanWall { start: PlanPoint; end: PlanPoint; thickness: number }
export interface VenueGeometry { outline: PlanPoint[]; walls: PlanWall[] }
export const maxOutlinePoints = 120;
export const maxPlanWalls = 240;
export const distance = (a: PlanPoint, b: PlanPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/** 图纸等比换算到米制坐标，拒绝过短的校准线及超出编辑范围的整张图。 */
export function calibrateBlueprint(a: PlanPoint, b: PlanPoint, metres: number, width: number, length: number) {
  const span = distance(a, b);
  if (span < Math.max(width, length) * .01 || !Number.isFinite(metres) || metres <= 0) return;
  const scale = metres / span;
  if (Math.max(width, length) * scale > 300) return;
  return { width: width * scale, length: length * scale };
}

const cross = (a: PlanPoint, b: PlanPoint, p: PlanPoint) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
const onEdge = (p: PlanPoint, a: PlanPoint, b: PlanPoint) => Math.abs(cross(a, b, p)) < 1e-8
  && p.x >= Math.min(a.x, b.x) - 1e-8 && p.x <= Math.max(a.x, b.x) + 1e-8
  && p.y >= Math.min(a.y, b.y) - 1e-8 && p.y <= Math.max(a.y, b.y) + 1e-8;
export const outlineEdges = (points: PlanPoint[]) => points.map((start, index) => ({start, end: points[(index + 1) % points.length]!}));
export function outlineArea(points: PlanPoint[]) {
  return Math.abs(outlineEdges(points).reduce((sum, {start, end}) => sum + start.x * end.y - end.x * start.y, 0)) / 2;
}

/** 轮廓可带凹角；排除重复点、自交和折回，保证三角化与面积计算基于同一块地面。 */
export function validOutline(points: PlanPoint[]) {
  if (points.length < 3 || points.length > maxOutlinePoints || outlineArea(points) < .01) return false;
  const edges = outlineEdges(points);
  return edges.every(({start:a, end:b}, i) => distance(a, b) >= .05 && edges.every(({start:c, end:d}, j) => {
    if (j <= i) return true;
    if (j === i + 1) return !onEdge(d, a, b) && !onEdge(a, c, d);
    if (i === 0 && j === edges.length - 1) return !onEdge(c, a, b) && !onEdge(b, c, d);
    return !(onEdge(c,a,b) || onEdge(d,a,b) || onEdge(a,c,d) || onEdge(b,c,d)
      || (cross(a,b,c) * cross(a,b,d) < 0 && cross(c,d,a) * cross(c,d,b) < 0));
  }));
}

/** 计算点到墙段的投影，开门洞时沿原墙的方向裁切，不移动墙或改变墙厚。 */
export function projectOnWall(point: PlanPoint, wall: PlanWall) {
  const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y;
  const offset = Math.max(0, Math.min(1, ((point.x - wall.start.x) * dx + (point.y - wall.start.y) * dy) / (dx * dx + dy * dy)));
  return { x: wall.start.x + offset * dx, y: wall.start.y + offset * dy, offset };
}

export function geometryFits(geometry: VenueGeometry, room: VenueDocument["room"]) {
  return [...geometry.outline, ...geometry.walls.flatMap(wall => [wall.start, wall.end])]
    .every(p => p.x >= 0 && p.y >= 0 && p.x <= room.width && p.y <= room.length);
}
