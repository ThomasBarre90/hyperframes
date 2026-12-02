// Props built with the machine's own kit (same toon materials and outlines): the Autec
// remote control and the six attachments listed in the brochure. Stylised, made to be
// recognised at a glance. Attachments are built in their own frame: origin at the front
// lift frame, +X forward, +Y up, Z across.

export function buildRemote(THREE, robo) {
  const { add, rod, M, EDGE } = robo.kit;
  const body = new THREE.MeshToonMaterial({
    color: new THREE.Color("#4A4F56"),
    gradientMap: M.charcoal.gradientMap,
  });
  const remote = new THREE.Group();
  remote.name = "remote";

  const shape = new THREE.Shape();
  const w = 0.15;
  const d = 0.085;
  const r = 0.03;
  shape.moveTo(-w + r, -d);
  shape.lineTo(w - r, -d);
  shape.quadraticCurveTo(w, -d, w, -d + r);
  shape.lineTo(w, d - r);
  shape.quadraticCurveTo(w, d, w - r, d);
  shape.lineTo(-w + r, d);
  shape.quadraticCurveTo(-w, d, -w, d - r);
  shape.lineTo(-w, -d + r);
  shape.quadraticCurveTo(-w, -d, -w + r, -d);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  g.translate(0, 0, -0.025);
  g.rotateX(-Math.PI / 2);
  add(remote, g, body, EDGE.dark, 35);

  // Side grips and the protective bar over the top edge.
  const tube = (pts, radius, material) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    return add(remote, new THREE.TubeGeometry(curve, 40, radius, 10), material, null);
  };
  for (const s of [1, -1]) {
    tube(
      [
        [s * 0.135, 0.0, -0.07],
        [s * 0.19, 0.01, -0.05],
        [s * 0.2, 0.01, 0.05],
        [s * 0.14, 0.0, 0.08],
      ],
      0.017,
      M.black,
    );
  }
  tube(
    [
      [-0.13, 0.02, -0.08],
      [-0.11, 0.075, -0.1],
      [0.11, 0.075, -0.1],
      [0.13, 0.02, -0.08],
    ],
    0.012,
    M.black,
  );

  // Joysticks, emergency stop, two orange buttons and a small screen.
  const joysticks = [];
  for (const s of [1, -1]) {
    const j = new THREE.Group();
    j.position.set(s * 0.085, 0.031, 0.012);
    remote.add(j);
    const base = add(j, new THREE.CylinderGeometry(0.03, 0.03, 0.008, 24), M.black, null);
    base.position.y = 0.004;
    const stick = new THREE.Group();
    j.add(stick);
    rod(stick, [0, 0, 0], [0, 0.05, 0], 0.0065, M.steel);
    const knob = add(stick, new THREE.SphereGeometry(0.016, 16, 12), M.black, null);
    knob.position.y = 0.055;
    const cap = add(stick, new THREE.CylinderGeometry(0.008, 0.008, 0.006, 14), M.orange, null);
    cap.position.y = 0.071;
    joysticks.push(stick);
  }
  const ring = add(remote, new THREE.CylinderGeometry(0.03, 0.03, 0.004, 24), M.yellow, null);
  ring.position.set(0, 0.031, 0.05);
  const stop = add(
    remote,
    new THREE.CylinderGeometry(0.019, 0.022, 0.02, 20),
    M.red,
    EDGE.orange,
    40,
  );
  stop.position.set(0, 0.042, 0.05);
  for (const s of [1, -1]) {
    const b = add(remote, new THREE.CylinderGeometry(0.011, 0.011, 0.008, 14), M.orange, null);
    b.position.set(s * 0.03, 0.033, 0.008);
  }
  const screen = add(remote, new THREE.BoxGeometry(0.08, 0.004, 0.038), M.black, EDGE.dark);
  screen.position.set(0, 0.031, -0.045);
  const screenLine = add(remote, new THREE.BoxGeometry(0.05, 0.002, 0.004), M.orange, null);
  screenLine.position.set(0, 0.034, -0.045);

  remote.userData.joysticks = joysticks;
  remote.userData.antenna = new THREE.Vector3(0, 0.08, -0.1);
  return remote;
}

