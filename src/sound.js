// Mono 24 kHz in project files, upsampled to 48 kHz for the encoder.
const RATE = 24000;
let context,
  playing,
  playGeneration = 0;
const samples = new WeakMap();
function audioEngine() {
  if (!context) context = new AudioContext();
  return context;
}
function storeClip(pcm) {
  const words = Int16Array.from(pcm, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767));
  const bytes = new Uint8Array(words.buffer);
  let binary = "";
  for (let k = 0; k < bytes.length; k += 16384)
    binary += String.fromCharCode(...bytes.subarray(k, k + 16384));
  return { pcm: btoa(binary) };
}
function unpack(clip) {
  if (!samples.has(clip)) {
    if (!clip || typeof clip.pcm !== "string" || clip.pcm.length > 38400000)
      throw Error("Invalid audio");
    const bytes = Uint8Array.from(atob(clip.pcm), (c) => c.charCodeAt(0));
    if (!bytes.length || bytes.length % 2) throw Error("Invalid audio");
    const words = new Int16Array(bytes.buffer);
    samples.set(
      clip,
      Float32Array.from(words, (v) => v / 32768),
    );
  }
  return samples.get(clip);
}
function speechAt(s, ms) {
  const sample = Math.round(((ms - s.delay * 1000) * RATE) / 1000);
  if (s.voice) {
    const pcm = unpack(s.voice);
    if (sample < 0 || sample >= pcm.length || !s.voiceLevel) return 0;
    let energy = 0;
    for (let k = sample; k < Math.min(sample + 720, pcm.length); k += 4) energy += pcm[k] * pcm[k];
    return clamp01((Math.sqrt(energy / 180) - 0.008) * 6);
  }
  if (!s.text.trim() || ms < 130 || ms > s.ms - 170) return 0;
  const n = Math.floor(((ms - 130) * s.text.length) / Math.max(1, s.ms - 300));
  return /[,.!?…]/.test(s.text[n])
    ? 0
    : Math.abs(Math.sin(ms * 0.015) * 0.48 + Math.cos(ms * 0.024) * 0.35);
}
// Non-musical effects are synthesized with a fixed seed for matching previews and renders.
function soundFor(s, seed) {
  const out = new Float32Array(s.ms * 24);
  let state = seed + 941,
    hiss = 0,
    low = 0;
  function noise() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 2147483648 - 1;
  }
  const offset = Math.round(s.fxDelay * RATE),
    level = s.fxLevel / 100;
  function add(clip, at, vol) {
    if (!clip || at >= out.length) return;
    const src = unpack(clip),
      n = Math.min(src.length, out.length - at);
    for (let k = 0; k < n; k++) out[k + at] += src[k] * vol * Math.min(1, k / 72, (n - k) / 96);
  }
  add(s.voice, Math.round(s.delay * RATE), s.voiceLevel / 100);
  if (s.effect === "Custom") add(s.fx, offset, level);
  else if (s.effect !== "Silent" && level > 0) {
    const wet = s.effect === "Weather" && s.weather !== "Clear";
    for (let k = offset; k < out.length; k++) {
      const sec = (k - offset) / RATE;
      let y = 0;
      if (wet) {
        const v = noise();
        hiss += 0.27 * (v - hiss);
        low += 0.03 * (hiss - low);
        y = (0.017 * v + 0.05 * hiss + 0.09 * low) * (s.weather === "Drizzle" ? 0.6 : 1.25);
      } else if (s.effect === "Phone" && sec < 0.65) {
        y = 0.17 * Math.exp(-sec * 7) * Math.sin(sec * 2 * Math.PI * 1120);
      } else if (s.effect === "Knock" && sec < 0.52) {
        const x = sec % 0.26;
        y = (0.24 * Math.sin(2 * Math.PI * 173 * x) + 0.29 * noise()) * Math.exp(-x * 42);
      } else if (s.effect === "Steps") {
        const x = sec % 0.39;
        low += 0.13 * (noise() - low);
        y = (0.52 * low + 0.13 * Math.sin(x * 430)) * Math.exp(-x * 27);
      }
      out[k] += level * y * Math.min(1, (k - offset) / 58, (out.length - k) / 220);
    }
  }
  for (let k = 0; k < out.length; k++) out[k] = Math.max(-0.99, Math.min(0.99, out[k]));
  return out;
}
function stopSound() {
  playGeneration++;
  if (playing) {
    playing.stop();
    playing.disconnect();
    playing = null;
  }
}
function playSound(single = false) {
  if (frame) {
    stop();
    return;
  }
  if (single) t = start(i);
  if (t >= total()) seek(0);
  const until = single ? start(i + 1) : total();
  const origin = t;
  const session = ++playGeneration;
  const ctx = audioEngine();
  ctx
    .resume()
    .then(() => {
      if (playGeneration !== session) return;
      const n = (until - origin) * 24;
      if (n > RATE * 600) throw Error("For a timeline over 10 minutes, preview individual shots.");
      const buf = ctx.createBuffer(1, n, RATE);
      const result = buf.getChannelData(0);
      let cursor = -origin * 24;
      for (const [idx, s] of scenes.entries()) {
        const end = cursor + s.ms * 24;
        if (end > 0 && cursor < n)
          result.set(soundFor(s, idx).subarray(Math.max(0, -cursor)), Math.max(0, cursor));
        cursor = end;
        if (cursor >= n) break;
      }
      playing = ctx.createBufferSource();
      playing.buffer = buf;
      playing.connect(ctx.destination);
      const when = ctx.currentTime + 0.03;
      playing.start(when);
      $("play").textContent = "Pause";
      $("listen").textContent = "Pause";
      function tick() {
        const elapsed = Math.max(0, Math.floor((ctx.currentTime - when) * 1000));
        if (origin + elapsed >= until) {
          seek(single ? until - 1 : until);
          stop();
        } else {
          seek(origin + elapsed);
          frame = requestAnimationFrame(tick);
        }
      }
      tick();
    })
    .catch((e) => {
      stop();
      alert("Audio preview unavailable. " + e.message);
    });
}
const secondsOf = (clip) => (clip ? unpack(clip).length / RATE : 0);
function audioPanel() {
  const s = shot();
  for (const id of ["delay", "voiceLevel", "effect", "fxLevel", "fxDelay"]) $(id).value = s[id];
  $("fit").disabled = $("noVoice").disabled = !s.voice;
  $("noFx").disabled = !s.fx;
  $("voiceInfo").textContent = s.voice
    ? secondsOf(s.voice).toFixed(2) + " s · recorded or imported voice"
    : "No voice attached. Captions alone do not generate speech.";
  $("fxInfo").textContent = s.fx
    ? secondsOf(s.fx).toFixed(2) + " s · imported effect"
    : "Weather follows the selected rain setting.";
  const cut =
    (s.voice && secondsOf(s.voice) + s.delay > s.ms / 1000 + 0.001) ||
    (s.effect === "Custom" && secondsOf(s.fx) + s.fxDelay > s.ms / 1000 + 0.001);
  $("mixNote").textContent = cut
    ? "Audio extends past the shot and will be cut."
    : s.effect === "Custom" && !s.fx
      ? "Import an effect to hear it."
      : "Audio stays on this device and is embedded in saved projects.";
}
function setupSound() {
  $("audioTab").onclick = () => {
    stop();
    panel("audio");
    audioPanel();
  };
  $("listen").onclick = () => playSound(true);
  for (const id of ["delay", "voiceLevel", "effect", "fxLevel", "fxDelay"]) {
    $(id).oninput = () => {
      stop();
      if (id !== "effect" && (!$(id).validity.valid || $(id).value === "")) return;
      shot()[id] = id === "effect" ? $(id).value : +$(id).value;
      dirty = true;
      clock();
    };
    $(id).onchange = audioPanel;
    $(id).onblur = audioPanel;
  }
  for (const [btn, key, field] of [
    ["importVoice", "voice", "voiceFile"],
    ["importFx", "fx", "fxFile"],
  ]) {
    $(btn).onclick = () => {
      stop();
      $(field).click();
    };
    $(field).onchange = async (e) => {
      const blob = e.target.files[0];
      e.target.value = "";
      if (blob) await loadClip(blob, key);
    };
  }
  $("fit").onclick = () => {
    stop();
    shot().ms = Math.min(
      600000,
      Math.max(100, Math.ceil((secondsOf(shot().voice) + shot().delay) * 1000)),
    );
    update(i);
  };
  $("noVoice").onclick = () => {
    stop();
    shot().voice = null;
    dirty = true;
    audioPanel();
    clock();
  };
  $("noFx").onclick = () => {
    stop();
    shot().fx = null;
    shot().effect = "Silent";
    dirty = true;
    audioPanel();
  };
  $("mic").onclick = recordVoice;
}
async function loadClip(blob, key) {
  $("loading").showModal();
  $("loading").oncancel = (e) => e.preventDefault();
  try {
    if (blob.size > 64 * 1024 * 1024) throw Error("Use an audio file smaller than 64 MB.");
    const decoded = await audioEngine().decodeAudioData(await blob.arrayBuffer());
    if (decoded.duration > 600) throw Error("Trim the clip to ten minutes or less.");
    const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * RATE), RATE);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start();
    const pcm = (await offline.startRendering()).getChannelData(0);
    shot()[key] = storeClip(pcm);
    if (key === "fx") shot().effect = "Custom";
    dirty = true;
    audioPanel();
    clock();
  } catch (e) {
    alert("Could not read the audio. Try WAV or MP3. " + e.message);
  } finally {
    $("loading").close();
  }
}
async function recordVoice() {
  stop();
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    alert(
      "Microphone recording is unavailable here. Use Import with a recording from your device.",
    );
    return;
  }
  let stream,
    rec,
    timer,
    keep = false;
  const modal = $("recBox");
  const release = () => {
    clearInterval(timer);
    stream?.getTracks().forEach((track) => track.stop());
    modal.close();
  };
  try {
    $("recTitle").textContent = "Waiting for microphone";
    $("recText").textContent = shot().text;
    $("finishRec").disabled = true;
    let canceled = false;
    const finish = (save) => {
      canceled = true;
      keep = save;
      if (rec?.state === "recording") rec.stop();
      else release();
    };
    $("finishRec").onclick = () => finish(true);
    $("discardRec").onclick = () => finish(false);
    modal.oncancel = (e) => {
      e.preventDefault();
      finish(false);
    };
    modal.showModal();
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (canceled) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    rec = new MediaRecorder(stream);
    const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = () => {
      release();
      if (keep) loadClip(new Blob(chunks, { type: rec.mimeType }), "voice");
    };
    rec.onerror = () => {
      keep = false;
      release();
      alert("Recording stopped. Please import an audio file.");
    };
    rec.start();
    $("finishRec").disabled = false;
    const begin = performance.now();
    timer = setInterval(() => {
      const sec = (performance.now() - begin) / 1000;
      $("recTitle").textContent = "Recording · " + sec.toFixed(1) + " s";
      if (sec > 599) finish(true);
    }, 100);
  } catch (e) {
    release();
    alert("Microphone unavailable. You can import a voice recording instead.");
  }
}
