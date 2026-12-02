// roboCOMPACT, stylised: built to be recognised and understood at a glance, not to be exact.
// Units are metres. +X points forward (towards the mower head), +Y up, Z across the machine.
// Overall size follows the brochure: about 1.60 m long, 1.01 m wide, 0.77 m high.
//
// buildRobo(THREE, { images }) returns { root, parts, materials }. `parts` holds the named
// groups a scene animates: tracks, bogies, body, cover, engine, radiator, cage, head, rotor,
// lift, hose. Nothing here reads the clock: scenes pose the parts from their own timeline.

export const COLORS = {
  orange: "#ED7E0C",
  orangeDeep: "#C4620A",
  charcoal: "#2E3136",
  black: "#17181B",
  rubber: "#1C1D20",
  steel: "#A3A9B0",
  steelDark: "#6C737B",
  red: "#D8262C",
  yellow: "#F4C430",
  white: "#F4F4F2",
  kubota: "#3F7391",
};

// Edge colours: dark parts get light lines so they read on a black background,
// orange parts get a deep brown line like an illustration.
const EDGE = {
  orange: "#5A2A00",
  dark: "#8B939C",
  steel: "#5A6168",
  engine: "#1E3B4C",
};

export function buildRobo(THREE, opts = {}) {
  const images = opts.images || {};
  const root = new THREE.Group();
  root.name = "roboCOMPACT";
  const parts = {};

  // ---------- materials ----------
  const gradientData = new Uint8Array([70, 140, 205, 255]);
  const gradientMap = new THREE.DataTexture(gradientData, gradientData.length, 1, THREE.RedFormat);
  gradientMap.minFilter = THREE.NearestFilter;
  gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.generateMipmaps = false;
  gradientMap.needsUpdate = true;

  const materials = {};
  const toon = (name, color, extra = {}) => {
    if (!materials[name]) {
      materials[name] = new THREE.MeshToonMaterial({
        color: new THREE.Color(color),
        gradientMap,
        ...extra,
      });
    }
    return materials[name];
  };
  const M = {
    orange: toon("orange", COLORS.orange),
    orangeDeep: toon("orangeDeep", COLORS.orangeDeep),
    charcoal: toon("charcoal", COLORS.charcoal),
    black: toon("black", COLORS.black),
    rubber: toon("rubber", COLORS.rubber),
    steel: toon("steel", COLORS.steel),
    steelDark: toon("steelDark", COLORS.steelDark),
    red: toon("red", COLORS.red),
    yellow: toon("yellow", COLORS.yellow),
    white: toon("white", COLORS.white),
    kubota: toon("kubota", COLORS.kubota),
  };

  const lineMaterials = {};
  const lineMat = (color) => {
    if (!lineMaterials[color]) {
      lineMaterials[color] = new THREE.LineBasicMaterial({
        color: new THREE.Color(color),
        transparent: true,
        opacity: 0.85,
      });
    }
    return lineMaterials[color];
  };
  materials.lines = lineMaterials;

  // A mesh plus its outline. `edge` null means no outline (tubes, decals).
  const add = (parent, geometry, material, edge = EDGE.dark, angle = 28) => {
    const mesh = new THREE.Mesh(geometry, material);
    parent.add(mesh);
    if (edge) {
      const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, angle), lineMat(edge));
      lines.userData.isOutline = true;
      mesh.add(lines);
    }
    return mesh;
  };

  // ---------- geometry helpers ----------
  const shapeFrom = (pts) => {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
    s.closePath();
    return s;
  };
  // Side profile drawn in (x, y), extruded across Z and centred on `zc`.
  const extrudeXY = (pts, depth, zc = 0, bevel = 0) => {
    const g = new THREE.ExtrudeGeometry(shapeFrom(pts), {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
    });
    g.translate(0, 0, zc - depth / 2);
    return g;
  };
  // Cross-section drawn in (z, y), extruded along X from x0 to x1.
  const extrudeZY = (pts, x0, x1) => {
    const g = new THREE.ExtrudeGeometry(shapeFrom(pts), { depth: x1 - x0, bevelEnabled: false });
    // Shape x -> world -z, extrusion z -> world x.
    g.rotateY(Math.PI / 2);
    g.translate(x0, 0, 0);
    return g;
  };
  const box = (x0, x1, y0, y1, z0, z1) => {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return g;
  };
  // Cylinder whose axis runs along Z.
  const wheelGeo = (r, w, seg = 28) => {
    const g = new THREE.CylinderGeometry(r, r, w, seg);
    g.rotateX(Math.PI / 2);
    return g;
  };
  // Cylinder between two points.
  const rod = (parent, a, b, r, material, edge = null, seg = 14) => {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const len = va.distanceTo(vb);
    const g = new THREE.CylinderGeometry(r, r, len, seg);
    const mesh = add(parent, g, material, edge, 40);
    mesh.position.copy(va).add(vb).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    return mesh;
  };
  const stadium = (path, x1, x2, cy, r, reverse = false) => {
    if (!reverse) {
      path.moveTo(x1, cy - r);
      path.lineTo(x2, cy - r);
      path.absarc(x2, cy, r, -Math.PI / 2, Math.PI / 2, false);
      path.lineTo(x1, cy + r);
      path.absarc(x1, cy, r, Math.PI / 2, (3 * Math.PI) / 2, false);
    } else {
      path.moveTo(x1, cy - r);
      path.absarc(x1, cy, r, (3 * Math.PI) / 2, Math.PI / 2, true);
      path.lineTo(x2, cy + r);
      path.absarc(x2, cy, r, Math.PI / 2, -Math.PI / 2, true);
      path.lineTo(x1, cy - r);
    }
    return path;
  };
  const decal = (canvas, w, h) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
    );
    return m;
  };

  // ---------- tracks (two rubber tracks with wheels and the orange guard bar) ----------
  const TRACK = { x1: -0.44, x2: 0.3, cy: 0.14, r: 0.14, band: 0.045, w: 0.19 };
  const trackZ = 0.506 - TRACK.w / 2; // outer face at the brochure's 1012 mm width
  parts.tracks = new THREE.Group();
  parts.bogies = [];
  root.add(parts.tracks);

  const outer = stadium(new THREE.Shape(), TRACK.x1, TRACK.x2, TRACK.cy, TRACK.r);
  outer.holes.push(
    stadium(new THREE.Path(), TRACK.x1, TRACK.x2, TRACK.cy, TRACK.r - TRACK.band, true),
  );
  const bandGeo = new THREE.ExtrudeGeometry(outer, {
    depth: TRACK.w,
    bevelEnabled: false,
    curveSegments: 18,
  });
  bandGeo.translate(0, 0, -TRACK.w / 2);

  // Tread lugs spaced evenly around the band's outer perimeter.
  const straight = TRACK.x2 - TRACK.x1;
  const perimeter = 2 * straight + 2 * Math.PI * TRACK.r;
  const lugCount = 34;
  const lugGeo = new THREE.BoxGeometry(0.03, 0.022, TRACK.w * 0.92);
  const lugPose = (s) => {
    // Bottom run (left to right), front arc, top run (right to left), rear arc.
    const r = TRACK.r + 0.008;
    if (s < straight) return { x: TRACK.x1 + s, y: TRACK.cy - r, a: 0 };
    s -= straight;
    const arc = Math.PI * TRACK.r;
    if (s < arc) {
      const t = -Math.PI / 2 + s / TRACK.r;
      return { x: TRACK.x2 + Math.cos(t) * r, y: TRACK.cy + Math.sin(t) * r, a: t + Math.PI / 2 };
    }
    s -= arc;
    if (s < straight) return { x: TRACK.x2 - s, y: TRACK.cy + r, a: Math.PI };
    s -= straight;
    const t = Math.PI / 2 + s / TRACK.r;
    return { x: TRACK.x1 + Math.cos(t) * r, y: TRACK.cy + Math.sin(t) * r, a: t + Math.PI / 2 };
  };

  const trackCx = (TRACK.x1 + TRACK.x2) / 2;
  for (const side of [1, -1]) {
    // The outer group pivots at the track centre (scenes rock it to show the oscillating
    // tracks); everything is built in the inner group in machine coordinates.
    const pivot = new THREE.Group();
    pivot.name = side > 0 ? "track-left" : "track-right";
    pivot.position.set(trackCx, TRACK.cy, side * trackZ);
    parts.tracks.add(pivot);
    parts.bogies.push(pivot);
    const bogie = new THREE.Group();
    bogie.position.set(-trackCx, -TRACK.cy, 0);
    pivot.add(bogie);
    pivot.userData.inner = bogie;

    add(bogie, bandGeo, M.rubber, EDGE.dark, 35);
    const lugs = new THREE.InstancedMesh(lugGeo, M.rubber, lugCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < lugCount; i++) {
      const p = lugPose(((i + 0.5) / lugCount) * perimeter);
      dummy.position.set(p.x, p.y, 0);
      dummy.rotation.set(0, 0, p.a);
      dummy.updateMatrix();
      lugs.setMatrixAt(i, dummy.matrix);
    }
    bogie.add(lugs);
    pivot.userData.lugs = lugs;

    // Inner frame plate so the track does not look hollow.
    const plate = new THREE.Shape();
    stadium(plate, TRACK.x1 + 0.02, TRACK.x2 - 0.02, TRACK.cy, TRACK.r - TRACK.band - 0.03);
    const plateGeo = new THREE.ExtrudeGeometry(plate, { depth: 0.06, bevelEnabled: false });
    plateGeo.translate(0, 0, -0.03 - side * 0.04);
    add(bogie, plateGeo, M.charcoal, EDGE.dark, 35);

    // Rear drive sprocket and front idler (big), bottom rollers (small).
    const wheels = new THREE.Group();
    bogie.add(wheels);
    pivot.userData.wheels = wheels;
    const gear = new THREE.Shape();
    const teeth = 12;
    for (let i = 0; i <= teeth * 2; i++) {
      const a = (i / (teeth * 2)) * Math.PI * 2;
      const r = i % 2 === 0 ? 0.088 : 0.074;
      if (i === 0) gear.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else gear.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const gearGeo = new THREE.ExtrudeGeometry(gear, { depth: 0.14, bevelEnabled: false });
    gearGeo.translate(0, 0, -0.07);
    const sprocket = add(wheels, gearGeo, M.black, EDGE.dark, 30);
    sprocket.position.set(TRACK.x1, TRACK.cy, 0);
    sprocket.userData.spin = 1;
    const idler = add(wheels, wheelGeo(0.085, 0.14), M.black, EDGE.dark);
    idler.position.set(TRACK.x2, TRACK.cy, 0);
    idler.userData.spin = 1;
    for (const hubX of [TRACK.x1, TRACK.x2]) {
      const hub = add(wheels, wheelGeo(0.035, 0.15), M.steelDark, EDGE.steel);
      hub.position.set(hubX, TRACK.cy, 0);
    }
    const rollerXs = [-0.3, -0.15, 0.0, 0.15];
    for (const rx of rollerXs) {
      const roller = add(wheels, wheelGeo(0.05, 0.15), M.black, EDGE.dark);
      roller.position.set(rx, TRACK.band + 0.05, 0);
      roller.userData.spin = 0.085 / 0.05;
    }

    // Orange guard bar bolted along the outside of the rollers.
    const bar = add(bogie, box(-0.38, 0.22, 0.07, 0.118, -0.008, 0.008), M.orange, EDGE.orange);
    bar.position.z = side * (TRACK.w / 2 + 0.012);
    for (const bx of [-0.34, -0.08, 0.18]) {
      const bolt = add(bogie, wheelGeo(0.011, 0.012, 10), M.steel, null);
      bolt.position.set(bx, 0.094, side * (TRACK.w / 2 + 0.022));
    }
  }

  // ---------- body ----------
  parts.body = new THREE.Group();
  root.add(parts.body);
  const BODY = { x0: -0.5, x1: 0.36 };

  // Lower chassis between the tracks.
  add(parts.body, box(-0.46, 0.36, 0.06, 0.31, -0.3, 0.3), M.charcoal);

  // Main hull: faceted cross-section, the upper sides slope inwards like the real panels.
  const hullSection = [
    [-0.46, 0.3],
    [0.46, 0.3],
    [0.46, 0.56],
    [0.37, 0.7],
    [-0.37, 0.7],
    [-0.46, 0.56],
  ];
  add(parts.body, extrudeZY(hullSection, BODY.x0, BODY.x1), M.charcoal);

  // Orange side panels with the black window and the RoboCOMPACT lettering.
  const sidePanelPts = [
    [0.0, 0.31],
    [0.355, 0.31],
    [0.355, 0.555],
    [0.09, 0.555],
    [0.0, 0.49],
  ];
  const windowPts = [
    [0.14, 0.34],
    [0.33, 0.34],
    [0.33, 0.43],
    [0.19, 0.48],
  ];
  // Rear side grille (engine air).
  const sideGrille = (side) => {
    const g = new THREE.Group();
    add(g, box(-0.47, -0.02, 0.32, 0.53, -0.006, 0.006), M.black);
    for (let i = 0; i < 6; i++) {
      add(g, box(-0.45, -0.04, 0.345 + i * 0.03, 0.355 + i * 0.03, 0.006, 0.01), M.steelDark, null);
    }
    g.position.z = side * 0.468;
    if (side < 0) g.scale.z = -1;
    return g;
  };

  let letteringCanvas = null;
  if (images.roboLogo) {
    // Tint the logo black: on the machine the lettering is black on orange.
    const img = images.roboLogo;
    letteringCanvas = document.createElement("canvas");
    letteringCanvas.width = 1024;
    letteringCanvas.height = Math.round((1024 * img.height) / img.width);
    const c = letteringCanvas.getContext("2d");
    c.drawImage(img, 0, 0, letteringCanvas.width, letteringCanvas.height);
    c.globalCompositeOperation = "source-in";
    c.fillStyle = "#121212";
    c.fillRect(0, 0, letteringCanvas.width, letteringCanvas.height);
  }

  for (const side of [1, -1]) {
    const panel = add(parts.body, extrudeXY(sidePanelPts, 0.01), M.orange, EDGE.orange);
    panel.position.z = side * 0.465;
    const win = add(parts.body, extrudeXY(windowPts, 0.004), M.black, null);
    win.position.z = side * 0.472;
    parts.body.add(sideGrille(side));
    if (letteringCanvas) {
      const lettering = decal(letteringCanvas, 0.21, (0.21 * letteringCanvas.height) / 1024);
      lettering.position.set(0.2, 0.515, side * 0.4725);
      if (side < 0) lettering.rotation.y = Math.PI;
      parts.body.add(lettering);
    }
  }

  // Front face plate with the Energreen nameplate, and the rear radiator face.
  add(parts.body, box(0.33, 0.362, 0.6, 0.66, -0.08, 0.08), M.steel, EDGE.steel);

  // ---------- top cover (opens for the engine scene) ----------
  // Hinged at its rear edge; scenes rotate parts.cover around Z to lift it.
  parts.coverHinge = new THREE.Group();
  parts.coverHinge.position.set(-0.44, 0.7, 0);
  parts.body.add(parts.coverHinge);
  parts.cover = new THREE.Group();
  parts.cover.position.set(0.44, -0.7, 0);
  parts.coverHinge.add(parts.cover);
  const coverSection = [
    [-0.37, 0.7],
    [0.37, 0.7],
    [0.31, 0.775],
    [-0.31, 0.775],
  ];
  add(parts.cover, extrudeZY(coverSection, -0.44, 0.3), M.orange, EDGE.orange);
  // Faceted arrows on the cover, the machine's signature pattern.
  const flatTri = (pts, y) => {
    const s = shapeFrom(pts.map(([x, z]) => [x, -z]));
    const g = new THREE.ShapeGeometry(s);
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    return g;
  };
  for (const side of [1, -1]) {
    add(
      parts.cover,
      flatTri(
        [
          [-0.3, side * 0.27],
          [0.06, side * 0.05],
          [-0.12, side * 0.27],
        ],
        0.7765,
      ),
      M.orangeDeep,
      null,
    );
    add(
      parts.cover,
      flatTri(
        [
          [0.0, side * 0.27],
          [0.27, side * 0.07],
          [0.2, side * 0.27],
        ],
        0.7765,
      ),
      M.orangeDeep,
      null,
    );
  }
  // Black air intake on the rear of the cover.
  add(parts.cover, box(-0.41, -0.13, 0.775, 0.805, -0.18, 0.18), M.black);
  for (let i = 0; i < 5; i++) {
    add(
      parts.cover,
      box(-0.39, -0.15, 0.805, 0.808, -0.15 + i * 0.075, -0.13 + i * 0.075),
      M.steelDark,
      null,
    );
  }
  // Emergency stop: red button on a yellow ring.
  const ring = add(parts.cover, new THREE.CylinderGeometry(0.05, 0.05, 0.006, 28), M.yellow, null);
  ring.position.set(0.17, 0.778, -0.13);
  const stop = add(
    parts.cover,
    new THREE.CylinderGeometry(0.026, 0.03, 0.03, 24),
    M.red,
    EDGE.orange,
    40,
  );
  stop.position.set(0.17, 0.795, -0.13);

  // ---------- engine (hidden under the cover until the engine scene) ----------
  parts.engine = new THREE.Group();
  parts.engine.position.set(-0.12, 0.31, 0);
  parts.body.add(parts.engine);
  const E = parts.engine;
  add(E, box(-0.2, 0.2, 0.0, 0.22, -0.15, 0.15), M.kubota, EDGE.engine); // block
  add(E, box(-0.18, 0.18, 0.22, 0.3, -0.12, 0.12), M.kubota, EDGE.engine); // head
  add(E, box(-0.17, 0.17, 0.3, 0.33, -0.1, 0.1), M.black, EDGE.dark); // valve cover
  for (let i = 0; i < 3; i++) {
    // Three cylinders: three caps on the valve cover.
    const cap = add(E, new THREE.CylinderGeometry(0.022, 0.022, 0.02, 16), M.steel, EDGE.steel, 40);
    cap.position.set(-0.11 + i * 0.11, 0.34, 0);
  }
  const flywheel = add(E, wheelGeo(0.13, 0.05, 32), M.steelDark, EDGE.steel);
  flywheel.rotation.y = Math.PI / 2;
  flywheel.position.set(0.22, 0.13, 0);
  const filter = add(E, wheelGeo(0.05, 0.16, 20), M.black, EDGE.dark);
  filter.position.set(-0.05, 0.27, 0.19);
  rod(E, [-0.18, 0.28, -0.12], [-0.25, 0.36, -0.2], 0.02, M.steelDark);
  E.visible = false;

  // ---------- rear: radiator with its protective cage ----------
  parts.radiator = new THREE.Group();
  root.add(parts.radiator);
  add(parts.radiator, box(-0.56, -0.5, 0.32, 0.67, -0.4, 0.4), M.black);
  for (let i = 0; i < 9; i++) {
    add(
      parts.radiator,
      box(-0.565, -0.56, 0.345 + i * 0.035, 0.356 + i * 0.035, -0.37, 0.37),
      M.steelDark,
      null,
    );
  }
  parts.cage = new THREE.Group();
  parts.radiator.add(parts.cage);
  const cageX = -0.62;
  for (const z of [-0.42, 0.42]) {
    rod(parts.cage, [cageX, 0.3, z], [cageX, 0.83, z], 0.016, M.black, EDGE.dark);
    rod(parts.cage, [cageX, 0.83, z], [-0.5, 0.83, z], 0.016, M.black, EDGE.dark);
  }
  rod(parts.cage, [cageX, 0.83, -0.42], [cageX, 0.83, 0.42], 0.016, M.black, EDGE.dark);
  rod(parts.cage, [cageX, 0.32, -0.42], [cageX, 0.32, 0.42], 0.016, M.black, EDGE.dark);
  for (let i = 1; i < 8; i++) {
    const z = -0.42 + (i * 0.84) / 8;
    rod(parts.cage, [cageX, 0.32, z], [cageX, 0.83, z], 0.008, M.charcoal);
  }
  // Orange shoulder plates on the rear top corners.
  for (const side of [1, -1]) {
    const shoulder = add(
      parts.radiator,
      extrudeXY(
        [
          [-0.6, 0.66],
          [-0.44, 0.66],
          [-0.44, 0.74],
          [-0.54, 0.74],
        ],
        0.1,
        side * 0.36,
      ),
      M.orange,
      EDGE.orange,
    );
    shoulder.userData.side = side;
  }

  // ---------- front lift system ----------
  parts.lift = new THREE.Group();
  root.add(parts.lift);
  const L = parts.lift;
  // Galvanised lift frame and lower arms.
  add(L, box(0.44, 0.49, 0.16, 0.46, -0.2, 0.2), M.steel, EDGE.steel);
  for (const z of [-0.2, 0.2]) {
    add(L, box(0.34, 0.54, 0.13, 0.18, z - 0.02, z + 0.02), M.steelDark, EDGE.steel);
  }
  // Top link (turnbuckle).
  rod(L, [0.36, 0.63, 0], [0.56, 0.42, 0], 0.02, M.steel, EDGE.steel);
  // Lift springs.
  class Helix extends THREE.Curve {
    constructor(radius, height, turns) {
      super();
      this.radius = radius;
      this.height = height;
      this.turns = turns;
    }
    getPoint(t, target = new THREE.Vector3()) {
      const a = t * this.turns * Math.PI * 2;
      return target.set(Math.cos(a) * this.radius, t * this.height, Math.sin(a) * this.radius);
    }
  }
  for (const z of [-0.15, 0.15]) {
    const spring = add(
      L,
      new THREE.TubeGeometry(new Helix(0.034, 0.27, 9), 220, 0.0075, 6),
      M.steel,
      null,
    );
    spring.position.set(0.395, 0.37, z);
  }
  // Hydraulic lift cylinders: black barrel, steel rod.
  for (const z of [-0.29, 0.29]) {
    rod(L, [0.37, 0.67, z], [0.43, 0.43, z], 0.03, M.black, EDGE.dark);
    rod(L, [0.43, 0.43, z], [0.48, 0.25, z], 0.014, M.steel);
  }
  // Head bracket.
  add(L, box(0.49, 0.56, 0.2, 0.4, -0.13, 0.13), M.black);

  // Hydraulic hose bundle looping over the front to the head motor.
  const hosePath = new THREE.CatmullRomCurve3(
    [
      [0.3, 0.7, 0.28],
      [0.34, 0.86, 0.31],
      [0.43, 0.93, 0.36],
      [0.53, 0.84, 0.42],
      [0.58, 0.62, 0.48],
      [0.6, 0.46, 0.56],
    ].map((p) => new THREE.Vector3(...p)),
  );
  parts.hose = add(root, new THREE.TubeGeometry(hosePath, 80, 0.032, 12), M.black, null);

  // ---------- HEAD 100 flail mower ----------
  parts.head = new THREE.Group();
  root.add(parts.head);
  const H = parts.head;
  parts.headShell = new THREE.Group();
  H.add(parts.headShell);
  const headProfile = [
    [0.5, 0.03],
    [0.9, 0.03],
    [0.93, 0.08],
    [0.93, 0.17],
    [0.86, 0.22],
    [0.66, 0.32],
    [0.52, 0.32],
    [0.5, 0.28],
  ];
  add(parts.headShell, extrudeXY(headProfile, 1.0), M.charcoal);
  // End plates (skids).
  const endPlate = [
    [0.47, 0.0],
    [0.95, 0.0],
    [0.97, 0.1],
    [0.9, 0.24],
    [0.67, 0.36],
    [0.51, 0.36],
    [0.47, 0.28],
  ];
  for (const z of [-0.51, 0.51]) {
    add(parts.headShell, extrudeXY(endPlate, 0.025, z), M.black);
  }
  // Belt-drive housing on the right-hand side, with its vent and hydraulic motor.
  const housing = new THREE.Shape();
  housing.moveTo(0.5, 0.04);
  housing.lineTo(0.7, 0.04);
  housing.lineTo(0.7, 0.34);
  housing.absarc(0.6, 0.34, 0.1, 0, Math.PI, false);
  housing.lineTo(0.5, 0.04);
  const housingGeo = new THREE.ExtrudeGeometry(housing, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 16,
  });
  housingGeo.translate(0, 0, 0.53);
  add(parts.headShell, housingGeo, M.black, EDGE.dark, 35);
  for (let i = 0; i < 6; i++) {
    add(
      parts.headShell,
      box(0.55, 0.65, 0.33 + i * 0.016, 0.338 + i * 0.016, 0.609, 0.612),
      M.steelDark,
      null,
    );
  }
  const motor = add(parts.headShell, wheelGeo(0.045, 0.09, 20), M.steelDark, EDGE.steel);
  motor.position.set(0.6, 0.34, 0.65);
  // White and orange stripes on the front face, Energreen mark in the middle.
  for (const side of [1, -1]) {
    const z0 = side > 0 ? 0.08 : -0.44;
    const z1 = side > 0 ? 0.44 : -0.08;
    add(parts.headShell, box(0.928, 0.934, 0.14, 0.152, z0, z1), M.white, null);
    add(parts.headShell, box(0.928, 0.934, 0.128, 0.136, z0, z1), M.orange, null);
  }
  if (images.energreenWhite) {
    const img = images.energreenWhite;
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 256;
    const g = c.getContext("2d");
    // The logo file has wide margins; crop to the mark.
    g.drawImage(
      img,
      0.13 * img.width,
      0.14 * img.height,
      0.74 * img.width,
      0.62 * img.height,
      0,
      0,
      512,
      256,
    );
    const mark = decal(c, 0.12, 0.06);
    mark.position.set(0.936, 0.14, 0);
    mark.rotation.y = Math.PI / 2;
    parts.headShell.add(mark);
  }

  // Flail rotor with Y knives (inside the shell; shown in the cutaway).
  parts.rotor = new THREE.Group();
  parts.rotor.position.set(0.72, 0.13, 0);
  H.add(parts.rotor);
  add(parts.rotor, wheelGeo(0.045, 0.96, 24), M.steel, EDGE.steel);
  const knifeGeo = new THREE.BoxGeometry(0.075, 0.014, 0.03);
  knifeGeo.translate(0.075, 0, 0);
  const knivesPerRing = 3;
  const rings = 12;
  const knives = new THREE.InstancedMesh(knifeGeo, M.orange, rings * knivesPerRing * 2);
  const dummy = new THREE.Object3D();
  let k = 0;
  for (let r = 0; r < rings; r++) {
    const z = -0.44 + (r * 0.88) / (rings - 1);
    for (let i = 0; i < knivesPerRing; i++) {
      const a = (i / knivesPerRing) * Math.PI * 2 + r * 0.5;
      // A Y knife is a pair of blades splayed from one hinge.
      for (const splay of [-0.28, 0.28]) {
        dummy.position.set(0, 0, z);
        dummy.rotation.set(0, 0, a + splay);
        dummy.updateMatrix();
        knives.setMatrixAt(k++, dummy.matrix);
      }
    }
  }
  parts.rotor.add(knives);
  parts.rotor.visible = false;

  // The real machine reads longer and lower than the raw blocks: stretch the length a little,
  // then centre the footprint on the origin (x from about -0.68 to 1.07 before the shift).
  root.scale.x = 1.1;
  root.position.x = -0.19;

  // Drive the tracks: `distance` metres travelled forward. Lugs run backwards along the
  // bottom of the band and wheels turn, as a function of distance alone.
  const lugMatrix = new THREE.Object3D();
  parts.setTravel = (distance) => {
    for (const pivot of parts.bogies) {
      const lugs = pivot.userData.lugs;
      for (let i = 0; i < lugCount; i++) {
        let s = ((i + 0.5) / lugCount) * perimeter - distance;
        s = ((s % perimeter) + perimeter) % perimeter;
        const p = lugPose(s);
        lugMatrix.position.set(p.x, p.y, 0);
        lugMatrix.rotation.set(0, 0, p.a);
        lugMatrix.updateMatrix();
        lugs.setMatrixAt(i, lugMatrix.matrix);
      }
      lugs.instanceMatrix.needsUpdate = true;
      for (const wheel of pivot.userData.wheels.children) {
        if (wheel.userData.spin) wheel.rotation.z = (-distance / 0.088) * wheel.userData.spin;
      }
    }
  };

  // Building blocks for props made to match (remote, tools, graphics).
  const kit = { add, box, rod, wheelGeo, extrudeXY, extrudeZY, shapeFrom, decal, lineMat, EDGE, M };

  return { root, parts, materials: M, lineMaterials, colors: COLORS, kit, Helix };
}

