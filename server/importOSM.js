require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Food = require("./models/Food");
const locations = require("./locations.json");

const OVERPASS_ENDPOINTS = [
  "https://overpass-api." + "de/api/interpreter",
  "https://overpass." + "kumi.systems/api/interpreter",
  "https://overpass." + "private.coffee/api/interpreter",
];

const PROGRESS_FILE = path.join(__dirname, "osm_progress.json");
const DEFAULT_RADIUS = 15000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function loadCompleted() {
  try {
    if (fs.existsSync(PROGRESS_FILE)) {
      return new Set(JSON.parse(fs.readFileSync(PROGRESS_FILE, "utf8")));
    }
  } catch (e) {
    console.warn("Could not read progress file, starting fresh.");
  }
  return new Set();
}

function saveCompleted(completedSet) {
  fs.writeFileSync(PROGRESS_FILE, JSON.stringify([...completedSet], null, 2));
}

function buildQuery(loc) {
  const filter = `
    nw["amenity"~"^(restaurant|fast_food|cafe|ice_cream|food_court)$"](AREA);
    nw["shop"~"^(bakery|confectionery|tea)$"](AREA);
  `;

  if (loc.bbox) {
    const q = filter.replace(/\(AREA\)/g, `(${loc.bbox})`);
    return `[out:json][timeout:90];(${q});out center 10000;`;
  }
  const radius = loc.radius || DEFAULT_RADIUS;
  const q = filter.replace(/\(AREA\)/g, `(around:${radius},${loc.lat},${loc.lon})`);
  return `[out:json][timeout:60];(${q});out center 5000;`;
}

async function fetchOverpass(query) {
  let lastError;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "WorldFoodFinder/1.0 (data import script)",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(95000),
      });
      const text = await res.text();
      if (!res.ok || text.trim().startsWith("<")) {
        throw new Error(`HTTP ${res.status} (Server Busy)`);
      }
      return JSON.parse(text);
    } catch (e) {
      lastError = e;
      console.log(`  ${endpoint} failed: ${e.message} -> switching server...`);
      await sleep(6000);
    }
  }
  throw lastError;
}

function mapCategory(tags) {
  if (tags.shop === "bakery" || tags.shop === "confectionery") return "Bakery";
  if (tags.shop === "tea") return "Cafe";
  switch (tags.amenity) {
    case "cafe": return "Cafe";
    case "fast_food": return "Fast Food";
    case "ice_cream": return "Ice Cream";
    default: return "Restaurant";
  }
}

function toOperation(el, loc) {
  const tags = el.tags || {};
  const lat = el.lat ?? el.center?.lat;
  const lng = el.lon ?? el.center?.lon;
  const placeName = tags.name || tags["name:en"] || tags["name:bn"];
  if (lat == null || lng == null || !placeName) return null;

  const osmId = `${el.type}/${el.id}`;
  const address = [
    tags["addr:housenumber"],
    tags["addr:street"],
    tags["addr:village"],
    tags["addr:union"],
    tags["addr:suburb"],
    tags["addr:town"],
    tags["addr:city"],
  ]
    .filter(Boolean)
    .join(", ");

  const foods = tags.cuisine
    ? tags.cuisine.split(";").map((s) => s.trim().replace(/_/g, " ")).filter(Boolean)
    : [];

  return {
    updateOne: {
      filter: { osmId },
      update: {
        $setOnInsert: {
          name: placeName,
          country: loc.country,
          city: tags["addr:city"] || tags["addr:town"] || tags["addr:subdistrict"] || loc.city,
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

(async () => {
  const completed = loadCompleted();
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to MongoDB:", mongoose.connection.name);
    await Food.init();

    for (const loc of locations) {
      if (completed.has(loc.label)) {
        console.log(`\n[SKIP] ${loc.label} (আগেই সম্পন্ন হয়েছে)`);
        continue;
      }
      console.log(`\n--- ${loc.label} ---`);
      try {
        const data = await fetchOverpass(buildQuery(loc));
        const elements = data.elements || [];
        console.log(`Found ${elements.length} places in ${loc.label}`);

        const ops = elements.map((el) => toOperation(el, loc)).filter(Boolean);
        if (ops.length > 0) {
          const r = await Food.bulkWrite(ops, { ordered: false });
          console.log(`Inserted ${r.upsertedCount} new places from ${loc.label}`);
        }
        completed.add(loc.label);
        saveCompleted(completed);
      } catch (cityError) {
        console.error(`Error for ${loc.label}:`, cityError.message);
      }
      await sleep(8000);
    }
    console.log("\nসব এলাকার কাজ শেষ হয়েছে!");
  } catch (err) {
    console.error("Main Error:", err.message);
  } finally {
    await mongoose.disconnect();
    console.log("Disconnected from MongoDB.");
  }
})();