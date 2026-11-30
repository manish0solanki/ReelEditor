// ffmpeg.wasm's wrapper starts a Web Worker from its own folder, and browsers only allow workers
// from the page's own site, so these two packages are served from vendor/ instead of a CDN.
import { FFmpeg } from "./vendor/ffmpeg/index.js";
import { dlog, openPanel } from "./debug.js";
import { audioFeatures, repetitionCurve, findBestMoments, findHighlights, guessContent } from "./moments.js";
import { beatGrid, cutPlan, synthDrums, encodeWav, matchMusic, toGray, frameMotion, movementGrid } from "./beats.js";
import { colorHistogram, groupFaces, followFace, tileRegions, mergeDetections } from "./faces.js";
import { chunksToLyrics } from "./lyrics.js";
import { brollPlan, singingStretches } from "./broll.js";
import { gray, sharpness, exposure, colourfulness, scoreFrames, pickCovers, coverCrop, signature } from "./thumbs.js";
import { histDistance } from "./faces.js";
import { fetchFile, toBlobURL } from "./vendor/ffmpeg-util/index.js";
import {
  SAMPLE_STEP,
  FONT_FILE,
  FONT_DIR,
  parseTime,
  parseLyrics,
  captionWindows,
  cropGeometry,
  offsetFromFraction,
  cropPath,
  trackFileText,
  buildCommand,
  AUDIO_LABELS,
  summarizeScores,
  findSongBounds,
  singingFlags,
  noiseFloor,
  loudnessDb,
  formatTime,
  parseEncodedTime,
  estimateRemaining,
  fitText,
  captionPlace,
  TITLE_FIT,
  TITLE_TOP,
  CAPTION_FIT,
  POP_FIT,
  POP_MAX_WORDS,
  POP_MAX_CHARS,
  FRAME_W,
  FRAME_H,
} from "./editor.js";

// The multi-threaded ffmpeg core is several times faster but needs SharedArrayBuffer, which browsers
// only allow on "cross-origin isolated" pages (vercel.json sends the headers for that). Anywhere
// else, such as GitHub Pages or Safari, the single-threaded core is used.
// ffmpeg.wasm's multi-threaded build can hang on some devices (it has on an Android phone, while
// starting up), so it gets a time limit to start and a watchdog while it works. If either trips, the
// app switches to the single-threaded core, and this device remembers to use that from then on.
const MULTI_THREAD_SUPPORTED = typeof SharedArrayBuffer !== "undefined" && globalThis.crossOriginIsolated === true;
const CORES = {
  multi: "https://unpkg.com/@ffmpeg/core-mt@0.12.6/dist/esm",
  single: "https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm",
};
const MT_FAILED_KEY = "reelmaker.multiThreadFailedAt";
const MT_RETRY_AFTER_MS = 30 * 24 * 3600 * 1000; // try the fast engine again after 30 days
const MT_START_TIMEOUT_MS = 20000;
const STALL_TIMEOUT_MS = 45000; // no output from the fast engine for this long = stalled
const SINGLE_START_TIMEOUT_MS = 60000; // the standard engine normally starts in a few seconds
const ENGINE_KEY = "reelmaker.engine"; // "auto", "multi" or "single", from the debug panel
const FONT_URL = "fonts/Poppins-Bold.ttf";
// Face tracking is loaded only when it's used, so if this CDN is unreachable the rest of the app
// still works and the crop falls back to the position slider.
const VISION_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";
const WASM_ROOT = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const FACE_MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";
// Song detection (YAMNet sound classifier), also loaded only when used.
const AUDIO_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-audio@0.10.14/+esm";
const AUDIO_WASM_ROOT = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-audio@0.10.14/wasm";
const AUDIO_MODEL = "https://storage.googleapis.com/mediapipe-models/audio_classifier/yamnet/float32/1/yamnet.tflite";
const LEAD_IN = 2; // seconds kept before the singing starts
const MIN_DURATION = 3;

const $ = (id) => document.getElementById(id);
const els = {
  file: $("file"),
  preview: $("preview"),
  duration: $("duration"),
  start: $("start"),
  end: $("end"),
  autotrim: $("autotrim"),
  best: $("best"),
  bestLength: $("bestLength"),
  bestOptions: $("bestOptions"),
  moments: $("moments"),
  trimNote: $("trimNote"),
  track: $("track"),
  facePicker: $("facePicker"),
  faceNote: $("faceNote"),
  faces: $("faces"),
  pos: $("pos"),
  posLabel: $("posLabel"),
  grade: $("grade"),
  title: $("title"),
  lyrics: $("lyrics"),
  lyricsWarn: $("lyricsWarn"),
  captionStyle: $("captionStyle"),
  captionPos: $("captionPos"),
  noise: $("noise"),
  music: $("music"),
  musicFile: $("musicFile"),
  musicFileRow: $("musicFileRow"),
  musicFileName: $("musicFileName"),
  musicVol: $("musicVol"),
  musicVolLabel: $("musicVolLabel"),
  musicVolRow: $("musicVolRow"),
  voiceVol: $("voiceVol"),
  voiceVolLabel: $("voiceVolLabel"),
  voiceVolRow: $("voiceVolRow"),
  beatCuts: $("beatCuts"),
  transition: $("transition"),
  transitionRow: $("transitionRow"),
  transitionHelp: $("transitionHelp"),
  matchSource: $("matchSource"),
  matchRow: $("matchRow"),
  go: $("go"),
  output: $("output"),
  progress: $("progress"),
  timer: $("timer"),
  status: $("status"),
  result: $("result"),
  download: $("download"),
  multi: $("multi"),
  multiOptions: $("multiOptions"),
  clipCount: $("clipCount"),
  clipLength: $("clipLength"),
  hookText: $("hookText"),
  clipCaptions: $("clipCaptions"),
  clipContent: $("clipContent"),
  progressBar: $("progressBar"),
  clipList: $("clipList"),
  goLabel: $("goLabel"),
};

let ffmpeg = null; // the loaded engine, or null
let engineMode = null; // "multi" or "single", once loaded
let attemptMode = null; // the engine last being loaded or used
let lastLogAt = 0;
let fontBytes = null;
let inputFile = null;
let inputName = "input.mp4";
let downloadUrl = null;

// ---- Timer shown while a reel is being built ----
// Progress comes from ffmpeg's "time=" log lines, which are steadier than its progress event.
const RATE_KEY = "reelmaker.encodeRate"; // wall-clock seconds per reel second, from the last reel
const PAGE_TITLE = document.title;
const timer = { id: null, t0: 0, encodeT0: 0, total: 0, encoded: 0, encoding: false };

function readSavedRate() {
  try {
    const v = Number(localStorage.getItem(RATE_KEY));
    return v > 0 ? v : null;
  } catch {
    return null;
  }
}

const clock = (seconds) => formatTime(Math.max(0, Math.round(seconds)));

function renderTimer() {
  const elapsed = (performance.now() - timer.t0) / 1000;
  const left = timer.encoding
    ? estimateRemaining({
        total: timer.total,
        encoded: timer.encoded,
        encodeElapsed: (performance.now() - timer.encodeT0) / 1000,
        savedRate: readSavedRate(),
      })
    : (() => {
        const rate = readSavedRate();
        return rate ? rate * timer.total : null;
      })();
  let text = `Elapsed ${clock(elapsed)}`;
  // Under 5 s left is shown as "almost done" rather than a countdown that might stall at 0:01.
  if (left != null) text += left < 5 ? " · almost done" : ` · about ${clock(left)} left`;
  els.timer.textContent = text;
  const pct = timer.encoding && timer.total ? Math.floor((100 * timer.encoded) / timer.total) : null;
  document.title = pct != null ? `${pct}% · ${PAGE_TITLE}` : `Working… · ${PAGE_TITLE}`;
}

function startTimer(total) {
  Object.assign(timer, { t0: performance.now(), total, encoded: 0, encoding: false });
  els.timer.hidden = false;
  renderTimer();
  clearInterval(timer.id);
  timer.id = setInterval(renderTimer, 1000);
}

function startEncodingTimer() {
  timer.encoding = true;
  timer.encodeT0 = performance.now();
  timer.encoded = 0;
  renderTimer();
}

function stopTimer(ok) {
  clearInterval(timer.id);
  timer.id = null;
  const elapsed = (performance.now() - timer.t0) / 1000;
  if (ok && timer.encoding && timer.total > 0) {
    const rate = (performance.now() - timer.encodeT0) / 1000 / timer.total;
    try {
      localStorage.setItem(RATE_KEY, String(rate));
    } catch {
      // storage unavailable: the next estimate just starts later
    }
  }
  timer.encoding = false;
  els.timer.textContent = ok ? `Finished in ${clock(elapsed)}` : `Stopped after ${clock(elapsed)}`;
  document.title = ok ? `Done · ${PAGE_TITLE}` : PAGE_TITLE;
}

// Set when the engine meets AV1 video (YouTube sends it often), which it can't decode.
let unreadableCodec = null;

