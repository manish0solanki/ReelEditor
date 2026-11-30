import test from "node:test";
import assert from "node:assert/strict";
import { romanizeUrdu, hasUrdu } from "../urdu.js";
import { cleanLine, chunksToLyrics } from "../lyrics.js";

const CASES = [
  // Lines Whisper wrote for a Hindi song (from a user's screenshot).
  ["پاتھ جو ہے اس میں باتھ وہ یہاں کہیں نہیں کیسی میں", "paath jo hai is mein baath woh yahan kahin nahin kaisi main"],
  ["پھر", "phir"],
  ["وہ ہے میری بس میں", "woh hai meri bas mein"],
  // Common song lines.
  ["تیرے بنا زندگی سے کوئی شکوہ تو نہیں", "tere bina zindagi se koi shikwa to nahin"],
  ["تجھے دیکھا تو یہ جانا صنم", "tujhe dekha to yeh jaana sanam"],
  ["تو ہی میری زندگی", "tu hi meri zindagi"],
  ["میں تیرا", "main tera"],
  ["دل میں", "dil mein"],
  ["ہمیشہ", "hamesha"],
];

test("romanizeUrdu: Urdu-script Hindi comes out as everyday romanized Hindi", () => {
  for (const [urdu, latin] of CASES) assert.equal(romanizeUrdu(urdu), latin, urdu);
});

test("romanizeUrdu: words not in the list are spelled out", () => {
  assert.equal(romanizeUrdu("دھڑکنیں"), "dhadkanein");
  assert.equal(romanizeUrdu("کہانیاں"), "kahaaniyaan");
  assert.equal(romanizeUrdu("چنّا"), "channa");
  assert.ok(/^[a-z]+$/.test(romanizeUrdu("گنگنانا")));
});

test("romanizeUrdu: keeps Latin text, separates glued words, converts digits and punctuation", () => {
  assert.equal(romanizeUrdu("بھی کے weہمیں کو"), "bhi ke we humein ko");
  assert.equal(romanizeUrdu("۲۰۲۴ میں۔"), "2024 main");
  assert.equal(romanizeUrdu("کیا؟"), "kya?");
  assert.ok(hasUrdu("ہے") && !hasUrdu("hai") && !hasUrdu("है"));
});

test("lyrics from Whisper in Urdu script become Latin lines", () => {
  assert.equal(cleanLine(" پھر "), "phir");
  const lines = chunksToLyrics([{ timestamp: [0, 2.8], text: "تو ہی میری زندگی" }], 10);
  assert.equal(lines.length, 1);
  assert.ok(lines[0].endsWith("tu hi meri zindagi"), lines[0]);
  assert.ok(!/[؀-ۿ]/.test(lines.join("")));
});

import { urduToDevanagari } from "../urdu.js";

test("urduToDevanagari: Urdu-script Hindi comes out in Devanagari", () => {
  const cases = [
    ["پاتھ جو ہے اس میں باتھ وہ یہاں کہیں نہیں کیسی میں", "पाथ जो है इस में बाथ वो यहाँ कहीं नहीं कैसी मैं"],
    ["تیرے بنا زندگی سے کوئی شکوہ تو نہیں", "तेरे बिना ज़िंदगी से कोई शिकवा तो नहीं"],
    ["تو ہی میری زندگی", "तू ही मेरी ज़िंदगी"],
    ["دل میں", "दिल में"],
    // Not in the word list: spelled out.
    ["دھڑکنیں", "धड़कनें"],
    ["کہانیاں", "कहानियाँ"],
    ["چنّا", "चन्ना"],
    ["آئے", "आए"],
    ["۲۰۲۴ میں۔", "2024 मैं"],
  ];
  for (const [urdu, deva] of cases) assert.equal(urduToDevanagari(urdu), deva, urdu);
});

test("lyrics come out in the chosen script", () => {
  assert.equal(cleanLine("تو ہی میری زندگی", "devanagari"), "तू ही मेरी ज़िंदगी");
  assert.equal(cleanLine("तू ही मेरी ज़िंदगी", "devanagari"), "तू ही मेरी ज़िंदगी");
  assert.equal(cleanLine("तुम ही हो", "latin"), "tum hi ho");
  assert.equal(cleanLine("تو ہی میری زندگی"), "tu hi meri zindagi"); // English letters by default
  const lines = chunksToLyrics([{ timestamp: [0, 2], text: "دل میں" }], 0, { script: "devanagari" });
  assert.ok(lines[0].endsWith("दिल में"), lines[0]);
});
