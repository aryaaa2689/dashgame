import * as THREE from "three";
import { TrackPath, PickupOp } from "@/lib/track";


/** Small deterministic PRNG so every client builds the same scenery. */
function prng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** A strip of the road surface between two constants of the road texture. */
type Band = { from: number; to: number; color: string };

/** Build the road ribbon with correctly banked geometry. */
function buildRibbon(path: TrackPath, bands: Band[]) {
  const pts = path.points;
  const group = new THREE.Group();

  for (const [bi, band] of bands.entries()) {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const colors: number[] = [];
    const col = new THREE.Color(band.color);
    const transparent = /rgba|rgba\(/.test(band.color);
    for (let i = 0; i < pts.length; i++) {
      const s = i * path.step - path.pad;
      const a = path.worldAt(s, band.from);
      const b = path.worldAt(s, band.to);
      const lift = 0.012 + bi * 0.004;
      positions.push(a.x, a.y + lift, a.z, b.x, b.y + lift, b.z);
      colors.push(col.r, col.g, col.b, col.r, col.g, col.b);
      const v = s / 10;
      uvs.push(0, v, 1, v);
      if (i < pts.length - 1) {
        const k = i * 2;
        indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.7,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      side: THREE.DoubleSide,
    });
    if (transparent) {
      mat.transparent = true;
      mat.opacity = 0.6;
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = bi === 0;
    group.add(mesh);
  }
  return group;
}

function symbolTexture(op: PickupOp, value: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const label = op === "x" ? `×${value}` : op === "÷" ? `÷${value}` : `${op}${value}`;

  const palette =
    op === "+"
      ? { core: "#00ff88", shadow: "#033b1f", bg: "rgba(0,50,25,0.9)" }
      : op === "x"
        ? { core: "#ffd700", shadow: "#423200", bg: "rgba(50,40,0,0.9)" }
        : op === "-"
          ? { core: "#ff7700", shadow: "#421800", bg: "rgba(50,20,0,0.9)" }
          : { core: "#ff0055", shadow: "#420014", bg: "rgba(50,0,20,0.9)" };

  g.clearRect(0, 0, 256, 256);

  const glow = g.createRadialGradient(128, 128, 24, 128, 128, 128);
  glow.addColorStop(0, `${palette.core}55`);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, 256, 256);

  const r = 92;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 8;
    const x = 128 + Math.cos(a) * r;
    const y = 128 + Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
  g.fillStyle = palette.bg;
  g.fill();
  g.lineWidth = 11;
  g.strokeStyle = palette.core;
  g.stroke();

  g.fillStyle = "rgba(255,255,255,0.16)";
  g.beginPath();
  g.ellipse(110, 80, 58, 18, -0.3, 0, Math.PI * 2);
  g.fill();

  g.font = "900 104px Arial Black, Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = 16;
  g.lineJoin = "round";
  g.strokeStyle = palette.shadow;
  g.strokeText(label, 128, 136);
  g.fillStyle = "#ffffff";
  g.fillText(label, 128, 136);

  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

export function buildWorld(scene: THREE.Scene, path: TrackPath) {
  const def = path.def;
  const group = new THREE.Group();
  scene.add(group);

  // ---- Sky dome
  const skyGeo = new THREE.SphereGeometry(900, 20, 14);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(def.sky[0]) },
      bottom: { value: new THREE.Color(def.sky[1]) },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);} `,
    fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 bottom; void main(){ float h = clamp(vP.y/700.0*0.5+0.5,0.0,1.0); gl_FragColor = vec4(mix(bottom, top, h),1.0);} `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // ---- Ground plane well below so the floating circuit never looks empty
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(4000, 4000),
    new THREE.MeshStandardMaterial({ color: def.grass[1], roughness: 1, metalness: 0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -34;
  group.add(ground);

  // ---- Road surface: apron, asphalt, kerbs, lane lines
  const halfLane = 1;
  const kerbFrom = 0.94;
  const surfaces: Band[] = [
    { from: -halfLane, to: halfLane, color: "#1b2028" },
    { from: -halfLane, to: -kerbFrom, color: "#d9263a" },
    { from: kerbFrom, to: halfLane, color: "#d9263a" },
    { from: -0.04, to: 0.04, color: "#8c7420" },
    { from: -0.54, to: -0.5, color: "#7f8a96" },
    { from: 0.5, to: 0.54, color: "#7f8a96" },
  ];
  group.add(buildRibbon(path, surfaces));

  // ---- Jungle apron: grass shoulder that hugs the road, so the circuit never
  // floats in an empty void.
  group.add(
    buildRibbon(path, [
      { from: -3.4, to: -1.0, color: def.grass[1] },
      { from: 1.0, to: 3.4, color: def.grass[1] },
      { from: -3.4, to: -3.3, color: def.grass[0] },
      { from: 3.3, to: 3.4, color: def.grass[0] },
    ]),
  );

  // ---- Side kerb walls (no tube geometry — a cheap extruded strip per side)
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x2a3442, roughness: 0.35, metalness: 0.7 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xf0f4f8, roughness: 0.25, metalness: 0.6 });
  for (const sign of [-1, 1]) {
    const pts = path.points;
    const positions: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const s = i * path.step - path.pad;
      const w = path.worldAt(s, sign * 1.04);
      positions.push(w.x, w.y - 0.05, w.z, w.x, w.y + 0.85, w.z);
      if (i < pts.length - 1) {
        const k = i * 2;
        if (sign > 0) indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        else indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const wall = new THREE.Mesh(geo, wallMat);
    wall.material.side = THREE.DoubleSide;
    group.add(wall);
  }

  // ---- Scenery: instanced trees lining the apron
  const rnd = prng(def.seed * 7 + 11);
  const pts = path.points;
  const treeSpots: { x: number; y: number; z: number; h: number }[] = [];
  for (let i = 0; i < pts.length; i += 2) {
    for (const sign of [-1, 1]) {
      if (rnd() > 0.62) continue;
      const lane = sign * (1.6 + rnd() * 0.85);
      const s = i * path.step - path.pad;
      const w = path.worldAt(s, lane);
      treeSpots.push({ x: w.x, y: w.y - 0.35, z: w.z, h: 0.95 + rnd() * 0.45 });
    }
  }

  const trunkGeo = new THREE.CylinderGeometry(0.26, 0.42, 5, 6);
  trunkGeo.translate(0, 2.5, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a3b23, roughness: 0.95 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);

  const leafGeo = new THREE.IcosahedronGeometry(1.9, 1);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f9e4a, roughness: 0.85, flatShading: true });
  const canopies = new THREE.InstancedMesh(leafGeo, leafMat, treeSpots.length);

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const color = new THREE.Color();
  const leafPalette = [0x2f9e4a, 0x39b356, 0x1f7f3c, 0x53c765, 0x4bbf5a];
  treeSpots.forEach((t, i) => {
    v.set(t.x, t.y, t.z);
    sc.set(t.h, t.h, t.h);
    m.compose(v, q, sc);
    trunks.setMatrixAt(i, m);
    v.set(t.x, t.y + 5 * t.h, t.z);
    sc.setScalar(t.h * (0.9 + (i % 5) * 0.08));
    m.compose(v, q, sc);
    canopies.setMatrixAt(i, m);
    canopies.setColorAt(i, color.setHex(leafPalette[i % leafPalette.length]));
  });
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  group.add(trunks, canopies);

  // ---- Feature props
  const featureMeshes: THREE.Object3D[] = [];
  const archGeo = new THREE.CylinderGeometry(0.1, 0.1, 1, 5);
  const postGeo = new THREE.CylinderGeometry(0.12, 0.16, 4.6, 8);

  for (const f of path.features) {
    const w = path.worldAt(f.s, f.lane);
    let obj: THREE.Object3D;

    if (f.type === "pickup") {
      const gate = new THREE.Group();
      const op = f.op ?? "+";
      const val = f.value;
      const colorHex =
        op === "+" ? 0x00ff88 : op === "x" ? 0xffd700 : op === "-" ? 0xff7700 : 0xff0055;

      const neonMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 1.1,
        roughness: 0.15,
      });

      const pillarW = 3.8;
      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(postGeo, neonMat);
        pillar.position.set((pillarW / 2) * side, 2.3, 0);
        gate.add(pillar);
      }
      const topBeam = new THREE.Mesh(archGeo, neonMat);
      topBeam.scale.y = pillarW;
      topBeam.rotation.z = Math.PI / 2;
      topBeam.position.set(0, 4.6, 0);
      gate.add(topBeam);

      const tex = symbolTexture(op, val);
      const badge = new THREE.Mesh(
        new THREE.CircleGeometry(1.25, 24),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
      );
      badge.position.set(0, 2.6, 0);
      gate.add(badge);

      const chevron = new THREE.Mesh(
        new THREE.PlaneGeometry(3, 2.1),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.35, depthWrite: false }),
      );
      chevron.rotation.x = -Math.PI / 2;
      chevron.position.set(0, 0.06, 0.2);
      gate.add(chevron);

      gate.userData.bob = true;
      obj = gate;
    } else if (f.type === "ramp") {
      const rampGroup = new THREE.Group();
      const wedge = new THREE.Mesh(
        new THREE.CylinderGeometry(2.4, 2.4, 3.6, 3, 1),
        new THREE.MeshStandardMaterial({
          color: 0x00d9ff,
          roughness: 0.25,
          metalness: 0.6,
          emissive: 0x0088cc,
          emissiveIntensity: 0.6,
        }),
      );
      wedge.rotation.z = Math.PI / 2;
      wedge.rotation.y = Math.PI / 2;
      wedge.position.y = -1;
      wedge.scale.set(1, 1, 0.6);
      rampGroup.add(wedge);
      obj = rampGroup;
    } else {
      const hazard = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 0.3, 1.1),
        new THREE.MeshStandardMaterial({
          color: 0xff3344,
          roughness: 0.35,
          emissive: 0xcc0022,
          emissiveIntensity: 0.7,
        }),
      );
      base.position.y = 0.16;
      hazard.add(base);
      obj = hazard;
    }

    const wrap = new THREE.Group();
    wrap.position.set(w.x, w.y + 0.05, w.z);
    wrap.rotation.y = w.yaw;
    wrap.rotation.z = -w.bank;
    wrap.add(obj);
    wrap.userData.t0 = f.s * 0.05;
    group.add(wrap);
    featureMeshes.push(wrap);
  }

  // ---- Start / finish banners
  for (const [s, colHex, label] of [
    [17, 0x00f0ff, "START"],
    [path.length - 8, 0xffd700, "FINISH"],
  ] as [number, number, string][]) {
    const startSample = path.sample(0);
    const w =
      s < 0
        ? {
            x: startSample.x + Math.sin(startSample.yaw) * s,
            y: startSample.y,
            z: startSample.z + Math.cos(startSample.yaw) * s,
            yaw: startSample.yaw,
          }
        : path.worldAt(s, 0);
    const bannerGroup = new THREE.Group();
    bannerGroup.position.set(w.x, w.y, w.z);
    bannerGroup.rotation.y = w.yaw;

    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#0b1118";
    g.fillRect(0, 0, 512, 128);
    g.fillStyle = "#" + new THREE.Color(colHex).getHexString();
    g.fillRect(0, 0, 512, 10);
    g.fillRect(0, 118, 512, 10);
    g.font = "900 78px Arial Black, Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#ffffff";
    g.fillText(label, 256, 68);
    const tex = new THREE.CanvasTexture(canvas);

    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(def.width, 2.6, 0.4),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.2, emissive: 0x222222 }),
    );
    bar.position.y = 11.5;
    bannerGroup.add(bar);

    for (const sign of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.45, 12, 8),
        new THREE.MeshStandardMaterial({ color: 0x1f242e, roughness: 0.4, metalness: 0.8 }),
      );
      post.position.set(sign * (def.width / 2 - 0.5), 6, 0);
      bannerGroup.add(post);
    }
    group.add(bannerGroup);
  }

  return { group, featureMeshes };
}
