const Food = require("../models/Food");
const OsmCache = require("../models/OsmCache");

// ---------------------------------------------------------------
// Settings
// ---------------------------------------------------------------
const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];
const NOMINATIM = "https://nominatim.openstreetmap.org";

// Nominatim's policy asks for an identifying User-Agent with a contact.
// Set OSM_CONTACT (your email or website) in the Render environment.
const USER_AGENT = `WorldFoodFinder/1.0 (${process.env.OSM_CONTACT || "contact not set"})`;

const TILE_DEG = 0.05; // ~5.5 km square tiles
const TILE_TTL_MS = 180 * 24 * 60 * 60 * 1000; // reload a tile after ~6 months
const MAX_TILES_PER_REQUEST = 2; // nearest tiles first; more load as the user moves
const MAX_NEW_TILES_PER_HOUR = 100; // protects the free public servers
const WAIT_MS = 50000; // longest a user waits for fresh data

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------
// Politeness: one request at a time per server, with a pause between
// ---------------------------------------------------------------
function makeQueue(gapMs) {
  let chain = Promise.resolve();
  return (fn) => {
    const run = chain.then(fn);
    chain = run.then(
      () => sleep(gapMs),
      () => sleep(gapMs)
    );
    return run;
  };
}
const overpassQueue = makeQueue(6000);
const nominatimQueue = makeQueue(1100);

async function httpJson(url, options = {}, timeoutMs = 60000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    try {
      return JSON.parse(text);
    } catch {
      throw new Error("Non-JSON reply");
    }
  } finally {
    clearTimeout(timer);
  }
}

function overpass(query) {
  return overpassQueue(async () => {
    let lastError;
    for (const endpoint of OVERPASS_ENDPOINTS) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          return await httpJson(
            endpoint,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "User-Agent": USER_AGENT,
              },
              body: `data=${encodeURIComponent(query)}`,
            },
            40000
          );
        } catch (e) {
          lastError = e;
          console.error(`[osm] ${endpoint} attempt ${attempt} failed: ${e.message}`);
          // Server busy or rate limited: wait and try the same server once more.
          if (attempt === 1 && /HTTP (429|502|503|504)/.test(e.message)) {
            await sleep(15000);
          } else {
            break; // anything else: go to the next mirror
          }
        }
      }
    }
    throw lastError;
  });
}

// ---------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------
function mapCategory(tags) {
  if (tags.shop === "bakery") return "Bakery";
  switch (tags.amenity) {
    case "cafe":
      return "Cafe";
    case "fast_food":
      return "Fast Food";
    case "ice_cream":
      return "Ice Cream";
    default:
      return "Restaurant";
  }
}

// "Local name / English name" so people can read it in either language.
// In Bangladesh the English name is often in name=* and the Bangla one in name:bn.
function displayName(tags) {
  const seen = new Set();
  const parts = [];
  for (const n of [tags.name, tags["name:en"], tags["name:bn"]]) {
    const v = n ? String(n).trim() : "";
    if (v && !seen.has(v.toLowerCase())) {
      seen.add(v.toLowerCase());
      parts.push(v);
    }
  }
  return parts.join(" / ");
}

function toOperation(el, area) {
  const tags = el.tags || {};
  const lat = el.lat ?? el.center?.lat;
  const lng = el.lon ?? el.center?.lon;
  if (lat == null || lng == null || !tags.name) return null;

  const osmId = `${el.type}/${el.id}`;
  const address = [
    tags["addr:housenumber"],
    tags["addr:street"],
    tags["addr:suburb"],
    tags["addr:city"],
  ]
    .filter(Boolean)
    .join(", ");
  const foods = tags.cuisine
    ? tags.cuisine
        .split(";")
        .map((s) => s.trim().replace(/_/g, " "))
        .filter(Boolean)
    : [];

  return {
    updateOne: {
      filter: { osmId },
      update: {
        $set: { name: displayName(tags) },
        $setOnInsert: {
          country: area.country,
          city: tags["addr:city"] || area.city,
          address,
          description: "",
          category: mapCategory(tags),
          lat,
          lng,
          location: { type: "Point", coordinates: [lng, lat] },
          source: "openstreetmap",
          osmId,
          foods,
          menu: [],
          images: [],
          phone: tags.phone || tags["contact:phone"] || "",
          website: tags.website || tags["contact:website"] || "",
          openingHours: tags.opening_hours || "",
          priceRange: 2,
          rating: 0,
          listing: true,
        },
      },
      upsert: true,
    },
  };
}