// Studio lights tuned for the toon materials: key from the front left, a cool rim from behind
// so dark parts separate from the black background, and a soft fill.
export function addLights(THREE, scene) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x303236, 1.1);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff3e6, 2.6);
  key.position.set(3, 5, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xcfe2ff, 2.2);
  rim.position.set(-4, 3, -4);
  scene.add(rim);
  return { hemi, key, rim };
}

// A faint grid on a black floor that fades out at the edges.
export function buildFloor(THREE, size = 8, opts = {}) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 1024, 1024);
  const cells = opts.cells || 32;
  g.strokeStyle = opts.color || "rgba(255,255,255,0.32)";
  g.lineWidth = 2;
  for (let i = 0; i <= cells; i++) {
    const p = (i / cells) * 1024;
    g.beginPath();
    g.moveTo(p, 0);
    g.lineTo(p, 1024);
    g.stroke();
    g.beginPath();
    g.moveTo(0, p);
    g.lineTo(1024, p);
    g.stroke();
  }
  // Radial fade.
  g.globalCompositeOperation = "destination-in";
  const fade = g.createRadialGradient(512, 512, 0, 512, 512, 512);
  fade.addColorStop(0, "rgba(0,0,0,0.55)");
  fade.addColorStop(0.45, "rgba(0,0,0,0.2)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = fade;
  g.fillRect(0, 0, 1024, 1024);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.001;

  // Soft orange glow under the machine.
  const gc = document.createElement("canvas");
  gc.width = 256;
  gc.height = 256;
  const gg = gc.getContext("2d");
  const glow = gg.createRadialGradient(128, 128, 0, 128, 128, 128);
  glow.addColorStop(0, "rgba(237,126,12,0.35)");
  glow.addColorStop(1, "rgba(237,126,12,0)");
  gg.fillStyle = glow;
  gg.fillRect(0, 0, 256, 256);
  const glowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.0),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(gc),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  glowMesh.rotation.x = -Math.PI / 2;
  glowMesh.position.y = 0.002;
  const group = new THREE.Group();
  group.add(floor, glowMesh);
  return { group, floor, glow: glowMesh };
}

