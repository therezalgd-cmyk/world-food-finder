const express = require("express");
const Food = require("../models/Food");
const { ensureCoverage, geocodeCity } = require("../services/osmService");
const router = express.Router();

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET /api/places/nearby?lat=23.7&lng=90.4&radius=5&category=Cafe&q=biryani
// If the area was never loaded before, it is fetched from OpenStreetMap first.
router.get("/nearby", async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    if (isNaN(lat) || isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return res.status(400).json({ success: false, message: "valid lat and lng required" });
    }
    const radiusKm = Math.min(Math.max(parseFloat(req.query.radius) || 5, 0.5), 100);

    // Load the surrounding area on first visit (waits up to ~40 s at most)
    const complete = await ensureCoverage(lat, lng, radiusKm);

    const filter = {
      listing: true,
      location: {
        $nearSphere: {
          $geometry: { type: "Point", coordinates: [lng, lat] },
          $maxDistance: radiusKm * 1000,
        },
      },
    };
    if (req.query.category) filter.category = req.query.category;
    if (req.query.q) {
      const rx = new RegExp(esc(String(req.query.q)), "i");
      filter.$or = [{ name: rx }, { foods: rx }, { city: rx }, { country: rx }, { "menu.name": rx }];
    }

    const data = await Food.find(filter).limit(100);
    res.json({ success: true, data, complete });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// GET /api/places/search?country=Japan&city=Tokyo&q=sushi
// With geo=1 an unknown city/area name (e.g. "Tokyo") is looked up on the map
// and the food places around it are loaded on demand.
router.get("/search", async (req, res) => {
  try {
    const filter = { listing: true };
    if (req.query.country) filter.country = new RegExp("^" + esc(req.query.country) + "$", "i");
    if (req.query.city) filter.city = new RegExp("^" + esc(req.query.city) + "$", "i");
    if (req.query.category) filter.category = req.query.category;

    const q = req.query.q ? String(req.query.q).trim() : "";
    if (q) {
      const rx = new RegExp(esc(q), "i");
      filter.$or = [{ name: rx }, { foods: rx }, { city: rx }, { country: rx }, { "menu.name": rx }];
    }

    let data = await Food.find(filter).limit(100);
    let complete = true;

    const wantsGeo = req.query.geo === "1" || req.query.geo === "true";
    if (q && wantsGeo && !req.query.country && !req.query.city && data.length < 5) {
      const hit = await geocodeCity(q);
      if (hit) {
        complete = await ensureCoverage(hit.lat, hit.lon, 4);

        const nearFilter = {
          listing: true,
          location: {
            $nearSphere: {
              $geometry: { type: "Point", coordinates: [hit.lon, hit.lat] },
              $maxDistance: 8000,
            },
          },
        };
        if (req.query.category) nearFilter.category = req.query.category;

        const near = await Food.find(nearFilter).limit(100);
        const seen = new Set(near.map((d) => String(d._id)));
        data = [...near, ...data.filter((d) => !seen.has(String(d._id)))].slice(0, 100);
      }
    }

    res.json({ success: true, data, complete });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

module.exports = router;