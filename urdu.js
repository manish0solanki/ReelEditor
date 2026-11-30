// Urdu script (Perso-Arabic) to romanized Hindi, the way lyrics are usually typed ("tum hi ho").
// Whisper often writes Hindi songs in Urdu script even when Hindi is chosen: sung Hindi and Urdu
// sound the same. Urdu script leaves out most short vowels, so common words come from a word list
// and anything else is spelled out letter by letter, adding the likely vowels.
// Pure functions, no browser code.

// Common words in Hindi/Urdu songs and speech, spelled the everyday way.
const WORDS = {
  "ہے": "hai", "ہیں": "hain", "ہوں": "hoon", "ہو": "ho", "ہوا": "hua", "ہوئی": "hui", "ہوئے": "hue",
  "تھا": "tha", "تھی": "thi", "تھے": "the", "تھیں": "thin", "ہوتا": "hota", "ہوتی": "hoti", "ہوتے": "hote",
  "ہوگا": "hoga", "ہوگی": "hogi", "ہونگے": "honge", "ہونا": "hona",
  "میں": "main", "مَیں": "main", "میرا": "mera", "میری": "meri", "میرے": "mere", "مجھے": "mujhe", "مجھ": "mujh",
  "مجھکو": "mujhko", "تیرا": "tera", "تیری": "teri", "تیرے": "tere", "تو": "tu", "تم": "tum", "تمہارا": "tumhara",
  "تمہاری": "tumhari", "تمہارے": "tumhare", "تمہیں": "tumhein", "تجھے": "tujhe", "تجھ": "tujh", "تجھکو": "tujhko",
  "ہم": "hum", "ہمیں": "humein", "ہمارا": "hamara", "ہماری": "hamari", "ہمارے": "hamare", "آپ": "aap",
  "وہ": "woh", "یہ": "yeh", "وو": "wo", "اس": "is", "اُس": "us", "ان": "in", "اُن": "un", "انہیں": "unhein",
  "اپنا": "apna", "اپنی": "apni", "اپنے": "apne", "خود": "khud",
  "کے": "ke", "کی": "ki", "کا": "ka", "کو": "ko", "سے": "se", "نے": "ne", "پر": "par", "پے": "pe", "تک": "tak",
  "بھی": "bhi", "ہی": "hi", "نہ": "na", "نا": "na", "نہیں": "nahin", "مت": "mat", "ہاں": "haan", "جی": "ji",
  "کیا": "kya", "کیوں": "kyun", "کیسے": "kaise", "کیسی": "kaisi", "کیسا": "kaisa", "کب": "kab", "کہاں": "kahan",
  "کون": "kaun", "کس": "kis", "کسی": "kisi", "کسے": "kise", "کوئی": "koi", "کچھ": "kuch", "کہیں": "kahin",
  "یہاں": "yahan", "وہاں": "wahan", "جہاں": "jahan", "جب": "jab", "تب": "tab", "اب": "ab", "پھر": "phir",
  "اور": "aur", "یا": "ya", "لیکن": "lekin", "مگر": "magar", "جو": "jo", "جس": "jis", "جن": "jin", "جیسے": "jaise",
  "جیسا": "jaisa", "جیسی": "jaisi", "ایسا": "aisa", "ایسی": "aisi", "ایسے": "aise", "ویسا": "waisa", "ویسے": "waise",
  "سب": "sab", "سارا": "saara", "ساری": "saari", "سارے": "saare", "بہت": "bahut", "تھوڑا": "thoda", "ایک": "ek",
  "بس": "bas", "ساتھ": "saath", "پاس": "paas", "دور": "door", "لیے": "liye", "لئے": "liye", "بعد": "baad",
  "پہلے": "pehle", "آج": "aaj", "کل": "kal", "ابھی": "abhi", "کبھی": "kabhi", "سدا": "sada", "ہمیشہ": "hamesha",
  "اندر": "andar", "باہر": "baahar", "اوپر": "upar", "نیچے": "neeche", "والا": "wala", "والی": "wali", "والے": "wale",
  "دل": "dil", "پیار": "pyaar", "پیارا": "pyaara", "پیاری": "pyaari", "محبت": "mohabbat", "عشق": "ishq",
  "جان": "jaan", "زندگی": "zindagi", "دنیا": "duniya", "آنکھیں": "aankhein", "آنکھوں": "aankhon", "آنکھ": "aankh",
  "خواب": "khwaab", "یاد": "yaad", "یادیں": "yaadein", "رات": "raat", "دن": "din", "صبح": "subah", "شام": "shaam",
  "چاند": "chaand", "سورج": "suraj", "آسمان": "aasmaan", "زمین": "zameen", "بارش": "baarish", "رب": "rab",
  "خدا": "khuda", "دعا": "dua", "قسم": "kasam", "وعدہ": "waada", "صنم": "sanam", "ساجن": "saajan", "سجنا": "sajna",
  "ماہی": "mahi", "یار": "yaar", "دوست": "dost", "دوستی": "dosti", "دھڑکن": "dhadkan", "دھوپ": "dhoop",
  "گیت": "geet", "گانا": "gaana", "سنگ": "sang", "رنگ": "rang", "خوشی": "khushi", "غم": "gham", "درد": "dard",
  "آنسو": "aansu", "ہنسی": "hansi", "چہرہ": "chehra", "نظر": "nazar", "نظریں": "nazrein", "ادا": "ada",
  "دیوانہ": "deewana", "دیوانی": "deewani", "پاگل": "pagal", "وقت": "waqt", "پل": "pal", "لمحہ": "lamha",
  "منزل": "manzil", "سفر": "safar", "راہ": "raah", "راستہ": "raasta", "راستے": "raaste", "گھر": "ghar",
  "ہاتھ": "haath", "بات": "baat", "باتیں": "baatein", "لوگ": "log", "ماں": "maa", "بھائی": "bhai", "سچ": "sach",
  "جھوٹ": "jhooth", "اچھا": "accha", "اچھی": "acchi", "اچھے": "acche", "برا": "bura", "نیا": "naya", "نئی": "nayi",
  "نئے": "naye", "ٹھیک": "theek", "دھیرے": "dheere", "آہستہ": "aahista",
  "سن": "sun", "سنو": "suno", "سنا": "suna", "سنی": "suni", "کہو": "kaho", "کہا": "kaha", "کہہ": "keh",
  "کہتا": "kehta", "کہتی": "kehti", "کہتے": "kehte", "رہا": "raha", "رہی": "rahi", "رہے": "rahe", "رہتا": "rehta",
  "رہتی": "rehti", "رہتے": "rehte", "رہنا": "rehna", "رہوں": "rahoon", "گیا": "gaya", "گئی": "gayi", "گئے": "gaye",
  "آیا": "aaya", "آئی": "aayi", "آئے": "aaye", "آ": "aa", "آؤ": "aao", "جا": "ja", "جاؤ": "jao", "جانا": "jaana",
  "جاؤں": "jaaun", "جائے": "jaaye", "جائیں": "jaayein", "کر": "kar", "کرو": "karo", "کرتا": "karta", "کرتی": "karti",
  "کرتے": "karte", "کرنا": "karna", "کرے": "kare", "دے": "de", "دو": "do", "دیا": "diya", "دی": "di", "دیتا": "deta",
  "لے": "le", "لو": "lo", "لیا": "liya", "لی": "li", "ملے": "mile", "ملا": "mila", "ملی": "mili", "ملنا": "milna",
  "دیکھ": "dekh", "دیکھو": "dekho", "دیکھا": "dekha", "دیکھی": "dekhi", "دیکھتا": "dekhta", "سوچ": "soch",
  "سوچا": "socha", "چل": "chal", "چلو": "chalo", "چلے": "chale", "چلا": "chala", "چلی": "chali", "چاہیے": "chahiye",
  "چاہتا": "chahta", "چاہتی": "chahti", "چاہت": "chaahat", "چاہوں": "chaahoon", "سکتا": "sakta", "سکتی": "sakti",
  "سکتے": "sakte", "پایا": "paaya", "لگتا": "lagta", "لگتی": "lagti", "لگے": "lage", "لگا": "laga", "لگی": "lagi",
  "بنا": "bana", "بنی": "bani", "ٹوٹا": "toota", "ٹوٹی": "tooti", "کھو": "kho", "کھویا": "khoya", "ڈر": "dar",
  "رو": "ro", "رونا": "rona", "ہنس": "hans", "ناچ": "naach", "ملک": "mulk", "شہر": "shehar", "پانی": "paani",
  "بنا": "bina", "بن": "bin", "شکوہ": "shikwa", "آئینہ": "aaina", "خاموشی": "khamoshi", "خاموشیاں": "khamoshiyaan",
  "تنہا": "tanha", "تنہائی": "tanhai", "سانسیں": "saansein", "سانس": "saans", "بانہوں": "baahon", "دھڑکنیں": "dhadkanein",
  "آگ": "aag", "ہوائیں": "hawayein", "تیرا": "tera", "باتوں": "baaton", "راتوں": "raaton", "دنوں": "dinon",
};

