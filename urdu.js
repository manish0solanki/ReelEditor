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
  "زندہ": "zinda", "دلوں": "dilon", "دلِ": "dil", "تمہی": "tumhi", "تجھی": "tujhi", "سنگ": "sang", "آنا": "aana",
  "مل": "mil", "ملن": "milan", "جدا": "juda", "جدائی": "judaai", "بیتے": "beete", "لمحے": "lamhe", "پیاسا": "pyaasa", "پیاس": "pyaas", "آرزو": "aarzoo", "تمنا": "tamanna", "حسرت": "hasrat", "نصیب": "naseeb", "قسمت": "kismat", "سپنا": "sapna", "سپنے": "sapne", "پریت": "preet", "پریم": "prem", "من": "man", "تن": "tan", "دھن": "dhun", "سر": "sur", "ساز": "saaz", "آواز": "aawaz", "گلے": "gale", "ہونٹ": "honth", "ہونٹوں": "honthon", "لب": "lab", "زلف": "zulf", "زلفیں": "zulfein", "ہاتھوں": "haathon", "قدم": "qadam", "سنسار": "sansaar", "جگ": "jag", "دیس": "des", "پردیس": "pardes", "ساگر": "saagar", "ندیا": "nadiya", "ندی": "nadi", "پھول": "phool", "پھولوں": "phoolon", "کلی": "kali", "بہار": "bahaar", "موسم": "mausam", "ساون": "saawan", "بادل": "baadal", "بادلوں": "baadalon", "تارے": "taare", "ستارے": "sitaare", "روشنی": "roshni", "اندھیرا": "andhera", "سویرا": "savera", "شب": "shab", "چاندنی": "chaandni", "نیند": "neend", "جاگ": "jaag", "سونا": "sona", "رنگین": "rangeen", "سہانا": "suhaana", "حسین": "haseen", "خوبصورت": "khoobsurat", "معصوم": "maasoom", "دلبر": "dilbar", "دلدار": "dildaar", "محبوب": "mehboob", "ہمسفر": "humsafar", "ساتھی": "saathi", "سہارا": "sahaara", "اکیلا": "akela", "اکیلے": "akele", "تنہائیاں": "tanhaaiyaan", "یادوں": "yaadon", "وفا": "wafa", "بےوفا": "bewafa", "زخم": "zakhm", "دوا": "dawa", "جینا": "jeena", "جیتا": "jeeta", "مرنا": "marna", "مر": "mar", "پیا": "piya", "سجن": "sajan", "گوری": "gori", "کانہا": "kanha", "رادھا": "radha", "شیام": "shyaam", "رام": "raam", "ماتا": "maata", "دیپ": "deep", "جلے": "jale", "جلا": "jala", "آنچل": "aanchal", "چنری": "chunri", "پائل": "paayal", "کنگنا": "kangna", "بندیا": "bindiya", "جھومے": "jhoome", "ناچے": "naache", "گائے": "gaaye", "گاؤں": "gaaon", "ملنے": "milne", "جانے": "jaane", "آنے": "aane", "دینا": "dena", "لینا": "lena", "کہنا": "kehna", "سننا": "sunna", "دیکھنا": "dekhna", "کرنے": "karne", "ہونے": "hone", "رہنے": "rehne", "چاہے": "chaahe", "تبھی": "tabhi", "یہی": "yahi", "وہی": "wahi", "سبھی": "sabhi", "کیونکہ": "kyunki", "اگر": "agar", "شاید": "shaayad", "ضرور": "zaroor", "ذرا": "zara", "زیادہ": "zyaada", "کم": "kam", "ہزار": "hazaar", "لاکھ": "laakh", "بھول": "bhool", "بھولا": "bhoola", "بھولی": "bhooli", "سمجھ": "samajh", "سمجھا": "samjha", "پوچھ": "poochh", "بول": "bol", "بولو": "bolo", "بولا": "bola", "ٹوٹ": "toot", "چھوڑ": "chhod", "چھوڑا": "chhoda", "ساتھیا": "saathiya",
  "آگ": "aag", "ہوائیں": "hawayein", "تیرا": "tera", "باتوں": "baaton", "راتوں": "raaton", "دنوں": "dinon",
};

