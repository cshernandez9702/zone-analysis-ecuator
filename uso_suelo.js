const fs = require('fs');

async function overpass(query) {
  const endpoints = [
    'https://overpass.kumi.systems/api/interpreter',
    'https://lz4.overpass-api.de/api/interpreter',
    'https://overpass-api.de/api/interpreter',
  ];
  let lastErr;
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'OpenClaw/1.0' },
        body: 'data=' + encodeURIComponent(query),
      });
      if (!res.ok) throw new Error(`Overpass ${res.status} @ ${endpoint}`);
      return await res.json();
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

async function nominatimSearch(q) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'OpenClaw/1.0' } });
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  return res.json();
}

function bboxAround(lat, lon, radiusKm) {
  const dLat = radiusKm / 111;
  const dLon = radiusKm / (111 * Math.cos(lat * Math.PI / 180));
  return { south: lat - dLat, west: lon - dLon, north: lat + dLat, east: lon + dLon };
}

async function main() {
  const zoneQuery = process.argv.slice(2).join(' ') || 'Quito, Ecuador';
  const radiusKm = 1.5;
  const geo = await nominatimSearch(zoneQuery);
  if (!geo.length) throw new Error('Zone not found');
  const center = geo[0];
  const lat = parseFloat(center.lat);
  const lon = parseFloat(center.lon);
  const bbox = bboxAround(lat, lon, radiusKm);
  const query = `
[out:json][timeout:60];
(
  way[landuse](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
  way[zoning](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
  way[leisure](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
  way[amenity](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
);
out center tags;`;
  const data = await overpass(query);
  const elements = (data.elements || []).map(el => ({ type: el.type, id: el.id, tags: el.tags || {}, lat: el.lat || el.center?.lat, lon: el.lon || el.center?.lon }));
  const landuse = elements.filter(x => x.tags.landuse);
  const amenity = elements.filter(x => x.tags.amenity);
  const leisure = elements.filter(x => x.tags.leisure);
  const result = { zone: zoneQuery, center: { lat, lon, display_name: center.display_name }, counts: { landuse: landuse.length, amenity: amenity.length, leisure: leisure.length }, sample: elements.slice(0, 25) };
  fs.writeFileSync('/home/ubuntu/.openclaw/workspace/zone_modules/uso_suelo.result.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
}

main().catch(err => { console.error(err); process.exit(1); });
