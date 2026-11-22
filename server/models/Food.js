const mongoose = require("mongoose");

const menuItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    price: { type: Number, default: 0 },
    currency: { type: String, default: "USD" },
    image: { type: String, default: "" },
  },
  { _id: false }
);

const foodSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    country: { type: String, required: true },
    city: { type: String, default: "" },
    address: { type: String, default: "" },
    description: { type: String, default: "" },
    category: {
      type: String,
      enum: ["Restaurant", "Street Food", "Fast Food", "Cafe", "Bakery", "Grocery", "Market"],
      default: "Restaurant",
    },
    foods: [{ type: String }],
    menu: [menuItemSchema],
    images: [{ type: String }],
    phone: { type: String, default: "" },
    website: { type: String, default: "" },
    openingHours: { type: String, default: "" },
    priceRange: { type: Number, min: 1, max: 4, default: 2 },
    rating: { type: Number, default: 0 },
    lat: { type: Number, default: 0 },
    lng: { type: Number, default: 0 },
    location: {
      type: { type: String, enum: ["Point"], default: "Point" },
      coordinates: { type: [Number], default: [0, 0] }, // [lng, lat]
    },
    listing: { type: Boolean, default: true },
    source: { type: String, default: "manual" },
    osmId: { type: String, unique: true, sparse: true },
  },
  { timestamps: true }
);

foodSchema.pre("validate", function (next) {
  if (this.lat || this.lng) {
    this.location = { type: "Point", coordinates: [this.lng, this.lat] };
  }
  next();
});

foodSchema.index({ location: "2dsphere" });
foodSchema.index({ country: 1, city: 1, category: 1 });

module.exports = mongoose.model("Food", foodSchema);