// The same words in Devanagari, keyed by their romanized spelling above.
const DEVA = {
  "hai": "है", "hain": "हैं", "hoon": "हूँ", "ho": "हो", "hua": "हुआ", "hui": "हुई", "hue": "हुए", "tha": "था",
  "thi": "थी", "the": "थे", "thin": "थीं", "hota": "होता", "hoti": "होती", "hote": "होते", "hoga": "होगा",
  "hogi": "होगी", "honge": "होंगे", "hona": "होना", "main": "मैं", "mera": "मेरा", "meri": "मेरी", "mere": "मेरे",
  "mujhe": "मुझे", "mujh": "मुझ", "mujhko": "मुझको", "tera": "तेरा", "teri": "तेरी", "tere": "तेरे", "tu": "तू",
  "tum": "तुम", "tumhara": "तुम्हारा", "tumhari": "तुम्हारी", "tumhare": "तुम्हारे", "tumhein": "तुम्हें",
  "tujhe": "तुझे", "tujh": "तुझ", "tujhko": "तुझको", "hum": "हम", "humein": "हमें", "hamara": "हमारा",
  "hamari": "हमारी", "hamare": "हमारे", "aap": "आप", "woh": "वो", "yeh": "ये", "wo": "वो", "is": "इस",
  "us": "उस", "in": "इन", "un": "उन", "unhein": "उन्हें", "apna": "अपना", "apni": "अपनी", "apne": "अपने",
  "khud": "ख़ुद", "ke": "के", "ki": "की", "ka": "का", "ko": "को", "se": "से", "ne": "ने", "par": "पर",
  "pe": "पे", "tak": "तक", "bhi": "भी", "hi": "ही", "na": "ना", "nahin": "नहीं", "mat": "मत", "haan": "हाँ",
  "ji": "जी", "kya": "क्या", "kyun": "क्यों", "kaise": "कैसे", "kaisi": "कैसी", "kaisa": "कैसा", "kab": "कब",
  "kahan": "कहाँ", "kaun": "कौन", "kis": "किस", "kisi": "किसी", "kise": "किसे", "koi": "कोई", "kuch": "कुछ",
  "kahin": "कहीं", "yahan": "यहाँ", "wahan": "वहाँ", "jahan": "जहाँ", "jab": "जब", "tab": "तब", "ab": "अब",
  "phir": "फिर", "aur": "और", "ya": "या", "lekin": "लेकिन", "magar": "मगर", "jo": "जो", "jis": "जिस", "jin": "जिन",
  "jaise": "जैसे", "jaisa": "जैसा", "jaisi": "जैसी", "aisa": "ऐसा", "aisi": "ऐसी", "aise": "ऐसे", "waisa": "वैसा",
  "waise": "वैसे", "sab": "सब", "saara": "सारा", "saari": "सारी", "saare": "सारे", "bahut": "बहुत", "thoda": "थोड़ा",
  "ek": "एक", "bas": "बस", "saath": "साथ", "paas": "पास", "door": "दूर", "liye": "लिए", "baad": "बाद",
  "pehle": "पहले", "aaj": "आज", "kal": "कल", "abhi": "अभी", "kabhi": "कभी", "sada": "सदा", "hamesha": "हमेशा",
  "andar": "अंदर", "baahar": "बाहर", "upar": "ऊपर", "neeche": "नीचे", "wala": "वाला", "wali": "वाली", "wale": "वाले",
  "dil": "दिल", "pyaar": "प्यार", "pyaara": "प्यारा", "pyaari": "प्यारी", "mohabbat": "मोहब्बत", "ishq": "इश्क़",
  "jaan": "जान", "zindagi": "ज़िंदगी", "duniya": "दुनिया", "aankhein": "आँखें", "aankhon": "आँखों", "aankh": "आँख",
  "khwaab": "ख़्वाब", "yaad": "याद", "yaadein": "यादें", "raat": "रात", "din": "दिन", "subah": "सुबह",
  "shaam": "शाम", "chaand": "चाँद", "suraj": "सूरज", "aasmaan": "आसमान", "zameen": "ज़मीन", "baarish": "बारिश",
  "rab": "रब", "khuda": "ख़ुदा", "dua": "दुआ", "kasam": "क़सम", "waada": "वादा", "sanam": "सनम", "saajan": "साजन",
  "sajna": "सजना", "mahi": "माही", "yaar": "यार", "dost": "दोस्त", "dosti": "दोस्ती", "dhadkan": "धड़कन",
  "dhoop": "धूप", "geet": "गीत", "gaana": "गाना", "sang": "संग", "rang": "रंग", "khushi": "ख़ुशी", "gham": "ग़म",
  "dard": "दर्द", "aansu": "आँसू", "hansi": "हँसी", "chehra": "चेहरा", "nazar": "नज़र", "nazrein": "नज़रें",
  "ada": "अदा", "deewana": "दीवाना", "deewani": "दीवानी", "pagal": "पागल", "waqt": "वक़्त", "pal": "पल",
  "lamha": "लम्हा", "manzil": "मंज़िल", "safar": "सफ़र", "raah": "राह", "raasta": "रास्ता", "raaste": "रास्ते",
  "ghar": "घर", "haath": "हाथ", "baat": "बात", "baatein": "बातें", "log": "लोग", "maa": "माँ", "bhai": "भाई",
  "sach": "सच", "jhooth": "झूठ", "accha": "अच्छा", "acchi": "अच्छी", "acche": "अच्छे", "bura": "बुरा",
  "naya": "नया", "nayi": "नई", "naye": "नए", "theek": "ठीक", "dheere": "धीरे", "aahista": "आहिस्ता", "sun": "सुन",
  "suno": "सुनो", "suna": "सुना", "suni": "सुनी", "kaho": "कहो", "kaha": "कहा", "keh": "कह", "kehta": "कहता",
  "kehti": "कहती", "kehte": "कहते", "raha": "रहा", "rahi": "रही", "rahe": "रहे", "rehta": "रहता", "rehti": "रहती",
  "rehte": "रहते", "rehna": "रहना", "rahoon": "रहूँ", "gaya": "गया", "gayi": "गई", "gaye": "गए", "aaya": "आया",
  "aayi": "आई", "aaye": "आए", "aa": "आ", "aao": "आओ", "ja": "जा", "jao": "जाओ", "jaana": "जाना", "jaaun": "जाऊँ",
  "jaaye": "जाए", "jaayein": "जाएँ", "kar": "कर", "karo": "करो", "karta": "करता", "karti": "करती", "karte": "करते",
  "karna": "करना", "kare": "करे", "de": "दे", "do": "दो", "diya": "दिया", "di": "दी", "deta": "देता", "le": "ले",
  "lo": "लो", "liya": "लिया", "li": "ली", "mile": "मिले", "mila": "मिला", "mili": "मिली", "milna": "मिलना",
  "dekh": "देख", "dekho": "देखो", "dekha": "देखा", "dekhi": "देखी", "dekhta": "देखता", "soch": "सोच", "socha": "सोचा",
  "chal": "चल", "chalo": "चलो", "chale": "चले", "chala": "चला", "chali": "चली", "chahiye": "चाहिए", "chahta": "चाहता",
  "chahti": "चाहती", "chaahat": "चाहत", "chaahoon": "चाहूँ", "sakta": "सकता", "sakti": "सकती", "sakte": "सकते",
  "paaya": "पाया", "lagta": "लगता", "lagti": "लगती", "lage": "लगे", "laga": "लगा", "lagi": "लगी", "bana": "बना",
  "bani": "बनी", "toota": "टूटा", "tooti": "टूटी", "kho": "खो", "khoya": "खोया", "dar": "डर", "ro": "रो",
  "rona": "रोना", "hans": "हँस", "naach": "नाच", "mulk": "मुल्क", "shehar": "शहर", "paani": "पानी", "bina": "बिना",
  "bin": "बिन", "shikwa": "शिकवा", "aaina": "आईना", "khamoshi": "ख़ामोशी", "khamoshiyaan": "ख़ामोशियाँ",
  "tanha": "तन्हा", "tanhai": "तन्हाई", "saansein": "साँसें", "saans": "साँस", "baahon": "बाँहों", "dhadkanein": "धड़कनें",
  "aag": "आग", "hawayein": "हवाएँ", "baaton": "बातों", "raaton": "रातों", "dinon": "दिनों", "zinda": "ज़िंदा", "dilon": "दिलों", "tumhi": "तुम्ही", "tujhi": "तुझी", "aana": "आना",
  "mil": "मिल", "milan": "मिलन", "juda": "जुदा", "judaai": "जुदाई", "beete": "बीते", "lamhe": "लम्हे", "pyaasa": "प्यासा", "pyaas": "प्यास", "aarzoo": "आरज़ू", "tamanna": "तमन्ना", "hasrat": "हसरत", "naseeb": "नसीब", "kismat": "क़िस्मत", "sapna": "सपना", "sapne": "सपने", "preet": "प्रीत", "prem": "प्रेम", "man": "मन", "tan": "तन", "dhun": "धुन", "sur": "सुर", "saaz": "साज़", "aawaz": "आवाज़", "gale": "गले", "honth": "होंठ", "honthon": "होंठों", "lab": "लब", "zulf": "ज़ुल्फ़", "zulfein": "ज़ुल्फ़ें", "haathon": "हाथों", "qadam": "क़दम", "sansaar": "संसार", "jag": "जग", "des": "देस", "pardes": "परदेस", "saagar": "सागर", "nadiya": "नदिया", "nadi": "नदी", "phool": "फूल", "phoolon": "फूलों", "kali": "कली", "bahaar": "बहार", "mausam": "मौसम", "saawan": "सावन", "baadal": "बादल", "baadalon": "बादलों", "taare": "तारे", "sitaare": "सितारे", "roshni": "रोशनी", "andhera": "अंधेरा", "savera": "सवेरा", "shab": "शब", "chaandni": "चाँदनी", "neend": "नींद", "jaag": "जाग", "sona": "सोना", "rangeen": "रंगीन", "suhaana": "सुहाना", "haseen": "हसीन", "khoobsurat": "ख़ूबसूरत", "maasoom": "मासूम", "dilbar": "दिलबर", "dildaar": "दिलदार", "mehboob": "महबूब", "humsafar": "हमसफ़र", "saathi": "साथी", "sahaara": "सहारा", "akela": "अकेला", "akele": "अकेले", "tanhaaiyaan": "तन्हाइयाँ", "yaadon": "यादों", "wafa": "वफ़ा", "bewafa": "बेवफ़ा", "zakhm": "ज़ख़्म", "dawa": "दवा", "jeena": "जीना", "jeeta": "जीता", "marna": "मरना", "mar": "मर", "piya": "पिया", "sajan": "सजन", "gori": "गोरी", "kanha": "कान्हा", "radha": "राधा", "shyaam": "श्याम", "raam": "राम", "maata": "माता", "deep": "दीप", "jale": "जले", "jala": "जला", "aanchal": "आँचल", "chunri": "चुनरी", "paayal": "पायल", "kangna": "कंगना", "bindiya": "बिंदिया", "jhoome": "झूमे", "naache": "नाचे", "gaaye": "गाए", "gaaon": "गाँव", "milne": "मिलने", "jaane": "जाने", "aane": "आने", "dena": "देना", "lena": "लेना", "kehna": "कहना", "sunna": "सुनना", "dekhna": "देखना", "karne": "करने", "hone": "होने", "rehne": "रहने", "chaahe": "चाहे", "tabhi": "तभी", "yahi": "यही", "wahi": "वही", "sabhi": "सभी", "kyunki": "क्योंकि", "agar": "अगर", "shaayad": "शायद", "zaroor": "ज़रूर", "zara": "ज़रा", "zyaada": "ज़्यादा", "kam": "कम", "hazaar": "हज़ार", "laakh": "लाख", "bhool": "भूल", "bhoola": "भूला", "bhooli": "भूली", "samajh": "समझ", "samjha": "समझा", "poochh": "पूछ", "bol": "बोल", "bolo": "बोलो", "bola": "बोला", "toot": "टूट", "chhod": "छोड़", "chhoda": "छोड़ा", "saathiya": "साथिया",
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

// ---- Urdu script to Devanagari ----------------------------------------------------------------
// Easier than romanizing: Devanagari letters carry the short "a" themselves, so only the written
// vowels need placing.

const D_CONS = {
  "ب": "ब", "پ": "प", "ت": "त", "ٹ": "ट", "ث": "स", "ج": "ज", "چ": "च", "ح": "ह", "خ": "ख़", "د": "द", "ڈ": "ड",
  "ذ": "ज़", "ر": "र", "ڑ": "ड़", "ز": "ज़", "ژ": "झ़", "س": "स", "ش": "श", "ص": "स", "ض": "ज़", "ط": "त", "ظ": "ज़",
  "غ": "ग़", "ف": "फ़", "ق": "क़", "ک": "क", "گ": "ग", "ل": "ल", "م": "म", "ن": "न", "ہ": "ह",
};
const D_ASPIRATE = { "ब": "भ", "प": "फ", "त": "थ", "ट": "ठ", "ज": "झ", "च": "छ", "द": "ध", "ड": "ढ", "ड़": "ढ़", "क": "ख", "ग": "घ" };
// [vowel sign after a letter, the vowel on its own]
const D_VOWEL = { aa: ["ा", "आ"], a: ["", "अ"], ee: ["ी", "ई"], i: ["ि", "इ"], u: ["ु", "उ"], e: ["े", "ए"], o: ["ो", "ओ"] };
const D_DIACRITIC = { "ِ": "i", "ُ": "u" };

function spellDeva(w) {
  const chars = [...w];
  let out = "";
  let afterLetter = false; // the last thing written was a consonant (so a vowel goes on as a sign)
  const vowel = (v) => {
    out += afterLetter ? D_VOWEL[v][0] : D_VOWEL[v][1];
    afterLetter = false;
  };
  const letter = (c) => {
    out += c;
    afterLetter = true;
  };
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const first = i === 0;
    const end = i === chars.length - 1 || (i === chars.length - 2 && chars[i + 1] === "ں");
    if (ch === "ھ") {
      const lastLetter = [...out].pop();
      if (afterLetter && D_ASPIRATE[lastLetter]) out = out.slice(0, -lastLetter.length) + D_ASPIRATE[lastLetter];
      else if (afterLetter) out += "्ह";
      else letter("ह");
    } else if (ch === "ّ") {
      if (afterLetter) {
        const lastLetter = [...out].pop();
        out += "्" + lastLetter;
      }
    } else if (D_DIACRITIC[ch]) {
      if (afterLetter) vowel(D_DIACRITIC[ch]);
    } else if (ch === "آ") {
      vowel("aa");
    } else if (ch === "ا") {
      vowel(first ? "a" : "aa");
    } else if (ch === "ع") {
      if (first) vowel("a");
    } else if (ch === "و") {
      if (first) letter("व");
      else vowel("o");
    } else if (ch === "ی") {
      if (first) letter("य");
      else if (chars[i + 1] === "ں" && i === chars.length - 2 && afterLetter) {
        out += "ें"; // plural -ein: आँखें, बातें
        afterLetter = false;
        i++;
      } else if (["ا", "و", "آ"].includes(chars[i + 1])) {
        vowel("i");
        letter("य");
      } else vowel("ee");
    } else if (ch === "ے") {
      vowel("e");
    } else if (ch === "ئ") {
      afterLetter = false; // the vowel after it stands on its own: आए, आई
    } else if (ch === "ء") {
      // silent
    } else if (ch === "ں") {
      out += /[आा]$/.test(out) ? "ँ" : "ं";
    } else if (ch === "ہ" && end && !first) {
      if (afterLetter) vowel("aa"); // ज़िंदा, हमेशा
      else letter("ह");
    } else if (D_CONS[ch]) {
      letter(D_CONS[ch]);
    }
  }
  return out;
}

