// Shared, deterministic track definitions used by both rendering and simulation.

export type Segment = { len: number; curve: number; slope: number };

export type PickupOp = "+" | "-" | "x" | "÷";

export type Feature = {
  s: number; // distance along track
  lane: number; // -1..1
  half: number; // half width in lane units
  type: "pickup" | "ramp" | "bump";
  op?: PickupOp; // arithmetic operator for pickups
  value: number; // magnitude used both for gameplay effect and HUD label (+5 / -3 / x2 / ÷2)
};

export type TrackDef = {
  id: string;
  name: string;
  subtitle: string;
  seed: number;
  width: number;
  segments: Segment[];
  sky: [string, string];
  fog: string;
  grass: [string, string];
  wall: string;
};

export const TRACKS: TrackDef[] = [
  {
    id: "emerald-canopy",
    name: "Emerald Speedway",
    subtitle: "Wide 4-lane circuit • Big arithmetic boosts",
    seed: 1337,
    width: 26,
    segments: [
      { len: 90, curve: 0, slope: 0 },
      { len: 120, curve: 0.012, slope: 0.05 },
      { len: 90, curve: -0.016, slope: -0.04 },
      { len: 130, curve: 0.008, slope: 0.02 },
      { len: 110, curve: -0.02, slope: 0.06 },
      { len: 140, curve: 0.014, slope: -0.07 },
      { len: 120, curve: 0, slope: 0.03 },
      { len: 150, curve: -0.01, slope: -0.02 },
      { len: 100, curve: 0.018, slope: 0.0 },
      { len: 120, curve: 0, slope: 0 },
    ],
    sky: ["#8fe3ff", "#d9fbe6"],
    fog: "#bfeede",
    grass: ["#4fd14f", "#2fa838"],
    wall: "#8a4a2a",
  },
  {
    id: "vine-spiral",
    name: "Apex Raceway",
    subtitle: "High-speed turns • Division traps",
    seed: 90210,
    width: 27,
    segments: [
      { len: 80, curve: 0, slope: 0 },
      { len: 100, curve: 0.026, slope: 0.08 },
      { len: 80, curve: 0.03, slope: -0.09 },
      { len: 120, curve: -0.028, slope: 0.05 },
      { len: 90, curve: -0.032, slope: -0.06 },
      { len: 130, curve: 0.02, slope: 0.1 },
      { len: 100, curve: -0.024, slope: -0.12 },
      { len: 110, curve: 0.03, slope: 0.04 },
      { len: 140, curve: -0.014, slope: 0 },
      { len: 100, curve: 0, slope: 0 },
    ],
    sky: ["#7fd8ff", "#eaffd0"],
    fog: "#a9e6c8",
    grass: ["#57d95c", "#279c46"],
    wall: "#7a3f24",
  },
  {
    id: "thunder-falls",
    name: "Thunder GP",
    subtitle: "Mega ramp jump • Speed multipliers",
    seed: 4242,
    width: 27,
    segments: [
      { len: 100, curve: 0, slope: 0.02 },
      { len: 140, curve: -0.01, slope: 0.12 },
      { len: 120, curve: 0.022, slope: -0.14 },
      { len: 100, curve: -0.026, slope: 0.03 },
      { len: 150, curve: 0.012, slope: 0.09 },
      { len: 120, curve: -0.018, slope: -0.11 },
      { len: 140, curve: 0.024, slope: 0.02 },
      { len: 120, curve: 0, slope: -0.03 },
      { len: 160, curve: -0.012, slope: 0.05 },
      { len: 110, curve: 0, slope: 0 },
    ],
    sky: ["#9ce8ff", "#fff2c9"],
    fog: "#c8e8cf",
    grass: ["#63e06a", "#31ab3c"],
    wall: "#95502c",
  },
  {
    id: "sunset-lagoon",
    name: "Sunset Circuit",
    subtitle: "Sweeping straights • Sprint finish",
    seed: 777,
    width: 26,
    segments: [
      { len: 110, curve: 0, slope: 0 },
      { len: 130, curve: 0.018, slope: -0.05 },
      { len: 110, curve: -0.022, slope: 0.07 },
      { len: 140, curve: 0.01, slope: 0.03 },
      { len: 120, curve: -0.016, slope: -0.08 },
      { len: 150, curve: 0.02, slope: 0.06 },
      { len: 110, curve: -0.012, slope: -0.02 },
      { len: 130, curve: 0.016, slope: 0.04 },
      { len: 120, curve: 0, slope: 0 },
    ],
    sky: ["#ffc98f", "#ffe9c1"],
    fog: "#f2d9b0",
    grass: ["#5ad86a", "#2f9f42"],
    wall: "#8f4b2f",
  },
];

