import { useEffect, useState } from "react";
import axios from "axios";
import Header from "../components/Header";
import PlaceCard from "../components/PlaceCard";

type Food = {
  _id?: string;
  id?: string;
  name?: string;
  country?: string;
  city?: string;
  address?: string;
  description?: string;
  category?: string;
  foods?: string[];
  images?: string[];
  lat?: number;
  lng?: number;
  distance?: number;
};

function calcDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
}

// ডিফল্ট লোকেশন: আক্কেলপুর
const DEFAULT_LOCATION = { lat: 24.9765, lng: 89.0195 };

export default function Dashboard() {
  const [foods, setFoods] = useState<Food[]>([]);
  const [loading, setLoading] = useState(true);
  const [cityOrArea, setCityOrArea] = useState("");
  const [foodQuery, setFoodQuery] = useState("");
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number }>(DEFAULT_LOCATION);

  const fallbackUrl = "https://world-food-finder." + "onrender.com";
  const serverUrl = (import.meta as any).env?.VITE_SERVER_URL || fallbackUrl;
  const apiBase = serverUrl.endsWith("/api") ? serverUrl : `${serverUrl.replace(/\/$/, "")}/api`;

  const fetchFoods = async () => {
    setLoading(true);

    try {
      let rawData: Food[] = [];

      if (cityOrArea.trim()) {
        const res = await axios.get(`${apiBase}/places/search`, {
          params: {
            q: foodQuery.trim() || cityOrArea.trim(),
            city: foodQuery.trim() ? cityOrArea.trim() : undefined,
            geo: "1",
          },
        });
        rawData = Array.isArray(res.data?.data) ? res.data.data : [];
      } else {
        const res = await axios.get(`${apiBase}/places/nearby`, {
          params: {
            lat: userLocation.lat,
            lng: userLocation.lng,
            radius: 100,
            q: foodQuery.trim() || undefined,
          },
        });
        rawData = Array.isArray(res.data?.data) ? res.data.data : [];
      }

      const withDistance = rawData.map((item) => {
        if (typeof item.lat === "number" && typeof item.lng === "number") {
          return {
            ...item,
            distance: calcDistanceKm(userLocation.lat, userLocation.lng, item.lat, item.lng),
          };
        }
        return item;
      });

      setFoods(withDistance);
    } catch (error) {
      console.error("Failed to load foods:", error);
      setFoods([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setUserLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
        },
        () => {
          console.log("Using default location (Akkelpur).");
        }
      );
    }
  }, []);

  useEffect(() => {
    fetchFoods();
  }, [userLocation]);

  return (
    <div>
      <Header />

      <div style={{ padding: 20, display: "flex", flexWrap: "wrap", gap: 10 }}>
        <input
          type="text"
          value={cityOrArea}
          onChange={(e) => setCityOrArea(e.target.value)}
          placeholder="City (e.g. Bogura, Joypurhat, Naogaon)"
          style={{ padding: 8, width: 220 }}
        />

        <input
          type="text"
          value={foodQuery}
          onChange={(e) => setFoodQuery(e.target.value)}
          placeholder="Food (e.g. বিরিয়ানি, pizza, coffee)"
          style={{ padding: 8, width: 220 }}
        />

        <button
          onClick={fetchFoods}
          style={{ padding: "8px 18px", cursor: "pointer" }}
        >
          Search
        </button>
      </div>

      {loading ? (
        <div style={{ padding: 20 }}>Loading nearby food places...</div>
      ) : foods.length === 0 ? (
        <div style={{ padding: 20 }}>
          No food places found. Try searching a nearby city like Bogura or Joypurhat.
        </div>
      ) : (
        foods.map((item) => (
          <PlaceCard
            key={item._id ?? item.id ?? item.name}
            name={item.name}
            country={item.country}
            city={item.city}
            address={item.address}
            description={item.description}
            category={item.category}
            foods={item.foods}
            images={item.images}
            distance={item.distance}
          />
        ))
      )}
    </div>
  );
}
