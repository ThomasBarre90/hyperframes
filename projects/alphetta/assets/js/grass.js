// Stylised grass for the mowing scenes. Tufts of leaning blades on a jittered grid, drawn as one
// InstancedMesh over a dark green ground that fades into the black stage. A tuft is either tall or
// mown (short, straw-tinted stubble); `setMown(test)` decides per tuft from a pure function of
// position, so a scene stays a pure function of time. `clippings` throws cut grass behind a tool.

// Deterministic generator (mulberry32): the field is the same on every frame and every render.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One tuft: `blades` tapered blades fanning out from the root, dark at the base, light at the tip.
function tuftGeometry(THREE, rnd, blades = 7) {
  const pos = [];
  const col = [];
  const base = new THREE.Color("#1d3a12");
  const tip = new THREE.Color("#8fc04a");
  for (let i = 0; i < blades; i++) {
    const ang = (i / blades) * Math.PI * 2 + rnd() * 0.7;
    const lean = 0.35 + rnd() * 0.55;
    const h = 0.7 + rnd() * 0.3;
    const w = 0.04 + rnd() * 0.015;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    const bx = dx * 0.03;
    const bz = dz * 0.03;
    pos.push(bx + dz * w, 0, bz - dx * w, bx - dz * w, 0, bz + dx * w);
    pos.push(dx * Math.sin(lean) * h, Math.cos(lean) * h, dz * Math.sin(lean) * h);
    col.push(...base.toArray(), ...base.toArray(), ...tip.toArray());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// A ground texture: dark green in the middle, transparent at the rim.
function groundTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");
  const r = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  r.addColorStop(0, "rgba(22,44,14,1)");
  r.addColorStop(0.62, "rgba(18,36,11,0.9)");
  r.addColorStop(1, "rgba(18,36,11,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 512, 512);
  return new THREE.CanvasTexture(c);
}

/**
 * A field of grass over x0..x1 (along travel) and z0..z1. Tufts thin out towards the rim,
 * except along a `crispZ0` edge (a road side). `height` is the tall grass height in metres,
 * `spacing` the grid step between tufts.
 */
export function grassField(
  THREE,
  { x0, x1, z0, z1, spacing = 0.3, height = 0.42, seed = 11, rim = 2.2, crispZ0 = false },
) {
  const rnd = seeded(seed);
  const tuft = tuftGeometry(THREE, rnd);
  const spots = [];
  for (let x = x0; x <= x1; x += spacing) {
    for (let z = z0; z <= z1; z += spacing) {
      const px = x + (rnd() - 0.5) * spacing * 0.9;
      const pz = Math.max(z0, z + (rnd() - 0.5) * spacing * 0.9);
      const edge = Math.min(px - x0, x1 - px, crispZ0 ? rim : pz - z0, z1 - pz);
      const keep = Math.min(1, edge / rim);
      // Fewer and smaller tufts near the rim, so the field melts into the dark.
      if (rnd() > 0.25 + 0.75 * keep) continue;
      spots.push({
        x: px,
        z: pz,
        rot: rnd() * Math.PI * 2,
        s: (0.8 + rnd() * 0.4) * (0.45 + 0.55 * keep),
        shade: 0.82 + rnd() * 0.3,
      });
    }
  }
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(tuft, material, spots.length);
  mesh.frustumCulled = false;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(x1 - x0 + 2, z1 - z0 + 2),
    new THREE.MeshBasicMaterial({
      map: groundTexture(THREE),
      transparent: true,
      depthWrite: false,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((x0 + x1) / 2, 0.003, (z0 + z1) / 2);
  const group = new THREE.Group();
  group.add(ground, mesh);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const c = new THREE.Color();
  const mown = new Uint8Array(spots.length).fill(2);
  // Recompute only the tufts whose state changed since the last frame.
  const setMown = (test) => {
    let dirty = false;
    spots.forEach((spot, i) => {
      const cut = test(spot.x, spot.z) ? 1 : 0;
      if (mown[i] === cut) return;
      mown[i] = cut;
      dirty = true;
      q.setFromAxisAngle(up, spot.rot);
      // Seen from above a tuft is its spread, so stubble shrinks across as well as down.
      const across = spot.s * height * (cut ? 0.36 : 1);
      p.set(spot.x, 0, spot.z);
      sc.set(across, spot.s * height * (cut ? 0.2 : 1), across);
      m4.compose(p, q, sc);
      mesh.setMatrixAt(i, m4);
      if (cut) c.setRGB(1.5 * spot.shade, 1.32 * spot.shade, 0.7 * spot.shade);
      else c.setRGB(spot.shade, spot.shade, spot.shade);
      mesh.setColorAt(i, c);
    });
    if (dirty) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  };
  setMown(() => false);
  return { group, mesh, ground, setMown, count: spots.length };
}

/**
 * Cut grass thrown up and back behind a tool. `emitter(time)` gives the cutting line's centre
 * at a time, `width` its length across travel (along z). Each bit lives `life` seconds.
 */
export function clippings(
  THREE,
  { count = 70, width = 1.4, life = 0.7, seed = 5, color = "#a7cf5a" },
) {
  const rnd = seeded(seed);
  const bits = Array.from({ length: count }, () => ({
    phase: rnd(),
    dz: (rnd() - 0.5) * width,
    vx: -(1.2 + rnd() * 1.8),
    vy: 1.4 + rnd() * 1.6,
    vz: (rnd() - 0.5) * 0.8,
    spin: rnd() * Math.PI * 2,
    s: 0.6 + rnd() * 0.6,
  }));
  const geo = new THREE.PlaneGeometry(0.13, 0.045);
  const mesh = new THREE.InstancedMesh(
    geo,
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
    count,
  );
  mesh.frustumCulled = false;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  // `on` (0..1) scales the spray in and out.
  const update = (t, emitter, on = 1) => {
    bits.forEach((b, i) => {
      const age = (((t + b.phase * life) % life) + life) % life;
      const at = emitter(t - age);
      const k = age / life;
      p.set(
        at.x + b.vx * age,
        Math.max(0, 0.15 + b.vy * age - 4.9 * age * age),
        at.z + b.dz + b.vz * age,
      );
      e.set(b.spin + age * 9, b.spin * 2 + age * 7, 0);
      q.setFromEuler(e);
      const size = on * b.s * Math.sin(Math.PI * Math.min(1, k * 1.15));
      sc.set(size, size, size);
      m4.compose(p, q, sc);
      mesh.setMatrixAt(i, m4);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  return { mesh, update };
}
