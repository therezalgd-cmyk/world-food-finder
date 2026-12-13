// Multilingual food search.
//
// A user can type a food, drink or place type in English OR in the local
// language, and we also look for the same word in the other languages:
//   "বিরিয়ানি" finds "Biryani House",  "biryani" finds "বিরিয়ানি হাউজ",
//   "pizza" finds "ピザ屋",           "coffee" finds "কফি শপ".
//
// This is a STARTER word list. Each line is one meaning written in many
// languages (lowercase). To support more words or languages, just add to it.
// The translations should be reviewed by native speakers.

const FOOD_TERMS = [
  // --- dishes ---
  ["biryani", "biriyani", "briyani", "biriani", "বিরিয়ানি", "বিরিয়ানী", "বিরানি", "बिरयानी", "بریانی", "برياني", "ビリヤニ"],
  ["pizza", "pizzeria", "পিৎজা", "পিজা", "পিজ্জা", "পিৎসা", "पिज़्ज़ा", "पिज्जा", "ピザ", "披萨", "比萨", "بيتزا", "پیزا", "피자", "พิซซ่า"],
  ["burger", "hamburger", "hamburguesa", "বার্গার", "बर्गर", "バーガー", "ハンバーガー", "汉堡", "漢堡", "همبرغر", "برجر", "햄버거", "เบอร์เกอร์"],
  ["sandwich", "sandwiches", "স্যান্ডউইচ", "सैंडविच", "サンドイッチ", "三明治", "سندويتش", "샌드위치", "แซนด์วิช", "sandviç", "sándwich"],
  ["chicken", "pollo", "poulet", "hähnchen", "tavuk", "মুরগি", "মুরগী", "চিকেন", "चिकन", "鶏肉", "チキン", "鸡肉", "雞肉", "دجاج", "치킨", "ไก่", "ayam"],
  ["beef", "boeuf", "rindfleisch", "গরুর মাংস", "বিফ", "बीफ", "牛肉", "ビーフ", "لحم بقري", "소고기", "เนื้อวัว"],
  ["mutton", "lamb", "agneau", "lamm", "খাসি", "খাসির মাংস", "মাটন", "मटन", "羊肉", "ラム", "マトン", "لحم ضأن", "양고기", "เนื้อแกะ", "kambing"],
  ["fish", "pescado", "poisson", "fisch", "balık", "মাছ", "ফিশ", "मछली", "魚", "鱼", "سمك", "생선", "ปลา", "ikan"],
  ["seafood", "mariscos", "fruits de mer", "meeresfrüchte", "deniz ürünleri", "সীফুড", "सीफूड", "シーフード", "海鲜", "海鮮", "مأكولات بحرية", "해산물", "อาหารทะเล"],
  ["noodles", "noodle", "fideos", "nouilles", "nudeln", "erişte", "নুডলস", "নুডল", "नूडल्स", "ヌードル", "麺", "面条", "麵條", "국수", "ก๋วยเตี๋ยว", "mie"],
  ["ramen", "ramyeon", "রামেন", "ラーメン", "拉面", "拉麵", "라멘", "라면", "ราเม็ง"],
  ["sushi", "সুশি", "寿司", "壽司", "すし", "スシ", "سوشي", "스시", "ซูชิ"],
  ["kebab", "kabab", "kebap", "kabob", "কাবাব", "कबाब", "ケバブ", "烤肉", "كباب", "케밥"],
  ["shawarma", "shawerma", "döner", "doner", "gyro", "শাওয়ারমা", "शावरमा", "シャワルマ", "ドネルケバブ", "沙威玛", "شاورما", "샤와르마"],
  ["pasta", "spaghetti", "pâtes", "makarna", "পাস্তা", "স্প্যাগেটি", "पास्ता", "パスタ", "意面", "意大利面", "معكرونة", "파스타", "พาสต้า"],
  ["steak", "bistec", "bifteck", "স্টেক", "स्टीक", "ステーキ", "牛排", "ستيك", "스테이크", "สเต็ก"],
  ["bbq", "barbecue", "barbeque", "grill", "grilled", "barbacoa", "ızgara", "বারবিকিউ", "বিবিকিউ", "बारबेक्यू", "バーベキュー", "焼肉", "烧烤", "燒烤", "شواء", "باربيكيو", "바비큐", "บาร์บีคิว"],
  ["rice", "fried rice", "pulao", "polao", "pilav", "arroz", "riz", "reis", "nasi", "ভাত", "পোলাও", "পোলাউ", "ফ্রাইড রাইস", "चावल", "पुलाव", "ご飯", "ライス", "米饭", "炒饭", "أرز", "밥", "ข้าว"],
  ["tehari", "তেহারি", "তেহারী"],
  ["haleem", "হালিম", "हलीम"],
  ["khichuri", "khichdi", "খিচুড়ি", "खिचड़ी"],
  ["paratha", "porota", "parotta", "roti", "naan", "nan", "পরোটা", "পরাটা", "রুটি", "নান", "पराठा", "रोटी", "नान", "ナン"],
  ["samosa", "singara", "সমোসা", "সিঙ্গাড়া", "समोसा"],
  ["fuchka", "puchka", "pani puri", "golgappa", "ফুচকা", "চটপটি", "पानी पूरी"],
  ["momo", "momos", "dumpling", "dumplings", "মোমো", "मोमो", "餃子", "饺子", "만두", "ขนมจีบ"],
  ["vegetarian", "vegan", "veg", "veggie", "vegetariano", "végétarien", "vegetarisch", "vejetaryen", "নিরামিষ", "ভেজ", "ভেজিটেরিয়ান", "शाकाहारी", "वेज", "ベジタリアン", "ビーガン", "素食", "نباتي", "채식", "มังสวิรัติ"],
  ["breakfast", "desayuno", "petit déjeuner", "frühstück", "kahvaltı", "sarapan", "নাস্তা", "নাশতা", "ব্রেকফাস্ট", "नाश्ता", "朝食", "モーニング", "早餐", "فطور", "อาหารเช้า"],
  ["halal", "helal", "হালাল", "हलाल", "ハラール", "清真", "حلال", "할랄", "ฮาลาล"],

  // --- drinks, sweets ---
  ["coffee", "kopi", "kahve", "kaffee", "koffie", "caffe", "কফি", "कॉफी", "कॉफ़ी", "コーヒー", "珈琲", "咖啡", "قهوة", "커피", "กาแฟ"],
  ["tea", "chai", "thé", "tee", "çay", "teh", "চা", "चाय", "お茶", "茶", "شاي", "ชา"],
  ["juice", "jus", "jugo", "saft", "meyve suyu", "জুস", "ज्यूस", "जूस", "ジュース", "果汁", "عصير", "주스", "น้ำผลไม้"],
  ["dessert", "sweets", "sweet", "mithai", "postre", "tatlı", "মিষ্টি", "মিষ্টান্ন", "मिठाई", "デザート", "甜点", "甜品", "حلويات", "디저트", "ของหวาน"],
  ["rosogolla", "rasgulla", "রসগোল্লা", "रसगुल्ला"],
  ["yogurt", "yoghurt", "curd", "dahi", "doi", "দই", "दही", "ヨーグルト", "酸奶", "زبادي"],
  ["ice cream", "icecream", "gelato", "helado", "dondurma", "es krim", "আইসক্রিম", "आइसक्रीम", "アイスクリーム", "冰淇淋", "雪糕", "آيس كريم", "아이스크림", "ไอศกรีม"],

  // --- kinds of places (our categories: Restaurant, Fast Food, Cafe, Bakery, Ice Cream) ---
  ["restaurant", "restaurante", "ristorante", "restoran", "lokanta", "রেস্তোরাঁ", "রেস্টুরেন্ট", "রেস্তোরা", "रेस्तरां", "रेस्टोरेंट", "レストラン", "餐厅", "餐廳", "餐馆", "مطعم", "레스토랑", "식당", "ร้านอาหาร"],
  ["fast food", "fastfood", "comida rápida", "restauration rapide", "schnellimbiss", "ফাস্ট ফুড", "ফাস্টফুড", "फास्ट फूड", "ファストフード", "快餐", "وجبات سريعة", "패스트푸드", "ฟาสต์ฟู้ด"],
  ["cafe", "café", "kafe", "coffee shop", "ক্যাফে", "কফি শপ", "कैफे", "कैफ़े", "カフェ", "咖啡馆", "咖啡店", "مقهى", "كافيه", "카페", "คาเฟ่"],
  ["bakery", "bakeries", "pastry", "panadería", "boulangerie", "bäckerei", "fırın", "বেকারি", "বেকারী", "बेकरी", "ベーカリー", "パン屋", "面包店", "麵包店", "مخبز", "베이커리", "ร้านเบเกอรี่"],

  // --- cuisines ---
  ["chinese", "chino", "chinois", "chinesisch", "চাইনিজ", "চীনা", "चाइनीज़", "चाइनीज", "中華", "中华", "中餐", "صيني", "중식", "อาหารจีน"],
  ["thai", "thaï", "থাই", "थाई", "タイ料理", "泰国菜", "泰餐", "تايلاندي", "อาหารไทย"],
  ["indian", "indien", "ভারতীয়", "इंडियन", "भारतीय", "インド料理", "印度菜", "هندي", "อาหารอินเดีย"],
  ["japanese", "japonais", "japanisch", "জাপানি", "जापानी", "日本料理", "和食", "日式", "ياباني", "일식", "อาหารญี่ปุ่น"],
  ["korean", "coréen", "koreanisch", "কোরিয়ান", "कोरियाई", "韓国料理", "韩国菜", "韓式", "كوري", "한식", "อาหารเกาหลี"],
  ["italian", "italiano", "italien", "italienisch", "italyan", "ইতালিয়ান", "इटैलियन", "イタリアン", "意大利菜", "إيطالي", "이탈리안", "อาหารอิตาเลียน"],
  ["mexican", "mexicano", "mexicain", "taco", "tacos", "burrito", "মেক্সিকান", "メキシカン", "タコス", "墨西哥", "مكسيكي", "멕시칸"],
];