function devaWord(raw) {
  const w = normalize(raw).replace(SILENT, "");
  if (!w) return "";
  const known = WORDS[w] || WORDS[w.replace(/[َُِّ]/g, "")];
  if (known && DEVA[known]) return DEVA[known];
  return spellDeva(w);
}

const D_TAKES_MEIN = new Set([...TAKES_MEIN].map((r) => DEVA[r]).filter(Boolean));
const D_TU_BEFORE = new Set([...TU_BEFORE].map((r) => DEVA[r]).filter(Boolean));
function contextDeva(text) {
  const words = text.split(" ");
  return words
    .map((w, i) => {
      const prev = (words[i - 1] || "").replace(/[^\u0900-\u097f]/g, "");
      const next = (words[i + 1] || "").replace(/[^\u0900-\u097f]/g, "");
      if (w === "मैं" && i > 0 && (D_TAKES_MEIN.has(prev) || /ों$/.test(prev))) return "में";
      if (w === "तू" && i > 0 && !D_TU_BEFORE.has(next)) return "तो";
      return w;
    })
    .join(" ");
}

// Any text: Urdu-script words become Devanagari, everything else is kept.
export function urduToDevanagari(text) {
  let out = "";
  let run = "";
  let afterUrdu = false;
  const flush = () => {
    if (!run) return;
    if (/[A-Za-z0-9]$/.test(out)) out += " ";
    out += devaWord(run);
    run = "";
    afterUrdu = true;
  };
  for (const ch of String(text)) {
    if (DIGITS[ch] !== undefined) {
      flush();
      out += DIGITS[ch];
      afterUrdu = false;
    } else if (ch === "۔") {
      flush();
      out += "।";
      afterUrdu = false;
    } else if (ch === "،" || ch === "؛") {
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
  return contextDeva(out).replace(/[।,]\s*$/, "").replace(/\s+([।,])/g, "$1").replace(/\s+/g, " ").trim();
}

export function hasUrdu(text) {
  return /[؀-ۿݐ-ݿ]/.test(text);
}
