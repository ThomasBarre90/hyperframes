// Alphetta, stylised but faithful: rounded, chamfered shapes, tapered arm sections, working
// rams, tractor tyres. Units are metres. +X forward (cab and front tool), +Y up, +Z the
// machine's right side. From the photos and brochure: 4.42 m long, 2.30 m wide, 2.65 m
// wheelbase, 445/65 R22.5 tyres; cab on the left; arm pivot just left of the centre line,
// working on the right; front flail mower offset to the right.
//
// buildAlphetta(THREE, kit, images) returns { root, parts }. Scenes pose it through
// parts.setSteer, parts.setTravel, parts.setArm and parts.cabPivot / hood / engine / front.

export const AXLE_FRONT = 1.15;
export const AXLE_REAR = -1.5;
export const TRACK = 0.93;
export const TYRE_R = 0.58;

export async function buildAlphetta(THREE, kit, images = {}) {
  const { M, EDGE, add, wheelGeo, rod, tube, decal } = kit;
  await Promise.all([
    document.fonts.load('italic 900 92px "Montserrat"'),
    document.fonts.load('700 40px "Montserrat"'),
    document.fonts.load('italic 800 96px "Montserrat"'),
  ]);
  const V2 = THREE.Vector2;
  const V3 = THREE.Vector3;
  const root = new THREE.Group();
  root.name = "Alphetta";
  const parts = {};

  // ---------- soft geometry helpers ----------
  // Polygon with rounded corners.
  const roundPoly = (pts, r) => {
    const s = new THREE.Shape();
    const P = pts.map((p) => new V2(p[0], p[1]));
    const n = P.length;
    for (let i = 0; i < n; i++) {
      const p = P[i];
      const da = P[(i - 1 + n) % n].clone().sub(p);
      const db = P[(i + 1) % n].clone().sub(p);
      const p1 = p.clone().add(
        da
          .clone()
          .normalize()
          .multiplyScalar(Math.min(r, da.length() / 2)),
      );
      const p2 = p.clone().add(
        db
          .clone()
          .normalize()
          .multiplyScalar(Math.min(r, db.length() / 2)),
      );
      if (i === 0) s.moveTo(p1.x, p1.y);
      else s.lineTo(p1.x, p1.y);
      s.quadraticCurveTo(p.x, p.y, p2.x, p2.y);
    }
    s.closePath();
    return s;
  };
  const extrude = (shape, z0, z1, b) =>
    new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.001, z1 - z0 - 2 * b),
      bevelEnabled: b > 0,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 2,
      curveSegments: 6,
    }).translate(0, 0, z0 + b);
  // Side profile in (x, y), rounded corners, extruded across Z with chamfered faces.
  const slab = (pts, z0, z1, r = 0.05, b = 0.015) => extrude(roundPoly(pts, r), z0, z1, b);
  // Cross-section in (z, y), extruded along X from x0 to x1.
  const slabZY = (pts, x0, x1, r = 0.05, b = 0.015) =>
    extrude(
      roundPoly(
        pts.map(([z, y]) => [-z, y]),
        r,
      ),
      0,
      x1 - x0,
      b,
    )
      .rotateY(Math.PI / 2)
      .translate(x0, 0, 0);
  // Box with rounded edges.
  const sbox = (x0, x1, y0, y1, z0, z1, r = 0.04, b = 0.015) =>
    slab(
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ],
      z0,
      z1,
      r,
      b,
    );
  const SOFT = 50; // outline threshold for bevelled parts: creases only, not every bevel step
  const soft = (parent, geo, mat, edge = EDGE.dark) => add(parent, geo, mat, edge, SOFT);
  // A hydraulic ram between two points of `frame` (barrel + chromed rod), re-aimed every pose.
  const UP = new V3(0, 1, 0);
  const ram = (frame, r, frac = 0.58) => {
    const barrelGeo = new THREE.CylinderGeometry(r, r, 1, 16).translate(0, 0.5, 0);
    const rodGeo = new THREE.CylinderGeometry(r * 0.48, r * 0.48, 1, 12).translate(0, 0.5, 0);
    const barrel = add(frame, barrelGeo, M.black, EDGE.dark, 40);
    const rodM = add(frame, rodGeo, M.steel, null);
    const dir = new V3();
    return (a, b) => {
      dir.copy(b).sub(a);
      const len = dir.length();
      dir.normalize();
      barrel.position.copy(a);
      barrel.quaternion.setFromUnitVectors(UP, dir);
      barrel.scale.set(1, len * frac, 1);
      rodM.position.copy(a).addScaledVector(dir, len * (frac - 0.04));
      rodM.quaternion.copy(barrel.quaternion);
      rodM.scale.set(1, len * (1 - frac + 0.04), 1);
    };
  };

  // Glass with soft diagonal reflections.
  const gc = document.createElement("canvas");
  gc.width = 256;
  gc.height = 256;
  {
    const g = gc.getContext("2d");
    g.fillStyle = "#33505F";
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = "rgba(190,225,240,0.35)";
    for (const [x, w] of [
      [40, 30],
      [95, 10],
      [170, 46],
    ]) {
      g.beginPath();
      g.moveTo(x, 256);
      g.lineTo(x + w, 256);
      g.lineTo(x + w + 120, 0);
      g.lineTo(x + 120, 0);
      g.closePath();
      g.fill();
    }
  }
  const glassTex = new THREE.CanvasTexture(gc);
  glassTex.colorSpace = THREE.SRGBColorSpace;
  const glass = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: glassTex,
    gradientMap: kit.gradientMap,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // ---------- wheels: steering pivot > spin group > tyre, rim ----------
  const tyreGeo = new THREE.LatheGeometry(
    [
      [0.3, -0.2],
      [0.42, -0.225],
      [0.52, -0.232],
      [0.566, -0.2],
      [TYRE_R, -0.14],
      [TYRE_R, 0.14],
      [0.566, 0.2],
      [0.52, 0.232],
      [0.42, 0.225],
      [0.3, 0.2],
    ].map(([r, y]) => new V2(r, y)),
    48,
  ).rotateX(Math.PI / 2);
  const rimGeo = new THREE.LatheGeometry(
    [
      [0.02, 0.07],
      [0.12, 0.09],
      [0.2, 0.06],
      [0.27, 0.0],
      [0.3, -0.06],
      [0.3, -0.19],
    ].map(([r, y]) => new V2(r, y)),
    36,
  ).rotateX(Math.PI / 2);
  // Chevron tractor lugs: one lug per half and per pitch, angled against each other.
  const lugGeo = new THREE.BoxGeometry(0.085, 0.06, 0.25);
  const PITCH = 20;
  const fenderShape = new THREE.Shape();
  fenderShape.absarc(0, 0, 0.73, Math.PI * 0.14, Math.PI * 0.86, false);
  fenderShape.absarc(0, 0, 0.67, Math.PI * 0.86, Math.PI * 0.14, true);
  fenderShape.closePath();
  const fenderGeo = new THREE.ExtrudeGeometry(fenderShape, {
    depth: 0.56,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 24,
  }).translate(0, 0, -0.28);
  parts.wheels = [];
  for (const [x, axle] of [
    [AXLE_FRONT, "front"],
    [AXLE_REAR, "rear"],
  ]) {
    for (const side of [-1, 1]) {
      const steer = new THREE.Group();
      steer.position.set(x, TYRE_R, side * TRACK);
      root.add(steer);
      const spin = new THREE.Group();
      steer.add(spin);
      add(spin, tyreGeo, M.rubber, EDGE.dark, 40);
      const lugs = new THREE.InstancedMesh(lugGeo, M.rubber, PITCH * 2);
      const d = new THREE.Object3D();
      let k = 0;
      for (let i = 0; i < PITCH; i++) {
        for (const half of [-1, 1]) {
          const a = ((i + (half > 0 ? 0.5 : 0)) / PITCH) * Math.PI * 2;
          d.position.set(
            Math.cos(a) * (TYRE_R + 0.015),
            Math.sin(a) * (TYRE_R + 0.015),
            half * 0.11,
          );
          d.rotation.set(0, 0, a + Math.PI / 2);
          d.rotateY(half * 0.55);
          d.updateMatrix();
          lugs.setMatrixAt(k++, d.matrix);
        }
      }
      spin.add(lugs);
      const rim = add(spin, rimGeo, M.black, EDGE.dark, 40);
      if (side < 0) rim.rotation.y = Math.PI;
      // Hub and wheel nuts sit on the rim's dished face (about z = 0.09 on the outside).
      const hub = add(spin, wheelGeo(0.1, 0.22, 20), M.steelDark, EDGE.steel);
      hub.position.z = side * 0.0;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const bolt = add(spin, wheelGeo(0.02, 0.04, 8), M.steel, null);
        bolt.position.set(Math.cos(a) * 0.16, Math.sin(a) * 0.16, side * 0.1);
      }
      soft(steer, fenderGeo, M.charcoal);
      parts.wheels.push({ steer, spin, axle, side });
    }
  }
  parts.setSteer = (front = 0, rear = 0) => {
    for (const w of parts.wheels) w.steer.rotation.y = w.axle === "front" ? front : rear;
  };
  parts.setTravel = (distance) => {
    for (const w of parts.wheels) w.spin.rotation.z = -distance / TYRE_R;
  };

  // ---------- chassis ----------
  parts.body = new THREE.Group();
  root.add(parts.body);
  const B = parts.body;
  soft(B, sbox(-2.25, 2.05, 0.55, 0.98, -0.5, 0.5, 0.08, 0.02), M.black);
  for (const x of [AXLE_FRONT, AXLE_REAR]) {
    soft(B, sbox(x - 0.2, x + 0.2, 0.44, 0.74, -0.78, 0.78, 0.08, 0.02), M.charcoal);
    for (const s of [-1, 1]) {
      const knuckle = add(B, wheelGeo(0.13, 0.16, 20), M.steelDark, EDGE.steel);
      knuckle.position.set(x, TYRE_R, s * 0.72);
    }
  }
  // Right-hand side next to the cab: hydraulic tank with an orange lid.
  soft(B, sbox(-0.3, 0.62, 0.98, 1.62, 0.3, 0.98, 0.1, 0.02), M.black);
  soft(B, sbox(-0.25, 0.58, 1.62, 1.68, 0.33, 0.95, 0.03, 0.01), M.orange, EDGE.orange);
  const filler = add(
    B,
    new THREE.CylinderGeometry(0.06, 0.06, 0.08, 16),
    M.steelDark,
    EDGE.steel,
    40,
  );
  filler.position.set(0.3, 1.72, 0.7);

  // ---------- rear engine hood ----------
  parts.hood = new THREE.Group();
  B.add(parts.hood);
  const H = parts.hood;
  soft(H, sbox(-2.25, -0.5, 0.98, 1.24, -0.6, 0.6, 0.06, 0.02), M.charcoal);
  // Sculpted cross-section: wide flanks, chamfered shoulders.
  const hoodSec = [
    [-0.98, 1.22],
    [0.98, 1.22],
    [0.98, 1.84],
    [0.8, 2.16],
    [-0.8, 2.16],
    [-0.98, 1.84],
  ];
  soft(H, slabZY(hoodSec, -2.25, -0.62, 0.08, 0.02), M.charcoal);
  soft(
    H,
    slabZY(
      hoodSec.map(([z, y]) => [z * 0.96, Math.min(y, 1.98)]),
      -0.62,
      -0.5,
      0.08,
      0.02,
    ),
    M.charcoal,
  );
  // Orange lid on the front half of the hood top, with black facets.
  soft(
    H,
    slabZY(
      [
        [-0.78, 2.15],
        [0.78, 2.15],
        [0.7, 2.21],
        [-0.7, 2.21],
      ],
      -1.45,
      -0.66,
      0.03,
      0.01,
    ),
    M.orange,
    EDGE.orange,
  );
  const facet = (pts, y, mat) => {
    const g = new THREE.ShapeGeometry(kit.shapeFrom(pts.map(([x, z]) => [x, -z])));
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    return add(H, g, mat, null);
  };
  for (const s of [1, -1]) {
    facet(
      [
        [-1.4, s * 0.6],
        [-0.95, s * 0.12],
        [-0.72, s * 0.6],
      ],
      2.215,
      M.black,
    );
    facet(
      [
        [-2.18, s * 0.7],
        [-1.65, s * 0.15],
        [-1.5, s * 0.7],
      ],
      2.165,
      M.black,
    );
  }
  // Exhaust stack and air intake on the hood top.
  rod(H, [-0.85, 2.15, 0.62], [-0.85, 2.62, 0.62], 0.055, M.steel, EDGE.steel);
  rod(H, [-0.85, 2.58, 0.62], [-0.78, 2.66, 0.62], 0.055, M.steel);
  soft(H, sbox(-2.05, -1.7, 2.16, 2.26, -0.35, 0.35, 0.04, 0.01), M.black);
  // Orange flank panels: slanted front edge, big white "A", ENERGREEN, 143 HP.
  const flank = document.createElement("canvas");
  flank.width = 1024;
  flank.height = 380;
  {
    const g = flank.getContext("2d");
    g.fillStyle = "#17181B";
    g.beginPath();
    g.moveTo(360, 120);
    g.lineTo(1024, 60);
    g.lineTo(1024, 150);
    g.lineTo(360, 182);
    g.closePath();
    g.fill();
    if (images.alphettaLogo) {
      const img = images.alphettaLogo;
      const a = document.createElement("canvas");
      a.width = 300;
      a.height = 300;
      const ag = a.getContext("2d");
      ag.drawImage(img, 0, 0, img.width * 0.125, img.height, 0, 0, 300, 300);
      ag.globalCompositeOperation = "source-in";
      ag.fillStyle = "#FFFFFF";
      ag.fillRect(0, 0, 300, 300);
      g.drawImage(a, 40, 36, 270, 290);
    }
    g.fillStyle = "#17181B";
    g.font = 'italic 900 92px "Montserrat", sans-serif';
    g.fillText("ENERGREEN", 360, 285);
    g.font = '700 40px "Montserrat", sans-serif';
    g.fillStyle = "#FFFFFF";
    g.fillText("143 HP", 48, 360);
  }
  const flankPts = [
    [-2.12, 1.3],
    [-0.75, 1.3],
    [-0.62, 1.84],
    [-2.12, 1.84],
  ];
  for (const side of [-1, 1]) {
    // The hood's bevel puts its flanks at |z| = 1.0: sit the panel just outside.
    const za = side * 1.002;
    const zb = side * 1.016;
    soft(H, slab(flankPts, Math.min(za, zb), Math.max(za, zb), 0.05, 0.004), M.orange, EDGE.orange);
    const dcl = decal(flank, 1.5, 0.557);
    dcl.position.set(-1.38, 1.57, side * 1.019);
    if (side < 0) dcl.rotation.y = Math.PI;
    H.add(dcl);
    // Black vent grille behind the flank panel.
    soft(
      H,
      sbox(
        -2.2,
        -2.14,
        1.32,
        1.82,
        side > 0 ? 0.93 : -1.012,
        side > 0 ? 1.012 : -0.93,
        0.02,
        0.005,
      ),
      M.black,
    );
  }
  // Rear: grille with vertical slats in a rounded frame, lights, hazard plate, tow hitch.
  soft(H, sbox(-2.33, -2.25, 1.02, 2.08, -0.62, 0.62, 0.08, 0.02), M.black);
  for (let i = 0; i < 12; i++) {
    const z = -0.5 + (i * 1.0) / 11;
    add(H, new THREE.BoxGeometry(0.02, 0.86, 0.03).translate(-2.345, 1.55, z), M.steelDark, null);
  }
  for (const s of [-1, 1]) {
    soft(
      H,
      sbox(-2.34, -2.26, 1.0, 1.24, s > 0 ? 0.66 : -0.98, s > 0 ? 0.98 : -0.66, 0.05, 0.01),
      M.charcoal,
    );
    for (const [dz, mat] of [
      [0.0, M.red],
      [0.15, M.white],
    ]) {
      const l = add(H, wheelGeo(0.055, 0.04, 20), mat, null);
      l.rotation.y = Math.PI / 2;
      l.position.set(-2.36, 1.12, s * (0.74 + dz));
    }
  }
  const stripes = document.createElement("canvas");
  stripes.width = 256;
  stripes.height = 256;
  {
    const g = stripes.getContext("2d");
    g.fillStyle = "#FFFFFF";
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = "#D8262C";
    for (let i = -4; i < 8; i++) {
      g.beginPath();
      g.moveTo(i * 64, 256);
      g.lineTo(i * 64 + 32, 256);
      g.lineTo(i * 64 + 288, 0);
      g.lineTo(i * 64 + 256, 0);
      g.closePath();
      g.fill();
    }
  }
  const plate = decal(stripes, 0.46, 0.4);
  plate.rotation.y = -Math.PI / 2;
  plate.position.set(-2.37, 1.52, -0.74);
  H.add(plate);
  soft(H, sbox(-2.48, -2.25, 0.66, 0.8, -0.14, 0.14, 0.04, 0.01), M.steelDark, EDGE.steel);

  // ---------- engine (Deutz 4 cylinders), under the hood ----------
  parts.engine = new THREE.Group();
  parts.engine.position.set(-1.35, 1.05, 0);
  B.add(parts.engine);
  const E = parts.engine;
  soft(E, sbox(-0.45, 0.45, 0.0, 0.5, -0.28, 0.28, 0.06, 0.015), M.engine);
  soft(E, sbox(-0.42, 0.42, 0.5, 0.66, -0.22, 0.22, 0.05, 0.015), M.engine);
  soft(E, sbox(-0.4, 0.4, 0.66, 0.75, -0.17, 0.17, 0.04, 0.012), M.black);
  for (let i = 0; i < 4; i++) {
    const cap = add(E, new THREE.CylinderGeometry(0.04, 0.04, 0.04, 16), M.steel, EDGE.steel, 40);
    cap.position.set(-0.3 + i * 0.2, 0.77, 0);
  }
  const turbo = add(E, wheelGeo(0.12, 0.14, 24), M.steel, EDGE.steel);
  turbo.position.set(0.1, 0.55, 0.36);
  const fan = add(E, wheelGeo(0.26, 0.06, 28), M.orange, EDGE.orange);
  fan.rotation.y = Math.PI / 2;
  fan.position.set(-0.52, 0.32, 0);
  rod(E, [0.1, 0.55, 0.36], [0.45, 0.82, 0.36], 0.05, M.steelDark);
  E.visible = false;

  // ---------- cab on the left: suspended, rotates on its own axis (37°) ----------
  const CAB = { x0: -0.25, x1: 1.3, z0: -1.05, z1: 0.18, y0: 1.36, yg: 1.72, y1: 3.24 };
  parts.cabPivot = new THREE.Group();
  parts.cabPivot.position.set((CAB.x0 + CAB.x1) / 2, 0, (CAB.z0 + CAB.z1) / 2);
  root.add(parts.cabPivot);
  parts.cab = new THREE.Group();
  parts.cab.position.set(-parts.cabPivot.position.x, 0, -parts.cabPivot.position.z);
  parts.cabPivot.add(parts.cab);
  const C = parts.cab;
  // Suspension block and lower body.
  soft(
    C,
    sbox(CAB.x0 + 0.1, CAB.x1 - 0.1, 0.98, CAB.y0, CAB.z0 + 0.1, CAB.z1 - 0.1, 0.05, 0.015),
    M.charcoal,
  );
  soft(
    C,
    slab(
      [
        [CAB.x0, CAB.y0],
        [CAB.x1 - 0.05, CAB.y0],
        [CAB.x1, CAB.yg],
        [CAB.x0, CAB.yg],
      ],
      CAB.z0,
      CAB.z1,
      0.05,
      0.02,
    ),
    M.black,
  );
  // Rounded pillars.
  for (const [x, z] of [
    [CAB.x0 + 0.04, CAB.z0 + 0.04],
    [CAB.x0 + 0.04, CAB.z1 - 0.04],
    [CAB.x1 - 0.04, CAB.z0 + 0.04],
    [CAB.x1 - 0.04, CAB.z1 - 0.04],
    [0.45, CAB.z0 + 0.04],
  ]) {
    rod(C, [x, CAB.yg, z], [x, CAB.y1, z], 0.045, M.black, EDGE.dark);
  }
  // Glass all round and a glazed roof hatch.
  const pane = (x0, x1, y0, y1, z0, z1) =>
    add(
      C,
      new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate(
        (x0 + x1) / 2,
        (y0 + y1) / 2,
        (z0 + z1) / 2,
      ),
      glass,
      EDGE.glass,
      40,
    );
  pane(CAB.x1 - 0.045, CAB.x1 - 0.035, CAB.yg, CAB.y1, CAB.z0 + 0.06, CAB.z1 - 0.06);
  pane(CAB.x0 + 0.035, CAB.x0 + 0.045, CAB.yg, CAB.y1, CAB.z0 + 0.06, CAB.z1 - 0.06);
  pane(CAB.x0 + 0.06, CAB.x1 - 0.06, CAB.yg, CAB.y1, CAB.z0 + 0.035, CAB.z0 + 0.045);
  pane(CAB.x0 + 0.06, CAB.x1 - 0.06, CAB.yg, CAB.y1, CAB.z1 - 0.045, CAB.z1 - 0.035);
  // Roof: rounded, with a front visor.
  soft(
    C,
    sbox(
      CAB.x0 - 0.05,
      CAB.x1 + 0.1,
      CAB.y1,
      CAB.y1 + 0.14,
      CAB.z0 - 0.05,
      CAB.z1 + 0.05,
      0.07,
      0.03,
    ),
    M.black,
  );
  pane(CAB.x0 + 0.3, CAB.x1 - 0.25, CAB.y1 + 0.141, CAB.y1 + 0.15, CAB.z0 + 0.25, CAB.z1 - 0.25);
  for (const z of [CAB.z0 + 0.06, CAB.z1 - 0.06]) {
    soft(
      C,
      sbox(
        CAB.x1 + 0.02,
        CAB.x1 + 0.14,
        CAB.y1 + 0.02,
        CAB.y1 + 0.11,
        z - 0.07,
        z + 0.07,
        0.025,
        0.008,
      ),
      M.white,
    );
  }
  const beacon = add(
    C,
    new THREE.CylinderGeometry(0.055, 0.07, 0.13, 18),
    M.orange,
    EDGE.orange,
    40,
  );
  beacon.position.set(CAB.x0 + 0.22, CAB.y1 + 0.2, CAB.z1 - 0.22);
  parts.beacon = beacon;
  // Door on the left: frame, handle and steps.
  rod(C, [0.62, CAB.yg + 0.05, CAB.z0 - 0.01], [0.62, CAB.y1 - 0.05, CAB.z0 - 0.01], 0.02, M.black);
  soft(
    C,
    sbox(0.52, 0.6, 2.1, 2.14, CAB.z0 - 0.05, CAB.z0 - 0.02, 0.015, 0.005),
    M.steel,
    EDGE.steel,
  );
  for (let i = 0; i < 2; i++) {
    const y = 0.72 + i * 0.3;
    soft(C, sbox(0.1, 0.62, y, y + 0.05, CAB.z0 - 0.22, CAB.z0 + 0.02, 0.02, 0.008), M.black);
    soft(
      C,
      sbox(0.1, 0.62, y + 0.05, y + 0.06, CAB.z0 - 0.22, CAB.z0 - 0.17, 0.005, 0.002),
      M.orange,
      null,
    );
  }
  rod(C, [0.08, 0.72, CAB.z0 - 0.2], [0.08, 1.36, CAB.z0 - 0.2], 0.018, M.black);
  // Inside: seat, console and steering wheel, seen through the glass.
  soft(C, sbox(0.15, 0.62, 1.72, 1.94, -0.75, -0.25, 0.06, 0.02), M.charcoal);
  soft(C, sbox(0.08, 0.2, 1.94, 2.56, -0.74, -0.26, 0.06, 0.02), M.charcoal);
  soft(C, sbox(0.3, 0.75, 1.72, 2.0, -0.18, 0.06, 0.04, 0.01), M.black);
  const wheel = add(C, new THREE.TorusGeometry(0.17, 0.022, 10, 28), M.black, null);
  wheel.position.set(0.95, 2.18, -0.5);
  wheel.rotation.set(0, Math.PI / 2, 0.55);
  rod(C, [1.12, 1.72, -0.5], [0.96, 2.16, -0.5], 0.03, M.black);
  // Mirrors on long arms.
  for (const s of [-1, 1]) {
    const z = s > 0 ? CAB.z1 : CAB.z0;
    rod(C, [CAB.x1 - 0.02, 2.75, z], [CAB.x1 + 0.12, 2.7, z + s * 0.32], 0.014, M.black);
    const zz = [z + s * 0.25, z + s * 0.4];
    soft(
      C,
      sbox(CAB.x1 + 0.06, CAB.x1 + 0.13, 2.42, 2.74, Math.min(...zz), Math.max(...zz), 0.03, 0.01),
      M.black,
    );
  }
  // Headlights on the cab's front corners.
  for (const z of [CAB.z0 + 0.12, CAB.z1 - 0.12]) {
    const h = add(C, wheelGeo(0.07, 0.07, 20), M.white, EDGE.dark);
    h.rotation.y = Math.PI / 2;
    h.position.set(CAB.x1 + 0.03, 1.56, z);
  }
  // "ALPHETTA" on both sides of the cab's lower body.
  if (images.alphettaLogo) {
    const img = images.alphettaLogo;
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = Math.round((1024 * img.height) / img.width);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    for (const side of [-1, 1]) {
      const name = decal(c, 0.82, (0.82 * c.height) / c.width);
      name.position.set(0.62, 1.55, side > 0 ? CAB.z1 + 0.007 : CAB.z0 - 0.007);
      if (side < 0) name.rotation.y = Math.PI;
      C.add(name);
    }
  }

  // ---------- front hitch and front flail mower (offset to the right) ----------
  parts.front = new THREE.Group();
  root.add(parts.front);
  const F = parts.front;
  soft(F, sbox(2.0, 2.22, 0.6, 1.3, -0.52, 0.52, 0.06, 0.02), M.black);
  for (const z of [-0.36, 0.36]) {
    soft(
      F,
      slab(
        [
          [2.15, 0.75],
          [2.72, 0.5],
          [2.78, 0.62],
          [2.2, 1.0],
        ],
        z - 0.05,
        z + 0.05,
        0.04,
        0.012,
      ),
      M.black,
    );
  }
  soft(F, sbox(2.62, 2.8, 0.5, 0.86, -0.4, 0.9, 0.05, 0.015), M.black);
  const MZ = [-0.55, 1.75];
  const mzc = (MZ[0] + MZ[1]) / 2;
  const mowerSec = [
    [2.66, 0.04],
    [3.22, 0.04],
    [3.3, 0.2],
    [3.18, 0.46],
    [2.95, 0.58],
    [2.7, 0.52],
  ];
  soft(F, slab(mowerSec, MZ[0] + 0.03, MZ[1] - 0.03, 0.035, 0.015), M.charcoal);
  for (const z of MZ) {
    soft(
      F,
      slab(
        mowerSec.map(([x, y]) => [x + 0.01, y - 0.03]),
        z - 0.025,
        z + 0.025,
        0.035,
        0.008,
      ),
      M.black,
    );
  }
  const band = decal(stripes, MZ[1] - MZ[0] - 0.2, 0.2);
  band.material.map = band.material.map.clone();
  band.material.map.wrapS = THREE.RepeatWrapping;
  band.material.map.repeat.set(7, 1);
  band.material.map.needsUpdate = true;
  // Lie the band on the sloped front face of the mower.
  band.rotation.set(0, Math.PI / 2, 0);
  band.rotateX(-1.12);
  band.position.set(3.25, 0.34, mzc);
  F.add(band);
  const roller = add(F, wheelGeo(0.08, MZ[1] - MZ[0] - 0.1, 20), M.steelDark, EDGE.steel);
  roller.position.set(2.74, 0.1, mzc);
  const fmotor = add(F, wheelGeo(0.07, 0.14, 18), M.steelDark, EDGE.steel);
  fmotor.position.set(2.95, 0.36, MZ[1] + 0.09);

  // ---------- side arm (T6.5): pivot just left of centre, works on the right ----------
  // Built in the arm's own vertical plane: local +X is the reach direction, +Y up.
  const A = (parts.arm = {});
  A.slew = new THREE.Group();
  A.slew.position.set(-0.48, 0.98, -0.15);
  root.add(A.slew);
  add(A.slew, new THREE.CylinderGeometry(0.36, 0.38, 0.12, 32), M.black, EDGE.dark, 40);
  soft(
    A.slew,
    slab(
      [
        [-0.28, 0.06],
        [0.26, 0.06],
        [0.2, 1.22],
        [-0.2, 1.28],
      ],
      -0.2,
      0.2,
      0.08,
      0.02,
    ),
    M.orange,
    EDGE.orange,
  );
  for (const z of [-0.21, 0.21]) {
    const pin = add(A.slew, wheelGeo(0.07, 0.04, 16), M.steel, null);
    pin.position.set(0, 1.2, z);
  }
  A.boom1 = new THREE.Group();
  A.boom1.position.set(0, 1.2, 0);
  A.slew.add(A.boom1);
  const L1 = 3.0;
  soft(
    A.boom1,
    slab(
      [
        [-0.18, -0.2],
        [0.5, -0.25],
        [2.85, -0.14],
        [3.12, 0.0],
        [2.85, 0.14],
        [0.5, 0.25],
        [-0.18, 0.2],
      ],
      -0.13,
      0.13,
      0.1,
      0.02,
    ),
    M.orange,
    EDGE.orange,
  );
  // Black flank stripe with ENERGREEN.
  const b1 = document.createElement("canvas");
  b1.width = 1024;
  b1.height = 110;
  {
    const g = b1.getContext("2d");
    g.fillStyle = "#17181B";
    g.fillRect(0, 0, 1024, 110);
    g.fillStyle = "#FFFFFF";
    g.font = 'italic 900 78px "Montserrat", sans-serif';
    g.fillText("ENERGREEN", 250, 84);
  }
  for (const s of [-1, 1]) {
    const st = decal(b1, 1.9, 0.2);
    st.position.set(1.45, 0.02, s * 0.152);
    if (s < 0) st.rotation.y = Math.PI;
    A.boom1.add(st);
  }
  for (const z of [-0.14, 0.14]) {
    const pin = add(A.boom1, wheelGeo(0.07, 0.03, 16), M.steel, null);
    pin.position.set(L1, 0, z);
  }
  const liftRam = ram(A.slew, 0.075);
  tube(
    A.boom1,
    [
      [-0.1, -0.9, 0.2],
      [0.3, 0.4, 0.2],
      [1.5, 0.38, 0.18],
      [2.8, 0.3, 0.17],
      [3.15, 0.0, 0.17],
    ],
    0.05,
    M.black,
  );
  A.boom2 = new THREE.Group();
  A.boom2.position.set(L1, 0, 0);
  A.boom1.add(A.boom2);
  const L2 = 2.1;
  soft(
    A.boom2,
    slab(
      [
        [-0.3, -0.14],
        [0.1, -0.2],
        [L2, -0.15],
        [L2 + 0.05, 0.15],
        [0.1, 0.2],
        [-0.15, 0.55],
        [-0.38, 0.5],
      ],
      -0.12,
      0.12,
      0.08,
      0.02,
    ),
    M.orange,
    EDGE.orange,
  );
  if (images.armName) {
    for (const s of [-1, 1]) {
      const n = decal(images.armName, 1.15, 0.15);
      n.position.set(1.1, 0, s * 0.142);
      if (s < 0) n.rotation.y = Math.PI;
      A.boom2.add(n);
    }
  }
  const boomRam = ram(A.boom1, 0.065);
  A.tele = new THREE.Group();
  A.boom2.add(A.tele);
  soft(A.tele, sbox(1.4, L2 + 1.3, -0.11, 0.11, -0.095, 0.095, 0.04, 0.012), M.charcoal);
  soft(A.boom2, sbox(L2 - 0.12, L2 + 0.08, -0.17, 0.17, -0.14, 0.14, 0.04, 0.012), M.black);
  // Head: tilt bracket and rotator at the end of the telescope.
  A.head = new THREE.Group();
  A.head.position.set(L2 + 1.3, 0, 0);
  A.tele.add(A.head);
  soft(A.head, sbox(-0.12, 0.14, -0.3, 0.08, -0.13, 0.13, 0.04, 0.012), M.steel, EDGE.steel);
  add(
    A.head,
    new THREE.CylinderGeometry(0.1, 0.1, 0.18, 20).translate(0, -0.39, 0),
    M.steelDark,
    EDGE.steel,
    40,
  );
  // NEW SPEED 150 flail head: its length runs along the arm (rotor along local X).
  const headSec = [
    [-0.33, -1.0],
    [0.3, -1.0],
    [0.37, -0.82],
    [0.28, -0.62],
    [0.05, -0.52],
    [-0.25, -0.56],
    [-0.37, -0.74],
  ];
  soft(A.head, slabZY(headSec, -0.75, 0.75, 0.07, 0.02), M.charcoal);
  for (const x of [-0.765, 0.765]) {
    soft(
      A.head,
      slabZY(
        headSec.map(([z, y]) => [z * 1.06, y - 0.02]),
        x - 0.02,
        x + 0.02,
        0.07,
        0.006,
      ),
      M.black,
    );
    const hubG = add(
      A.head,
      new THREE.CylinderGeometry(0.07, 0.07, 0.06, 18).rotateZ(Math.PI / 2),
      M.steel,
      EDGE.steel,
      40,
    );
    hubG.position.set(x + Math.sign(x) * 0.03, -0.8, 0);
  }
  const hroller = add(
    A.head,
    new THREE.CylinderGeometry(0.08, 0.08, 1.46, 20).rotateZ(Math.PI / 2),
    M.steelDark,
    EDGE.steel,
    40,
  );
  hroller.position.set(0, -0.92, -0.3);
  const hmotor = add(
    A.head,
    new THREE.CylinderGeometry(0.07, 0.07, 0.16, 18).rotateZ(Math.PI / 2),
    M.steelDark,
    EDGE.steel,
    40,
  );
  hmotor.position.set(0.86, -0.8, 0);
  soft(A.head, sbox(-0.18, 0.18, -0.52, -0.46, -0.12, 0.12, 0.02, 0.008), M.steel, EDGE.steel);
  // Hose from the boom to the head motor: rebuilt on every pose so it follows the
  // telescope and the head, arcing over the head and down to the motor at its far end.
  const hose = add(A.boom2, new THREE.BufferGeometry(), M.black, null);
  const hosePts = [new V3(), new V3(), new V3(), new V3(), new V3()];
  const updateHose = () => {
    hosePts[0].set(L2 - 0.3, 0.2, 0.17);
    hosePts[1].set(L2 + 0.25, 0.55, 0.2);
    toFrame(A.boom2, A.head, [0.6, 0.3, 0.18], hosePts[2]);
    toFrame(A.boom2, A.head, [1.0, -0.25, 0.05], hosePts[3]);
    toFrame(A.boom2, A.head, [0.93, -0.74, 0.0], hosePts[4]);
    hose.geometry.dispose();
    hose.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hosePts), 56, 0.045, 10);
  };

  const tmpA = new V3();
  const tmpB = new V3();
  const toFrame = (frame, obj, local, out) => {
    out.set(...local);
    obj.localToWorld(out);
    return frame.worldToLocal(out);
  };
  // pose: { slew, boom1, boom2, tele (0..1), head } in radians; boom angles from horizontal.
  parts.setArm = (pose) => {
    A.slew.rotation.y = pose.slew ?? 0;
    A.boom1.rotation.z = pose.boom1 ?? 0;
    A.boom2.rotation.z = pose.boom2 ?? 0;
    A.tele.position.x = 1.3 * (pose.tele ?? 0) - 1.3;
    A.head.rotation.z = pose.head ?? 0;
    root.updateMatrixWorld(true);
    // Lift ram: turret bracket to the underside of boom 1.
    liftRam(tmpA.set(0.24, 0.45, 0), toFrame(A.slew, A.boom1, [1.15, -0.24, 0], tmpB));
    // Fold ram: top of boom 1 to the knuckle of boom 2.
    boomRam(tmpA.set(1.6, 0.26, 0), toFrame(A.boom1, A.boom2, [-0.26, 0.52, 0], tmpB));
    updateHose();
  };
  parts.POSES = {
    // Reaching out on the right, head on the bank (slew -90° turns local +X to +Z).
    work: { slew: -Math.PI / 2, boom1: 0.55, boom2: -1.85, tele: 0.5, head: 1.3 },
    reach: { slew: -Math.PI / 2, boom1: 0.32, boom2: -0.36, tele: 1, head: 0.04 },
    transport: { slew: 0, boom1: 1.42, boom2: -2.85, tele: 0, head: 1.43 },
  };
  parts.setArm(parts.POSES.work);

  // Warning sign on its mast at the rear.
  const sign = new THREE.Group();
  sign.position.set(-2.0, 2.16, -0.72);
  root.add(sign);
  rod(sign, [0, 0, 0], [0, 0.85, 0], 0.025, M.black);
  const tri = new THREE.Shape();
  tri.moveTo(0, 0.42);
  tri.lineTo(0.24, 0);
  tri.lineTo(-0.24, 0);
  tri.closePath();
  const red = add(sign, new THREE.ShapeGeometry(tri), M.red, null);
  red.position.set(-0.002, 0.82, 0);
  red.rotation.y = -Math.PI / 2;
  const back = add(sign, new THREE.ShapeGeometry(tri), M.steelDark, null);
  back.position.set(0.002, 0.82, 0);
  back.rotation.y = Math.PI / 2;
  const yellow = add(sign, new THREE.ShapeGeometry(tri), M.yellow, null);
  yellow.scale.setScalar(0.72);
  yellow.position.set(-0.006, 0.87, 0);
  yellow.rotation.y = -Math.PI / 2;
  parts.sign = sign;

  return { root, parts };
}

// Text for the second boom's flank.
export function armNameCanvas() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 130;
  const g = c.getContext("2d");
  g.fillStyle = "#FFFFFF";
  g.font = 'italic 800 96px "Montserrat", sans-serif';
  g.fillText("ALPHETTA T6.5", 20, 100);
  return c;
}
