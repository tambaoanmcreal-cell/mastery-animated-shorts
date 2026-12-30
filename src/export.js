// Use the same timeline for preview, WebCodecs and the FFmpeg renderer.
function subtitle(ctx, text, width, height) {
  if (!text.trim()) return;
  const pad = 0.023 * width;
  let font = 0.06 * width,
    lines = [];
  do {
    lines = [];
    ctx.font = "bold " + font + "px Arial, sans-serif";
    for (const paragraph of text.trim().split("\n")) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        const test = line ? line + " " + word : word;
        if (ctx.measureText(test).width <= width * 0.84) line = test;
        else {
          if (line) lines.push(line);
          line = "";
          for (const char of word) {
            if (ctx.measureText(line + char).width > width * 0.84) {
              lines.push(line);
              line = "";
            }
            line += char;
          }
        }
      }
      lines.push(line);
    }
    if (lines.length * font * 1.24 <= height * 0.65) break;
    font *= 0.9;
    if (font < width * 0.03)
      throw Error("Caption too long on shot " + (i + 1) + ". Split it into two shots.");
  } while (true);
  const h = font * 1.24 * lines.length + pad * 2;
  const top = height * 0.88 - h;
  ctx.fillStyle = "rgba(8,9,22,.74)";
  ctx.beginPath();
  ctx.roundRect(0.05 * width, top, 0.9 * width, h, pad);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "white";
  lines.forEach((line, k) => ctx.fillText(line, width / 2, top + pad + (k + 0.5) * font * 1.24));
}
function renderer(width, captions) {
  const height = (width * 16) / 9;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  const css = Array.from(document.styleSheets[0].cssRules)
    .filter((r) => r.selectorText?.includes("#picture") || r.selectorText?.includes("#orb"))
    .map((r) => r.cssText)
    .join("\n");
  const pic = $("picture");
  const serializer = new XMLSerializer();
  return async (ms) => {
    seek(ms);
    const svg = serializer
      .serializeToString(pic)
      .replace("<svg ", '<svg width="' + width + '" height="' + height + '" ')
      .replace("<defs>", "<style>" + css + "</style><defs>");
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      ctx.drawImage(image, 0, 0, width, height);
    } finally {
      URL.revokeObjectURL(url);
    }
    if (captions) subtitle(ctx, shot().text, width, height);
    return canvas;
  };
}
const waitForQueue = () => new Promise((resolve) => setTimeout(resolve, 5));
async function encodeMovie(width, captions, status, signal) {
  if (!window.VideoEncoder || !window.AudioEncoder)
    throw Error(
      "WebCodecs unavailable. Open this file in a recent Chrome or Edge browser, or use the desktop renderer.",
    );
  const height = (width * 16) / 9,
    fps = 30;
  const codec = {
    codec: "avc1.420028",
    width,
    height,
    framerate: fps,
    bitrate: width >= 1080 ? 6500000 : width >= 720 ? 3700000 : 2100000,
    latencyMode: "realtime",
    avc: { format: "avc" },
  };
  if (!(await VideoEncoder.isConfigSupported(codec)).supported)
    throw Error("H.264 unavailable at this resolution. Try a lower one or the desktop renderer.");
  const audioConfig = {
    codec: "mp4a.40.2",
    sampleRate: 48000,
    numberOfChannels: 1,
    bitrate: 96000,
  };
  if (!(await AudioEncoder.isConfigSupported(audioConfig)).supported) audioConfig.codec = "opus";
  if (!(await AudioEncoder.isConfigSupported(audioConfig)).supported)
    throw Error("No audio encoder available. Use the desktop renderer.");
  const aac = audioConfig.codec !== "opus";
  const target = new Mp4Muxer.ArrayBufferTarget();
  const mux = new Mp4Muxer.Muxer({
    target,
    video: { codec: "avc", width, height, frameRate: fps },
    audio: { codec: aac ? "aac" : "opus", sampleRate: 48000, numberOfChannels: 1 },
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });
  let failure;
  const error = (e) => {
    failure = e;
  };
  function check() {
    if (signal.aborted) throw Error("Export canceled.");
    if (failure) throw failure;
  }
  const video = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        mux.addVideoChunk(chunk, meta);
      } catch (e) {
        error(e);
      }
    },
    error,
  });
  const audio = new AudioEncoder({
    output: (chunk, meta) => {
      try {
        mux.addAudioChunk(chunk, meta);
      } catch (e) {
        error(e);
      }
    },
    error,
  });
  const length = total(),
    count = Math.ceil((length * fps) / 1000);
  const paint = renderer(width, captions);
  try {
    video.configure(codec);
    audio.configure(audioConfig);
    const packet = aac ? 1024 : 960;
    const data = new Float32Array(packet);
    let cursor = 0,
      idx = 0,
      pcm = soundFor(scenes[idx], idx),
      base = 0;
    for (let n = 0; n < count; n++) {
      check();
      while (video.encodeQueueSize > 4 || audio.encodeQueueSize > 12) {
        await waitForQueue();
        check();
      }
      while (cursor < Math.min(((n + 1) * 48000) / fps, length * 48)) {
        for (let k = 0; k < packet; k++) {
          const src = (cursor + k) / 2;
          while (src >= base + pcm.length && idx + 1 < scenes.length) {
            base += pcm.length;
            idx++;
            pcm = soundFor(scenes[idx], idx);
          }
          const j = Math.floor(src) - base,
            v = pcm[j] || 0;
          data[k] = src % 1 ? (v + (pcm[j + 1] ?? v)) / 2 : v;
        }
        const buf = new AudioData({
          format: "f32",
          sampleRate: 48000,
          numberOfFrames: packet,
          numberOfChannels: 1,
          timestamp: Math.round((cursor * 1e6) / 48000),
          data,
        });
        try {
          audio.encode(buf);
        } finally {
          buf.close();
        }
        cursor += packet;
      }
      const canvas = await paint(Math.floor((n * 1000) / fps));
      const ts = Math.round((n * 1e6) / fps);
      const frameData = new VideoFrame(canvas, {
        timestamp: ts,
        duration: Math.round(((n + 1) * 1e6) / fps) - ts,
      });
      try {
        video.encode(frameData, { keyFrame: n % 60 === 0 });
      } finally {
        frameData.close();
      }
      status(n + 1, count);
    }
    await Promise.all([video.flush(), audio.flush()]);
    check();
    mux.finalize();
    return { blob: new Blob([target.buffer], { type: "video/mp4" }), audio: aac ? "AAC" : "Opus" };
  } finally {
    for (const enc of [video, audio]) if (enc.state !== "closed") enc.close();
  }
}
function setupExport() {
  let job = null,
    url;
  const modal = $("exportBox");
  function clear() {
    $("getVideo").hidden = true;
    if (url) {
      URL.revokeObjectURL(url);
      url = null;
    }
  }
  $("movie").onclick = () => {
    stop();
    clear();
    $("lengthInfo").textContent =
      scenes.length + " shots · " + (total() / 1000).toFixed(2) + " seconds · 9:16";
    $("result").textContent = "Keep this tab open. Use Draft for a faster render on a phone.";
    $("meter").hidden = false;
    $("meter").value = 0;
    modal.showModal();
  };
  function close() {
    if (job) {
      job.abort();
      return;
    }
    modal.close();
  }
  modal.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  $("dismiss").onclick = close;
  $("render").onclick = async () => {
    if (job) return;
    const saved = t;
    job = new AbortController();
    clear();
    for (const k of ["resolution", "render", "burn"]) $(k).disabled = true;
    $("dismiss").textContent = "Cancel";
    $("meter").value = 0;
    $("result").textContent = "Preparing movie…";
    try {
      const { blob, audio } = await encodeMovie(
        +$("resolution").value,
        $("burn").checked,
        (n, count) => {
          $("meter").value = n / count;
          $("result").textContent = "Rendering frame " + n + " of " + count;
        },
        job.signal,
      );
      url = URL.createObjectURL(blob);
      $("getVideo").href = url;
      $("getVideo").hidden = false;
      $("result").textContent =
        "Ready · " +
        (blob.size / 1e6).toFixed(1) +
        " MB · H.264 + " +
        audio +
        (audio === "Opus" ? ". For players requiring AAC, use the desktop renderer." : "");
    } catch (e) {
      $("result").textContent = e.message || "Export failed. Try a smaller resolution.";
    } finally {
      job = null;
      seek(saved);
      $("dismiss").textContent = "Close";
      for (const k of ["resolution", "render", "burn"]) $(k).disabled = false;
    }
  };
}
