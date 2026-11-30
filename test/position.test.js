import test from "node:test";
import assert from "node:assert/strict";
import { buildCommand, buildAss, captionPlace, FRAME_H } from "../editor.js";

const base = {
  inputName: "in.mp4", start: 0, duration: 10,
  geometry: { axis: "x", cropW: 360, cropH: 640, maxOffset: 100 }, staticOffset: 0, hasTrack: false,
};
const style = (ass, name) => ass.split("\n").find((l) => l.startsWith(`Style: ${name},`)).split(",");

test("the default position is unchanged", () => {
  const ass = buildAss([{ text: "tum hi ho", a: 0, b: 2 }], "pop");
  const pop = style(ass, "Pop");
  assert.equal(pop[18], "2");
  assert.equal(Number(pop[21]), Math.round(FRAME_H * 0.3));
});

test("captions can sit at the top, middle or bottom", () => {
  const top = style(buildAss([], "pop", null, "top"), "Pop");
  assert.equal(top[18], "8");
  assert.equal(Number(top[21]), Math.round(FRAME_H * 0.25));
  const mid = style(buildAss([], "karaoke", null, "middle"), "Karaoke");
  assert.equal(mid[18], "5");
  const bottom = style(buildAss([], "classic", null, "bottom"), "Classic");
  assert.equal(bottom[18], "2");
  assert.equal(Number(bottom[21]), FRAME_H - Math.round(0.82 * FRAME_H));
  // Bottom is lower on screen than the usual spot, but above Instagram's caption area.
  assert.ok(captionPlace("bottom", "classic").y > captionPlace("lower", "classic").y);
  assert.ok(captionPlace("bottom", "classic").y < FRAME_H * 0.85);
});

test("classic drawtext captions move too", () => {
  const ys = (pos) => {
    const r = buildCommand({ ...base, captionStyle: "classic", captionPosition: pos, captions: [{ text: "tum hi ho", a: 1, b: 3 }] });
    const vf = r.args[r.args.indexOf("-vf") + 1];
    return Number(vf.match(/textfile=caption0\.txt[^,]*:y=(\d+)/)[1]);
  };
  assert.ok(ys("top") < ys("middle") && ys("middle") < ys("lower") && ys("lower") < ys("bottom"));
  assert.equal(ys("top"), Math.round(FRAME_H * 0.25));
});
