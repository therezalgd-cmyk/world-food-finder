require("dotenv").config();
const mongoose = require("mongoose");
const Food = require("./models/Food");

const [city, country] = process.argv.slice(2);
if (!city || !country) {
  console.log('Usage: node importOSM.js "Dhaka" "Bangladesh"');
  process.exit(1);
}

const query = `
[out:json][timeout:90];
area["name:en"="${city}"]->.a;
(
  node["amenity"~"restaurant|fast_food|cafe"](area.a);
  node["shop"~"supermarket|convenience|bakery|greengrocer"](area.a);
);
out 800;`;

function categoryOf(t) {
  if (t.amenity === "restaurant") return "Restaurant";
  if (t.amenity === "fast_food") return "Fast Food";
  if (t.amenity === "cafe") return "Cafe";
  if (t.shop === "bakery") return "Bakery";
  return "Grocery";
}

(async () => {
  try {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      body: "data=" + encodeURIComponent(query),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
    const json = await res.json();
    console.log("OSM elements:", json.elements.length);

    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to:", mongoose.connection.name);

    const ops = json.elements
      .filter((e) => e.tags && e.tags.name)
      .map((e) => {
        const t = e.tags;
        const address = [t["addr:housenumber"], t["addr:street"], t["addr:city"]].filter(Boolean).join(", ");
        return {
          updateOne: {
            filter: { osmId: "node/" + e.id },
            update: {
              $setOnInsert: {
                name: t.name,
                country,
                city,
                address,
                category: categoryOf(t),
                foods: t.cuisine ? t.cuisine.split(";") : [],
                phone: t.phone || "",
                website: t.website || "",
                openingHours: t.opening_hours || "",
                lat: e.lat,
                lng: e.lon,
                location: { type: "Point", coordinates: [e.lon, e.lat] },
                source: "osm",
                osmId: "node/" + e.id,
              },
            },
            upsert: true,
          },
        };
      });

    if (ops.length) {
      const r = await Food.bulkWrite(ops);
      console.log("Inserted:", r.upsertedCount);
    }
  } catch (err) {
    console.error("Import error:", err.message);
  } finally {
    await mongoose.disconnect();
  }
})();