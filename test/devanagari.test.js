import test from "node:test";
import assert from "node:assert/strict";
import { buildCommand, buildAss, textWidth, wrapText, hasDevanagari } from "../editor.js";

const base = {
  inputName: "in.mp4", start: 0, duration: 10,
  geometry: { axis: "x", cropW: 360, cropH: 640, maxOffset: 100 }, staticOffset: 0, hasTrack: false,
};
const vf = (r) => r.args[r.args.indexOf("-vf") + 1];

test("Devanagari titles and classic captions go through libass with complex shaping", () => {
  const r = buildCommand({ ...base, title: "तेरे बिना", captionStyle: "classic", captions: [{ text: "दिल में", a: 1, b: 3 }] });
  assert.match(vf(r), /ass=filename=captions\.ass:fontsdir=fonts:shaping=complex/);
  assert.doesNotMatch(vf(r), /drawtext/);
  const ass = r.textFiles.find((f) => f.name === "captions.ass").text;
  assert.match(ass, /,Title,,0,0,0,,\{\\fs\d+\}तेरे बिना/);
  assert.match(ass, /,Classic,,0,0,0,,\{\\fs\d+\}दिल में/);
});

test("Latin titles and classic captions still use drawtext", () => {
  const r = buildCommand({ ...base, title: "Tere bina", captionStyle: "classic", captions: [{ text: "dil mein", a: 1, b: 3 }] });
  assert.match(vf(r), /drawtext/);
  assert.doesNotMatch(vf(r), /ass=filename/);
});

test("a Devanagari title with Latin pop captions shares one subtitle file", () => {
  const r = buildCommand({ ...base, title: "तेरे बिना", captionStyle: "pop", captions: [{ text: "tum hi ho", a: 1, b: 3 }] });
  assert.equal((vf(r).match(/ass=filename/g) || []).length, 1);
  const ass = r.textFiles.find((f) => f.name === "captions.ass").text;
  assert.match(ass, /Title/);
  assert.match(ass, /TUM/);
});

test("Devanagari widths: vowel signs above and below take no room, so words aren't split mid-letter", () => {
  assert.ok(hasDevanagari("दिल") && !hasDevanagari("dil"));
  // A sign above a letter adds nothing; one beside it adds a little.
  assert.equal(textWidth("कें", 60), textWidth("क", 60));
  assert.ok(textWidth("का", 60) > textWidth("क", 60));
  // Hard-splitting a very long word keeps each letter with its signs.
  const lines = wrapText("मुस्कुराहटेंमुस्कुराहटेंमुस्कुराहटेंमुस्कुराहटें", 100);
  assert.ok(lines.length > 1);
  for (const l of lines) assert.ok(!/^[ा-्ँ-ः]/.test(l), `line starts with a sign: ${l}`);
});

test("pop captions time Devanagari words by syllables", () => {
  const ass = buildAss([{ text: "मुस्कुराहट दिल", a: 0, b: 4, sungEnd: 3 }], "pop");
  const times = [...ass.matchAll(/Dialogue: 0,0:00:(\d+\.\d+),0:00:(\d+\.\d+),Pop/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.equal(times.length, 2);
  // मुस्कुराहट (4-5 syllables) gets more time than दिल (2).
  assert.ok(times[0][1] - times[0][0] > times[1][1] - times[1][0]);
});
