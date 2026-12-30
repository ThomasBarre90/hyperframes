// Where the machines are at every moment, and what they throw. Pure functions of time, shared
// by the 3D machines, the meadow (which grows and is mown around them) and the particles.
// Positions are world pixels of the meadow; the horizon is at y = 1300.

import { clamp01, lerp } from "./meadow.js";

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- 1. the roboCOMPACT crosses the horizon from left to right, at a steady pace
export const ROBO = { from: 3.1, to: 7.4, x0: -240, v: 430, mouth: 178, rear: 150 };
export const roboX = (t) => ROBO.x0 + ROBO.v * (t - ROBO.from);
export const plowX = (t) => (t < ROBO.from ? -400 : roboX(t) + ROBO.mouth);
export const grownAt = (x) => ROBO.from + (x + ROBO.rear - ROBO.x0) / ROBO.v;

// ---- 2. the Alphetta crosses the same horizon; its flail head passes right in front of the
// lens. Metres across the frame, 0 at its centre (see WIDE in machines.js for the camera).
export const PASS = { from: 14.3, to: 20.4 };
// A smooth path through [time, position] keys that never goes backwards.
function path(K) {
  const slope = K.map(([t, x], i) => {
    if (i === 0) return (K[1][1] - x) / (K[1][0] - t);
    if (i === K.length - 1) return (x - K[i - 1][1]) / (t - K[i - 1][0]);
    const h0 = t - K[i - 1][0];
    const h1 = K[i + 1][0] - t;
    const d0 = (x - K[i - 1][1]) / h0;
    const d1 = (K[i + 1][1] - x) / h1;
    return (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
  });
  return (t) => {
    if (t <= K[0][0]) return K[0][1];
    if (t >= K[K.length - 1][0]) return K[K.length - 1][1];
    const i = K.findIndex((k, n) => t <= K[n + 1][0]);
    const h = K[i + 1][0] - K[i][0];
    const u = (t - K[i][0]) / h;
    const u2 = u * u;
    const u3 = u2 * u;
    return (
      (2 * u3 - 3 * u2 + 1) * K[i][1] +
      (u3 - 2 * u2 + u) * h * slope[i] +
      (3 * u2 - 2 * u3) * K[i + 1][1] +
      (u3 - u2) * h * slope[i + 1]
    );
  };
}
// The machine drives in, slows to its working pace, and leaves; the arm trails behind it.
export const machineX = path([
  [14.3, -8.4],
  [15.4, -4.2],
  [16.3, -1.1],
  [18.75, 3.1],
  [20.4, 8.4],
]);
export const headX = path([
  [14.3, -6.2],
  [15.4, -3.0],
  [16.3, -1.12],
  [18.75, 0.36],
  [19.5, 1.7],
  [20.4, 4.9],
]);
const NEAR_PX = 640; // pixels per metre near the lens, where the digits are cut
const HALF = 0.38 * NEAR_PX;
const headPx = (t) => 540 + headX(t) * NEAR_PX;
// When the leading edge of the head has swallowed column x.
export const mownAt = (x) => {
  let a = PASS.from;
  let b = PASS.to;
  for (let i = 0; i < 40; i++) {
    const m = (a + b) / 2;
    if (headPx(m) + HALF - 24 < x) a = m;
    else b = m;
  }
  return b;
};
export const cutX = (t) => (t < PASS.from ? -1000 : headPx(t) + HALF - 60);
export const headShadow = (t) => [headPx(t), t > PASS.from && t < PASS.to ? 1 : 0];

// ---- what they throw
export function snowBits() {
  const r = seeded(63);
  const rows = [];
  // The plume from the chute: grains, and soft puffs of powder.
  for (let i = 0; i < 3400; i++) {
    const te = lerp(ROBO.from - 0.1, ROBO.to, r());
    const puff = i % 6 === 0;
    const out = 0.35 + 0.65 * r();
    rows.push([
      roboX(te) + 78 + (r() - 0.5) * 16,
      1120 + (r() - 0.5) * 16,
      ROBO.v * 0.55 - 640 * out + (r() - 0.5) * 90,
      -610 * out * (0.72 + 0.4 * r()),
      te,
      puff ? 1.0 + r() * 0.5 : 1.1 + r() * 0.7,
      puff ? 20 + r() * 26 : 2.2 + r() * r() * 5,
      puff ? 0.2 + r() * 0.16 : 0.65 + r() * 0.35,
      puff ? 330 : 620,
      0,
      0,
      0,
    ]);
  }
  // Powder churned up at the mouth of the blower.
  for (let i = 0; i < 1100; i++) {
    const te = lerp(ROBO.from - 0.1, ROBO.to, r());
    const puff = i % 3 === 0;
    rows.push([
      roboX(te) + 172 + r() * 26,
      1292 - r() * 46,
      ROBO.v * (0.7 + 0.6 * r()),
      -60 - 190 * r(),
      te,
      0.3 + r() * 0.35,
      puff ? 12 + r() * 16 : 2 + r() * 3.5,
      puff ? 0.3 : 0.8,
      520,
      0,
      0,
      0,
    ]);
  }
  return rows;
}

export function leafBits() {
  const r = seeded(17);
  const rows = [];
  const start = mownAt(20);
  const end = mownAt(1070);
  for (let i = 0; i < 1700; i++) {
    const te = lerp(start, end, r());
    const x = headPx(te);
    const near = i % 14 === 0; // a few tumble past just in front of the lens
    const top = r() < 0.45;
    rows.push([
      x + HALF * (top ? lerp(-1, 0.9, r()) : lerp(-1.5, -0.9, r())),
      top ? 1010 + r() * 60 : 1300 - r() * 150,
      lerp(-420, 330, r()) * (near ? 1.5 : 1),
      -(120 + 620 * r() * r()) * (near ? 1.3 : 1),
      te,
      0.9 + r() * 0.9,
      near ? 24 + r() * 26 : 6 + r() * 12,
      near ? 0.85 : 0.95,
      near ? 1250 : 980,
      r() * 6.283,
      (r() - 0.5) * (near ? 14 : 26),
      r(),
    ]);
  }
  return rows;
}

export { clamp01 };
