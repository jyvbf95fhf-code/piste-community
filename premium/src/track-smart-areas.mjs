function contains(ring, [x, y]) {
 let inside = false;
 for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
  const [ax, ay] = ring[i], [bx, by] = ring[j];
  if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
 }
 return inside;
}

const bounds = ring => ring.reduce(([west, south, east, north], [x, y]) =>
 [Math.min(west, x), Math.min(south, y), Math.max(east, x), Math.max(north, y)],
 [Infinity, Infinity, -Infinity, -Infinity]);

export function areaLookup(polygons) {
 const areas = polygons.filter(p => p[0]?.length >= 4).map(([outer, ...holes]) =>
  ({outer, holes, box: bounds(outer)}));
 return point => areas.some(({outer, holes, box: [west, south, east, north]}) =>
  point[0] >= west && point[0] <= east && point[1] >= south && point[1] <= north
  && contains(outer, point) && !holes.some(ring => contains(ring, point)));
}

const key = point => point.join(',');
function forestRings(parts) {
 const remaining = parts.map(geometry => geometry.map(({lon, lat}) => [lon, lat])).filter(ring => ring.length > 1);
 const rings = [];
 while (remaining.length) {
  const ring = remaining.pop();
  while (key(ring[0]) !== key(ring.at(-1))) {
   const end = key(ring.at(-1));
   const index = remaining.findIndex(part => key(part[0]) === end || key(part.at(-1)) === end);
   if (index < 0) break;
   const [part] = remaining.splice(index, 1);
   if (key(part[0]) !== end) part.reverse();
   for (const point of part.slice(1)) ring.push(point);
  }
  if (ring.length >= 4 && key(ring[0]) === key(ring.at(-1))) rings.push(ring);
 }
 return rings;
}

export function forestPolygons(elements) {
 const polygons = [];
 for (const element of elements) {
  if (element.tags?.natural !== 'wood' && element.tags?.landuse !== 'forest') continue;
  if (element.type === 'way' && Array.isArray(element.geometry)) {
   for (const ring of forestRings([element.geometry])) polygons.push([ring]);
  }
  if (element.type === 'relation' && Array.isArray(element.members)) {
   const rings = role => forestRings(element.members.filter(part => part.role === role && Array.isArray(part.geometry)).map(part => part.geometry));
   const holes = rings('inner');
   for (const outer of rings('outer')) polygons.push([outer, ...holes.filter(hole => contains(outer, hole[0]))]);
  }
 }
 return polygons;
}