function onEngineLog({ message }) {
  lastLogAt = performance.now();
  // ffmpeg counts repeats of the same warning on one updating line; that floods the log.
  if (/Last message repeated/.test(message)) return;
  // This engine build has no AV1 decoder (it reads H.264, HEVC, VP8 and VP9).
  if (/\[av1 @|Video: av1\b/.test(message)) unreadableCodec = "av1";
  dlog("ffmpeg", message);
  if (!timer.encoding) return;
  const t = parseEncodedTime(message);
  if (t == null) return;
  timer.encoded = Math.min(timer.total, t);
  els.progress.value = timer.total ? timer.encoded / timer.total : 0;
}

function setStatus(text) {
  if (text && text !== els.status.textContent) dlog("step", text);
  els.status.textContent = text;
}

class EngineStalled extends Error {}

function multiThreadFailedRecently() {
  try {
    const at = Number(localStorage.getItem(MT_FAILED_KEY));
    return at > 0 && Date.now() - at < MT_RETRY_AFTER_MS;
  } catch {
    return false;
  }
}

function giveUpOnMultiThread(reason) {
  console.warn("Fast (multi-threaded) video engine failed; using the standard one.", reason);
  try {
    localStorage.setItem(MT_FAILED_KEY, String(Date.now()));
  } catch {
    // storage unavailable: this page load still switches
  }
  if (ffmpeg) ffmpeg.terminate();
  ffmpeg = null;
  engineMode = null;
}

const withTimeout = (promise, ms, message) => {
  let id;
  const timeout = new Promise((_, reject) => {
    id = setTimeout(() => reject(new EngineStalled(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(id));
};

async function download(url, type, showProgress) {
  const name = url.split("/").slice(-4).join("/");
  const started = performance.now();
  let size = 0;
  dlog("info", `Downloading ${name}`);
  const blobUrl = await toBlobURL(url, type, true, ({ total, received }) => {
    size = received;
    if (showProgress && total > 0) {
      setStatus(`Downloading video engine (first time only)… ${Math.round((100 * received) / total)}%`);
    }
  });
  dlog("info", `Downloaded ${name}: ${(size / 1048576).toFixed(1)} MB in ${((performance.now() - started) / 1000).toFixed(1)} s`);
  return blobUrl;
}

function engineChoice() {
  try {
    return localStorage.getItem(ENGINE_KEY) || "auto";
  } catch {
    return "auto";
  }
}

async function loadCore(mode) {
  const base = CORES[mode];
  setStatus("Downloading video engine (first time only)…");
  const config = {
    coreURL: await download(`${base}/ffmpeg-core.js`, "text/javascript", false),
    wasmURL: await download(`${base}/ffmpeg-core.wasm`, "application/wasm", true),
  };
  if (mode === "multi") config.workerURL = await download(`${base}/ffmpeg-core.worker.js`, "text/javascript", false);
  attemptMode = mode;
  const label = mode === "multi" ? "fast (multi-threaded)" : "standard (single-threaded)";
  setStatus(`Starting video engine (${mode === "multi" ? "fast" : "standard"})…`);
  const engine = new FFmpeg();
  engine.on("log", onEngineLog);
  ffmpeg = engine;
  const started = performance.now();
  // A line every 5 s while waiting, so a hang is obvious in the debug log.
  const heartbeat = setInterval(() => {
    dlog("info", `…still waiting for the ${label} engine to start (${Math.round((performance.now() - started) / 1000)} s)`);
  }, 5000);
  try {
    await withTimeout(
      engine.load(config),
      mode === "multi" ? MT_START_TIMEOUT_MS : SINGLE_START_TIMEOUT_MS,
      `The ${label} video engine didn't start within ${(mode === "multi" ? MT_START_TIMEOUT_MS : SINGLE_START_TIMEOUT_MS) / 1000} s`
    );
  } catch (err) {
    // A failed engine can't answer any more calls: drop it so nothing waits on it.
    engine.terminate();
    if (ffmpeg === engine) ffmpeg = null;
    throw err;
  } finally {
    clearInterval(heartbeat);
  }
  engineMode = mode;
  console.info(`Video engine loaded: ${label}, in ${((performance.now() - started) / 1000).toFixed(1)} s.`);
}

async function loadEngine() {
  if (ffmpeg && engineMode) return;
  const choice = engineChoice();
  const failedBefore = multiThreadFailedRecently();
  dlog(
    "info",
    `Engine choice: ${choice} · fast engine possible here: ${MULTI_THREAD_SUPPORTED} · fast engine failed recently: ${failedBefore}`
  );
  if (choice === "multi" && !MULTI_THREAD_SUPPORTED) {
    dlog("warn", "The fast engine can't run on this page (not cross-origin isolated), so using the standard one.");
  }
  // On the /fast test page, always try the fast engine (unless Standard is forced).
  const onFastPage = location.pathname.replace(/\/$/, "") === "/fast";
  const tryMulti =
    MULTI_THREAD_SUPPORTED && (choice === "multi" || (choice === "auto" && (!failedBefore || onFastPage)));
  if (tryMulti && choice !== "single") {
    try {
      await loadCore("multi");
      return;
    } catch (err) {
      giveUpOnMultiThread(err);
      if (choice === "multi") throw err;
    }
  }
  await loadCore("single");
}

// Runs ffmpeg. With the fast engine, a watchdog rejects if ffmpeg goes quiet for too long.
async function execWatched(args) {
  dlog("info", `ffmpeg ${args.join(" ")}`);
  if (engineMode !== "multi") return ffmpeg.exec(args);
  lastLogAt = performance.now();
  let id;
  const stalled = new Promise((_, reject) => {
    id = setInterval(() => {
      if (performance.now() - lastLogAt > STALL_TIMEOUT_MS) reject(new EngineStalled("The fast video engine stalled"));
    }, 2000);
  });
  try {
    return await Promise.race([ffmpeg.exec(args), stalled]);
  } finally {
    clearInterval(id);
  }
}

async function loadFont() {
  if (!fontBytes) {
    const res = await fetch(FONT_URL);
    fontBytes = new Uint8Array(await res.arrayBuffer());
  }
  // ffmpeg.writeFile hands the buffer over to its worker, which empties it on this side.
  // Return a copy so the cached font is still there for the next reel.
  return fontBytes.slice();
}

function seekTo(video, time) {
  return new Promise((resolve) => {
    if (Math.abs(video.currentTime - time) < 0.01) return resolve();
    const done = () => {
      clearTimeout(timer);
      video.removeEventListener("seeked", done);
      resolve();
    };
    const timer = setTimeout(done, 1500);
    video.addEventListener("seeked", done);
    video.currentTime = time;
  });
}

// ---- Faces: detection, choosing who to follow, tracking ----
let faceDetector = null;
let faceTarget = null; // the person chosen in the face picker, or null for "largest face"
let faceScanJob = null;
let faceScanToken = 0;
const FACE_SCAN_FRAMES = 8;

async function getFaceDetector() {
  if (!faceDetector) {
    const { FaceDetector, FilesetResolver } = await import(VISION_URL);
    const vision = await FilesetResolver.forVisionTasks(WASM_ROOT);
    faceDetector = await FaceDetector.createFromOptions(vision, {
      baseOptions: { modelAssetPath: FACE_MODEL, delegate: "CPU" },
      runningMode: "IMAGE",
    });
  }
  return faceDetector;
}

// Canvases the video regions are drawn into for detection, reused between frames.
const TILE = 384;
let tileCanvas = null;

// Every face in the video's current frame, as { cx, cy, w, h } fractions of the frame, a score and a
// colour histogram (and a thumbnail for the picker). The detector runs on the whole frame and on
// overlapping square tiles, so faces filmed from a distance are found too.
function detectFaces(detector, video, { thumbnails = false } = {}) {
  const { videoWidth: W, videoHeight: H } = video;
  if (!tileCanvas) {
    tileCanvas = document.createElement("canvas");
    tileCanvas.width = tileCanvas.height = TILE;
  }
  const ctx = tileCanvas.getContext("2d", { willReadFrequently: true });
  const found = [];
  for (const r of tileRegions(W, H)) {
    // Each region is scaled into the TILE x TILE canvas (the whole frame keeps its shape).
    const scale = TILE / Math.max(r.w, r.h);
    const dw = Math.round(r.w * scale);
    const dh = Math.round(r.h * scale);
    ctx.clearRect(0, 0, TILE, TILE);
    ctx.drawImage(video, r.x, r.y, r.w, r.h, 0, 0, dw, dh);
    const { detections = [] } = detector.detect(tileCanvas);
    if (!detections.length) continue;
    const pixels = ctx.getImageData(0, 0, TILE, TILE).data;
    for (const d of detections) {
      const bb = d.boundingBox;
      if (bb.originX + bb.width > dw + 2 || bb.originY + bb.height > dh + 2) continue; // in the blank margin
      const det = {
        cx: (r.x + (bb.originX + bb.width / 2) / scale) / W,
        cy: (r.y + (bb.originY + bb.height / 2) / scale) / H,
        w: bb.width / scale / W,
        h: bb.height / scale / H,
        score: d.categories?.[0]?.score ?? 0,
        hist: colorHistogram(pixels, TILE, TILE, { x: bb.originX, y: bb.originY, w: bb.width, h: bb.height }),
      };
      if (thumbnails) {
        // A square crop around the face with some margin, for the picker, taken from the full video frame.
        const size = (Math.max(bb.width, bb.height) / scale) * 1.6;
        const thumb = document.createElement("canvas");
        thumb.width = thumb.height = 96;
        thumb.getContext("2d").drawImage(video, det.cx * W - size / 2, det.cy * H - size / 2, size, size, 0, 0, 96, 96);
        det.thumb = thumb.toDataURL("image/jpeg", 0.85);
      }
      found.push(det);
    }
  }
  return mergeDetections(found);
}

function renderFacePicker(people) {
  els.faces.textContent = "";
  const options = [{ label: "Automatic", person: null }, ...people.map((p, i) => ({ label: `Person ${i + 1}`, person: p }))];
  for (const { label, person } of options) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "face";
    b.setAttribute("aria-pressed", String(faceTarget === person));
    if (person) {
      const img = document.createElement("img");
      img.src = person.best.det.thumb;
      img.alt = label;
      b.append(img);
    } else {
      const auto = document.createElement("span");
      auto.className = "auto";
      auto.textContent = "★";
      auto.setAttribute("aria-hidden", "true");
      b.append(auto);
    }
    const name = document.createElement("span");
    name.textContent = person ? label : "Largest face";
    b.append(name);
    b.addEventListener("click", () => {
      faceTarget = person;
      dlog("info", person ? `Following ${label} (around ${Math.round(person.cx * 100)}% across)` : "Following the largest face");
      renderFacePicker(people);
    });
    els.faces.append(b);
  }
}

// Looks at a few frames across the video for the people in it; offers a choice if there's more than one.
async function scanFaces() {
  const token = ++faceScanToken;
  const video = els.preview;
  const { videoWidth: srcW, videoHeight: srcH, duration } = video;
  if (!els.track.checked || !inputFile || !srcW || !Number.isFinite(duration)) return;
  els.facePicker.hidden = false;
  els.faces.textContent = "";
  els.faceNote.textContent = "Looking for faces…";
  try {
    const detector = await getFaceDetector();
    const frames = [];
    video.pause();
    for (let i = 0; i < FACE_SCAN_FRAMES; i++) {
      const t = duration * (0.05 + (0.9 * i) / (FACE_SCAN_FRAMES - 1));
      await seekTo(video, t);
      if (token !== faceScanToken) return;
      frames.push({ t, dets: detectFaces(detector, video, { thumbnails: true }) });
    }
    await seekTo(video, 0);
    const people = groupFaces(frames);
    dlog("info", `Face scan: ${people.length} ${people.length === 1 ? "person" : "people"} (${frames.map((f) => f.dets.length).join("/")} faces in ${frames.length} frames)`);
    if (people.length >= 2) {
      els.faceNote.textContent = `${people.length} people found. Who should the camera follow?`;
      renderFacePicker(people);
    } else {
      els.facePicker.hidden = true;
    }
  } catch (err) {
    console.warn("Face scan failed", err);
    if (token === faceScanToken) els.facePicker.hidden = true;
  }
}

function startFaceScan() {
  faceTarget = null;
  els.facePicker.hidden = true;
  faceScanJob = els.track.checked ? scanFaces() : null;
}

// Samples the video every SAMPLE_STEP seconds and finds the singer in each frame: the chosen person
// if one was picked, otherwise the largest face. Returns [{ t, c }] where c is the face centre along
// the crop axis (0..1), or null.
async function trackSinger(video, startT, duration, geometry, srcW, srcH) {
  const detector = await getFaceDetector();
  const count = Math.floor(duration / SAMPLE_STEP) + 1;
  const frames = [];
  video.pause();
  for (let i = 0; i < count; i++) {
    const t = i * SAMPLE_STEP;
    await seekTo(video, startT + t);
    frames.push({ t, dets: detectFaces(detector, video) });
    if (i % 10 === 0) setStatus(`Finding the singer… ${Math.round((100 * i) / count)}%`);
  }
  const along = (det) => (det ? (geometry.axis === "y" ? det.cy : det.cx) : null);
  if (faceTarget) {
    const path = followFace(frames, faceTarget);
    dlog("info", `Following the chosen person: seen in ${path.filter((p) => p.det).length} of ${path.length} samples`);
    return path.map((p) => ({ t: p.t, c: along(p.det) }));
  }
  return frames.map((f) => ({
    t: f.t,
    c: along(f.dets.reduce((a, d) => (!a || d.w * d.h > a.w * a.h ? d : a), null)),
  }));
}

els.pos.addEventListener("input", () => {
  els.posLabel.textContent = els.pos.value;
});

let audioClassifier = null;
let trimJob = null; // promise of the running sound analysis, so "Make reel" can wait for it
let trimToken = 0;
let analysis = null; // { file, duration, windows, features } for the current video
let moments = [];
const BEST_KEY = "reelmaker.best"; // remembers the "best moment" checkbox and length

function setTrimNote(text) {
  els.trimNote.hidden = !text;
  els.trimNote.textContent = text;
}

// Decodes the video's sound to 16 kHz mono, scores each ~1 s window with YAMNet, and measures
// loudness and pitch fingerprints (for finding the chorus). Done once per video.
// Any audio or video file's sound as 16 kHz mono.
async function decodeMono(file) {
  const t0 = performance.now();
  const bytes = await file.arrayBuffer();
  const decoded = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(bytes);
  const mono = new Float32Array(decoded.length);
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    const data = decoded.getChannelData(c);
    for (let i = 0; i < data.length; i++) mono[i] += data[i] / decoded.numberOfChannels;
  }
  dlog("info", `Sound decoded (${file.name}): ${decoded.duration.toFixed(1)} s in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  return { mono, sampleRate: decoded.sampleRate };
}

async function analyzeAudio(file) {
  const { mono, sampleRate } = await decodeMono(file);
  const decoded = { sampleRate };

  if (!audioClassifier) {
    const { AudioClassifier, FilesetResolver } = await import(AUDIO_URL);
    const fileset = await FilesetResolver.forAudioTasks(AUDIO_WASM_ROOT);
    audioClassifier = await AudioClassifier.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: AUDIO_MODEL },
      maxResults: -1,
      categoryAllowlist: AUDIO_LABELS,
    });
  }
  const t1 = performance.now();
  const windows = audioClassifier.classify(mono, decoded.sampleRate).map((r) => {
    const scores = {};
    for (const c of r.classifications[0]?.categories || []) scores[c.categoryName] = c.score;
    return { t: r.timestampMs / 1000, ...summarizeScores(scores) };
  });
  const t2 = performance.now();
  const features = audioFeatures(mono, decoded.sampleRate);
  features.repetition = repetitionCurve(features.chroma, features.hop);
  dlog(
    "info",
    `Sound analysed: classifier ${((t2 - t1) / 1000).toFixed(1)} s, loudness and chorus ${((performance.now() - t2) / 1000).toFixed(1)} s`
  );
  return { windows, features, mono, sampleRate };
}

function saveBestChoice() {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify({ on: els.best.checked, length: els.bestLength.value }));
  } catch {
    // ignore
  }
}

function renderMoments(selected) {
  els.moments.textContent = "";
  moments.forEach((m, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "moment";
    b.setAttribute("aria-pressed", String(i === selected));
    const when = document.createElement("strong");
    when.textContent = `${i + 1}. ${formatTime(m.start)} – ${formatTime(m.end)}`;
    const score = document.createElement("span");
    score.className = "score";
    score.textContent = m.parts ? `score ${m.score}` : "";
    const why = document.createElement("small");
    why.textContent = m.reasons.join(" · ");
    b.append(when, score, why);
    b.addEventListener("click", () => useMoment(i));
    els.moments.append(b);
  });
}

function useMoment(i) {
  const m = moments[i];
  if (!m) return;
  els.start.value = formatTime(m.start);
  els.end.value = formatTime(m.end);
  renderMoments(i);
  setTrimNote(
    `Using moment ${i + 1}: ${formatTime(m.start)} to ${formatTime(m.end)} (${formatTime(m.end - m.start)} long). ` +
      (moments.length > 1 ? "Tap another one above to use it instead, or adjust Start and End." : "Adjust Start and End if needed.")
  );
}

// Sets Start and End from the analysis: the best moment, or the whole song.
function applyTrim() {
  if (!analysis || analysis.file !== inputFile) return;
  const { windows, features, duration } = analysis;
  const b = findSongBounds(windows, duration, { leadIn: LEAD_IN });

  if (els.best.checked) {
    moments = findBestMoments({
      features,
      windows,
      sings: singingFlags(windows),
      duration,
      length: Number(els.bestLength.value),
      song: b.found ? { start: b.start, end: b.end } : null,
    });
    dlog("info", `Best moments: ${moments.map((m) => `${formatTime(m.start)}-${formatTime(m.end)} (${m.score})`).join(", ")}`);
    if (moments.length) useMoment(0);
    else setTrimNote("Couldn't pick a best moment in this video. Set Start and End yourself.");
    return;
  }

  moments = [];
  els.moments.textContent = "";
  if (!els.autotrim.checked) {
    setTrimNote("");
    return;
  }
  if (!b.found) {
    setTrimNote("Couldn't find a song in this video's sound. Set Start and End yourself.");
    return;
  }
  els.start.value = formatTime(b.start);
  els.end.value = formatTime(b.end);
  const length = b.end - b.start;
  const parts = [
    b.found === "singing"
      ? `Singing starts at ${formatTime(b.singStart)} and the song ends at ${formatTime(b.songEnd)}.`
      : `Couldn't pick out the singing, so this is trimmed to the music (${formatTime(b.singStart)} to ${formatTime(b.songEnd)}).`,
    `Reel length ${formatTime(length)}. Adjust Start or End if needed.`,
  ];
  if (length > 180) parts.push("Instagram reels can be at most 3 minutes, so you may need to shorten it.");
  else if (length > 90) parts.push("Long reels take several minutes to build on a phone.");
  setTrimNote(parts.join(" "));
}

async function runAnalysis(file, duration) {
  const token = ++trimToken;
  setTrimNote(
    els.best.checked
      ? "Listening for the best moment (chorus, strongest vocals, most energy)…"
      : "Listening for where the singing starts and the song ends…"
  );
  try {
    const result = await analyzeAudio(file);
    if (token !== trimToken) return; // a different video was picked meanwhile
    analysis = { file, duration, ...result };
    applyTrim();
  } catch (err) {
    console.warn("Sound analysis failed", err);
    if (token === trimToken) setTrimNote("Couldn't analyse the sound on this device. Set Start and End yourself.");
  }
}

// Called when a video is picked or an option changes: analyse once, then reuse the results.
function updateTrim() {
  els.bestOptions.hidden = !els.best.checked;
  const d = els.preview.duration;
  if (!inputFile || !Number.isFinite(d)) return;
  if (!els.autotrim.checked && !els.best.checked) {
    trimToken++;
    moments = [];
    els.moments.textContent = "";
    setTrimNote("");
    return;
  }
  if (analysis && analysis.file === inputFile) applyTrim();
  else trimJob = runAnalysis(inputFile, d);
}

// Loads a video (picked from the device, or downloaded from a link) into the app.
function useVideoFile(file) {
  if (!file) return;

  inputFile = file;
  document.getElementById("fileName").textContent = file.name;
  const ext = (file.name.split(".").pop() || "mp4").toLowerCase();
  inputName = `input.${ext}`;
  trimToken++; // cancel any analysis still running for the previous video
  trimJob = null;
  analysis = null;
  moments = [];
  els.moments.textContent = "";
  setTrimNote("");

  els.preview.src = URL.createObjectURL(file);
  demo.video.src = els.preview.src;
  els.preview.onloadedmetadata = () => {
    const d = els.preview.duration;
    els.duration.textContent = d.toFixed(1);
    els.start.value = "0";
    els.end.value = String(Math.min(d, 45).toFixed(1));
    updateTrim();
    startFaceScan();
  };
  setStatus("");
  els.output.hidden = true;
}

els.file.addEventListener("change", () => useVideoFile(els.file.files[0]));

// Typing a time yourself takes over from analysis that's still running.
for (const input of [els.start, els.end]) {
  input.addEventListener("input", () => {
    if (els.trimNote.textContent.startsWith("Listening")) {
      trimToken++;
      setTrimNote("");
    }
    if (moments.length) renderMoments(-1); // no moment is selected any more
  });
}

els.autotrim.addEventListener("change", updateTrim);
els.best.addEventListener("change", () => {
  saveBestChoice();
  updateTrim();
});
els.bestLength.addEventListener("change", () => {
  saveBestChoice();
  updateTrim();
});
try {
  const saved = JSON.parse(localStorage.getItem(BEST_KEY) || "null");
  if (saved) {
    els.best.checked = !!saved.on;
    if (saved.length) els.bestLength.value = saved.length;
  }
} catch {
  // ignore
}
els.bestOptions.hidden = !els.best.checked;

els.lyrics.addEventListener("input", () => {
  const { bad } = parseLyrics(els.lyrics.value);
  els.lyricsWarn.hidden = bad.length === 0;
  els.lyricsWarn.textContent = bad.length
    ? `These lines need a time and text, like "0:12 lyric": line${bad.length > 1 ? "s" : ""} ${bad.join(", ")}`
    : "";
});

// ---- Beats from movement ----
// Plays the reel's stretch silently at 2x speed and measures how much each frame changed from the one
// before (on a 64-pixel-wide greyscale thumbnail), with each frame's exact time in the video. Steps,
// claps and arm hits are bursts of change. Without requestVideoFrameCallback it steps through instead.
const MOTION_W = 64;

async function captureMotion(video, startT, duration) {
  const W = MOTION_W;
  const H = Math.max(8, Math.round((MOTION_W * video.videoHeight) / video.videoWidth));
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const samples = [];
  let prev = null;
  let prevT = 0;
  const grab = (t) => {
    ctx.drawImage(video, 0, 0, W, H);
    const cur = toGray(ctx.getImageData(0, 0, W, H).data);
    // The change happened somewhere between the two frames: credit it to the midpoint, not the later
    // frame (which made the beat land ~45 ms late in a test).
    if (prev) samples.push({ t: (prevT + t) / 2, motion: frameMotion(prev, cur) });
    prev = cur;
    prevT = t;
  };
  const progress = (t) => setStatus(`Watching the movement for the beat… ${Math.min(99, Math.round((100 * t) / duration))}%`);

  const saved = { muted: video.muted, rate: video.playbackRate, time: video.currentTime };
  video.pause();
  await seekTo(video, startT);
  try {
    if (video.requestVideoFrameCallback) {
      video.muted = true;
      video.playbackRate = 2;
      await new Promise((resolve, reject) => {
        let lastProgress = 0;
        const stop = setTimeout(resolve, (duration / 2 + 15) * 1000); // never wait forever
        const onFrame = (_, meta) => {
          const t = meta.mediaTime - startT;
          if (t >= 0) grab(t);
          if (t - lastProgress >= 1) {
            progress(t);
            lastProgress = t;
          }
          if (t >= duration || video.ended) {
            clearTimeout(stop);
            resolve();
          } else video.requestVideoFrameCallback(onFrame);
        };
        video.requestVideoFrameCallback(onFrame);
        video.play().catch((err) => {
          clearTimeout(stop);
          reject(err);
        });
      });
    } else {
      // Fallback: step through at 12 frames a second.
      for (let t = 0; t < duration; t += 1 / 12) {
        await seekTo(video, startT + t);
        grab(t);
        if (Math.round(t * 12) % 24 === 0) progress(t);
      }
    }
  } finally {
    video.pause();
    video.muted = saved.muted;
    video.playbackRate = saved.rate;
    await seekTo(video, saved.time);
  }
  dlog("info", `Movement: ${samples.length} frames over ${duration.toFixed(1)} s (${(samples.length / duration).toFixed(0)} per second of video)`);
  return samples;
}

const MIN_BEAT = 0.15; // beat-grid confidence needed to follow a beat

// The beat of the reel's stretch, from its sound or from the people's movement.
// source: "sound", "movement" or "auto" (the sound's if it's clear, otherwise the movement's).
async function reelBeat(source, clip, startT, duration) {
  const sound = beatGrid(clip.mono, clip.sampleRate);
  dlog("info", `Beat in the sound: ${sound.bpm} BPM, confidence ${sound.confidence.toFixed(2)}`);
  if (source === "sound" || (source === "auto" && sound.confidence >= MIN_BEAT)) return { grid: sound, from: "sound" };
  const moves = movementGrid(await captureMotion(els.preview, startT, duration), duration);
  dlog("info", `Beat in the movement: ${moves.bpm} BPM, ${moves.beats.length} beats, confidence ${moves.confidence.toFixed(2)}`);
  if (source === "movement" || moves.confidence >= MIN_BEAT) return { grid: moves, from: "movement" };
  return { grid: sound, from: "sound" };
}

// ---- Sound and music ----
const SOUND_KEY = "reelmaker.sound";
let musicBeatCache = null; // { file, mono, sampleRate } of the chosen music file

// The performance's sound for the reel's stretch, as 16 kHz mono, plus the whole video's sound.
async function performanceSlice(startT, duration) {
  let src = analysis && analysis.file === inputFile ? analysis : null;
  if (!src) src = await decodeMono(inputFile);
  const { mono, sampleRate } = src;
  return {
    whole: mono,
    mono: mono.subarray(Math.round(startT * sampleRate), Math.round((startT + duration) * sampleRate)),
    sampleRate,
  };
}

// Works out everything the sound options need: the noise floor, the music file to mix in, and the
// close-up stretches for beat cuts. Returns { noiseFloorDb, music: { name, bytes, volume, duck } | null, closeups }.
async function prepareSound(startT, duration) {
  const noise = els.noise.value;
  const music = els.music.value;
  const cuts = els.beatCuts.checked;
  const result = { noiseFloorDb: -60, music: null, closeups: [], notes: [] };
  if (noise === "off" && music === "none" && !cuts) return result;
  if (music === "file" && !els.musicFile.files[0]) throw new Error("Choose a music file, or set Background music to None");

  setStatus("Listening to the sound for the music and edit…");
  const clip = await performanceSlice(startT, duration);
  if (noise !== "off") {
    // The quietest moments of the whole video show the background noise best (the clip itself may
    // be all music); noiseFilters also caps the estimate in case the video never goes quiet.
    const clipFloor = noiseFloor(loudnessDb(clip.mono, clip.sampleRate));
    const videoFloor = noiseFloor(loudnessDb(clip.whole, clip.sampleRate));
    result.noiseFloorDb = Math.min(clipFloor, videoFloor);
    dlog("info", `Noise floor: clip ${clipFloor.toFixed(1)} dB, whole video ${videoFloor.toFixed(1)} dB (${noise} reduction)`);
  }

  // The beat to follow: the music file's if there is one, otherwise the performance's.
  let grid = null;
  let matched = null;
  if (music === "file" || cuts || music === "beat") {
    if (music === "file" && els.matchSource.value !== "off") {
      // Match the music to the video's own beat (from its sound or the people's movement): speed it
      // up or down and line up the bars.
      const file = els.musicFile.files[0];
      if (!file) throw new Error("Choose a music file, or set Background music to None");
      if (!musicBeatCache || musicBeatCache.file !== file) musicBeatCache = { file, ...(await decodeMono(file)) };
      const { mono, sampleRate } = musicBeatCache;
      const { grid: videoGrid, from } = await reelBeat(els.matchSource.value, clip, startT, duration);
      // The music's beat over its first 6 minutes (enough to find a good starting point).
      const musicGrid = beatGrid(mono.subarray(0, Math.min(mono.length, 360 * sampleRate)), sampleRate);
      matched = matchMusic(videoGrid, musicGrid, duration);
      matched.from = from;
      dlog(
        "info",
        `Music match: video ${videoGrid.bpm} BPM (confidence ${videoGrid.confidence.toFixed(2)}), music ${musicGrid.bpm} BPM ` +
          `(confidence ${musicGrid.confidence.toFixed(2)}): ` +
          (matched.ok
            ? `speed x${matched.tempo}, start ${matched.start.toFixed(2)} s into the music, ${Math.round(matched.fraction * 100)}% of beats line up`
            : `not matched, ${matched.reason}`)
      );
      if (matched.ok) {
        const pct = (matched.tempo - 1) * 100;
        result.notes.push(
          `Music matched to the ${from === "movement" ? "people's movement" : "video's beat"}: ${matched.musicBpm} → ${matched.videoBpm} BPM` +
            ` (${pct >= 0 ? "+" : ""}${pct.toFixed(1)}% speed), starting ${formatTime(matched.start * matched.tempo)} into the song,` +
            ` ${Math.round(matched.fraction * 100)}% of beats line up.`
        );
        grid = matched;
      } else {
        const why = from === "movement" ? matched.reason.replace("the video's sound", "the movement") : matched.reason;
        result.notes.push(`Couldn't match the music to the video: ${why}. It plays from the start at its own speed.`);
        grid = beatGrid(mono.subarray(0, Math.round(duration * sampleRate)), sampleRate);
      }
    } else if (music === "file") {
      const file = els.musicFile.files[0];
      if (!file) throw new Error("Choose a music file, or set Background music to None");
      if (!musicBeatCache || musicBeatCache.file !== file) musicBeatCache = { file, ...(await decodeMono(file)) };
      const { mono, sampleRate } = musicBeatCache;
      grid = beatGrid(mono.subarray(0, Math.round(duration * sampleRate)), sampleRate);
      const musicLength = mono.length / sampleRate;
      if (musicLength < duration && grid.beats.length) {
        // The music loops: repeat its beats.
        const one = grid.beats.filter((b) => b < musicLength);
        const extend = (list) => {
          const out = [];
          for (let k = 0; k * musicLength < duration; k++) for (const b of list) if (b + k * musicLength < duration) out.push(b + k * musicLength);
          return out;
        };
        grid = { ...grid, beats: extend(one), downbeats: extend(grid.downbeats.filter((b) => b < musicLength)) };
      }
    } else {
      // The generated beat and the cuts follow the performance: its sound, or its movement if the
      // sound has no clear beat.
      const beat = await reelBeat("auto", clip, startT, duration);
      grid = beat.grid;
      if (beat.from === "movement") result.notes.push("The sound has no clear beat, so the beat comes from the people's movement.");
    }
    dlog("info", `Beat: ${grid.bpm} BPM, ${grid.beats.length} beats, confidence ${grid.confidence.toFixed(2)}`);
  }

  if (music === "beat") {
    let { beats, phase } = grid;
    if (grid.confidence < MIN_BEAT || beats.length < 4) {
      // No clear pulse to follow (for example unaccompanied singing, standing still): a steady 100 BPM.
      beats = [];
      for (let t = 0.3; t < duration; t += 0.6) beats.push(t);
      phase = 0;
      result.notes.push("No clear beat in the performance's sound or movement, so the drums keep a steady 100 BPM.");
    }
    const drums = synthDrums(beats, phase, duration, 44100);
    result.music = { name: "music.wav", bytes: encodeWav(drums, 44100), volume: Number(els.musicVol.value) / 100, duck: "light" };
  } else if (music === "file") {
    const file = els.musicFile.files[0];
    const ext = (file.name.split(".").pop() || "mp3").toLowerCase().replace(/[^a-z0-9]/g, "") || "mp3";
    result.music = { name: `music.${ext}`, bytes: new Uint8Array(await file.arrayBuffer()), volume: Number(els.musicVol.value) / 100, duck: "strong" };
    if (matched?.ok) Object.assign(result.music, { tempo: matched.tempo, start: matched.start });
  }

  if (cuts) {
    result.closeups = cutPlan(grid || { confidence: 0 }, duration);
    // The beats in reel time, for the "Beat bounce" transition (a steady 100 BPM without a clear beat).
    if (grid && grid.confidence >= MIN_BEAT && grid.beats.length >= 4) {
      result.beats = grid.beats;
      result.downbeats = grid.downbeats;
    } else {
      result.beats = [];
      for (let t = 0.3; t < duration; t += 0.6) result.beats.push(t);
      result.downbeats = result.beats.filter((_, i) => i % 4 === 0);
    }
    if (!grid || grid.confidence < 0.15) result.notes.push("No clear beat found, so the shots change every 3 seconds.");
    dlog("info", `Beat cuts: ${result.closeups.length} close-ups: ${result.closeups.map((c) => `${c.a.toFixed(1)}-${c.b.toFixed(1)}`).join(", ")}`);
  }
  return result;
}

const TRANSITION_HELP = {
  smooth: "Eases in to a close-up and back out, about every 4 seconds, on the bar lines.",
  punch: "Snaps in to a close-up right on the bar line and back out: fast and energetic.",
  bounce: "No shot changes: the picture pulses with the music, a little on every beat and more on beat 1.",
  drift: "Slowly zooms in through one shot and out through the next. Always moving, never sudden.",
  flash: "The smooth zoom with a quick white flash at each change.",
};

function updateSoundOptions() {
  const music = els.music.value;
  els.musicFileRow.hidden = music !== "file";
  els.matchRow.hidden = music !== "file";
  els.transitionRow.hidden = !els.beatCuts.checked;
  els.transitionHelp.textContent = TRANSITION_HELP[els.transition.value] || "";
  els.musicVolRow.hidden = music === "none";
  els.musicVolLabel.textContent = els.musicVol.value;
  els.voiceVolLabel.textContent = els.voiceVol.value;
  try {
    localStorage.setItem(
      SOUND_KEY,
      JSON.stringify({ noise: els.noise.value, music, musicVol: els.musicVol.value, voiceVol: els.voiceVol.value, cuts: els.beatCuts.checked, matchSource: els.matchSource.value, transition: els.transition.value })
    );
  } catch {
    // ignore
  }
}

try {
  const saved = JSON.parse(localStorage.getItem(SOUND_KEY) || "null");
  if (saved) {
    els.noise.value = saved.noise || "off";
    // A music file can't be remembered, so "My own music file" comes back as None.
    els.music.value = saved.music === "beat" ? "beat" : "none";
    if (saved.musicVol) els.musicVol.value = saved.musicVol;
    if (saved.voiceVol) els.voiceVol.value = saved.voiceVol;
    els.beatCuts.checked = !!saved.cuts;
    if (["auto", "sound", "movement", "off"].includes(saved.matchSource)) els.matchSource.value = saved.matchSource;
    if ([...els.transition.options].some((o) => o.value === saved.transition)) els.transition.value = saved.transition;
    else if (saved.match === false) els.matchSource.value = "off"; // the earlier checkbox
  }
} catch {
  // ignore
}
for (const el of [els.noise, els.music, els.musicVol, els.voiceVol, els.beatCuts, els.matchSource, els.transition]) {
  el.addEventListener(el.type === "range" ? "input" : "change", updateSoundOptions);
}
els.musicFile.addEventListener("change", () => {
  const f = els.musicFile.files[0];
  els.musicFileName.textContent = f ? `Music: ${f.name}` : "Choose a music file (MP3, M4A, WAV…)";
});
updateSoundOptions();

// The source video is copied into the engine once and reused when making several clips.
let inputOnEngine = null; // { engine, file }

// Makes one reel from the current settings. Returns { blob, notes }; throws if it fails.
async function renderReel({ startT, duration, captions, title, fadeIn = 0.6, fadeOut = 1, progressBar = false, keepInput = false, label }) {
  const srcW = els.preview.videoWidth;
  const srcH = els.preview.videoHeight;
  const geometry = cropGeometry(srcW, srcH);
  const fallbackOffset = offsetFromFraction(geometry, Number(els.pos.value) / 100);
  const usedFiles = [FONT_FILE, "track.txt", "output.mp4"];
  if (!keepInput) usedFiles.push(inputName);

  try {
    let keys = null;
    if (els.track.checked && geometry.axis !== "none") {
      try {
        setStatus("Finding the singer…");
        const samples = await trackSinger(els.preview, startT, duration, geometry, srcW, srcH);
        keys = cropPath(samples, geometry);
        if (!keys) setStatus("No face found, so the crop uses the fallback position.");
      } catch (err) {
        console.warn("Face tracking failed", err);
        setStatus("Face tracking didn't work on this device, so the crop uses the fallback position.");
      }
    }

    const sound = await prepareSound(startT, duration);
    if (sound.music) usedFiles.push(sound.music.name);
    const broll = await planBroll(startT, duration, sound);
    for (const name of new Set(broll.map((b) => b.name))) usedFiles.push(name);

    const { args, textFiles } = buildCommand({
      inputName,
      start: startT,
      duration,
      geometry,
      staticOffset: keys ? keys[0].x : fallbackOffset,
      hasTrack: !!keys,
      captions,
      title,
      grade: els.grade.checked,
      captionStyle: els.captionStyle.value,
      captionPosition: els.captionPos.value,
      noise: els.noise.value,
      noiseFloorDb: sound.noiseFloorDb,
      voiceVolume: Number(els.voiceVol.value) / 100,
      // Everything about the music except its bytes (which are written to a file separately).
      music: sound.music && (({ bytes, ...rest }) => rest)(sound.music),
      closeups: sound.closeups,
      broll,
      transition: els.transition.value,
      beats: sound.beats || [],
      downbeats: sound.downbeats || [],
      fadeIn,
      fadeOut,
      progressBar,
    });
    for (const f of textFiles) usedFiles.push(f.name);

    const encode = async () => {
      await loadEngine();
      setStatus(label || "Building your reel… keep this tab open and the screen on.");
      if (!inputOnEngine || inputOnEngine.engine !== ffmpeg || inputOnEngine.file !== inputFile) {
        await ffmpeg.writeFile(inputName, await fetchFile(inputFile));
        inputOnEngine = { engine: ffmpeg, file: inputFile };
      }
      try {
        await ffmpeg.createDir(FONT_DIR);
      } catch {
        // already there from an earlier reel
      }
      await ffmpeg.writeFile(FONT_FILE, await loadFont());
      if (keys) {
        await ffmpeg.writeFile("track.txt", new TextEncoder().encode(trackFileText(keys, geometry.axis)));
      }
      // A copy each time: writeFile hands the buffer over, and a retry would need it again.
      if (sound.music) await ffmpeg.writeFile(sound.music.name, sound.music.bytes.slice());
      for (const name of new Set(broll.map((b) => b.name))) {
        const item = broll.find((b) => b.name === name).item;
        await ffmpeg.writeFile(name, new Uint8Array(await item.file.arrayBuffer()));
      }
      for (const f of textFiles) await ffmpeg.writeFile(f.name, new TextEncoder().encode(f.text));

      startEncodingTimer();
      unreadableCodec = null;
      const exitCode = await execWatched(args);
      if (exitCode !== 0) throw new Error(`ffmpeg exited with code ${exitCode}`);
      return ffmpeg.readFile("output.mp4");
    };

    let data;
    try {
      data = await encode();
    } catch (err) {
      // Retry only when it was the fast engine that failed (not when the user forced it).
      if (attemptMode !== "multi" || engineChoice() === "multi") throw err;
      // The fast engine hung or failed: start this reel again on the standard engine.
      giveUpOnMultiThread(err);
      setStatus("The fast engine didn't work on this device, so switching to the standard one…");
      timer.encoding = false;
      data = await encode();
    }
    const notes = [...sound.notes];
    if (broll.length) notes.push(`Added ${broll.length} b-roll shot${broll.length === 1 ? "" : "s"} at ${broll.map((b) => formatTime(b.at)).join(", ")}.`);
    return { blob: new Blob([data.buffer], { type: "video/mp4" }), notes };
  } finally {
    // Tidy up through a working engine only (a dead one would never answer).
    if (ffmpeg && engineMode) {
      for (const name of usedFiles) {
        try {
          await withTimeout(ffmpeg.deleteFile(name), 5000, "delete timed out");
        } catch {
          // file was never written
        }
      }
    }
    if (!keepInput) inputOnEngine = null;
  }
}

// ---- Several clips from one video ----
const MULTI_KEY = "reelmaker.multi";

function updateMultiUi() {
  els.multiOptions.hidden = !els.multi.checked;
  els.goLabel.textContent = els.multi.checked ? `Make ${els.clipCount.value} clips` : "Make reel";
}
function saveMultiChoice() {
  try {
    localStorage.setItem(
      MULTI_KEY,
      JSON.stringify({
        on: els.multi.checked,
        count: els.clipCount.value,
        length: els.clipLength.value,
        captions: els.clipCaptions.value,
        content: els.clipContent.value,
        bar: els.progressBar.checked,
      })
    );
  } catch {
    // ignore
  }
}
try {
  const saved = JSON.parse(localStorage.getItem(MULTI_KEY) || "null");
  if (saved) {
    els.multi.checked = !!saved.on;
    for (const [el, v] of [[els.clipCount, saved.count], [els.clipLength, saved.length], [els.clipCaptions, saved.captions], [els.clipContent, saved.content]]) {
      if ([...el.options].some((o) => o.value === v)) el.value = v;
    }
    if (typeof saved.bar === "boolean") els.progressBar.checked = saved.bar;
  }
} catch {
  // ignore
}
for (const el of [els.multi, els.clipCount, els.clipLength, els.clipCaptions, els.clipContent, els.progressBar]) {
  el.addEventListener("change", () => {
    saveMultiChoice();
    updateMultiUi();
  });
}
updateMultiUi();

let clipUrls = [];

// One card in the results: a preview and a Download button for a finished clip, or why it failed.
function addClipCard(index, moment, blob, notes, error) {
  const card = document.createElement("div");
  card.className = error ? "clip failed" : "clip";
  const h = document.createElement("h3");
  h.textContent = `Clip ${index + 1} · ${formatTime(moment.start)} to ${formatTime(moment.end)}`;
  const p = document.createElement("p");
  card.append(h, p);
  if (error) {
    p.textContent = `Couldn't make this clip: ${explainError(error)}.`;
  } else {
    const url = URL.createObjectURL(blob);
    clipUrls.push(url);
    p.textContent = [moment.reasons?.length ? `Picked for ${moment.reasons.join(", ")}.` : "", ...notes].join(" ").trim();
    const video = document.createElement("video");
    video.controls = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.src = url;
    video.addEventListener("loadeddata", () => { video.currentTime = Math.min(1, (moment.end - moment.start) / 2); }, { once: true });
    const a = document.createElement("a");
    a.className = "button primary wide";
    a.href = url;
    a.download = `reel-clip-${index + 1}.mp4`;
    a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4h2v8.2l3.1-3.1 1.4 1.4L12 16l-5.5-5.5 1.4-1.4 3.1 3.1zM5 18h14v2H5z" /></svg>';
    a.append(`Download clip ${index + 1}`);
    card.append(video, a);
  }
  els.clipList.append(card);
}

// Picks the best non-overlapping moments in the video and makes a finished reel from each.
async function runBatch() {
  const count = Number(els.clipCount.value);
  const length = Number(els.clipLength.value);
  const showError = (msg) => {
    els.output.hidden = false;
    setStatus(msg);
  };
  if (!analysis || analysis.file !== inputFile) {
    // The sound analysis only runs on its own with trimming on; run it now.
    els.go.disabled = true;
    showError("Listening for the best moments…");
    try {
      analysis = { file: inputFile, duration: els.preview.duration, ...(await analyzeAudio(inputFile)) };
    } catch (err) {
      console.warn("Sound analysis failed", err);
    } finally {
      els.go.disabled = false;
    }
  }
  if (!analysis || analysis.file !== inputFile) {
    return showError("Couldn't analyse this video's sound, so the best moments can't be found. Untick Make several clips and set Start and End yourself.");
  }
  const { windows, features, duration } = analysis;
  const sings = singingFlags(windows);
  let content = els.clipContent.value;
  if (content === "auto") {
    content = guessContent(windows, sings);
    dlog("info", `Video type from the sound: ${content}`);
  }
  let picked;
  if (content === "singing") {
    const b = findSongBounds(windows, duration, { leadIn: LEAD_IN });
    // Look only inside the song when it has room for every clip; otherwise (a short song in a long
    // video) search the whole video.
    const useSong = b.found && b.end - b.start >= count * length * 1.2;
    picked = findBestMoments({
      features,
      windows,
      sings,
      duration,
      length,
      count,
      song: useSong ? { start: b.start, end: b.end } : null,
    });
  } else {
    picked = findHighlights({ features, windows, duration, length, count, talk: content === "talk" });
  }
  picked.sort((x, y) => x.start - y.start);
  dlog("info", `Clips: ${picked.map((m) => `${formatTime(m.start)}-${formatTime(m.end)} (${m.score})`).join(", ")}`);
  if (!picked.length) return showError("Couldn't find good moments in this video. Set Start and End yourself and make one reel.");

  const hook = els.hookText.value.trim() || els.title.value.trim();
  const captionSource = els.clipCaptions.value;
  const lyricItems = captionSource === "lyrics" ? parseLyrics(els.lyrics.value).items : [];

  els.go.disabled = true;
  els.output.hidden = false;
  els.result.hidden = true;
  els.download.hidden = true;
  for (const url of clipUrls) URL.revokeObjectURL(url);
  clipUrls = [];
  els.clipList.textContent = "";
  els.output.scrollIntoView({ behavior: "smooth", block: "start" });
  const t0 = performance.now();
  let made = 0;
  if (picked.length < count) {
    dlog("info", `Only ${picked.length} moment(s) fit in this video`);
  }

  try {
    for (let i = 0; i < picked.length; i++) {
      const m = picked[i];
      const clipDur = m.end - m.start;
      const prefix = `Clip ${i + 1} of ${picked.length}:`;
      els.progress.value = 0;
      startTimer(clipDur);
      let ok = false;
      try {
        let captions = [];
        if (captionSource === "lyrics") {
          captions = captionWindows(lyricItems, m.start, clipDur);
        } else if (captionSource === "auto") {
          setStatus(`${prefix} writing captions…`);
          try {
            const result = await transcribeRange(m.start, clipDur, (text) => setStatus(`${prefix} ${text}`));
            const lines = chunksToLyrics(result.chunks, m.start, { script: lyricsEls.script.value });
            captions = captionWindows(parseLyrics(lines.join("\n")).items, m.start, clipDur);
          } catch (err) {
            console.warn("Captions failed", err);
            dlog("info", `Clip ${i + 1}: captions failed (${err.message}); making it without`);
          }
        }
        const { blob, notes } = await renderReel({
          startT: m.start,
          duration: clipDur,
          captions,
          title: hook,
          fadeIn: 0.15,
          fadeOut: 0.3,
          progressBar: els.progressBar.checked,
          keepInput: i < picked.length - 1,
          label: `${prefix} building… keep this tab open and the screen on.`,
        });
        if (captionSource === "auto" && !captions.length) notes.unshift("No words were made out, so it has no captions.");
        addClipCard(i, m, blob, notes);
        made++;
        ok = true;
      } catch (err) {
        console.error(err);
        addClipCard(i, m, null, [], err);
        // The same video will fail the same way for every clip: stop here.
        if (unreadableCodec) {
          stopTimer(false);
          break;
        }
      } finally {
        stopTimer(ok);
      }
    }
  } finally {
    inputOnEngine = null;
    try {
      if (ffmpeg && engineMode) await withTimeout(ffmpeg.deleteFile(inputName), 5000, "delete timed out");
    } catch {
      // already gone
    }
    els.progress.value = 1;
    els.timer.textContent = `Finished in ${clock((performance.now() - t0) / 1000)}`;
    els.go.disabled = false;
  }
  const fewer = picked.length < count ? ` The video only had room for ${picked.length}.` : "";
  setStatus(
    made === picked.length
      ? `Done! ${made} clip${made === 1 ? "" : "s"} below.${fewer} Preview each one, then download the ones you like.`
      : `Made ${made} of ${picked.length} clips.${fewer} The Debug log at the bottom shows what went wrong.`
  );
  if (made < picked.length) openPanel();
}

// Turns an engine failure into something to act on.
function explainError(err) {
  const msg = String(err?.message || err).replace(/\.+$/, "");
  if (unreadableCodec && /exited with code/.test(msg)) {
    return `this video is in AV1 format, which the app's video engine can't read. ` +
      "For YouTube links, update the helper on the tablet (run the curl -O …/server.py command again): it now downloads H.264, which works. " +
      `For a file from your phone, convert it to H.264 MP4 first`;
  }
  return msg;
}

function showRenderError(err) {
  console.error(err);
  openPanel();
  const msg = explainError(err);
  const memory = /memory|out of bounds|abort|exited with code/i.test(msg);
  setStatus(
    `Something went wrong: ${msg}.${memory ? " Try a shorter clip or a smaller file." : ""} ` +
      "The Debug log at the bottom shows the details; tap Copy log to share them."
  );
}

els.go.addEventListener("click", async () => {
  const showError = (msg) => {
    els.output.hidden = false;
    setStatus(msg);
  };

  if (!inputFile) return showError("Choose a video first.");
  if (trimJob) {
    els.go.disabled = true;
    els.output.hidden = false;
    setStatus("Finishing finding the song…");
    await trimJob;
    els.go.disabled = false;
  }
  if (faceScanJob) {
    els.go.disabled = true;
    await faceScanJob;
    els.go.disabled = false;
  }
  if (!els.preview.videoWidth || !els.preview.videoHeight) return showError("Couldn't read this video's size. Try a different file.");
  if (els.multi.checked) return runBatch();

  const videoDuration = els.preview.duration;
  const startT = parseTime(els.start.value);
  let endT = parseTime(els.end.value);
  if (Number.isNaN(startT) || Number.isNaN(endT)) return showError("Start and end must be times like 0:12 or 12.5.");
  endT = Math.min(endT, videoDuration);
  const duration = endT - startT;
  if (startT < 0 || duration < MIN_DURATION) {
    return showError(`End must be after start, with at least ${MIN_DURATION} seconds between them.`);
  }

  const { items, bad } = parseLyrics(els.lyrics.value);
  const captions = captionWindows(items, startT, duration);

  els.go.disabled = true;
  els.output.hidden = false;
  els.result.hidden = true;
  els.download.hidden = true;
  els.clipList.textContent = "";
  els.progress.value = 0;
  startTimer(duration);
  // The button is in a bar at the bottom of the screen: bring the progress into view.
  els.output.scrollIntoView({ behavior: "smooth", block: "start" });
  let ok = false;

  try {
    const { blob, notes } = await renderReel({ startT, duration, captions, title: els.title.value.trim() });
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    downloadUrl = URL.createObjectURL(blob);
    els.result.src = downloadUrl;
    els.result.hidden = false;
    // The first frame is the fade-in from black: show a frame from 1 s in until it's played.
    els.result.addEventListener("loadeddata", () => { els.result.currentTime = Math.min(1, duration / 2); }, { once: true });
    els.download.href = downloadUrl;
    els.download.hidden = false;
    els.progress.value = 1;
    ok = true;
    if (bad.length) notes.unshift(`${bad.length} lyric line(s) were skipped.`);
    setStatus(`Done! Preview below, then download and upload to Instagram. ${notes.join(" ")}`.trim());
    els.output.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    showRenderError(err);
  } finally {
    stopTimer(ok);
    els.go.disabled = false;
  }
});

// ---- Debug panel: engine choice ----
const engineSelect = document.getElementById("engineChoice");
engineSelect.value = engineChoice();
engineSelect.addEventListener("change", () => {
  try {
    localStorage.setItem(ENGINE_KEY, engineSelect.value);
    // Picking Auto again gives the fast engine a fresh chance.
    if (engineSelect.value === "auto") localStorage.removeItem(MT_FAILED_KEY);
  } catch {
    // ignore
  }
  if (ffmpeg) ffmpeg.terminate();
  ffmpeg = null;
  engineMode = null;
  dlog("info", `Engine choice set to ${engineSelect.value}; it applies to the next reel.`);
});
const fastLink = document.getElementById("fastLink");
if (MULTI_THREAD_SUPPORTED) {
  fastLink.innerHTML = 'This is the fast-engine test page. <a href="/">Back to the normal page</a>.';
} else {
  fastLink.innerHTML =
    'The fast (multi-threaded) engine only runs on the <a href="/fast">fast-engine test page</a>.';
}
dlog("info", `App ready · engine choice: ${engineChoice()} · fast engine failed recently: ${multiThreadFailedRecently()}`);

els.track.addEventListener("change", startFaceScan);

// ---- Writing lyrics from the singing ----
const LYRICS_KEY = "reelmaker.lyricsGen";
const lyricsEls = {
  button: document.getElementById("lyricsGen"),
  note: document.getElementById("lyricsGenNote"),
  lang: document.getElementById("lyricsLang"),
  model: document.getElementById("lyricsModel"),
  script: document.getElementById("lyricsScript"),
};
let lyricsWorker = null;

try {
  const saved = JSON.parse(localStorage.getItem(LYRICS_KEY) || "null");
  if (saved) {
    if ([...lyricsEls.lang.options].some((o) => o.value === saved.lang)) lyricsEls.lang.value = saved.lang;
    if ([...lyricsEls.model.options].some((o) => o.value === saved.model)) lyricsEls.model.value = saved.model;
    if ([...lyricsEls.script.options].some((o) => o.value === saved.script)) lyricsEls.script.value = saved.script;
  }
} catch {
  // ignore
}
for (const el of [lyricsEls.lang, lyricsEls.model, lyricsEls.script]) {
  el.addEventListener("change", () => {
    try {
      localStorage.setItem(LYRICS_KEY, JSON.stringify({ lang: lyricsEls.lang.value, model: lyricsEls.model.value, script: lyricsEls.script.value }));
    } catch {
      // ignore
    }
  });
}

function setLyricsNote(text) {
  lyricsEls.note.textContent = text;
  dlog("info", `Lyrics: ${text}`);
}

// Recognises the words sung between startT and startT + duration. onPhase(text, important) reports
// progress. Returns { chunks, text, seconds } from the speech worker.
async function transcribeRange(startT, duration, onPhase = () => {}) {
  const clip = await performanceSlice(startT, duration);
  const audio = clip.mono.slice(); // a copy: it's handed over to the worker
  if (!lyricsWorker) lyricsWorker = new Worker(new URL("./lyrics-worker.js", import.meta.url), { type: "module" });
  try {
    return await new Promise((resolve, reject) => {
      lyricsWorker.onmessage = ({ data }) => {
        if (data.type === "download") {
          onPhase(`Downloading the speech model (first time only)… ${Math.round((100 * data.loaded) / data.total)}%`, false);
        } else if (data.type === "listening") {
          onPhase("Listening to the words… this takes a while on a phone.", true);
        } else if (data.type === "done") resolve(data);
        else if (data.type === "error") reject(new Error(data.message));
      };
      lyricsWorker.onerror = (e) => reject(new Error(e.message || "the speech worker failed to load"));
      lyricsWorker.postMessage({ audio, model: lyricsEls.model.value, language: lyricsEls.lang.value || null }, [audio.buffer]);
    });
  } catch (err) {
    if (lyricsWorker) lyricsWorker.terminate();
    lyricsWorker = null;
    throw err;
  }
}

lyricsEls.button.addEventListener("click", async () => {
  if (!inputFile) return setLyricsNote("Choose a video first.");
  const startT = Math.max(0, parseTime(els.start.value) || 0);
  let endT = parseTime(els.end.value);
  const videoDuration = els.preview.duration;
  if (!Number.isFinite(endT) || endT <= startT) endT = videoDuration;
  endT = Math.min(endT, videoDuration);
  const duration = endT - startT;
  if (!(duration > 1)) return setLyricsNote("Set Start and End around the singing first.");
  if (els.lyrics.value.trim() && !confirm("Replace the lyrics already in the box?")) return;

  lyricsEls.button.disabled = true;
  const started = performance.now();
  let phase = "Getting the sound…";
  setLyricsNote(phase);
  const tick = setInterval(() => {
    if (phase.startsWith("Listening")) {
      lyricsEls.note.textContent = `${phase} ${clock((performance.now() - started) / 1000)}`;
    }
  }, 1000);
  try {
    const result = await transcribeRange(startT, duration, (text, show) => {
      phase = text;
      if (show) setLyricsNote(text);
      else lyricsEls.note.textContent = text;
    });
    dlog("info", `Lyrics: ${result.chunks.length} phrases in ${result.seconds.toFixed(1)} s: ${result.text.slice(0, 200)}`);
    const lines = chunksToLyrics(result.chunks, startT, { script: lyricsEls.script.value });
    if (!lines.length) {
      setLyricsNote("Couldn't make out any words. Try the Better model, or type the lyrics yourself.");
      return;
    }
    els.lyrics.value = lines.join("\n");
    els.lyrics.dispatchEvent(new Event("input"));
    // Whisper sometimes writes Hindi in Urdu script; it was converted, which is less exact.
    const fromUrdu = /[\u0600-\u06ff]/.test(result.text) && lyricsEls.lang.value !== "english";
    if (fromUrdu) dlog("info", "Lyrics: Whisper wrote Urdu script; converted");
    setLyricsNote(
      `Wrote ${lines.length} line${lines.length === 1 ? "" : "s"} in ${clock((performance.now() - started) / 1000)}. ` +
        "Please check them: speech recognition often mishears sung words." +
        (fromUrdu
          ? " The speech model wrote these in Urdu script, so the app converted them; words it doesn't know may be misspelt." +
            (lyricsEls.model.value !== "Xenova/whisper-small" ? " The Best model writes Hindi in Devanagari more often." : "")
          : "")
    );
  } catch (err) {
    console.warn("Writing lyrics failed", err);
    setLyricsNote(`Couldn't write the lyrics: ${err.message}.`);
  } finally {
    clearInterval(tick);
    lyricsEls.button.disabled = false;
  }
});

// ---- B-roll ----
const MAX_BROLL = 8;
const brollEls = {
  input: document.getElementById("brollFiles"),
  list: document.getElementById("brollList"),
  options: document.getElementById("brollOptions"),
  every: document.getElementById("brollEvery"),
  note: document.getElementById("brollNote"),
};
let brollItems = []; // [{ file, url, image, duration }]

// A video file's length, from its metadata (10 s if it can't be read quickly).
function clipDuration(url) {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    const done = (d) => {
      v.removeAttribute("src");
      v.load();
      resolve(d);
    };
    const timer = setTimeout(() => done(10), 5000);
    v.onloadedmetadata = () => {
      clearTimeout(timer);
      done(Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 10);
    };
    v.onerror = () => {
      clearTimeout(timer);
      done(10);
    };
    v.src = url;
  });
}

function renderBroll() {
  brollEls.list.textContent = "";
  brollItems.forEach((item, i) => {
    const row = document.createElement("div");
    row.className = "broll-item";
    const thumb = document.createElement(item.image ? "img" : "video");
    if (item.image) {
      thumb.alt = "";
      thumb.src = item.url;
    } else {
      thumb.muted = true;
      thumb.playsInline = true;
      thumb.preload = "metadata";
      thumb.src = `${item.url}#t=${Math.min(1, item.duration / 2).toFixed(1)}`;
    }
    const meta = document.createElement("div");
    meta.className = "meta";
    const name = document.createElement("span");
    name.textContent = item.file.name;
    const info = document.createElement("small");
    info.textContent = item.image ? "Photo" : `Clip, ${formatTime(item.duration)}`;
    meta.append(name, info);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "button small secondary";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      URL.revokeObjectURL(item.url);
      brollItems.splice(i, 1);
      renderBroll();
    });
    row.append(thumb, meta, remove);
    brollEls.list.append(row);
  });
  brollEls.options.hidden = brollItems.length === 0;
}

