const $ = (id) => document.getElementById(id);
const people = () => [
  { name: "Gab", skin: "#e9a678", hair: "#242132", shirt: "#f2f0ee", style: "Tousled" },
  { name: "Lia", skin: "#f6bd92", hair: "#482c35", shirt: "#b396df", style: "Long" },
];
let cast = people(),
  scenes = [
    {
      ms: 3000,
      note: "Lia spots Gab at sunset",
      text: "Gab, bakit nandito ka pa?",
      who: 1,
      mood: "Surprised",
      size: "Medium",
    },
    {
      ms: 2500,
      note: "Gab smiles",
      text: "Hinihintay kita.",
      who: 0,
      mood: "Happy",
      size: "Close-up",
    },
    {
      ms: 3500,
      note: "Hold on Gab",
      text: "Akala ko sabay tayong uuwi.",
      who: 0,
      mood: "Sad",
      size: "Medium",
    },
  ];
const places = [
  "Skyline",
  "Classroom",
  "School corridor",
  "Convenience store",
  "Waiting shed",
  "Residential street",
];
const defaults = { place: "Skyline", light: "Sunset", weather: "Clear" };
const shotOptions = {
  other: -1,
  move: "Hold",
  otherMove: "Hold",
  otherMood: "Calm",
  speaker: "Lead",
  endMood: "Same",
  voice: null,
  delay: 0,
  voiceLevel: 100,
  effect: "Weather",
  fx: null,
  fxDelay: 0,
  fxLevel: 85,
};
scenes.forEach((s) =>
  Object.assign(s, defaults, shotOptions, { place: "Waiting shed", weather: "Drizzle" }),
);
Object.assign(scenes[0], {
  other: 0,
  otherMove: "Walk in",
  otherMood: "Happy",
  size: "Wide",
  endMood: "Calm",
});
Object.assign(scenes[1], { move: "Nod", mood: "Calm", endMood: "Happy" });
Object.assign(scenes[2], { move: "Look down", mood: "Calm", endMood: "Sad" });
function environment(s) {
  const night = s.light === "Night",
    wet = s.weather !== "Clear";
  const protectedArea = ["Waiting shed", "School corridor", "Classroom"].includes(s.place);
  $("picture").setAttribute("class", s.light.toLowerCase() + (wet ? " wet" : ""));
  $("placeArt").setAttribute("href", "#scene" + places.indexOf(s.place));
  $("tint").setAttribute(
    "opacity",
    String((night ? 0.36 : s.light === "Day" ? 0 : 0.06) + (wet ? 0.13 : 0)),
  );
  $("actors").style.filter = night ? "brightness(.86) saturate(.85)" : "";
  $("drops0").style.display = wet ? "" : "none";
  $("drops1").style.display = wet && !protectedArea ? "" : "none";
  $("drops0").style.opacity = s.weather === "Drizzle" ? 0.47 : 1;
  $("drops1").style.opacity = s.weather === "Drizzle" ? 0.32 : 0.85;
  $("placeName").textContent = [s.place, s.light, s.weather].join(" · ");
  $("picture").setAttribute("aria-label", $("placeName").textContent);
  $("light").value = s.light;
  $("weather").value = s.weather;
  Array.from($("locations").children).forEach((btn, k) =>
    btn.setAttribute("aria-pressed", places[k] === s.place),
  );
}
function weatherAt(ms) {
  if (shot().weather === "Clear") return;
  const rate = shot().weather === "Rain" ? 1 : 0.63;
  for (const layer of [0, 1]) {
    const y = (ms * rate * (layer ? 0.38 : 0.24)) % 120;
    $("drops" + layer).setAttribute("transform", "skewX(-9) translate(0 " + y + ")");
  }
}
function setPlace(key, value) {
  stop();
  dirty = true;
  shot()[key] = value;
  cards();
  view();
}
places.forEach((place, k) => {
  const b = document.createElement("button");
  b.innerHTML =
    '<svg viewBox="0 10 180 158" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><use href="#scene' +
    k +
    '"/></svg>';
  b.append(place);
  b.onclick = () => setPlace("place", place);
  $("locations").append(b);
});
for (const key of ["light", "weather"]) $(key).onchange = (e) => setPlace(key, e.target.value);
$("all").onclick = () => {
  stop();
  if (
    scenes.length > 1 &&
    !confirm("Replace the location, lighting and weather of all " + scenes.length + " shots?")
  )
    return;
  const { place, light, weather } = shot();
  scenes.forEach((s) => Object.assign(s, { place, light, weather }));
  dirty = true;
  cards();
  view();
};
let i = 0,
  j = 1,
  t = 0,
  frame = 0,
  dirty = false;