// Letters that are consonants, and how they sound.
const CONS = {
  "ب": "b", "پ": "p", "ت": "t", "ٹ": "t", "ث": "s", "ج": "j", "چ": "ch", "ح": "h", "خ": "kh", "د": "d", "ڈ": "d",
  "ذ": "z", "ر": "r", "ڑ": "d", "ز": "z", "ژ": "zh", "س": "s", "ش": "sh", "ص": "s", "ض": "z", "ط": "t", "ظ": "z",
  "غ": "gh", "ف": "f", "ق": "q", "ک": "k", "گ": "g", "ل": "l", "م": "m", "ن": "n", "ہ": "h",
};
const DIACRITICS = { "َ": "a", "ِ": "i", "ُ": "u" };
const SILENT = /[ًٌٍْٰٓٔ‌‍‎‏]/g;
const DIGITS = { "۰": 0, "۱": 1, "۲": 2, "۳": 3, "۴": 4, "۵": 5, "۶": 6, "۷": 7, "۸": 8, "۹": 9,
  "٠": 0, "١": 1, "٢": 2, "٣": 3, "٤": 4, "٥": 5, "٦": 6, "٧": 7, "٨": 8, "٩": 9 };

const isArabicLetter = (ch) => /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(ch);

// The same letters can come in Arabic or Persian forms; Whisper mixes them.
function normalize(w) {
  return w
    .normalize("NFC")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[هة]/g, "ہ")
    .replace(/ۀ/g, "ہ")
    .replace(/ؤ/g, "و")
    .replace(/أ|إ|ٱ/g, "ا");
}