brollEls.input.addEventListener("change", async () => {
  const files = [...brollEls.input.files];
  brollEls.input.value = ""; // so the same file can be picked again later
  for (const file of files) {
    if (brollItems.length >= MAX_BROLL) {
      brollEls.note.textContent = `Up to ${MAX_BROLL} b-roll clips and photos.`;
      break;
    }
    const url = URL.createObjectURL(file);
    const image = file.type.startsWith("image/");
    const duration = image ? Infinity : await clipDuration(url);
    brollItems.push({ file, url, image, duration });
    dlog("info", `B-roll added: ${file.name} (${image ? "photo" : `${duration.toFixed(1)} s`}, ${(file.size / 1048576).toFixed(1)} MB)`);
  }
  renderBroll();
});

// Where the b-roll shots go in this reel: [{ name, at, len, offset, image, item }].
async function planBroll(startT, duration, sound) {
  if (!brollItems.length) return [];
  // Least-singing moments come from the sound analysis (if it ran); bar lines from the beat.
  let singing = [];
  if (analysis && analysis.file === inputFile) {
    singing = singingStretches(analysis.windows, singingFlags(analysis.windows), startT, duration);
  }
  let downbeats = sound.downbeats || [];
  if (!downbeats.length) {
    try {
      const clip = await performanceSlice(startT, duration);
      const grid = beatGrid(clip.mono, clip.sampleRate);
      if (grid.confidence >= MIN_BEAT) downbeats = grid.downbeats;
    } catch {
      // no beat: the shots just won't be on bar lines
    }
  }
  const plan = brollPlan({
    duration,
    clips: brollItems.map((b) => ({ duration: b.duration })),
    singing,
    downbeats,
    every: Number(brollEls.every.value),
  });
  dlog("info", `B-roll plan: ${plan.map((p) => `${brollItems[p.clip].file.name} at ${p.at.toFixed(1)} s (from ${p.offset.toFixed(1)} s)`).join(", ") || "none (reel too short)"}`);
  return plan.map((p) => {
    const item = brollItems[p.clip];
    const ext = (item.file.name.split(".").pop() || (item.image ? "jpg" : "mp4")).toLowerCase().replace(/[^a-z0-9]/g, "") || "mp4";
    return { name: `broll${p.clip}.${ext}`, at: p.at, len: p.len, offset: p.offset, image: item.image, item };
  });
}