const shot = () => scenes[i],
  total = () => scenes.reduce((n, s) => n + s.ms, 0),
  start = (k) => scenes.slice(0, k).reduce((n, s) => n + s.ms, 0);
const nameOf = (k) => (k < 0 ? "Scenery" : cast[k].name.trim() || "Character " + (k + 1));
function stop() {
  stopSound();
  $("listen").textContent = "Play this shot";
  cancelAnimationFrame(frame);
  frame = 0;
  $("play").textContent = "Play";
}
function panel(edit) {
  const mode =
    edit === "audio" ? "soundPanel" : edit === true ? "cast" : edit === "env" ? "env" : "editor";
  for (const [tab, id] of [
    ["shotTab", "editor"],
    ["castTab", "cast"],
    ["audioTab", "soundPanel"],
    ["envTab", "env"],
  ]) {
    $(id).hidden = mode !== id;
    $(tab).setAttribute("aria-pressed", String(mode === id));
  }
}
$("envTab").onclick = () => {
  stop();
  panel("env");
};
function lists() {
  for (const id of ["who", "person", "other"]) {
    const el = $(id);
    el.replaceChildren();
    if (id === "other") el.add(new Option("None", "-1"));
    if (id === "who") el.add(new Option("Scenery", "-1"));
    cast.forEach((_, k) => {
      if (id !== "other" || k !== shot().who) el.add(new Option(nameOf(k), k));
    });
  }
  $("other").value = shot().other;
  $("who").value = shot().who;
  $("person").value = j;
}
function character() {
  lists();
  for (const key of ["name", "skin", "hair", "shirt", "style"]) $(key).value = cast[j][key];
  $("avatar").innerHTML = figure(cast[j], "Calm");
}
function cards() {
  const left = $("cards").scrollLeft,
    top = $("cards").scrollTop;
  $("cards").replaceChildren();
  scenes.forEach((s, k) => {
    const b = document.createElement("button");
    b.innerHTML =
      '<svg viewBox="-35 -42 70 90">' + figure(cast[s.who], s.mood) + "</svg><span></span>";
    if (s.who < 0) {
      b.firstChild.setAttribute("viewBox", "0 25 180 230");
      b.firstChild.style.cssText = "--dark:#413850;--lit:#ffc180;--mid:#684a6b";
      b.firstChild.innerHTML = '<use href="#scene' + places.indexOf(s.place) + '"/>';
    }
    const sub = document.createElement("small");
    sub.textContent = "#" + (k + 1) + " · " + s.ms / 1000 + "s";
    b.lastChild.textContent = nameOf(s.who) + (s.other >= 0 ? " + " + nameOf(s.other) : "");
    b.lastChild.append(sub);
    b.title = s.place + " · " + s.light + " · " + s.weather;
    b.firstChild.style.background = { Day: "#81b8d5", Sunset: "#956e85", Night: "#3e4263" }[
      s.light
    ];
    b.onclick = () => {
      select(k);
      if ($("env").hidden && $("soundPanel").hidden) panel(false);
    };
    $("cards").append(b);
  });
  $("cards").scrollLeft = left;
  $("cards").scrollTop = top;
  $("count").textContent = scenes.length;
}
function view() {
  const s = shot();
  environment(s);
  $("title").textContent = "Shot " + (i + 1) + " / " + scenes.length;
  $("duetName").textContent =
    s.other < 0
      ? "Second character & speaker"
      : "With " + nameOf(s.other) + " · " + s.speaker + " speaking";
  $("other").disabled = s.who < 0;
  $("otherMove").disabled = $("otherMood").disabled = s.other < 0;
  $("speaker").options[1].disabled = s.other < 0;
  $("move").disabled = $("endMood").disabled = s.who < 0;
  $("caption").textContent = s.text;
  $("warning").textContent = !$("duration").validity.valid
    ? "Use 0.1–600 seconds."
    : $("caption").offsetTop < 0
      ? "Caption too tall. Split this shot."
      : (s.text.length * 1000) / s.ms > 20
        ? "Fast caption · over 20 characters per second"
        : "";
  Array.from($("cards").children).forEach((b, k) => b.classList.toggle("active", k === i));
  $("prev").disabled = !i;
  $("next").disabled = i === scenes.length - 1;
  $("del").disabled = scenes.length === 1;
  $("size").disabled = $("mood").disabled = shot().who < 0;
  clock();
}
function clock() {
  weatherAt(t);
  $("actors").innerHTML = stageAt(shot(), t - start(i), t);
  const end = total();
  $("seek").max = end;
  $("seek").value = t;
  $("time").textContent = (t / 1000).toFixed(2) + " / " + (end / 1000).toFixed(2) + " s";
}
function sync() {
  const s = shot();
  $("duration").value = s.ms / 1000;
  for (const key of [
    "note",
    "text",
    "who",
    "mood",
    "size",
    "other",
    "otherMood",
    "move",
    "otherMove",
    "speaker",
    "endMood",
  ])
    $(key).value = s[key];
  if (s.who >= 0) j = s.who;
  character();
  audioPanel();
  view();
  const list = $("cards"),
    btn = list.children[i],
    a = btn.getBoundingClientRect(),
    b = list.getBoundingClientRect();
  if (a.left < b.left || a.right > b.right) list.scrollLeft += a.left - b.left;
  if (a.top < b.top || a.bottom > b.bottom) list.scrollTop += a.top - b.top;
}
function select(k) {
  stop();
  i = k;
  t = start(k);
  sync();
}
function update(k) {
  dirty = true;
  cards();
  select(k);
}
function seek(ms) {
  t = Math.min(ms, total());
  let k = 0,
    remaining = t;
  while (k < scenes.length - 1 && remaining >= scenes[k].ms) remaining -= scenes[k++].ms;
  if (k !== i) {
    i = k;
    sync();
  } else clock();
}
$("seek").oninput = (e) => {
  stop();
  seek(+e.target.value);
};
$("play").onclick = () => {
  panel(false);
  playSound();
};
$("castTab").onclick = () => {
  stop();
  panel(true);
};
$("shotTab").onclick = () => panel(false);
$("person").onchange = (e) => {
  j = +e.target.value;
  character();
};
$("new").onclick = () => {
  stop();
  dirty = true;
  j = cast.length;
  cast.push({ ...cast[0], name: "Character " + (j + 1) });
  character();
  $("name").select();
};
$("assign").onclick = () => {
  shot().who = j;
  normalizePair();
  update(i);
  panel(false);
};
for (const key of ["name", "skin", "hair", "shirt", "style"])
  $(key).oninput = (e) => {
    stop();
    dirty = true;
    cast[j][key] = e.target.value;
    lists();
    $("avatar").innerHTML = figure(cast[j], "Calm");
    cards();
    view();
  };
