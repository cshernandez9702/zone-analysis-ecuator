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

async function routeDistance(a, b) {
  const url = `https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=false&annotations=false`;
  const res = await fetch(url, { headers: { 'User-Agent': 'OpenClaw/1.0' } });
  if (!res.ok) throw new Error(`OSRM ${res.status}`);
  const json = await res.json();
  const route = json.routes && json.routes[0];
  if (!route) throw new Error('No route');
  return { duration: route.duration, distance: route.distance };
}

async function main() {
  const zoneQuery = process.argv.slice(2).join(' ') || 'Quito, Ecuador';
  const geo = await nominatimSearch(zoneQuery);
  if (!geo.length) throw new Error('Zone not found');
  const center = { lat: parseFloat(geo[0].lat), lon: parseFloat(geo[0].lon), display_name: geo[0].display_name };
  const bbox = bboxAround(center.lat, center.lon, 1.5);
  const q = `
[out:json][timeout:60];
(
  node[highway=bus_stop](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
  node[public_transport=platform](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
  node[amenity=parking](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
);
out center tags;`;
  const data = await overpass(q);
  const points = (data.elements || []).map(el => ({ lat: el.lat || el.center?.lat, lon: el.lon || el.center?.lon, tags: el.tags || {} }))
    .filter(p => p.lat && p.lon);
  const samples = points.slice(0, 5);
  const results = [];
  for (const p of samples) {
    const r = await routeDistance(center, p);
    results.push({
      target: p.tags.name || p.tags.highway || p.tags.amenity || 'point',
      distance_m: Math.round(r.distance),
      duration_s: Math.round(r.duration),
      estimated_minutes: Math.round(r.duration / 60),
    });
  }
  const result = { zone: zoneQuery, center, samplePoints: results };
  fs.writeFileSync('/home/ubuntu/.openclaw/workspace/zone_modules/trafico_proxy.result.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
}

main().catch(err => { console.error(err); process.exit(1); });
