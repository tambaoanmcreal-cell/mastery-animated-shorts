// Angles, poses and speech are sampled from time. No CSS animation clock.
const clamp01 = (v) => Math.max(0, Math.min(1, v));
function ease(x) {
  x = clamp01(x);
  return x * x * (3 - 2 * x);
}
const expressions = {
  Calm: [0, 0, 0, 1],
  Happy: [1, 0, 0, 6],
  Sad: [0, 1, 0, -3],
  Surprised: [0, 0, 1, 0],
};
function figure(c, mood, pose = {}) {
  if (!c) return "";
  const { skin, hair, shirt, style } = c;
  const {
    angle = 0,
    dip = 0,
    blink = 0,
    mouth = 0,
    gaze = 0,
    phase = 0,
    walk = 0,
    finish = "Same",
    mix = 0,
  } = pose;
  const from = expressions[mood],
    to = expressions[finish] || from;
  const [happy, sad, shock, smile] = from.map((v, k) => v + (to[k] - v) * mix);
  const head = "translate(0 " + dip + ") rotate(" + angle + " 0 22)";
  const bangs = {
    Tousled:
      "M-28 4L-34-12L-28-11L-32-20L-23-20Q-22-28-9-27L-13-33L3-29L16-33L14-28Q28-26 29-12L33-14L27 5L21-8L16-13L14-6L7-12L-5-4L-2-14L-17-6L-14-13L-22-9L-24 4Z",
    Long: "M-26 8Q-37-29-6-31Q33-36 27 12L22 4L20-8Q6-10-4-22Q-8-10-21-6Z",
    Bob: "M-28 10Q-36-32 0-32Q34-33 27 10L22-9H12L9-18L8-9H-19L-22 6Z",
    Crop: "M-26 4Q-31-30 0-30Q32-30 26 4L21-6L19-14Q-16-10-20-14L-22-2Z",
  }[style];
  const back =
    style === "Long"
      ? "M-29-3Q-32 49-40 72Q0 86 40 72Q33 61 29-3Z"
      : style === "Bob"
        ? "M-29-4L-33 26Q0 34 33 26L29-4Z"
        : "";

  const limbs = [-1, 1].map((side) => {
    const step = side * phase;
    const lift = walk * Math.pow(Math.max(0, step), 1.5);
    const shoeY = 197 - 13 * lift;
    const knee = 153 - 8 * lift,
      dx = 3 * step;
    return {
      leg: `<g transform="scale(${side} 1)">
     <path fill="#29283d" d="M0 108H25L${24 + dx} ${knee}L23 ${shoeY + 1}H6L${5 + dx} ${knee}L0 138Z"/>
     <path fill="#44435b" stroke="none" d="M8 ${knee - 1}l13 -1 -1 2Z"/>
     <g transform="translate(0 ${shoeY})"><path fill="#f4ebe0" d="M5-4H23L31 4Q34 10 28 10H5Z"/><path d="M6 6H31M14-2l4 3M19-2l4 3" fill="none"/></g>
    </g>`,
      arm: `<g transform="scale(${side} 1) rotate(${step * 6} 28 46)">
     <path fill="${skin}" d="M24 65L27 ${116 + step * 5}Q27 ${131 + step * 5} 35 ${130 + step * 5}Q42 ${129 + step * 5} 38 ${115 + step * 5}L39 63Z"/>
     <path fill="${shirt}" d="M25 38Q37 39 39 49L42 72L25 77Z"/>
    </g>`,
    };
  });
  return `<g stroke="#291f32" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round">
 <path transform="${head}" d="${back}" fill="${hair}"/>
 <path fill="#29283d" stroke="none" d="M-23 108H23V135H-23Z"/>
 ${limbs.map((l) => l.leg + l.arm).join("")}
 <path fill="${skin}" d="M-8 16V34L0 46L8 34V16Z"/>
 <path fill="#733541" opacity=".3" stroke="none" d="M-8 22V32L8 28V21Z"/>
 <path fill="${shirt}" d="M-9 32Q-19 34-29 39L-27 76L-28 115H28L27 76L29 39Q19 34 9 32L0 43Z"/>
 <path fill="#322543" opacity=".16" stroke="none" d="M-27 53L-24 87L-17 112H-27ZM26 54L27 76H26L26 113L18 111Z"/>
 <path fill="#fff7f1" d="M-9 30L-15 34L-9 47L0 42L9 47L15 34L9 30L0 40Z"/>
 <path stroke-width=".6" fill="none" d="M0 43V114M8 60H22V71L15 74L8 71Z"/>
 <g transform="${head}">
 <path fill="${skin}" d="M-23-2C-34-11-32 14-22 11Q-17 24 0 27Q17 24 22 11C32 14 34-11 23-2V-19H-23Z"/>
 <path fill="${hair}" d="${bangs}"/>
 <path fill="none" stroke="#fff1dc" stroke-width="2" opacity=".17" d="M-18-20Q-11-25-3-25M2-25L6-25"/>

 ${[-1, 1]
   .map((f) => {
     const height = Math.max(0.025, (1 - happy) * (1 - blink));
     const dir = gaze * f;
     return `<g transform="scale(${f} 1)">
    <ellipse stroke="none" fill="#dc5e64" opacity=".32" cx="16" cy="10" rx="5" ry="2"/>
    <path fill="none" stroke-width="1.6" d="M6 ${-4 - sad * 3 - shock * 3}Q11 ${-7 + sad * 4 - shock * 5} 16 ${-5 + sad - shock * 2}"/>
    <g opacity="${ease((height-.07)/.27)}" transform="translate(0 3) scale(1 ${height}) translate(0 -3)">
     <ellipse fill="#fff7ee" cx="11" cy="3" rx="5.3" ry="${4 + 2 * shock}" stroke="none"/>
     <ellipse fill="#48303a" cx="${10.6 + dir}" cy="3" rx="3.3" ry="${3.9 + 0.9 * shock}"/>
     <circle stroke="none" cx="${9.5 + dir}" cy="1.5" r="1.3" fill="white"/>
    </g>
    <path fill="none" stroke-width="1.6" d="M6 ${4 - height * 3}Q11 ${3 - height * (6 + 3 * shock) - happy * 7 + blink * 3} 16 ${4 - height * 3}"/>
   </g>`;
   })
   .join("")}
 <path fill="none" stroke="#af665b" stroke-width=".8" d="M-1 8L-2 10L0 10"/>
 ${lip(smile, shock, happy, mouth)}
 </g></g>`;
}
function lip(smile, shock, happy, mouth) {
  const wide = 4.4 + happy * 1.4 - shock * 1.2 + mouth;
  const gap = mouth * 6 + (1 - mouth) * (3 * shock + happy * 1.6);
  const y = 15 - smile * 0.19;
  return `<path fill="#a44856" stroke-width="1.2" d="M${-wide} ${y}Q0 ${y + smile * 0.65 - gap} ${wide} ${y}Q0 ${y + smile * 0.65 + gap * 1.45} ${-wide} ${y}Z"/>`;
}
function stageAt(s, local, global) {
  if (s.who < 0) return "";
  const pair = s.other >= 0;
  const size = pair
    ? { Wide: [0.83, 85], Medium: [1.055, 128], "Close-up": [1.17, 135] }[s.size]
    : { Wide: [0.97, 62], Medium: [1.72, 128], "Close-up": [2.45, 135] }[s.size];
  return [s.who, s.other]
    .map((id, index) => {
      if (id < 0) return "";
      const action = index ? s.otherMove : s.move;
      const mood = index ? s.otherMood : s.mood;
      const talking = (index ? "Second" : "Lead") === s.speaker;
      const progress = local / s.ms;
      const stepTime = Math.min(2400, s.ms * 0.94);
      const fraction = clamp01(local / stepTime);
      const walking = action === "Walk in" ? 1 - ease((fraction - 0.78) / 0.22) : 0;
      const stride = Math.sin((local * Math.PI) / 390) * walking;
      const rise = action === "Walk in" ? ease(fraction) : 1;
      const scale = size[0] * (0.72 + 0.28 * rise);
      const x = (pair ? (index ? 132 : 48) : 90) + (1 - rise) * (index ? 14 : -14);
      const y = size[1] + (size[0] - scale) * 151 - Math.abs(stride) * 2.3;
      const blinkTime = (global + id * 781 + index * 132) % 3460;
      const blink = 1 - ease(Math.abs(blinkTime - 1180) / 98);
      const nod =
        action === "Nod"
          ? Math.sin(Math.PI * clamp01((local - 140) / Math.min(800, s.ms * 0.7)))
          : 0;
      const bow = action === "Look down" ? ease((progress - 0.1) * 2.6) : 0;
      const sign = index ? -1 : 1;
      const pose = {
        blink,
        phase: stride,
        walk: walking,
        angle: sign * (bow * 8 + nod * 4 + (pair ? 2 : 0)),
        dip: bow * 4 + nod * 3.5,
        gaze: pair ? sign * 1.4 : 0,
        mouth: talking ? speechAt(s, local) : 0,
        finish: index ? "Same" : s.endMood,
        mix: ease((progress - 0.28) / 0.57),
      };
      return `<g transform="translate(${x} ${y}) scale(${scale})">
   <ellipse cy="205" rx="37" ry="6" fill="#1e1829" opacity=".23"/>${figure(cast[id], mood, pose)}</g>`;
    })
    .join("");
}