for (const key of [
  "note",
  "text",
  "who",
  "mood",
  "size",
  "other",
  "otherMood",
  "move",
  "otherMove",
  "speaker",
  "endMood",
  "duration",
])
  $(key).oninput = (e) => {
    stop();
    dirty = true;
    const el = e.target;
    if (key === "duration") {
      if (el.validity.valid) shot().ms = Math.round(el.valueAsNumber * 1000);
    } else shot()[key] = key === "who" || key === "other" ? +el.value : el.value;
    if (key === "who" || key === "other") {
      normalizePair();
      lists();
    }
    if (key === "who" && shot().who >= 0) {
      j = shot().who;
      character();
    }
    t = start(i);
    if (["duration", "who", "mood", "other"].includes(key)) cards();
    view();
  };
$("duration").onblur = () => {
  if (!$("duration").validity.valid) {
    $("duration").value = shot().ms / 1000;
    view();
  }
};
function normalizePair() {
  const s = shot();
  if (s.who === s.other || s.who < 0) s.other = -1;
  if (s.other < 0 && s.speaker === "Second") s.speaker = "Lead";
  $("speaker").value = s.speaker;
}
$("add").onclick = () => {
  scenes.push({
    ...shot(),
    text: "",
    note: "",
    ms: 3000,
    voice: null,
    delay: 0,
    fx: null,
    fxDelay: 0,
    effect: "Weather",
  });
  update(scenes.length - 1);
  panel(false);
};
$("copy").onclick = () => {
  scenes.splice(i + 1, 0, { ...shot() });
  update(i + 1);
};
function move(k) {
  scenes.splice(k, 0, scenes.splice(i, 1)[0]);
  update(k);
}
$("prev").onclick = () => move(i - 1);
$("next").onclick = () => move(i + 1);
$("del").onclick = () => {
  stop();
  if (confirm("Delete shot " + (i + 1) + "?")) {
    scenes.splice(i, 1);
    update(Math.min(i, scenes.length - 1));
  }
};
function stamp(n) {
  return (
    [Math.floor(n / 3600000), Math.floor(n / 60000) % 60, Math.floor(n / 1000) % 60]
      .map((x) => String(x).padStart(2, "0"))
      .join(":") +
    "," +
    String(n % 1000).padStart(3, "0")
  );
}
function download(ext, data) {
  const invalid = document.querySelector(":invalid");
  if (invalid) {
    invalid.reportValidity();
    return false;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type: "text/plain;charset=utf-8" }));
  a.download = "Mastery." + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  return true;
}
$("srt").onclick = () => {
  let out = "",
    i = 0,
    pos = 0;
  for (const s of scenes) {
    const text = s.text.trim().replace(/\n(?:[ \t]*\n)+/g, "\n");
    if (text) out += ++i + "\n" + stamp(pos) + " --> " + stamp(pos + s.ms) + "\n" + text + "\n\n";
    pos += s.ms;
  }
  if (out) download("srt", out);
  else alert("Add a caption first.");
};
$("save").onclick = () => {
  if (download("json", JSON.stringify(project(), null, 2))) dirty = false;
};
$("open").onclick = () => {
  stop();
  $("file").click();
};
$("rewind").onclick = () => select(0);
$("blank").onclick = () => {
  stop();
  if (!confirm("Start a new project? Save first to keep the current storyboard.")) return;
  cast = people();
  scenes = [
    {
      ...defaults,
      ...shotOptions,
      ms: 3000,
      note: "",
      text: "",
      size: "Medium",
      who: 0,
      mood: "Calm",
    },
  ];
  j = 0;
  dirty = false;
  panel(false);
  cards();
  select(0);
};
function project() {
  return { version: 4, cast, scenes };
}
function parse(data) {
  if (Array.isArray(data))
    data = {
      version: 2,
      cast: people(),
      scenes: data.map((s) => ({ ...s, who: -1, mood: "Calm", size: "Medium" })),
    };
  if (data.version === 2 && Array.isArray(data.scenes))
    data = { ...data, version: 3, scenes: data.scenes.map((s) => ({ ...s, ...defaults })) };
  if (data.version === 3 && Array.isArray(data.scenes))
    data = { ...data, version: 4, scenes: data.scenes.map((s) => ({ ...s, ...shotOptions })) };
  const { version, cast: c, scenes: ss } = data;
  const option = (id, v) => Array.from($(id).options).some((o) => o.value === v);
  if (version !== 4 || !Array.isArray(c) || !c.length || !Array.isArray(ss) || !ss.length)
    throw Error();
  for (const p of c) {
    if (typeof p.name !== "string" || !option("style", p.style)) throw Error();
    for (const key of ["skin", "hair", "shirt"])
      if (typeof p[key] !== "string" || !/^#[0-9a-f]{6}$/i.test(p[key])) throw Error();
  }
  for (const s of ss)
    if (
      !places.includes(s.place) ||
      !option("light", s.light) ||
      !option("weather", s.weather) ||
      !Number.isInteger(s.ms) ||
      s.ms < 100 ||
      s.ms > 600000 ||
      typeof s.text !== "string" ||
      typeof s.note !== "string" ||
      !Number.isInteger(s.who) ||
      s.who < -1 ||
      s.who >= c.length ||
      !option("mood", s.mood) ||
      !option("size", s.size)
    )
      throw Error();
  for (const s of ss) {
    if (
      !Number.isInteger(s.other) ||
      s.other < -1 ||
      s.other >= c.length ||
      (s.other >= 0 && (s.who < 0 || s.other === s.who))
    )
      throw Error("Invalid cast");
    for (const id of ["move", "otherMove", "endMood", "speaker", "otherMood", "effect"])
      if (!option(id, s[id])) throw Error("Invalid setting");
    for (const id of ["delay", "fxDelay", "voiceLevel", "fxLevel"])
      if (!Number.isFinite(s[id]) || s[id] < 0 || s[id] > (id.endsWith("Level") ? 150 : 600))
        throw Error("Invalid volume or offset");
    for (const key of ["voice", "fx"]) if (s[key] !== null) unpack(s[key]);
  }
  return { cast: c, scenes: ss };
}
$("file").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  e.target.value = "";
  try {
    const data = parse(JSON.parse(await f.text()));
    if (dirty && !confirm("Replace unsaved changes?")) return;
    cast = data.cast;
    scenes = data.scenes;
    j = 0;
    dirty = false;
    panel(false);
    cards();
    select(0);
  } catch {
    alert("Invalid project file. Check the JSON and project version.");
  }
};
window.addEventListener("beforeunload", (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
});
setupSound();
setupExport();
cards();
select(0);
