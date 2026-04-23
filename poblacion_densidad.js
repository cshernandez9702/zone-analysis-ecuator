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

function approxAreaKm2(b) {
  const width = (b.east - b.west) * 111 * Math.cos(((b.north + b.south) / 2) * Math.PI / 180);
  const height = (b.north - b.south) * 111;
  return Math.abs(width * height);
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
  node(${bbox.south},${bbox.west},${bbox.north},${bbox.east});
  way(${bbox.south},${bbox.west},${bbox.north},${bbox.east});
);
out center tags;`;
  const data = await overpass(query);
  const elements = data.elements || [];
  const buildings = elements.filter(el => (el.tags || {}).building);
  const residential = elements.filter(el => (el.tags || {}).landuse === 'residential' || (el.tags || {}).building === 'residential');
  const amenities = elements.filter(el => (el.tags || {}).amenity);
  const shops = elements.filter(el => (el.tags || {}).shop);
  const population_proxy = {
    buildings: buildings.length,
    residential: residential.length,
    amenities: amenities.length,
    shops: shops.length,
    density_score: Math.round((buildings.length + amenities.length + shops.length) / Math.max(approxAreaKm2(bbox), 0.01))
  };
  const result = { zone: zoneQuery, center: { lat, lon, display_name: center.display_name }, radiusKm, approxAreaKm2: approxAreaKm2(bbox).toFixed(2), population_proxy, sample: elements.slice(0, 20).map(el => ({ type: el.type, id: el.id, tags: el.tags || {} })) };
  fs.writeFileSync('/home/ubuntu/.openclaw/workspace/zone_modules/poblacion_densidad.result.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
}

main().catch(err => { console.error(err); process.exit(1); });
