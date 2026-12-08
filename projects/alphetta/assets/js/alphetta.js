// Alphetta, stylised: made to be recognised and understood at a glance, not to be exact.
// Units are metres. +X forward (cab and front tool), +Y up, +Z the machine's right side.
// Sizes follow the brochure: 4.42 m long, 2.30 m wide, 2.65 m wheelbase, 445/65 R22.5 tyres.
//
// buildAlphetta(THREE, kit, images) returns { root, parts }. Scenes pose it through
// parts.setSteer, parts.setTravel, parts.setArm and parts.cab / parts.hood / parts.engine.

export const AXLE_FRONT = 1.1;
export const AXLE_REAR = -1.55;
export const TRACK = 0.92; // half track: wheel centres at z = ±0.92
export const TYRE_R = 0.58;

export async function buildAlphetta(THREE, kit, images = {}) {
  const { M, EDGE, add, box, wheelGeo, rod, beam, tube, extrudeXY, extrudeZY, decal } = kit;
  await Promise.all([
    document.fonts.load('italic 900 92px "Montserrat"'),
    document.fonts.load('700 40px "Montserrat"'),
    document.fonts.load('italic 800 96px "Montserrat"'),
  ]);
  const root = new THREE.Group();
  root.name = "Alphetta";
  const parts = {};
  const doubleSided = (m) => {
    const c = m.clone();
    c.side = THREE.DoubleSide;
    return c;
  };

  // ---------- wheels: steering pivot > spin group > tyre, rim, lugs ----------
  const tyreProfile = [
    [0.3, -0.215],
    [0.5, -0.23],
    [0.56, -0.2],
    [TYRE_R, -0.12],
    [TYRE_R, 0.12],
    [0.56, 0.2],
    [0.5, 0.23],
    [0.3, 0.215],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const tyreGeo = new THREE.LatheGeometry(tyreProfile, 40);
  tyreGeo.rotateX(Math.PI / 2);
  const lugGeo = new THREE.BoxGeometry(0.06, 0.05, 0.2);
  const LUGS = 22;
  const fenderMat = doubleSided(M.charcoal);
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
      add(spin, tyreGeo, M.rubber, EDGE.dark, 35);
      const lugs = new THREE.InstancedMesh(lugGeo, M.rubber, LUGS * 2);
      const d = new THREE.Object3D();
      let k = 0;
      for (let i = 0; i < LUGS; i++) {
        const a = (i / LUGS) * Math.PI * 2;
        for (const half of [-1, 1]) {
          // Chevron tread: two rows of lugs angled against each other.
          const a2 = a + (half > 0 ? Math.PI / LUGS : 0);
          d.position.set(
            Math.cos(a2) * (TYRE_R + 0.012),
            Math.sin(a2) * (TYRE_R + 0.012),
            half * 0.1,
          );
          d.rotation.set(half * 0.5, 0, a2 + Math.PI / 2);
          d.updateMatrix();
          lugs.setMatrixAt(k++, d.matrix);
        }
      }
      spin.add(lugs);
      const rim = add(spin, wheelGeo(0.3, 0.34, 32), M.black, EDGE.dark);
      rim.position.z = side * 0.02;
      const hub = add(spin, wheelGeo(0.12, 0.38, 20), M.steelDark, EDGE.steel);
      hub.position.z = side * 0.03;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const bolt = add(spin, wheelGeo(0.018, 0.4, 8), M.steel, null);
        bolt.position.set(Math.cos(a) * 0.17, Math.sin(a) * 0.17, side * 0.03);
      }
      // Mudguard: turns with the wheel, does not spin.
      // Arc over the top of the tyre (theta = PI is straight up once the axis lies along Z).
      const fg = new THREE.CylinderGeometry(
        0.68,
        0.68,
        0.52,
        28,
        1,
        true,
        Math.PI * 0.62,
        Math.PI * 0.76,
      );
      fg.rotateX(Math.PI / 2);
      add(steer, fg, fenderMat, EDGE.dark, 35);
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
  add(B, box(-2.3, 2.1, 0.55, 1.0, -0.55, 0.55), M.black);
  for (const x of [AXLE_FRONT, AXLE_REAR])
    add(B, box(x - 0.18, x + 0.18, 0.42, 0.72, -0.72, 0.72), M.charcoal);
  // Steps and side boxes under the cab.
  add(B, box(0.05, 0.75, 0.78, 1.0, 0.55, 0.9), M.charcoal);

  // ---------- rear engine hood (black with orange flanks) ----------
  parts.hood = new THREE.Group();
  B.add(parts.hood);
  const H = parts.hood;
  add(H, box(-2.3, -0.35, 1.0, 1.22, -0.62, 0.62), M.charcoal);
  const hoodSection = [
    [-0.98, 1.22],
    [0.98, 1.22],
    [0.98, 1.85],
    [0.76, 2.17],
    [-0.76, 2.17],
    [-0.98, 1.85],
  ];
  add(H, extrudeZY(hoodSection, -2.3, -0.35), M.charcoal);
  // Faceted top panels.
  const facet = (pts) => {
    const s = kit.shapeFrom(pts.map(([x, z]) => [x, -z]));
    const g = new THREE.ShapeGeometry(s);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 2.176, 0);
    return add(H, g, M.black, null);
  };
  for (const s of [1, -1]) {
    facet([
      [-2.2, s * 0.72],
      [-1.2, s * 0.15],
      [-0.5, s * 0.72],
    ]);
    facet([
      [-2.2, s * 0.08],
      [-1.55, s * 0.6],
      [-1.0, s * 0.08],
    ]);
  }
  // Orange flank panels with the big "A", ENERGREEN and 143 HP.
  const flank = document.createElement("canvas");
  flank.width = 1024;
  flank.height = 360;
  {
    const g = flank.getContext("2d");
    g.fillStyle = "#ED7E0C";
    g.fillRect(0, 0, 1024, 360);
    g.fillStyle = "#17181B";
    g.beginPath();
    g.moveTo(330, 120);
    g.lineTo(1024, 70);
    g.lineTo(1024, 150);
    g.lineTo(330, 175);
    g.closePath();
    g.fill();
    if (images.alphettaLogo) {
      // The orange "A" of the logo, redrawn white as on the machine.
      const img = images.alphettaLogo;
      const a = document.createElement("canvas");
      a.width = 300;
      a.height = 300;
      const ag = a.getContext("2d");
      ag.drawImage(img, 0, 0, img.width * 0.125, img.height, 0, 0, 300, 300);
      ag.globalCompositeOperation = "source-in";
      ag.fillStyle = "#FFFFFF";
      ag.fillRect(0, 0, 300, 300);
      g.drawImage(a, 30, 30, 270, 290);
    }
    g.fillStyle = "#17181B";
    g.font = 'italic 900 92px "Montserrat", sans-serif';
    g.fillText("ENERGREEN", 340, 270);
    g.font = '700 40px "Montserrat", sans-serif';
    g.fillStyle = "#FFFFFF";
    g.fillText("143 HP", 40, 345);
  }
  for (const side of [-1, 1]) {
    const panel = add(H, box(-2.1, -0.55, 1.3, 1.86, -0.006, 0.006), M.orange, EDGE.orange);
    panel.position.z = side * 0.985;
    const d = decal(flank, 1.55, 0.545);
    d.position.set(-1.325, 1.58, side * 0.993);
    if (side < 0) d.rotation.y = Math.PI;
    H.add(d);
  }
  // Rear grille with vertical slats, lights and the red/white hazard plate.
  add(H, box(-2.34, -2.3, 1.05, 2.05, -0.55, 0.55), M.black);
  for (let i = 0; i < 11; i++) {
    const z = -0.48 + (i * 0.96) / 10;
    add(H, box(-2.36, -2.34, 1.12, 1.98, z - 0.012, z + 0.012), M.steelDark, null);
  }
  for (const s of [-1, 1]) {
    for (const [dz, mat] of [
      [0.0, M.red],
      [0.16, M.white],
    ]) {
      const l = add(H, wheelGeo(0.06, 0.04, 18), mat, null);
      l.rotation.y = Math.PI / 2;
      l.position.set(-2.36, 1.12, s * (0.72 + dz));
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
  const plate = decal(stripes, 0.5, 0.42);
  plate.rotation.y = -Math.PI / 2;
  plate.position.set(-2.37, 1.5, -0.72);
  H.add(plate);

  // ---------- engine (Deutz 4 cylinders), under the hood ----------
  parts.engine = new THREE.Group();
  parts.engine.position.set(-1.35, 1.05, 0);
  B.add(parts.engine);
  const E = parts.engine;
  const deutz = M.engine;
  add(E, box(-0.45, 0.45, 0.0, 0.5, -0.28, 0.28), deutz, EDGE.dark);
  add(E, box(-0.42, 0.42, 0.5, 0.66, -0.22, 0.22), deutz, EDGE.dark);
  add(E, box(-0.4, 0.4, 0.66, 0.74, -0.17, 0.17), M.black, EDGE.dark);
  for (let i = 0; i < 4; i++) {
    const cap = add(E, new THREE.CylinderGeometry(0.04, 0.04, 0.04, 16), M.steel, EDGE.steel, 40);
    cap.position.set(-0.3 + i * 0.2, 0.76, 0);
  }
  const turbo = add(E, wheelGeo(0.12, 0.14, 24), M.steel, EDGE.steel);
  turbo.position.set(0.1, 0.55, 0.36);
  const fan = add(E, wheelGeo(0.26, 0.06, 28), M.orange, EDGE.orange);
  fan.rotation.y = Math.PI / 2;
  fan.position.set(-0.52, 0.32, 0);
  rod(E, [0.1, 0.55, 0.36], [0.45, 0.82, 0.36], 0.05, M.steelDark);
  E.visible = false;

  // ---------- cab: suspended, rotates on its own vertical axis (37°) ----------
  const CAB = { x0: -0.2, x1: 1.3, z0: -0.25, z1: 1.0, y0: 1.38, y1: 3.3 };
  parts.cabPivot = new THREE.Group();
  parts.cabPivot.position.set((CAB.x0 + CAB.x1) / 2, 0, (CAB.z0 + CAB.z1) / 2);
  root.add(parts.cabPivot);
  parts.cab = new THREE.Group();
  parts.cab.position.set(-parts.cabPivot.position.x, 0, -parts.cabPivot.position.z);
  parts.cabPivot.add(parts.cab);
  const C = parts.cab;
  add(C, box(CAB.x0 + 0.05, CAB.x1 - 0.05, 1.0, CAB.y0, CAB.z0 + 0.05, CAB.z1 - 0.05), M.black);
  // Lower black panels.
  add(C, box(CAB.x0, CAB.x1, CAB.y0, 1.75, CAB.z0, CAB.z1), M.black);
  // Pillars.
  const P = 0.06;
  for (const [x, z] of [
    [CAB.x0, CAB.z0],
    [CAB.x0, CAB.z1],
    [CAB.x1, CAB.z0],
    [CAB.x1, CAB.z1],
  ]) {
    add(C, box(x - P, x + P, 1.75, CAB.y1, z - P, z + P), M.black);
  }
  // Glass all round.
  const gy0 = 1.75;
  const gy1 = CAB.y1 - 0.02;
  const glassPane = (g) => add(C, g, M.glass, EDGE.glass, 40);
  glassPane(box(CAB.x1 - 0.01, CAB.x1 + 0.01, gy0, gy1, CAB.z0 + P, CAB.z1 - P));
  glassPane(box(CAB.x0 - 0.01, CAB.x0 + 0.01, gy0, gy1, CAB.z0 + P, CAB.z1 - P));
  glassPane(box(CAB.x0 + P, CAB.x1 - P, gy0, gy1, CAB.z0 - 0.01, CAB.z0 + 0.01));
  glassPane(box(CAB.x0 + P, CAB.x1 - P, gy0, gy1, CAB.z1 - 0.01, CAB.z1 + 0.01));
  // Roof with a glass hatch, work lights and the orange beacon.
  add(
    C,
    box(CAB.x0 - 0.06, CAB.x1 + 0.08, CAB.y1, CAB.y1 + 0.12, CAB.z0 - 0.06, CAB.z1 + 0.06),
    M.black,
  );
  glassPane(
    box(CAB.x0 + 0.3, CAB.x1 - 0.2, CAB.y1 + 0.121, CAB.y1 + 0.125, CAB.z0 + 0.2, CAB.z1 - 0.2),
  );
  for (const z of [CAB.z0 + 0.05, CAB.z1 - 0.05]) {
    add(
      C,
      box(CAB.x1 + 0.02, CAB.x1 + 0.12, CAB.y1 + 0.02, CAB.y1 + 0.1, z - 0.06, z + 0.06),
      M.white,
      EDGE.dark,
    );
  }
  const beacon = add(
    C,
    new THREE.CylinderGeometry(0.06, 0.07, 0.12, 16),
    M.orange,
    EDGE.orange,
    40,
  );
  beacon.position.set(CAB.x0 + 0.25, CAB.y1 + 0.18, CAB.z1 - 0.2);
  parts.beacon = beacon;
  // Inside: seat and steering wheel, seen through the glass.
  add(C, box(0.3, 0.75, 1.75, 1.95, 0.2, 0.65), M.charcoal);
  add(C, box(0.25, 0.35, 1.95, 2.55, 0.2, 0.65), M.charcoal);
  const wheel = add(C, new THREE.TorusGeometry(0.17, 0.02, 8, 24), M.black, null);
  wheel.position.set(0.98, 2.15, 0.42);
  wheel.rotation.set(0, Math.PI / 2, 0.5);
  rod(C, [1.15, 1.75, 0.42], [0.98, 2.13, 0.42], 0.03, M.black);
  // Mirrors.
  for (const z of [CAB.z0 - 0.35, CAB.z1 + 0.35]) {
    rod(C, [CAB.x1 - 0.05, 2.6, z > 0 ? CAB.z1 : CAB.z0], [CAB.x1 + 0.08, 2.55, z], 0.015, M.black);
    add(C, box(CAB.x1 + 0.02, CAB.x1 + 0.1, 2.3, 2.6, z - 0.1, z + 0.1), M.black);
  }
  // "ALPHETTA" on the cab's lower panels.
  if (images.alphettaLogo) {
    const img = images.alphettaLogo;
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = Math.round((1024 * img.height) / img.width);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    for (const side of [-1, 1]) {
      const name = decal(c, 0.9, (0.9 * c.height) / c.width);
      name.position.set((CAB.x0 + CAB.x1) / 2, 1.58, side > 0 ? CAB.z1 + 0.006 : CAB.z0 - 0.006);
      if (side < 0) name.rotation.y = Math.PI;
      C.add(name);
    }
  }

  // ---------- front hitch and front flail mower (offset to the right) ----------
  parts.front = new THREE.Group();
  root.add(parts.front);
  const F = parts.front;
  add(F, box(2.05, 2.25, 0.6, 1.25, -0.5, 0.5), M.black);
  beam(F, [2.2, 0.95, -0.35], [2.75, 0.62, -0.1], 0.12, 0.14, M.black);
  beam(F, [2.2, 0.95, 0.35], [2.75, 0.62, 0.6], 0.12, 0.14, M.black);
  beam(F, [2.2, 1.2, 0.0], [2.72, 0.9, 0.3], 0.1, 0.12, M.black);
  const mowerZ = [-0.55, 1.75];
  const mowerProfile = [
    [2.65, 0.05],
    [3.2, 0.05],
    [3.24, 0.18],
    [3.12, 0.42],
    [2.82, 0.55],
    [2.65, 0.5],
  ];
  const mw = mowerZ[1] - mowerZ[0];
  add(F, extrudeXY(mowerProfile, mw, (mowerZ[0] + mowerZ[1]) / 2), M.charcoal);
  for (const z of mowerZ)
    add(
      F,
      extrudeXY(
        mowerProfile.map(([x, y]) => [x + 0.01, y - 0.03]),
        0.03,
        z,
      ),
      M.black,
    );
  const stripeBand = decal(stripes, mw * 0.92, 0.14);
  stripeBand.material.map.wrapS = THREE.RepeatWrapping;
  stripeBand.material.map.repeat.set(6, 1);
  stripeBand.rotation.set(-Math.PI / 2 + 0.42, Math.PI / 2, 0, "YXZ");
  stripeBand.position.set(3.0, 0.49, (mowerZ[0] + mowerZ[1]) / 2);
  F.add(stripeBand);
  // Roller behind the mower.
  const roller = add(F, wheelGeo(0.08, mw - 0.1, 18), M.steelDark, EDGE.steel);
  roller.position.set(2.75, 0.1, (mowerZ[0] + mowerZ[1]) / 2);

  // ---------- side arm (T6.5), pivot left of the centre line ----------
  // Built in the arm's own vertical plane: local +X is the arm's reach direction.
  const ARM = { x: -0.35, y: 1.0, z: -0.62 };
  parts.arm = {};
  const slew = new THREE.Group();
  slew.position.set(ARM.x, ARM.y, ARM.z);
  root.add(slew);
  const A = parts.arm;
  A.slew = slew;
  add(slew, wheelGeo(0.32, 0.1, 28).rotateX(Math.PI / 2), M.black, EDGE.dark);
  add(slew, box(-0.22, 0.22, 0.05, 1.15, -0.2, 0.2), M.orange, EDGE.orange);
  add(slew, box(-0.24, 0.24, 0.05, 0.3, -0.22, 0.22), M.black);
  A.boom1 = new THREE.Group();
  A.boom1.position.set(0, 1.15, 0);
  slew.add(A.boom1);
  const L1 = 3.0;
  add(A.boom1, box(0, L1, -0.17, 0.17, -0.14, 0.14), M.orange, EDGE.orange);
  add(A.boom1, box(0.5, 1.6, 0.17, 0.19, -0.1, 0.1), M.black, null);
  // Lift cylinder under boom 1.
  rod(A.boom1, [0.15, -0.55, 0], [1.4, -0.22, 0], 0.075, M.black, EDGE.dark);
  rod(A.boom1, [1.3, -0.25, 0], [1.75, -0.12, 0], 0.035, M.steel);
  tube(
    A.boom1,
    [
      [-0.1, -0.6, 0.18],
      [0.4, 0.45, 0.2],
      [1.6, 0.38, 0.18],
      [2.8, 0.35, 0.16],
      [3.1, 0.05, 0.16],
    ],
    0.05,
    M.black,
  );
  A.boom2 = new THREE.Group();
  A.boom2.position.set(L1, 0, 0);
  A.boom1.add(A.boom2);
  const L2 = 2.1;
  add(A.boom2, box(-0.1, L2, -0.15, 0.15, -0.13, 0.13), M.orange, EDGE.orange);
  add(A.boom2, box(0.3, 1.5, 0.15, 0.165, -0.1, 0.1), M.black, null);
  rod(A.boom2, [-0.3, 0.3, 0], [0.9, 0.2, 0], 0.06, M.black, EDGE.dark);
  if (images.armName) {
    for (const s of [-1, 1]) {
      const n = decal(images.armName, 1.1, 0.14);
      n.position.set(1.0, 0, s * 0.136);
      if (s < 0) n.rotation.y = Math.PI;
      A.boom2.add(n);
    }
  }
  A.tele = new THREE.Group();
  A.boom2.add(A.tele);
  add(A.tele, box(1.4, L2 + 1.3, -0.11, 0.11, -0.095, 0.095), M.charcoal, EDGE.dark);
  A.head = new THREE.Group();
  A.head.position.set(L2 + 1.3, 0, 0);
  A.tele.add(A.head);
  add(A.head, box(-0.1, 0.12, -0.35, 0.05, -0.12, 0.12), M.steel, EDGE.steel);
  rod(A.head, [0, -0.35, 0], [0, -0.6, 0], 0.09, M.steelDark, EDGE.steel);
  // NEW SPEED flail head: 1.5 m wide, hangs under the rotator, across the reach plane.
  const headGeo = extrudeXY(
    [
      [-0.3, -1.05],
      [0.3, -1.05],
      [0.34, -0.85],
      [0.2, -0.62],
      [-0.25, -0.62],
      [-0.32, -0.8],
    ],
    1.5,
  );
  add(A.head, headGeo, M.charcoal, EDGE.dark);
  for (const z of [-0.75, 0.75])
    add(
      A.head,
      extrudeXY(
        [
          [-0.33, -1.08],
          [0.33, -1.08],
          [0.36, -0.85],
          [0.2, -0.6],
          [-0.27, -0.6],
          [-0.35, -0.82],
        ],
        0.03,
        z,
      ),
      M.black,
    );
  const motor = add(A.head, wheelGeo(0.07, 0.14, 18), M.steelDark, EDGE.steel);
  motor.position.set(0, -0.82, 0.82);
  // Hose loop from boom 2 to the head.
  tube(
    A.boom2,
    [
      [L2 - 0.2, 0.2, 0.15],
      [L2 + 0.8, 0.6, 0.25],
      [L2 + 1.6, 0.2, 0.25],
      [L2 + 1.4, -0.5, 0.2],
    ],
    0.045,
    M.black,
  );

  // pose: { slew, boom1, boom2, tele (0..1), head } in radians; boom angles from horizontal.
  parts.setArm = (pose) => {
    A.slew.rotation.y = pose.slew ?? 0;
    A.boom1.rotation.z = pose.boom1 ?? 0;
    A.boom2.rotation.z = pose.boom2 ?? 0;
    A.tele.position.x = 1.3 * (pose.tele ?? 0) - 1.3;
    A.head.rotation.z = pose.head ?? 0;
  };
  // Working pose: reaching out on the left, head on the bank.
  parts.POSES = {
    work: { slew: Math.PI / 2, boom1: 0.55, boom2: -1.85, tele: 0.5, head: 1.3 },
    transport: { slew: 0, boom1: 1.45, boom2: -2.9, tele: 0, head: 1.4 },
    reach: { slew: Math.PI / 2, boom1: 0.32, boom2: -0.36, tele: 1, head: 0.04 },
  };
  parts.setArm(parts.POSES.work);

  // Warning sign on its mast at the rear, as on the road.
  const sign = new THREE.Group();
  sign.position.set(-2.0, 2.17, -0.7);
  root.add(sign);
  rod(sign, [0, 0, 0], [0, 0.85, 0], 0.025, M.black);
  const tri = new THREE.Shape();
  tri.moveTo(0, 0.42);
  tri.lineTo(0.24, 0);
  tri.lineTo(-0.24, 0);
  tri.closePath();
  // Face to the rear (red border, yellow field), plain grey back towards the cab.
  const red = add(sign, new THREE.ShapeGeometry(tri), M.red, null);
  red.position.set(-0.002, 0.82, 0);
  red.rotation.y = -Math.PI / 2;
  const back = add(sign, new THREE.ShapeGeometry(tri), M.steelDark, null);
  back.position.set(0.002, 0.82, 0);
  back.rotation.y = Math.PI / 2;
  const yellow = add(sign, new THREE.ShapeGeometry(tri), M.yellow, null);
  yellow.scale.setScalar(0.72);
  yellow.position.set(-0.005, 0.87, 0);
  yellow.rotation.y = -Math.PI / 2;
  parts.sign = sign;

  return { root, parts };
}

// Text for the arm's flank, drawn once the display face is loaded.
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