// ---- Cover images ----
const COVER_W = 1080;
const COVER_H = 1920;
const COVER_SAMPLES = 24;
const coverEls = {
  button: document.getElementById("coverGen"),
  note: document.getElementById("coverNote"),
  list: document.getElementById("covers"),
  title: document.getElementById("coverTitle"),
};
let coverUrls = [];
let coverFont = null;

async function loadCoverFont() {
  if (!coverFont) {
    coverFont = new FontFace("ReelPoppins", `url(${FONT_URL})`, { weight: "700" });
    await coverFont.load();
    document.fonts.add(coverFont);
  }
}

// The face to judge a frame by: the chosen person's (if they look like them), else the largest.
function coverFace(dets) {
  if (!dets.length) return null;
  if (faceTarget) {
    const best = dets.reduce((a, d) => (histDistance(d.hist, faceTarget.hist) < histDistance(a.hist, faceTarget.hist) ? d : a));
    return histDistance(best.hist, faceTarget.hist) < 0.5 ? best : null;
  }
  return dets.reduce((a, d) => (d.w * d.h > a.w * a.h ? d : a));
}

// Wraps text to lines no wider than maxWidth at the context's current font.
function wrapCanvasText(ctx, text, maxWidth) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

// Draws one cover from the video's current frame. Returns a JPEG blob.
async function drawCover(video, face, title) {
  const canvas = document.createElement("canvas");
  canvas.width = COVER_W;
  canvas.height = COVER_H;
  const ctx = canvas.getContext("2d");
  const { sx, sy, sw, sh } = coverCrop(video.videoWidth, video.videoHeight, face, COVER_W, COVER_H);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, COVER_W, COVER_H);
  ctx.filter = "contrast(1.06) saturate(1.15) brightness(1.03)";
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, COVER_W, COVER_H);
  ctx.filter = "none";

  if (title) {
    // A soft shadow behind the text, then the title in the middle band that the profile grid's
    // 4:5 crop keeps (rows 285-1635 of 1920).
    const shade = ctx.createLinearGradient(0, 950, 0, 1700);
    shade.addColorStop(0, "rgba(0,0,0,0)");
    shade.addColorStop(0.55, "rgba(0,0,0,0.5)");
    shade.addColorStop(1, "rgba(0,0,0,0.65)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 950, COVER_W, COVER_H - 950);

    await loadCoverFont();
    const text = title.toUpperCase();
    let size = 132;
    let lines;
    for (; size >= 72; size -= 6) {
      ctx.font = `700 ${size}px ReelPoppins, sans-serif`;
      lines = wrapCanvasText(ctx, text, COVER_W - 160);
      if (lines.length <= 3 && lines.every((l) => ctx.measureText(l).width <= COVER_W - 160)) break;
    }
    const lineH = size * 1.08;
    const bottom = 1540;
    const top = bottom - lines.length * lineH;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#fff";
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 4;
    lines.forEach((l, i) => ctx.fillText(l, COVER_W / 2, top + i * lineH));
    ctx.shadowColor = "transparent";
    // A short accent bar above the title.
    const bar = ctx.createLinearGradient(COVER_W / 2 - 80, 0, COVER_W / 2 + 80, 0);
    bar.addColorStop(0, "#7c4dff");
    bar.addColorStop(1, "#ff4f8b");
    ctx.fillStyle = bar;
    ctx.beginPath();
    ctx.roundRect(COVER_W / 2 - 80, top - 44, 160, 12, 6);
    ctx.fill();
  }
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
}

