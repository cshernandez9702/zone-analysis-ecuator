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
  const bbox = bboxAround(parseFloat(center.lat), parseFloat(center.lon), radiusKm);
  const query = `
[out:json][timeout:60];
(
  way[highway~"^(motorway|trunk|primary|secondary|tertiary|residential|service)$"](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
  node[public_transport=platform](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
  node[highway=bus_stop](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
  node[amenity=parking](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
);
out center tags;`;
  const data = await overpass(query);
  const items = (data.elements || []).map(el => ({
    type: el.type,
    id: el.id,
    lat: el.lat || el.center?.lat,
    lon: el.lon || el.center?.lon,
    tags: el.tags || {},
  }));
  const highways = items.filter(x => x.tags.highway);
  const busStops = items.filter(x => x.tags.highway === 'bus_stop' || x.tags.public_transport === 'platform');
  const parking = items.filter(x => x.tags.amenity === 'parking');
  const result = { zone: zoneQuery, center: { lat: center.lat, lon: center.lon, display_name: center.display_name }, counts: { highways: highways.length, busStops: busStops.length, parking: parking.length }, sample: items.slice(0, 20) };
  fs.writeFileSync('/home/ubuntu/.openclaw/workspace/zone_modules/accesibilidad_vial.result.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
}

main().catch(err => { console.error(err); process.exit(1); });