// City and country names come from the administrative boundaries around a point
// (OpenStreetMap data, read through Overpass). Nominatim is NOT used for this,
// because it blocked our shared server address (HTTP 629).
function areaFromAdmin(areas) {
  let country = null;
  let city = null;
  let cityLevel = -1;
  for (const a of areas) {
    const t = a.tags || {};
    const level = parseInt(t.admin_level, 10);
    const name = t["name:en"] || t.name;
    if (!name || Number.isNaN(level)) continue;
    if (level === 2) country = name;
    else if (level >= 4 && level <= 8 && level > cityLevel) {
      city = name; // the most detailed boundary up to level 8
      cityLevel = level;
    }
  }
  return {
    city: city || "Unknown",
    country: country || "Unknown",
    ok: Boolean(country),
  };
}

async function areaInfo(lat, lon) {
  try {
    const data = await overpass(
      `[out:json][timeout:25];is_in(${lat},${lon})->.a;area.a["boundary"="administrative"]["admin_level"];out tags;`
    );
    return areaFromAdmin(Array.isArray(data.elements) ? data.elements : []);
  } catch (e) {
    console.error("[osm] area lookup failed:", e.message);
    return { city: "Unknown", country: "Unknown", ok: false };
  }
}

// Places saved while the city/country lookup failed are marked "Unknown".
// Try the lookup again later and fix them. Returns true when the area is fixed.
async function healArea(key, bounds) {
  const area = await areaInfo(
    (bounds.south + bounds.north) / 2,
    (bounds.west + bounds.east) / 2
  );
  if (area.ok) {
    const box = {
      source: "openstreetmap",
      lat: { $gte: bounds.south, $lte: bounds.north },
      lng: { $gte: bounds.west, $lte: bounds.east },
    };
    await Food.updateMany({ ...box, country: "Unknown" }, { $set: { country: area.country } });
    await Food.updateMany({ ...box, city: "Unknown" }, { $set: { city: area.city } });
  }
  await OsmCache.updateOne(
    { key },
    { $set: { "data.areaOk": area.ok, "data.areaTriedAt": Date.now() } }
  );
  return area.ok;
}

// ---------------------------------------------------------------
// Tiles: load one map square from OpenStreetMap, once
// ---------------------------------------------------------------
let budgetStart = Date.now();
let budgetUsed = 0;
function takeBudget() {
  const now = Date.now();
  if (now - budgetStart > 60 * 60 * 1000) {
    budgetStart = now;
    budgetUsed = 0;
  }
  if (budgetUsed >= MAX_NEW_TILES_PER_HOUR) return false;
  budgetUsed += 1;
  return true;
}

const pendingTiles = new Map(); // tiles currently being loaded

function ensureTile(latIdx, lngIdx) {
  const key = `tile:${latIdx}:${lngIdx}`;
  if (pendingTiles.has(key)) return pendingTiles.get(key);

  const promise = (async () => {
    const cached = await OsmCache.findOne({ key }).lean();
    if (cached && Date.now() - new Date(cached.fetchedAt).getTime() < TILE_TTL_MS) {
      const info = cached.data || {};
      if (info.areaOk !== true && Date.now() - (info.areaTriedAt || 0) > 60 * 60 * 1000) {
        await healArea(key, {
          south: latIdx * TILE_DEG,
          north: (latIdx + 1) * TILE_DEG,
          west: lngIdx * TILE_DEG,
          east: (lngIdx + 1) * TILE_DEG,
        }).catch((e) => console.error("[osm] heal failed:", e.message));
      }
      return true; // already loaded
    }
    if (!takeBudget()) return false;

    const south = (latIdx * TILE_DEG).toFixed(4);
    const north = ((latIdx + 1) * TILE_DEG).toFixed(4);
    const west = (lngIdx * TILE_DEG).toFixed(4);
    const east = ((lngIdx + 1) * TILE_DEG).toFixed(4);
    const bbox = `${south},${west},${north},${east}`;

    const centerLat = ((Number(south) + Number(north)) / 2).toFixed(5);
    const centerLng = ((Number(west) + Number(east)) / 2).toFixed(5);

    const query = `
[out:json][timeout:50];
(
  nwr["amenity"~"^(restaurant|fast_food|cafe|ice_cream|food_court)$"]["name"](${bbox});
  nwr["shop"="bakery"]["name"](${bbox});
)->.food;
.food out center 5000;
is_in(${centerLat},${centerLng})->.a;
area.a["boundary"="administrative"]["admin_level"];
out tags;
`;

    const data = await overpass(query);
    if (data.remark && /error|timed out|out of memory/i.test(data.remark)) {
      throw new Error(data.remark);
    }
    const all = Array.isArray(data.elements) ? data.elements : [];
    const elements = all.filter((el) => el.type !== "area");
    const area = areaFromAdmin(all.filter((el) => el.type === "area"));
    const ops = elements.map((el) => toOperation(el, area)).filter(Boolean);
    if (ops.length > 0) await Food.bulkWrite(ops, { ordered: false });

    await OsmCache.updateOne(
      { key },
      {
        $set: {
          kind: "tile",
          data: { count: ops.length, areaOk: area.ok, areaTriedAt: Date.now() },
          fetchedAt: new Date(),
        },
      },
      { upsert: true }
    );
    console.log(`[osm] tile ${key}: ${ops.length} places (${area.city}, ${area.country})`);
    return true;
  })()
    .catch((e) => {
      console.error(`[osm] tile ${key} failed:`, e.message);
      return false;
    })
    .finally(() => pendingTiles.delete(key));

  pendingTiles.set(key, promise);
  return promise;
}