export function buildTools(THREE, robo) {
  const { add, box, rod, wheelGeo, extrudeXY, M, EDGE } = robo.kit;
  const tools = {};
  // Open shells (hood, guard) must show their inside too.
  const doubleSided = (m) => {
    const c = m.clone();
    c.side = THREE.DoubleSide;
    return c;
  };
  const mount = (group) => {
    // Every attachment has the same black quick-attach plate behind it.
    add(group, box(-0.02, 0.05, 0.16, 0.42, -0.14, 0.14), M.black);
    return group;
  };

  // 1. Barre de coupe: a long toothed cutter bar reaching past both sides.
  {
    const t = mount(new THREE.Group());
    add(t, box(0.03, 0.2, 0.08, 0.3, -0.16, 0.16), M.charcoal);
    add(t, box(0.05, 0.19, 0.3, 0.32, -0.15, 0.15), M.orange, EDGE.orange);
    add(t, box(0.14, 0.3, 0.035, 0.065, -0.88, 0.88), M.steel, EDGE.steel);
    const teeth = new THREE.InstancedMesh(
      (() => {
        const c = new THREE.ConeGeometry(0.022, 0.08, 3);
        c.rotateZ(-Math.PI / 2);
        return c;
      })(),
      M.steel,
      36,
    );
    const d = new THREE.Object3D();
    for (let i = 0; i < 36; i++) {
      d.position.set(0.33, 0.05, -0.86 + (i * 1.72) / 35);
      d.updateMatrix();
      teeth.setMatrixAt(i, d.matrix);
    }
    t.add(teeth);
    for (const z of [-0.9, 0.9]) add(t, box(0.1, 0.36, 0.0, 0.08, z - 0.03, z + 0.03), M.black);
    tools.barre = t;
  }

  // 2. Râteau andaineur: frame on two wheels with rows of spring tines.
  {
    const t = mount(new THREE.Group());
    const y = 0.34;
    rod(t, [0.04, y, -0.62], [0.04, y, 0.62], 0.02, M.steel, EDGE.steel);
    rod(t, [0.5, y, -0.62], [0.5, y, 0.62], 0.02, M.steel, EDGE.steel);
    for (const z of [-0.62, 0, 0.62]) rod(t, [0.04, y, z], [0.5, y, z], 0.018, M.steel, EDGE.steel);
    add(t, box(0.0, 0.12, 0.28, 0.4, -0.1, 0.1), M.orange, EDGE.orange);
    for (let row = 0; row < 3; row++) {
      const x = 0.12 + row * 0.15;
      for (let i = 0; i < 13; i++) {
        const z = -0.57 + (i * 1.14) / 12;
        rod(t, [x, y, z], [x + 0.06, 0.02, z], 0.006, M.steelDark);
      }
    }
    for (const z of [-0.72, 0.72]) {
      rod(t, [0.5, y, z * 0.87], [0.56, 0.1, z], 0.012, M.black);
      const wheel = add(t, wheelGeo(0.095, 0.05, 24), M.black, EDGE.dark);
      wheel.position.set(0.56, 0.095, z);
      wheel.userData.spin = 1;
    }
    tools.rateau = t;
  }

  // 3. Balai frontal: rotating brush under a hood.
  {
    const t = mount(new THREE.Group());
    const hood = new THREE.CylinderGeometry(
      0.25,
      0.25,
      1.12,
      32,
      1,
      true,
      -Math.PI * 0.05,
      Math.PI * 1.1,
    );
    hood.rotateX(Math.PI / 2);
    const h = add(t, hood, doubleSided(M.charcoal), EDGE.dark, 35);
    h.position.set(0.3, 0.23, 0);
    const brush = new THREE.Group();
    brush.position.set(0.3, 0.2, 0);
    t.add(brush);
    const bristleMat = new THREE.MeshToonMaterial({
      color: new THREE.Color("#4E9A2E"),
      gradientMap: M.charcoal.gradientMap,
    });
    const bristleDark = new THREE.MeshToonMaterial({
      color: new THREE.Color("#2F6A1A"),
      gradientMap: M.charcoal.gradientMap,
    });
    add(brush, wheelGeo(0.2, 1.04, 32), bristleMat, null);
    for (let i = 0; i < 12; i++) {
      const disc = add(brush, wheelGeo(0.203, 0.018, 32), bristleDark, null);
      disc.position.z = -0.48 + (i * 0.96) / 11;
    }
    for (let i = 0; i < 8; i++) {
      // Lengthwise strips so the rotation reads.
      const a = (i / 8) * Math.PI * 2;
      const strip = add(brush, box(-0.012, 0.012, -0.012, 0.012, -0.52, 0.52), bristleDark, null);
      strip.position.set(Math.cos(a) * 0.195, Math.sin(a) * 0.195, 0);
    }
    for (const z of [-0.57, 0.57])
      add(
        t,
        extrudeXY(
          [
            [0.05, 0.02],
            [0.55, 0.02],
            [0.55, 0.3],
            [0.3, 0.48],
            [0.05, 0.42],
          ],
          0.02,
          z,
        ),
        M.black,
      );
    const motor = add(t, wheelGeo(0.05, 0.08, 18), M.steelDark, EDGE.steel);
    motor.position.set(0.3, 0.2, 0.62);
    t.userData.spinner = brush;
    tools.balai = t;
  }

  // 4. Godet: open bucket with a steel cutting edge.
  {
    const t = mount(new THREE.Group());
    const profile = [
      [0.02, 0.48],
      [0.08, 0.48],
      [0.08, 0.13],
      [0.14, 0.07],
      [0.58, 0.035],
      [0.6, 0.0],
      [0.12, 0.0],
      [0.02, 0.08],
    ];
    add(t, extrudeXY(profile, 1.0), M.charcoal);
    for (const z of [-0.5, 0.5])
      add(
        t,
        extrudeXY(
          [
            [0.02, 0.0],
            [0.6, 0.0],
            [0.6, 0.04],
            [0.08, 0.48],
            [0.02, 0.48],
          ],
          0.02,
          z,
        ),
        M.black,
      );
    add(t, box(0.56, 0.64, 0.0, 0.025, -0.5, 0.5), M.steel, EDGE.steel);
    add(t, box(0.02, 0.1, 0.44, 0.5, -0.5, 0.5), M.orange, EDGE.orange);
    tools.godet = t;
  }

  // 5. Rogneuse de souches: toothed cutting wheel on a forward arm, half guard.
  {
    const t = mount(new THREE.Group());
    add(t, box(0.0, 0.4, 0.27, 0.37, -0.07, 0.07), M.charcoal);
    const wheel = new THREE.Group();
    wheel.position.set(0.44, 0.24, 0);
    t.add(wheel);
    add(wheel, wheelGeo(0.2, 0.035, 36), M.steelDark, EDGE.steel);
    add(wheel, wheelGeo(0.05, 0.08, 20), M.steel, EDGE.steel);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const tooth = add(
        wheel,
        box(-0.025, 0.025, -0.015, 0.015, -0.03, 0.03),
        M.orange,
        EDGE.orange,
      );
      tooth.position.set(Math.cos(a) * 0.205, Math.sin(a) * 0.205, 0);
      tooth.rotation.z = a;
    }
    const guard = new THREE.CylinderGeometry(
      0.25,
      0.25,
      0.1,
      32,
      1,
      true,
      Math.PI * 0.5,
      Math.PI * 0.9,
    );
    guard.rotateX(Math.PI / 2);
    const gm = add(t, guard, doubleSided(M.orange), EDGE.orange, 35);
    gm.position.set(0.44, 0.24, 0);
    t.userData.spinner = wheel;
    tools.rogneuse = t;
  }

  // 6. Fraise à neige: housing open to the front, twin augers and a chute.
  {
    const t = mount(new THREE.Group());
    const c = [
      [0.04, 0.0],
      [0.46, 0.0],
      [0.46, 0.04],
      [0.1, 0.04],
      [0.1, 0.42],
      [0.4, 0.42],
      [0.4, 0.46],
      [0.04, 0.46],
    ];
    add(t, extrudeXY(c, 1.0), M.charcoal);
    for (const z of [-0.5, 0.5])
      add(
        t,
        extrudeXY(
          [
            [0.04, 0.0],
            [0.46, 0.0],
            [0.46, 0.2],
            [0.4, 0.46],
            [0.04, 0.46],
          ],
          0.02,
          z,
        ),
        M.black,
      );
    const auger = new THREE.Group();
    auger.position.set(0.27, 0.22, 0);
    t.add(auger);
    add(auger, wheelGeo(0.025, 0.96, 16), M.steel, null);
    for (const s of [1, -1]) {
      const helix = new THREE.TubeGeometry(new robo.Helix(0.15, 0.46, 2.5), 160, 0.018, 8);
      helix.rotateX(Math.PI / 2);
      const m = add(auger, helix, M.orange, null);
      m.scale.z = s;
    }
    const chute = new THREE.CatmullRomCurve3(
      [
        [0.2, 0.44, 0.12],
        [0.2, 0.7, 0.12],
        [0.26, 0.84, 0.2],
        [0.36, 0.86, 0.32],
      ].map((p) => new THREE.Vector3(...p)),
    );
    add(t, new THREE.TubeGeometry(chute, 40, 0.06, 16), M.orange, null);
    t.userData.spinner = auger;
    tools.fraise = t;
  }

  return tools;
}
