require("dotenv").config();
const mongoose = require("mongoose");
const Food = require("./models/Food");

const places = [
  { name: "Star Kabab & Biryani House", country: "Bangladesh", address: "Old Dhaka, Dhaka", description: "Famous for traditional Dhaka-style biryani and kabab.", category: "Restaurant", foods: ["Chicken Biryani", "Kacchi Biryani", "Beef Kabab", "Borhani"], lat: 23.7104, lng: 90.4074 },
  { name: "Panshi Restaurant", country: "Bangladesh", address: "Dhanmondi, Dhaka", description: "Home-style Bengali meals and fish dishes.", category: "Restaurant", foods: ["Hilsa Curry", "Bhuna Khichuri", "Shorshe Ilish"], lat: 23.7461, lng: 90.3742 },
  { name: "Pizzeria da Michele", country: "Italy", address: "Naples, Italy", description: "Classic Neapolitan wood-fired pizza.", category: "Restaurant", foods: ["Margherita Pizza", "Marinara Pizza"], lat: 40.8499, lng: 14.2631 },
  { name: "Trattoria Roma", country: "Italy", address: "Rome, Italy", description: "Traditional Roman pasta dishes.", category: "Restaurant", foods: ["Spaghetti Carbonara", "Cacio e Pepe", "Tiramisu"], lat: 41.9028, lng: 12.4964 },
  { name: "Karim's", country: "India", address: "Jama Masjid, Delhi", description: "Legendary Mughlai restaurant since 1913.", category: "Restaurant", foods: ["Butter Chicken", "Mutton Korma", "Seekh Kebab"], lat: 28.6507, lng: 77.2334 },
  { name: "Vidyarthi Bhavan", country: "India", address: "Bengaluru, India", description: "Iconic South Indian dosa house.", category: "Restaurant", foods: ["Masala Dosa", "Idli", "Filter Coffee"], lat: 12.9436, lng: 77.5707 },
  { name: "Sukiyabashi Sushi", country: "Japan", address: "Ginza, Tokyo", description: "Fresh, high-quality sushi and sashimi.", category: "Restaurant", foods: ["Sushi", "Sashimi", "Miso Soup"], lat: 35.6717, lng: 139.7640 },
  { name: "Ichiran Ramen", country: "Japan", address: "Shibuya, Tokyo", description: "Rich tonkotsu ramen in solo booths.", category: "Restaurant", foods: ["Tonkotsu Ramen", "Gyoza"], lat: 35.6595, lng: 139.7005 },
  { name: "Jay Fai", country: "Thailand", address: "Bangkok, Thailand", description: "Street-food legend known for crab omelette.", category: "Street Food", foods: ["Pad Thai", "Tom Yum", "Crab Omelette"], lat: 13.7563, lng: 100.5018 },
  { name: "El Pollo Loco Cantina", country: "Mexico", address: "Mexico City, Mexico", description: "Tacos and traditional Mexican grill.", category: "Restaurant", foods: ["Tacos al Pastor", "Guacamole", "Churros"], lat: 19.4326, lng: -99.1332 },
  { name: "Le Bistro Parisien", country: "France", address: "Paris, France", description: "Classic French bistro fare.", category: "Restaurant", foods: ["Croissant", "French Onion Soup", "Crème Brûlée"], lat: 48.8566, lng: 2.3522 },
  { name: "Gwangjang Market", country: "South Korea", address: "Seoul, South Korea", description: "Busy street-food market.", category: "Street Food", foods: ["Bibimbap", "Kimchi Jjigae", "Tteokbokki"], lat: 37.5701, lng: 126.9996 },
];

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to:", mongoose.connection.name);

    const count = await Food.countDocuments();
    if (count > 0) {
      console.log(`Already ${count} documents exist. Skipping seed.`);
    } else {
      await Food.insertMany(places);
      console.log(`Inserted ${places.length} places.`);
    }
  } catch (err) {
    console.error("Seed error:", err.message);
  } finally {
    await mongoose.disconnect();
  }
})();