export function getTrack(id: string): TrackDef {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
}

export function trackLength(t: TrackDef) {
  return t.segments.reduce((a, s) => a + s.len, 0);
}

function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Sample = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  bank: number;
  curv: number;
};

export type TrackFrame = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Unit tangent (direction of travel). */
  fx: number;
  fy: number;
  fz: number;
  /** Unit right vector (already banked). */
  rx: number;
  ry: number;
  rz: number;
  /** Unit up vector (surface normal, already banked). */
  ux: number;
  uy: number;
  uz: number;
};

export type TrackPath = {
  def: TrackDef;
  length: number;
  step: number;
  /** Distance (metres) of road built *behind* the start line, so the camera
   * never sees the edge of the world when it sits behind the grid. */
  pad: number;
  points: Sample[];
  features: Feature[];
  sample(s: number): Sample;
  sideVector(yaw: number): { x: number; z: number };
  worldAt(s: number, lane: number): { x: number; y: number; z: number; yaw: number; bank: number };
  frameAt(s: number, lane: number): TrackFrame;
};

const cache = new Map<string, TrackPath>();

/** Move an angle to the closest equivalent to `ref` (keeps yaw continuous). */
function unwrap(angle: number, ref: number) {
  let a = angle;
  while (a - ref > Math.PI) a -= Math.PI * 2;
  while (a - ref < -Math.PI) a += Math.PI * 2;
  return a;
}

/** One pass of a box blur (edge clamped) over a 1 m sampled array. */
function smooth(arr: Float32Array, radius: number): Float32Array {
  const n = arr.length;
  const out = new Float32Array(n);
  const r = Math.max(1, Math.round(radius));
  let sum = 0;
  for (let k = -r; k <= r; k++) sum += arr[Math.min(n - 1, Math.max(0, k))];
  for (let i = 0; i < n; i++) {
    out[i] = sum / (2 * r + 1);
    sum -= arr[Math.min(n - 1, Math.max(0, i - r))];
    sum += arr[Math.min(n - 1, Math.max(0, i + r + 1))];
  }
  return out;
}

