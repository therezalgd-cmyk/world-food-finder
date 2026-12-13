const Food = require("../models/Food");
const OsmCache = require("../models/OsmCache");

// ---------------------------------------------------------------
// Settings
// ---------------------------------------------------------------
const OVERPASS_ENDPOINTS = [
  "https://maps." + "mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass." + "kumi.systems/api/interpreter",
  "https://overpass-api.de" + "/api/interpreter",
  "https://overpass." + "private.coffee/api/interpreter",
];
const NOMINATIM = "https://nominatim." + "openstreetmap.org";

// Nominatim's policy asks for an identifying User-Agent with a contact.
// Set OSM_CONTACT (your email or website) in the Render environment.
const USER_AGENT = `WorldFoodFinder/1.0 (${process.env.OSM_CONTACT || "contact not set"})`;

const TILE_DEG = 0.05; // ~5.5 km square tiles
const TILE_TTL_MS = 180 * 24 * 60 * 60 * 1000; // reload a tile after ~6 months
const MAX_TILES_PER_REQUEST = 8; // nearest tiles first; more load as the user moves
const MAX_NEW_TILES_PER_HOUR = 100; // protects the free public servers
const WAIT_MS = 25000; // longest a user waits for fresh data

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
const overpassQueue = makeQueue(1500);
const nominatimQueue = makeQueue(1100);

async function httpJson(url, options = {}, timeoutMs = 15000) {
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
            12000
          );
        } catch (e) {
          lastError = e;
          console.error(`[osm] ${endpoint} attempt ${attempt} failed: ${e.message}`);
          // Server busy or rate limited: wait briefly and try the same server once more.
          if (attempt === 1 && /HTTP (429|502|503|504)/.test(e.message)) {
            await sleep(4000);
          } else {
            break; // anything else: go to the next mirror immediately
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
    const res = await httpJson(
                  "https://api." + "bigdatacloud.net" + `/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`,


      {},
      10000
    );
    const city = res.city || res.locality || res.principalSubdivision || "";
    const country = res.countryName || "";
    if (country) {
      return {
        city: city || "Unknown",
        country,
        ok: true,
      };
    }
  } catch (e) {
    console.error("[osm] reverse geocode failed:", e.message);
  }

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
    const age = cached ? Date.now() - new Date(cached.fetchedAt).getTime() : Infinity;

    if (cached && age < TILE_TTL_MS) {
      if (cached.data && !cached.data.areaOk) {
        const lastTry = cached.data.areaTriedAt || 0;
        if (Date.now() - lastTry > 24 * 60 * 60 * 1000 && cached.data.bounds) {
          healArea(key, cached.data.bounds).catch(() => {});
        }
      }
      return true;
    }

    if (!takeBudget()) return false;

    const bounds = {
      south: Number((latIdx * TILE_DEG).toFixed(6)),
      west: Number((lngIdx * TILE_DEG).toFixed(6)),
      north: Number(((latIdx + 1) * TILE_DEG).toFixed(6)),
      east: Number(((lngIdx + 1) * TILE_DEG).toFixed(6)),
    };

    try {
      const q = `[out:json][timeout:25];(node["amenity"~"^(restaurant|cafe|fast_food|ice_cream)$"](${bounds.south},${bounds.west},${bounds.north},${bounds.east});way["amenity"~"^(restaurant|cafe|fast_food|ice_cream)$"](${bounds.south},${bounds.west},${bounds.north},${bounds.east});node["shop"="bakery"](${bounds.south},${bounds.west},${bounds.north},${bounds.east});way["shop"="bakery"](${bounds.south},${bounds.west},${bounds.north},${bounds.east}););out center tags;`;
      const data = await overpass(q);
      const elements = Array.isArray(data.elements) ? data.elements : [];

      const area = await areaInfo(
        (bounds.south + bounds.north) / 2,
        (bounds.west + bounds.east) / 2
      );

      const ops = elements.map((el) => toOperation(el, area)).filter(Boolean);
      if (ops.length > 0) {
        await Food.bulkWrite(ops, { ordered: false });
      }

      await OsmCache.updateOne(
        { key },
        {
        $set: {
          kind: "tile",
          data: {
            bounds,
            count: ops.length,
            areaOk: area.ok,
            areaTriedAt: Date.now(),
          },
          fetchedAt: new Date(),
        },
      },
      { upsert: true }
    );
    return true;
  } catch (e) {
    console.error(`[osm] tile ${key} failed:`, e.message);
    return false;
  }
  })().finally(() => {
    pendingTiles.delete(key);
  });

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
  const tiles = tilesFor(lat, lng, Math.min(Math.max(radiusKm, 0.5), 100));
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
  if (cached && cached.data && cached.data.lat != null) {
    return cached.data;
  }

  let data = null;

  // ১. প্রথমে OpenStreetMap-এর Photon API দিয়ে খোঁজা (বাংলা ও ইংরেজি উভয় নামে অত্যন্ত কার্যকর)
  try {
    const photonRes = await httpJson(
      "https://photon." + "komoot.io" + `/api/?q=${encodeURIComponent(text)}&limit=1`,
      { headers: { "User-Agent": USER_AGENT } },
      10000
    );
    const feat = Array.isArray(photonRes.features) ? photonRes.features[0] : null;
    if (feat && feat.geometry && Array.isArray(feat.geometry.coordinates)) {
      const [lon, lat] = feat.geometry.coordinates;
      const props = feat.properties || {};
      data = {
        lat: Number(lat),
        lon: Number(lon),
        name: `${props.name || text}${props.country ? ", " + props.country : ""}`,
      };
    }
  } catch (e) {
    console.error("[osm] photon geocode failed:", e.message);
  }

  // ২. Photon-এ না পেলে Open-Meteo API দিয়ে খোঁজা
  if (!data) {
    try {
      const res = await httpJson(
        "https://geocoding-api." + "open-meteo.com" + `/v1/search?name=${encodeURIComponent(
          text
        )}&count=1&format=json`,
        {},
        10000
      );
      const hit = Array.isArray(res.results) ? res.results[0] : null;
      if (hit) {
        data = {
          lat: Number(hit.latitude),
          lon: Number(hit.longitude),
          name: `${hit.name}${hit.country ? ", " + hit.country : ""}`,
        };
      }
    } catch (e) {
      console.error("[osm] open-meteo geocode failed:", e.message);
    }
  }

  if (!data) return null;

  await OsmCache.updateOne(
    { key },
    { $set: { kind: "geo", data, fetchedAt: new Date() } },
    { upsert: true }
  );
  return data;
}

module.exports = { ensureCoverage, geocodeCity };