coverEls.button.addEventListener("click", async () => {
  if (!inputFile) return (coverEls.note.textContent = "Choose a video first.");
  const video = els.preview;
  const videoDuration = video.duration;
  let startT = Math.max(0, parseTime(els.start.value) || 0);
  let endT = parseTime(els.end.value);
  if (!Number.isFinite(endT) || endT <= startT) endT = videoDuration;
  endT = Math.min(endT, videoDuration);
  if (endT - startT < 1) {
    startT = 0;
    endT = videoDuration;
  }

  coverEls.button.disabled = true;
  els.go.disabled = true; // both move the preview video around
  const started = performance.now();
  try {
    coverEls.note.textContent = "Looking at the frames…";
    let detector = null;
    try {
      detector = await getFaceDetector();
    } catch (err) {
      console.warn("Face detection unavailable for covers", err);
    }
    const small = document.createElement("canvas");
    small.width = 256;
    small.height = Math.max(16, Math.round((256 * video.videoHeight) / video.videoWidth));
    const sctx = small.getContext("2d", { willReadFrequently: true });
    const frames = [];
    video.pause();
    for (let i = 0; i < COVER_SAMPLES; i++) {
      const t = startT + 0.3 + ((endT - startT - 0.6) * i) / (COVER_SAMPLES - 1);
      await seekTo(video, t);
      sctx.drawImage(video, 0, 0, small.width, small.height);
      const px = sctx.getImageData(0, 0, small.width, small.height).data;
      const g = gray(px);
      const face = detector ? coverFace(detectFaces(detector, video)) : null;
      frames.push({
        t,
        sharp: sharpness(g, small.width, small.height),
        exposure: exposure(g),
        colour: colourfulness(px),
        face,
        sig: signature(g, small.width, small.height),
      });
      if (i % 4 === 0) coverEls.note.textContent = `Looking at the frames… ${Math.round((100 * i) / COVER_SAMPLES)}%`;
    }
    const picks = pickCovers(scoreFrames(frames), 3, Math.max(1, (endT - startT) / 8));
    dlog("info", `Covers: ${picks.map((p) => `${p.t.toFixed(1)} s (score ${p.score}, face ${p.face ? "yes" : "no"})`).join(", ")}`);

    coverEls.note.textContent = "Making the covers…";
    const title = coverEls.title.checked ? els.title.value.trim() : "";
    for (const u of coverUrls) URL.revokeObjectURL(u);
    coverUrls = [];
    coverEls.list.textContent = "";
    for (const [i, p] of picks.entries()) {
      await seekTo(video, p.t);
      const blob = await drawCover(video, p.face, title);
      const url = URL.createObjectURL(blob);
      coverUrls.push(url);
      const item = document.createElement("div");
      item.className = "cover";
      const img = document.createElement("img");
      img.src = url;
      img.alt = `Cover option ${i + 1}, from ${formatTime(p.t)}`;
      const score = document.createElement("span");
      score.className = "score";
      score.textContent = `${formatTime(p.t)} · score ${p.score}`;
      const link = document.createElement("a");
      link.className = "button small";
      link.href = url;
      link.download = `cover-${i + 1}.jpg`;
      link.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4h2v8.2l3.1-3.1 1.4 1.4L12 16l-5.5-5.5 1.4-1.4 3.1 3.1zM5 18h14v2H5z" /></svg> Download';
      item.append(img, score, link);
      coverEls.list.append(item);
    }
    await seekTo(video, startT);
    coverEls.note.textContent = picks.length
      ? `Here are the ${picks.length} best frames (${clock((performance.now() - started) / 1000)}). In Instagram, choose "Add from camera roll" when editing the reel's cover.`
      : "Couldn't find usable frames in this part of the video.";
  } catch (err) {
    console.warn("Cover images failed", err);
    coverEls.note.textContent = `Couldn't make the covers: ${err.message}.`;
  } finally {
    coverEls.button.disabled = false;
    els.go.disabled = false;
  }
});