export function buildPath(def: TrackDef): TrackPath {
  const cached = cache.get(def.id);
  if (cached) return cached;

  const step = 2;
  const total = trackLength(def);

  // ---- 1 m curvature / slope sampling, then smoothed.  Piecewise-constant
  // segment values would make the road snap between directions; blurring the
  // values gives long, continuous racing-line curves and gentle gradients.
  const n1 = Math.ceil(total) + 2;
  const curveRaw = new Float32Array(n1);
  const slopeRaw = new Float32Array(n1);
  {
    let acc = 0;
    let seg = 0;
    let left = def.segments[0].len;
    for (let i = 0; i < n1; i++) {
      while (acc >= left && seg < def.segments.length - 1) {
        acc -= left;
        seg++;
        left = def.segments[seg].len;
      }
      curveRaw[i] = def.segments[seg].curve;
      slopeRaw[i] = def.segments[seg].slope;
      acc++;
    }
  }
  let curve = smooth(curveRaw, 26);
  curve = smooth(curve, 14);
  let slope = smooth(slopeRaw, 22);
  slope = smooth(slope, 12);

  // Gentle banking proportional to curvature (negative = outer edge raised).
  const bank = new Float32Array(n1);
  for (let i = 0; i < n1; i++) bank[i] = Math.max(-0.22, Math.min(0.22, curve[i] * 9));
  const bankS = smooth(bank, 18);

  const pad = 90;
  const points: Sample[] = [];
  let x = 0;
  let y = 0;
  let z = 0;
  let yaw = 0;
  // Run-in before the start line: straight run-up so the grid has road behind it.
  for (let d = pad; d > 0; d -= step) {
    points.push({
      x: -Math.sin(0) * d,
      y: 0,
      z: -Math.cos(0) * d,
      yaw: 0,
      pitch: points.length ? points[points.length - 1].pitch : 0,
      bank: 0,
      curv: 0,
    });
  }
  const first = points.length;
  for (let i = 0; i < n1; i += step) {
    const c = curve[Math.min(n1 - 1, i)];
    const sl = slope[Math.min(n1 - 1, i)];
    // pitch = angle of climb; use atan(slope) so steep sections stay stable.
    points.push({ x, y, z, yaw, pitch: Math.atan(sl), bank: bankS[Math.min(n1 - 1, i)], curv: c });
    // integrate forward
    yaw = unwrap(yaw + c * step, yaw);
    x += Math.sin(yaw) * step;
    z += Math.cos(yaw) * step;
    y += sl * step;
  }

  // ---- deterministic arithmetic features (+, -, x, ÷)
  const rnd = mulberry32(def.seed);
  const features: Feature[] = [];

  // Tight, readable 4-lane road.  Lane offsets in world units are about
  // ±7.5 and ±2.5 on a 26 m wide road, so every gate is reachable in one
  // clear steering move.
  const lanes = [-0.6, -0.2, 0.2, 0.6];
  const halfW = def.width / 2 - 1.5;
  const gateHalf = 1.9 / halfW; // ~3.8 m wide gate, in lane units

  const push = (f: Omit<Feature, "half">) => features.push({ ...f, half: gateHalf });

  for (let s = 78; s < total - 90; s += 30 + rnd() * 18) {
    const lane = lanes[Math.floor(rnd() * lanes.length)];
    const roll = rnd();
    const ss = Math.round(s);

    if (roll < 0.3) {
      push({ s: ss, lane, type: "pickup", op: "+", value: 2 + Math.floor(rnd() * 5) });
    } else if (roll < 0.48) {
      push({ s: ss, lane, type: "pickup", op: "-", value: 2 + Math.floor(rnd() * 4) });
    } else if (roll < 0.62) {
      push({ s: ss, lane, type: "pickup", op: "÷", value: 2 + Math.floor(rnd() * 2) });
    } else if (roll < 0.8) {
      push({ s: ss, lane, type: "pickup", op: "x", value: 2 + Math.floor(rnd() * 2) });
    } else if (roll < 0.92) {
      push({ s: ss, lane, type: "ramp", value: 2 });
    } else {
      push({ s: ss, lane, type: "bump", value: -1 });
    }

    // Always give the driver a genuine risk/reward choice on the other side.
    const others = lanes.filter((l) => Math.abs(l - lane) > 0.3);
    const otherLane = others[Math.floor(rnd() * others.length)];
    const good = roll >= 0.48;
    push({
      s: ss,
      lane: otherLane,
      type: "pickup",
      op: good ? "+" : "x",
      value: good ? 3 + Math.floor(rnd() * 4) : 2,
    });
  }

  // The run-in pitch should blend into the first real slope.
  if (first > 0 && points.length > first) {
    const p0 = points[first];
    for (let i = 0; i < first; i++) points[i].pitch = p0.pitch;
  }

  const path: TrackPath = {
    def,
    length: total,
    step,
    pad,
    points,
    features,
    sample(s: number) {
      const clamped = Math.max(-pad, Math.min(total, s));
      const f = (clamped + pad) / step;
      const i = Math.min(points.length - 2, Math.max(0, Math.floor(f)));
      const t = f - i;
      const a = points[i];
      const b = points[i + 1];
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
        yaw: a.yaw + (b.yaw - a.yaw) * t,
        pitch: a.pitch + (b.pitch - a.pitch) * t,
        bank: a.bank + (b.bank - a.bank) * t,
        curv: a.curv + (b.curv - a.curv) * t,
      };
    },
    sideVector(yaw: number) {
      return { x: Math.cos(yaw), z: -Math.sin(yaw) };
    },
    worldAt(s: number, lane: number) {
      const p = path.sample(s);
      const side = path.sideVector(p.yaw);
      const off = lane * halfW;
      const cb = Math.cos(p.bank);
      const sb = Math.sin(p.bank);
      return {
        x: p.x + side.x * off * cb,
        y: p.y - off * sb,
        z: p.z + side.z * off * cb,
        yaw: p.yaw,
        bank: p.bank,
      };
    },
    frameAt(s: number, lane: number) {
      const p = path.sample(s);
      const a = path.worldAt(s - 1.5, lane);
      const b = path.worldAt(s + 1.5, lane);
      let fx = b.x - a.x;
      let fy = b.y - a.y;
      let fz = b.z - a.z;
      let fl = Math.hypot(fx, fy, fz) || 1;
      fx /= fl;
      fy /= fl;
      fz /= fl;

      // Right vector perpendicular to the tangent, before banking.
      const side = path.sideVector(p.yaw);
      const sx = side.x;
      const sz = side.z;
      // up = right x forward  (right-handed, y up)
      let ux = 0 * fz - sz * fy;
      let uy = sz * fx - sx * fz;
      let uz = sx * fy - 0 * fx;
      const ul = Math.hypot(ux, uy, uz) || 1;
      ux /= ul;
      uy /= ul;
      uz /= ul;

      // Rotate right/up about the tangent by the road's bank angle.
      const ang = p.bank;
      const c = Math.cos(ang);
      const sn = Math.sin(ang);
      // Rodrigues:  v' = v*cos + (axis × v)*sin + axis*(axis·v)*(1-cos)
      const rot = (vx: number, vy: number, vz: number) => {
        const dot = fx * vx + fy * vy + fz * vz;
        const cx = fy * vz - fz * vy;
        const cy = fz * vx - fx * vz;
        const cz = fx * vy - fy * vx;
        return {
          x: vx * c + cx * sn + fx * dot * (1 - c),
          y: vy * c + cy * sn + fy * dot * (1 - c),
          z: vz * c + cz * sn + fz * dot * (1 - c),
        };
      };
      const up = rot(ux, uy, uz);
      const right = rot(sx, 0, sz);
      const w = path.worldAt(s, lane);
      return {
        x: w.x,
        y: w.y,
        z: w.z,
        yaw: p.yaw,
        fx,
        fy,
        fz,
        rx: right.x,
        ry: right.y,
        rz: right.z,
        ux: up.x,
        uy: up.y,
        uz: up.z,
      };
    },
  };
  cache.set(def.id, path);
  return path;
}

export const CHAR_COLORS = [
  "#e63946", // Racing Red
  "#00f0ff", // Electric Cyan
  "#ffd166", // Cyber Yellow
  "#35e08a", // Emerald Green
  "#ff70a6", // Neon Pink
  "#7052ff", // Deep Purple
  "#ff9f1c", // Blaze Orange
  "#ffffff", // Alpine White
];

export const HATS = ["none", "cap", "leaf", "crown", "goggles"] as const;
export type Hat = (typeof HATS)[number];

export const BOT_NAMES = [
  "Apex",
  "Nitro",
  "Viper",
  "Blaze",
  "Storm",
  "Phantom",
  "Shadow",
  "Bolt",
  "Turbo",
  "RacerX",
];
