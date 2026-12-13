type PlaceCardProps = {
  name?: string;
  country?: string;
  city?: string;
  address?: string;
  description?: string;
  foods?: string[];
  images?: string[];
  category?: string;
  distance?: number;
};

function makeSvgCard(emoji: string, label: string, bg: string): string {
  const svg = `<svg xmlns="http://w3.org" width="120" height="120" viewBox="0 0 120 120">
    <rect width="120" height="120" rx="12" fill="${bg}"/>
    <text x="60" y="62" font-size="44" text-anchor="middle" dominant-baseline="middle">${emoji}</text>
    <text x="60" y="102" font-size="13" font-family="sans-serif" font-weight="bold" fill="#333" text-anchor="middle">${label}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function getFoodImage(images?: string[], foods?: string[], name?: string, category?: string): string {
  if (images && images.length > 0 && images[0]) {
    return images[0];
  }

  const text = `${name || ""} ${category || ""} ${(foods || []).join(" ")}`.toLowerCase();

  if (text.includes("biryani") || text.includes("বিরিয়ানি") || text.includes("kacchi") || text.includes("কাচ্চি")) {
    return makeSvgCard("🍛", "Biryani", "#FFF3E0");
  }
  if (text.includes("pizza") || text.includes("পিৎজা")) {
    return makeSvgCard("🍕", "Pizza", "#FFEBEE");
  }
  if (text.includes("burger") || text.includes("বার্গার") || text.includes("fast food")) {
    return makeSvgCard("🍔", "Fast Food", "#FFF8E1");
  }
  if (text.includes("coffee") || text.includes("কফি") || text.includes("cafe") || text.includes("tea") || text.includes("চা")) {
    return makeSvgCard("☕", "Cafe", "#EFEBE9");
  }
  if (text.includes("bakery") || text.includes("cake") || text.includes("কেক") || text.includes("sweets") || text.includes("মিষ্টি")) {
    return makeSvgCard("🍰", "Bakery", "#FCE4EC");
  }
  if (text.includes("ice cream") || text.includes("আইসক্রিম")) {
    return makeSvgCard("🍨", "Ice Cream", "#E0F7FA");
  }

  return makeSvgCard("🍽️", category || "Restaurant", "#E8F5E9");
}

export default function PlaceCard({
  name,
  country,
  city,
  address,
  description,
  foods,
  images,
  category,
  distance,
}: PlaceCardProps) {
  const imageUrl = getFoodImage(images, foods, name, category);

  return (
    <div
      style={{
        margin: 10,
        padding: 12,
        border: "1px solid #ddd",
        borderRadius: 10,
        display: "flex",
        gap: 14,
        alignItems: "center",
        backgroundColor: "#fff",
        boxShadow: "0 2px 5px rgba(0,0,0,0.05)",
      }}
    >
      <img
        src={imageUrl}
        alt={name || "Food place"}
        style={{
          width: 110,
          height: 110,
          objectFit: "cover",
          borderRadius: 8,
          flexShrink: 0,
        }}
      />
      <div>
        <h3 style={{ margin: "0 0 6px 0" }}>{name}</h3>
        <p style={{ margin: "4px 0" }}>
          <strong>Location:</strong> {city ? `${city}, ` : ""}{country || "Bangladesh"}
        </p>
        <p style={{ margin: "4px 0" }}>
          <strong>Address:</strong> {address || "Address not available"}
        </p>
        {description && (
          <p style={{ margin: "4px 0" }}>
            <strong>About:</strong> {description}
          </p>
        )}
        <p style={{ margin: "4px 0" }}>
          <strong>Foods / Category:</strong> {foods && foods.length > 0 ? foods.join(", ") : category || "Restaurant"}
        </p>
        <p style={{ margin: "4px 0", color: "#2e7d32" }}>
          <strong>Distance:</strong>{" "}
          {distance != null ? `${distance} km away` : "Nearby"}
        </p>
      </div>
    </div>
  );
}