function tilesFor(lat, lng, radiusKm) {
  const dLat = radiusKm / 111;
  const dLng = radiusKm / (111 * Math.max(Math.cos((lat * Math.PI) / 180), 0.2));
  const latMin = Math.floor((lat - dLat) / TILE_DEG);
  const latMax = Math.floor((lat + dLat) / TILE_DEG);
  const lngMin = Math.floor((lng - dLng) / TILE_DEG);
  const lngMax = Math.floor((lng + dLng) / TILE_DEG);

  const tiles = [];
  for (let a = latMin; a <= latMax; a++) {
    for (let b = lngMin; b <= lngMax; b++) {
      const cLat = (a + 0.5) * TILE_DEG;
      const cLng = (b + 0.5) * TILE_DEG;
      tiles.push({ latIdx: a, lngIdx: b, d: Math.hypot(cLat - lat, cLng - lng) });
    }
  }
  tiles.sort((x, y) => x.d - y.d); // nearest first
  return tiles.slice(0, MAX_TILES_PER_REQUEST);
}

// Make sure the area around a point is loaded. Resolves true when complete,
// false when something is still missing (timeout, server busy, hourly cap).
async function ensureCoverage(lat, lng, radiusKm = 3) {
  const tiles = tilesFor(lat, lng, Math.min(Math.max(radiusKm, 0.5), 8));
  const work = Promise.all(tiles.map((t) => ensureTile(t.latIdx, t.lngIdx)));
  const result = await Promise.race([work, sleep(WAIT_MS).then(() => null)]);
  return result ? result.every(Boolean) : false;
}

// ---------------------------------------------------------------
// City / area name -> coordinates (cached, only towns/cities/regions)
// ---------------------------------------------------------------
async function geocodeCity(q) {
  const text = String(q || "").trim();
  if (text.length < 2 || text.length > 100) return null;

  const key = `geo:${text.toLowerCase()}`;
  const cached = await OsmCache.findOne({ key }).lean();
  if (cached) {
    return cached.data && cached.data.lat != null ? cached.data : null;
  }

  try {
    const arr = await nominatimQueue(() =>
      httpJson(
        `${NOMINATIM}/search?format=jsonv2&limit=1&accept-language=en&featureType=settlement&q=${encodeURIComponent(
          text
        )}`,
        { headers: { "User-Agent": USER_AGENT } },
        20000
      )
    );
    const hit = Array.isArray(arr) ? arr[0] : null;
    const isPlace = hit && (hit.category === "place" || hit.category === "boundary");
    const data = isPlace
      ? { lat: Number(hit.lat), lon: Number(hit.lon), name: hit.display_name }
      : { none: true };

    await OsmCache.updateOne(
      { key },
      { $set: { kind: "geo", data, fetchedAt: new Date() } },
      { upsert: true }
    );
    return data.lat != null ? data : null;
  } catch (e) {
    console.error("[osm] geocode failed:", e.message);
    return null; // not cached, can be retried
  }
}

module.exports = { ensureCoverage, geocodeCity };