// ---- YouTube links (only with the Reel Maker helper, server.py) ----
// When the app is opened through the helper (e.g. http://localhost:8765 on a tablet running it in
// Termux), the helper can download a link with yt-dlp. On the normal website there's no helper, so the
// link box stays hidden.
const linkEls = {
  row: document.getElementById("linkRow"),
  input: document.getElementById("linkUrl"),
  button: document.getElementById("linkGo"),
  note: document.getElementById("linkNote"),
  bar: document.getElementById("linkProgress"),
};

(async () => {
  try {
    const res = await fetch("/api/health", { cache: "no-store" });
    if (!res.ok) return;
    const health = await res.json();
    if (!health.ok) return;
    linkEls.row.hidden = false;
    dlog("info", `Helper found: yt-dlp ${health.ytdlp || "missing"}, ffmpeg ${health.ffmpeg ? "yes" : "missing"}, up to ${health.quality}p, ${health.maxMinutes} min`);
    if (!health.ytdlp) linkEls.note.textContent = "The helper can't download yet: run  pip install -U yt-dlp  in Termux and restart it.";
  } catch {
    // no helper: nothing to show
  }
})();

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

linkEls.button.addEventListener("click", async () => {
  const url = linkEls.input.value.trim();
  if (!url) return (linkEls.note.textContent = "Paste a YouTube link first.");
  linkEls.button.disabled = true;
  linkEls.bar.hidden = false;
  linkEls.bar.value = 0;
  try {
    const start = await fetch("/api/fetch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    const started = await start.json();
    if (!start.ok) throw new Error(started.error || `the helper said ${start.status}`);
    linkEls.note.textContent = "Starting the download…";
    let job;
    for (;;) {
      await pause(1000);
      job = await (await fetch(`/api/job/${started.id}`, { cache: "no-store" })).json();
      if (job.status === "error") throw new Error(job.error);
      linkEls.bar.value = (job.percent || 0) / 100;
      if (job.status === "downloading") linkEls.note.textContent = `Downloading${job.title ? ` "${job.title}"` : ""}… ${Math.round(job.percent)}%`;
      if (job.status === "joining") linkEls.note.textContent = "Joining the picture and sound…";
      else if (job.status === "converting") linkEls.note.textContent = "Converting the video to a format the app can read (AV1 to H.264)… this can take a few minutes.";
      if (job.status === "done") break;
    }
    linkEls.note.textContent = "Loading the video…";
    const blob = await (await fetch(`/api/file/${started.id}`)).blob();
    const safe = (job.title || "video").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "video";
    useVideoFile(new File([blob], `${safe}.mp4`, { type: "video/mp4" }));
    if (job.title && !els.title.value.trim()) els.title.value = job.title.slice(0, 60);
    linkEls.bar.value = 1;
    linkEls.note.textContent = `Loaded "${job.title}" (${(blob.size / 1048576).toFixed(0)} MB).`;
    dlog("info", `Link loaded: ${job.title} (${(blob.size / 1048576).toFixed(1)} MB)`);
  } catch (err) {
    linkEls.note.textContent = `Couldn't get the video: ${err.message}`;
    dlog("warn", `Link download failed: ${err.message}`);
  } finally {
    linkEls.button.disabled = false;
  }
});

// ---- Caption preview ----
// A small 9:16 picture of the reel showing where the title and captions will be, in the chosen style
// and position, with the first lyric line (the highlighted word moves along like it will when sung).
// Sizes and positions use the same numbers as the video, scaled to the preview's width.
const demo = {
  frame: document.getElementById("demoFrame"),
  video: document.getElementById("demoVideo"),
  title: document.getElementById("demoTitle"),
  caption: document.getElementById("demoCaption"),
  step: 0,
  lastKey: "",
};
const CAPTION_POS_KEY = "reelmaker.captionPos";
try {
  const saved = localStorage.getItem(CAPTION_POS_KEY);
  if ([...els.captionPos.options].some((o) => o.value === saved)) els.captionPos.value = saved;
} catch {
  // ignore
}

function demoText() {
  const first = parseLyrics(els.lyrics.value).items.find((i) => i.text.trim());
  if (first) return first.text.trim();
  return lyricsEls.script.value === "devanagari" ? "आपके गीत यहाँ दिखेंगे" : "Your lyrics show here";
}

// Black outline like the video's, as text shadows (px at the preview's size).
const outline = (px) => {
  const r = Math.max(0.6, px);
  const s = [];
  for (let a = 0; a < 16; a++) s.push(`${(r * Math.cos((a * Math.PI) / 8)).toFixed(2)}px ${(r * Math.sin((a * Math.PI) / 8)).toFixed(2)}px 0 #000`);
  return s.join(",");
};

function placeDemoText(el, align, y, scale) {
  el.style.top = el.style.bottom = "";
  el.style.setProperty("--demo-shift", "none");
  el.style.transform = "";
  if (align === 8) el.style.top = `${y * scale}px`;
  else if (align === 5) {
    el.style.top = `${y * scale}px`;
    el.style.setProperty("--demo-shift", "translateY(-50%)");
    el.style.transform = "translateY(-50%)";
  } else el.style.bottom = `${(FRAME_H - y) * scale}px`;
}

function renderCaptionDemo() {
  const scale = demo.frame.clientWidth / FRAME_W;
  if (!scale) return;
  const style = els.captionStyle.value;
  const text = demoText();
  const words = text.split(/\s+/).filter(Boolean);

  // Title, as in the first seconds of the reel.
  const title = els.title.value.trim();
  demo.title.hidden = !title;
  if (title) {
    const { size, lines } = fitText(title, TITLE_FIT);
    demo.title.textContent = lines.join("\n");
    demo.title.style.fontSize = `${size * scale}px`;
    demo.title.style.textShadow = outline(5 * scale);
    placeDemoText(demo.title, 8, TITLE_TOP, scale);
  }

  let shown = words;
  let fit = CAPTION_FIT;
  let border = 5;
  if (style === "pop") {
    // The first group of words, as pop shows them.
    shown = [];
    for (const w of words) {
      const len = [...[...shown, w].join(" ")].length;
      if (shown.length && (shown.length >= POP_MAX_WORDS || len > POP_MAX_CHARS)) break;
      shown.push(w);
    }
    shown = shown.map((w) => w.toUpperCase());
    fit = POP_FIT;
    border = 7;
  }
  const { size, lines } = fitText(shown.join(" "), fit);
  const current = demo.step % Math.max(1, shown.length);
  // Word spans, line by line as fitText wrapped them.
  demo.caption.textContent = "";
  let wi = 0;
  lines.forEach((line, li) => {
    if (li) demo.caption.append("\n");
    line.split(" ").forEach((w, k) => {
      if (k) demo.caption.append(" ");
      const span = document.createElement("span");
      span.textContent = w;
      const lit = style === "pop" ? wi === current : style === "karaoke" ? wi <= current : false;
      if (lit) span.className = "hl";
      demo.caption.append(span);
      wi++;
    });
  });
  demo.caption.style.fontSize = `${size * scale}px`;
  demo.caption.style.textShadow = outline(border * scale);
  const { align, y } = captionPlace(els.captionPos.value, style);
  placeDemoText(demo.caption, align, y, scale);
  // Pop: the group pops in when the preview changes.
  const key = `${style}|${els.captionPos.value}|${text}`;
  if (style === "pop" && key !== demo.lastKey) {
    demo.caption.classList.remove("pop-in");
    void demo.caption.offsetWidth;
    demo.caption.classList.add("pop-in");
  }
  demo.lastKey = key;
}

// A frame from the reel's stretch, framed roughly as the crop will be.
function updateDemoFrame() {
  if (!demo.video.src) return;
  demo.video.style.objectPosition = `${els.pos.value}% 50%`;
  const t = parseTime(els.start.value);
  const when = Number.isFinite(t) ? t + 1 : 1;
  if (demo.video.readyState >= 1 && Math.abs(demo.video.currentTime - when) > 0.5) {
    demo.video.currentTime = Math.min(when, Math.max(0, (demo.video.duration || when) - 0.1));
  }
}
demo.video.addEventListener("loadedmetadata", updateDemoFrame);

// Changing the style or position shows the preview and points it out.
function showDemo() {
  renderCaptionDemo();
  demo.frame.scrollIntoView({ behavior: "smooth", block: "center" });
  demo.frame.classList.add("flash");
  setTimeout(() => demo.frame.classList.remove("flash"), 700);
}
els.captionPos.addEventListener("change", () => {
  try {
    localStorage.setItem(CAPTION_POS_KEY, els.captionPos.value);
  } catch {
    // ignore
  }
  showDemo();
});
els.captionStyle.addEventListener("change", showDemo);
for (const el of [els.lyrics, els.title]) el.addEventListener("input", renderCaptionDemo);
lyricsEls.script.addEventListener("change", renderCaptionDemo);
for (const el of [els.pos, els.start]) el.addEventListener("change", updateDemoFrame);
els.pos.addEventListener("input", updateDemoFrame);
new ResizeObserver(renderCaptionDemo).observe(demo.frame);
// The highlighted word moves along, as it will while the line is sung.
setInterval(() => {
  if (els.captionStyle.value === "classic" || document.hidden) return;
  demo.step++;
  renderCaptionDemo();
}, 700);
if (document.fonts) document.fonts.load('700 20px "ReelPoppins"').then(renderCaptionDemo, () => {});
renderCaptionDemo();