// Fields a word is searched in
const SEARCH_FIELDS = ["name", "foods", "category", "menu.name", "address", "city", "country"];

const norm = (s) => String(s).normalize("NFC").toLowerCase().trim();

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

// Word -> the lines of the list it appears in
const INDEX = new Map();
const MULTI_WORD = [];
for (const group of FOOD_TERMS) {
  for (const variant of group) {
    const key = norm(variant);
    if (!INDEX.has(key)) INDEX.set(key, []);
    INDEX.get(key).push(group);
    if (key.includes(" ")) MULTI_WORD.push(key);
  }
}
MULTI_WORD.sort((a, b) => b.length - a.length); // longest first

// Bangla is often typed with interchangeable spellings (ি/ী, ু/ূ, য়/য়, ড়/ড়, ঢ়/ঢ়).
// Make the search pattern accept all of them.
function fuzzyBangla(s) {
  return s
    .replace(/\u09AF\u09BC/g, "\u09DF")
    .replace(/\u09A1\u09BC/g, "\u09DC")
    .replace(/\u09A2\u09BC/g, "\u09DD")
    .replace(/\u09DF/g, "(?:\u09DF|\u09AF\u09BC)")
    .replace(/\u09DC/g, "(?:\u09DC|\u09A1\u09BC)")
    .replace(/\u09DD/g, "(?:\u09DD|\u09A2\u09BC)")
    .replace(/[\u09BF\u09C0]/g, "[\u09BF\u09C0]")
    .replace(/[\u09C1\u09C2]/g, "[\u09C1\u09C2]");
}

