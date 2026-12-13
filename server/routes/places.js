const express = require("express");
const Food = require("../models/Food");
const { ensureCoverage, geocodeCity } = require("../services/osmService");
const router = express.Router();

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET /api/places/nearby?lat=24.97&lng=89.01&radius=100&category=Cafe&q=biryani
router.get("/nearby", async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    if (isNaN(lat) || isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return res.status(400).json({ success: false, message: "valid lat and lng required" });
    }
    
    // ডেটাবেস সার্চের জন্য ডিফল্ট ও সর্বোচ্চ রেডিয়াস ১০০ কি.মি. সীমাবদ্ধ করা হলো
    const radiusKm = Math.min(Math.max(parseFloat(req.query.radius) || 100, 0.5), 100);

    // ফ্রি Overpass সার্ভার দ্রুত রাখার জন্য নতুন টাইল লোড সর্বোচ্চ ৪৫ কি.মি. পর্যন্ত থাকবে
    const osmFetchRadius = Math.min(radiusKm, 45);
    const complete = await ensureCoverage(lat, lng, osmFetchRadius);

    const filter = {
      listing: true,
      location: {
        $nearSphere: {
          $geometry: { type: "Point", coordinates: [lng, lat] },
          $maxDistance: radiusKm * 1000, // ১০০ কি.মি. এলাকার সব দোকান দূরত্ব অনুযায়ী দেখাবে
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

// GET /api/places/search?country=Bangladesh&city=Bogura&q=biryani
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
        complete = await ensureCoverage(hit.lat, hit.lon, 15);

        const nearFilter = {
          listing: true,
          location: {
            $nearSphere: {
              $geometry: { type: "Point", coordinates: [hit.lon, hit.lat] },
              $maxDistance: 20000,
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