// One word, letter by letter. Units are consonants (with ھ for aspiration, shadda for doubling,
// and a written short vowel if there is one) and long vowels; short "a"s are added between
// consonants where Hindi usually has them.
function spell(w) {
  const units = [];
  const chars = [...w];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const first = units.length === 0;
    const last = i === chars.length - 1 || (i === chars.length - 2 && chars[i + 1] === "ں");
    if (ch === "ھ") {
      const prev = units[units.length - 1];
      if (prev && prev.c && !prev.v) prev.c += "h";
      else units.push({ c: "h" });
    } else if (ch === "ّ") {
      const prev = units[units.length - 1];
      if (prev && prev.c) prev.c = prev.c[0] + prev.c;
    } else if (DIACRITICS[ch]) {
      const prev = units[units.length - 1];
      if (prev && prev.c) prev.v = DIACRITICS[ch];
    } else if (ch === "آ") {
      units.push({ vow: "aa" });
    } else if (ch === "ا") {
      units.push({ vow: first ? "a" : "aa" });
    } else if (ch === "ع") {
      if (first) units.push({ vow: "" });
    } else if (ch === "و") {
      if (first) units.push({ c: "v" });
      else units.push({ vow: "o" });
    } else if (ch === "ی") {
      if (first) units.push({ c: "y" });
      else if (chars[i + 1] === "ں" && i === chars.length - 2 && units.length && units[units.length - 1].c) {
        units.push({ vow: "ei" }); // plural -ein: aankhein, baatein
      } else if (["ا", "و", "آ"].includes(chars[i + 1])) units.push({ vow: "iy" }); // khamoshiyaan
      else units.push({ vow: last ? "i" : "ee" });
    } else if (ch === "ے") {
      units.push({ vow: "e" });
    } else if (ch === "ئ") {
      units.push({ vow: chars[i + 1] === "ے" || chars[i + 1] === "ی" || chars[i + 1] === "ا" ? "y" : "i" });
    } else if (ch === "ء") {
      // a glottal stop: silent
    } else if (ch === "ں") {
      units.push({ nasal: true });
    } else if (ch === "ہ" && last && !first) {
      // A final h after a consonant is the vowel "a" (zinda, hamesha); after a vowel it's an h.
      const prev = units[units.length - 1];
      units.push(prev && prev.c ? { vow: "a" } : { c: "h" });
    } else if (CONS[ch]) {
      units.push({ c: CONS[ch] });
    }
  }

  let out = "";
  units.forEach((u, i) => {
    const next = units[i + 1];
    if (u.nasal) {
      out += "n";
      return;
    }
    if (u.vow !== undefined) {
      out += u.vow;
      return;
    }
    out += u.c;
    if (u.v) {
      out += u.v;
      return;
    }
    // Add a short "a" after a consonant that's followed by another consonant: always before h
    // (kahin, rehta), otherwise unless that consonant has a vowel right after it (rah-taa, not ra-hataa).
    if (next && next.c !== undefined && !next.nasal) {
      const after = units[i + 2];
      const vowelAfter = after && (after.vow !== undefined || after.nasal);
      if (next.c === "h" || next.c === "hh" || !vowelAfter || i === 0) out += "a";
    }
  });
  // Everyday spelling: a final long "aa" or "ee" is written short (pyaara -> pyaara stays, raha).
  return out.replace(/aa$/, "a").replace(/ee$/, "i").replace(/^v(?=[^aeiou])/, "va");
}