// Very short words (like "চা", "doi") must be a whole word, otherwise they
// match inside many unrelated names. CJK words are fine as they are.
function toPattern(word) {
  const body = fuzzyBangla(escapeRegex(word));
  if (CJK.test(word) || word.length >= 3) return body;
  return "(?:^|[\\s,;/()\\-])" + body + "(?:$|[\\s,;/()\\-])";
}

function clauseFor(term) {
  const alternatives = new Set([term]);
  for (const group of INDEX.get(term) || []) {
    for (const v of group) alternatives.add(norm(v));
  }
  const regex = new RegExp([...alternatives].map(toPattern).join("|"), "i");
  return { $or: SEARCH_FIELDS.map((field) => ({ [field]: regex })) };
}

// Turns what the user typed into a MongoDB filter: every word must be found
// (in any language we know) in the name, food, category, menu or address.
// Returns null when there is nothing to search.
function buildTextFilter(text) {
  let rest = norm(text || "");
  if (!rest) return null;

  const terms = [];
  for (const phrase of MULTI_WORD) {
    if (rest.includes(phrase)) {
      terms.push(phrase);
      rest = rest.split(phrase).join(" ");
    }
  }
  for (const token of rest.split(/\s+/)) {
    if (/[\p{L}\p{N}]/u.test(token)) terms.push(token);
  }
  if (terms.length === 0) return null;

  return { $and: terms.slice(0, 6).map(clauseFor) };
}

module.exports = { buildTextFilter, FOOD_TERMS };