// Load an image from the project for use in a canvas texture.
export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`robo3d: could not load ${src}`));
    img.src = src;
  });
}

// Small easing helpers so every pose is a pure function of time.
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = {
  inOut: (x) => {
    const u = clamp01(x);
    return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  },
  out: (x) => 1 - Math.pow(1 - clamp01(x), 3),
  in: (x) => Math.pow(clamp01(x), 3),
  outBack: (x) => {
    const u = clamp01(x) - 1;
    return 1 + 2.4 * u * u * u + 1.4 * u * u;
  },
};
// Progress of t through [a, b], clamped.
export const span = (t, a, b) => clamp01((t - a) / (b - a));

// One 3D stage per scene: renderer on the scene's canvas, lights, floor, the machine and a
// camera, plus helpers to place the camera and to project 3D points to screen pixels.
export async function createStage(THREE, canvas, opts = {}) {
  const width = opts.width ?? 1080;
  const height = opts.height ?? 1920;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 1);
  renderer.localClippingEnabled = Boolean(opts.clipping);

  const scene = new THREE.Scene();
  const lights = addLights(THREE, scene);
  const floor = buildFloor(THREE, opts.floorSize ?? 8);
  scene.add(floor.group);

  const [roboLogo, energreenWhite] = await Promise.all([
    loadImage("assets/logos/robocompact.png"),
    loadImage("assets/logos/energreen-blanc.png"),
  ]);
  const robo = buildRobo(THREE, { images: { roboLogo, energreenWhite } });
  scene.add(robo.root);

  const camera = new THREE.PerspectiveCamera(opts.fov ?? 30, width / height, 0.05, 80);
  scene.add(camera);
  const target = new THREE.Vector3();

  // Azimuth is measured from +X (the front) towards +Z (the machine's left side).
  const orbit = (tx, ty, tz, azimuth, elevation, distance) => {
    target.set(tx, ty, tz);
    camera.position.set(
      tx + Math.cos(azimuth) * Math.cos(elevation) * distance,
      ty + Math.sin(elevation) * distance,
      tz + Math.sin(azimuth) * Math.cos(elevation) * distance,
    );
    camera.lookAt(target);
    camera.updateMatrixWorld();
  };
  const look = (px, py, pz, tx, ty, tz) => {
    target.set(tx, ty, tz);
    camera.position.set(px, py, pz);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  };
  const v = new THREE.Vector3();
  // World point -> pixel position on the 1080x1920 frame.
  const project = (point) => {
    v.copy(point).project(camera);
    return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height, inFront: v.z < 1 };
  };
  const worldOf = (object, local = [0, 0, 0]) => {
    object.updateWorldMatrix(true, false);
    return object.localToWorld(new THREE.Vector3(...local));
  };
  const draw = () => {
    scene.updateMatrixWorld();
    renderer.render(scene, camera);
  };
  const compile = async () => {
    scene.updateMatrixWorld();
    await renderer.compileAsync(scene, camera);
    renderer.render(scene, camera);
  };
  return {
    THREE,
    renderer,
    scene,
    camera,
    robo,
    floor,
    lights,
    orbit,
    look,
    project,
    worldOf,
    draw,
    compile,
    width,
    height,
  };
}

// Place an HTML element (a wrapper; animate its child with GSAP) at a projected point.
export function pin(el, p, dx = 0, dy = 0) {
  if (!el) return;
  el.style.transform = `translate(${(p.x + dx).toFixed(1)}px, ${(p.y + dy).toFixed(1)}px)`;
}
