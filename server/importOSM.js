require("dotenv").config();
const mongoose = require("mongoose");
const Food = require("./models/Food");

// OpenStreetMap-এর ফ্রি Overpass API (কোনো API key লাগে না)
const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

// এখানে আরও শহর যোগ করতে পারবেন
const locations = [
  { city: "Dhaka", country: "Bangladesh", lat: 23.8103, lon: 90.4125 },
  { city: "Chittagong", country: "Bangladesh", lat: 22.3569, lon: 91.7832 },
  { city: "Sylhet", country: "Bangladesh", lat: 24.8949, lon: 91.8687 },
];

const RADIUS = 4000; // মিটার (৪ কি.মি.)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function buildQuery(lat, lon, radius) {
  return `
[out:json][timeout:60];
(
  nwr["amenity"~"^(restaurant|fast_food|cafe|ice_cream|food_court)$"]["name"](around:${radius},${lat},${lon});
  nwr["shop"="bakery"]["name"](around:${radius},${lat},${lon});
);
out center 1500;
`;
}

async function fetchOverpass(query) {
  let lastError;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": "WorldFoodFinder/1.0 (data import script)",
          },
          body: `data=${encodeURIComponent(query)}`,
        });
        const text = await res.text();
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        try {
          return JSON.parse(text);
        } catch {
          throw new Error(
            `Non-JSON reply: ${text.slice(0, 200).replace(/\s+/g, " ")}`
          );
        }
      } catch (e) {
        lastError = e;
        console.log(`  ${endpoint} (attempt ${attempt}) failed: ${e.message}`);
        await sleep(15000);
      }
    }
  }
  throw lastError;
}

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

function toOperation(el, loc) {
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
        $setOnInsert: {
          name: tags.name,
          country: loc.country,
          city: loc.city,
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
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to MongoDB:", mongoose.connection.name);
    await Food.init(); // 2dsphere index তৈরি নিশ্চিত করে

    for (const loc of locations) {
      console.log(`\n--- ${loc.city} ---`);
      try {
        const data = await fetchOverpass(buildQuery(loc.lat, loc.lon, RADIUS));
        const elements = data.elements || [];
        console.log(`Found ${elements.length} places in ${loc.city}`);

        const ops = elements.map((el) => toOperation(el, loc)).filter(Boolean);
        if (ops.length > 0) {
          const r = await Food.bulkWrite(ops, { ordered: false });
          console.log(`Inserted ${r.upsertedCount} new places from ${loc.city}`);
        }
      } catch (cityError) {
        console.error(`Error for ${loc.city}:`, cityError.message);
      }

      // Overpass সার্ভারের ওপর চাপ কমাতে অপেক্ষা
      await sleep(20000);
    }
  } catch (err) {
    console.error("Main Error:", err.message);
  } finally {
    await mongoose.disconnect();
    console.log("\nDisconnected from MongoDB.");
  }
})();