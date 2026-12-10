const mongoose = require("mongoose");

// Remembers which map areas ("tiles") were already loaded from OpenStreetMap
// and caches city-name lookups, so we never ask the public servers twice.
const osmCacheSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  kind: { type: String, required: true }, // "tile" | "geo"
  data: { type: mongoose.Schema.Types.Mixed },
  fetchedAt: { type: Date, default: Date.now },
});

module.exports = mongoose.models.OsmCache || mongoose.model("OsmCache", osmCacheSchema);