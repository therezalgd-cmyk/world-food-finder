const express = require("express");
const Food = require("../models/Food");
const router = express.Router();

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET /api/places/nearby?lat=23.7&lng=90.4&radius=5&category=Cafe&q=biryani
router.get("/nearby", async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    if (isNaN(lat) || isNaN(lng)) {
      return res.status(400).json({ success: false, message: "lat and lng required" });
    }
    const radiusKm = Math.min(Math.max(parseFloat(req.query.radius) || 5, 0.5), 100);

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
    res.json({ success: true, data });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// GET /api/places/search?country=Japan&city=Tokyo&q=sushi
router.get("/search", async (req, res) => {
  try {
    const filter = { listing: true };
    if (req.query.country) filter.country = new RegExp("^" + esc(req.query.country) + "$", "i");
    if (req.query.city) filter.city = new RegExp("^" + esc(req.query.city) + "$", "i");
    if (req.query.category) filter.category = req.query.category;
    if (req.query.q) {
      const rx = new RegExp(esc(String(req.query.q)), "i");
      filter.$or = [{ name: rx }, { foods: rx }, { city: rx }, { country: rx }, { "menu.name": rx }];
    }
    const data = await Food.find(filter).limit(100);
    res.json({ success: true, data });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

module.exports = router;