function word(raw) {
  const w = normalize(raw).replace(SILENT, "");
  if (!w) return "";
  if (WORDS[w]) return WORDS[w];
  // Without written short vowels too (Whisper sometimes adds them).
  const bare = w.replace(/[َُِّ]/g, "");
  if (WORDS[bare]) return WORDS[bare];
  return spell(w);
}

// Any text: Urdu-script words are romanized, everything else is kept. Where an Urdu word and a
// Latin one touch ("weہمیں"), a space goes between them.
export function romanizeUrdu(text) {
  let out = "";
  let run = "";
  let afterUrdu = false; // the last thing written was a romanized Urdu word
  const flush = () => {
    if (!run) return;
    if (/[A-Za-z0-9]$/.test(out)) out += " ";
    out += word(run);
    run = "";
    afterUrdu = true;
  };
  for (const ch of String(text)) {
    if (DIGITS[ch] !== undefined) {
      flush();
      out += DIGITS[ch];
      afterUrdu = false;
    } else if (ch === "۔" || ch === "،" || ch === "؛") {
      flush();
      out += ",";
      afterUrdu = false;
    } else if (ch === "؟") {
      flush();
      out += "?";
      afterUrdu = false;
    } else if (isArabicLetter(ch)) {
      run += ch;
    } else {
      flush();
      if (afterUrdu && /[A-Za-z]/.test(ch)) out += " ";
      out += ch;
      afterUrdu = false;
    }
  }
  flush();
  return context(out).replace(/,\s*$/, "").replace(/\s+,/g, ",").replace(/\s+/g, " ").trim();
}

// Two common words are written the same in Urdu script but said differently: میں is "main" (I)
// or "mein" (in), and تو is "tu" (you) or "to" (then, so). Pick by the neighbouring words.
const TAKES_MEIN = new Set(["is", "us", "in", "un", "jis", "kis", "dil", "ghar", "duniya", "raat", "din", "zindagi",
  "safar", "raah", "pal", "bas", "haath", "baahon", "aankhon", "baaton", "yaadon", "khwaabon", "dhadkan", "jahan"]);
const TU_BEFORE = new Set(["hi", "hai", "ne", "mera", "meri", "mere", "jo", "kahan", "kaun", "bhi", "na", "kya", "kyun", "aaja", "aa", "mujhe", "jaane"]);
function context(text) {
  const words = text.split(" ");
  return words
    .map((w, i) => {
      const prev = (words[i - 1] || "").toLowerCase().replace(/[^a-z]/g, "");
      const next = (words[i + 1] || "").toLowerCase().replace(/[^a-z]/g, "");
      if (w === "main" && i > 0 && (TAKES_MEIN.has(prev) || /on$/.test(prev))) return "mein";
      if (w === "tu" && i > 0 && !TU_BEFORE.has(next)) return "to";
      return w;
    })
    .join(" ");
}

export function hasUrdu(text) {
  return /[؀-ۿݐ-ݿ]/.test(text);
}
