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
  node[amenity=bank](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
  node[amenity=atm](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
  node[amenity=money_transfer](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
  node[shop](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
  way[amenity=bank](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
  way[amenity=atm](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
  way[amenity=money_transfer](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
  way[shop](${bbox.south},${bbox.west},${bbox.north},${bbox.east});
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
  const banks = items.filter(x => x.tags.amenity === 'bank');
  const atms = items.filter(x => x.tags.amenity === 'atm');
  const money = items.filter(x => x.tags.amenity === 'money_transfer');
  const shops = items.filter(x => x.tags.shop);
  const result = { zone: zoneQuery, center: { lat: center.lat, lon: center.lon, display_name: center.display_name }, counts: { banks: banks.length, atms: atms.length, money_transfer: money.length, shops: shops.length }, sample: items.slice(0, 20) };
  fs.writeFileSync('/home/ubuntu/.openclaw/workspace/zone_modules/competencia_comercios.result.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
}

main().catch(err => { console.error(err); process.exit(1); });
