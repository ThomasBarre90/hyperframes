// Shared 3D toolkit for the Energreen machine films: toon materials with outlines, geometry
// helpers, studio lights, a fading grid floor and one stage per scene. Every pose is a pure
// function of time: nothing here reads a clock.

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
  glass: "#2B4150",
  engine: "#3A3E45",
};

// Outline colours: light lines on dark parts so they read on black, deep brown on orange.
export const EDGE = {
  orange: "#5A2A00",
  dark: "#8B939C",
  steel: "#5A6168",
  glass: "#9FC3D6",
};

export function makeKit(THREE) {
  const gradientData = new Uint8Array([70, 120, 170, 215, 255]);
  const gradientMap = new THREE.DataTexture(gradientData, gradientData.length, 1, THREE.RedFormat);
  gradientMap.minFilter = THREE.NearestFilter;
  gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.generateMipmaps = false;
  gradientMap.needsUpdate = true;

  const toon = (color, extra = {}) =>
    new THREE.MeshToonMaterial({ color: new THREE.Color(color), gradientMap, ...extra });
  const M = {};
  for (const [name, color] of Object.entries(COLORS)) M[name] = toon(color);
  M.glass = toon(COLORS.glass, {
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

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

  // A mesh plus its outline; `edge` null means no outline (tubes, decals).
  const add = (parent, geometry, material, edge = EDGE.dark, angle = 28) => {
    const mesh = new THREE.Mesh(geometry, material);
    parent.add(mesh);
    if (edge) {
      const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, angle), lineMat(edge));
      mesh.add(lines);
    }
    return mesh;
  };
  const shapeFrom = (pts) => {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
    s.closePath();
    return s;
  };
  // Profile drawn in (x, y), extruded across Z and centred on `zc`.
  const extrudeXY = (pts, depth, zc = 0) => {
    const g = new THREE.ExtrudeGeometry(shapeFrom(pts), { depth, bevelEnabled: false });
    g.translate(0, 0, zc - depth / 2);
    return g;
  };
  // Cross-section drawn in (z, y), extruded along X from x0 to x1.
  const extrudeZY = (pts, x0, x1) => {
    const g = new THREE.ExtrudeGeometry(shapeFrom(pts.map(([z, y]) => [-z, y])), {
      depth: x1 - x0,
      bevelEnabled: false,
    });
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
  const Y = new THREE.Vector3(0, 1, 0);
  const rod = (parent, a, b, r, material, edge = null, seg = 14) => {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const mesh = add(
      parent,
      new THREE.CylinderGeometry(r, r, va.distanceTo(vb), seg),
      material,
      edge,
      40,
    );
    mesh.position.copy(va).add(vb).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(Y, vb.clone().sub(va).normalize());
    return mesh;
  };
  // Box beam between two points with a w x h section (h along the plane's up).
  const X = new THREE.Vector3(1, 0, 0);
  const beam = (parent, a, b, w, h, material, edge = EDGE.dark) => {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const g = new THREE.BoxGeometry(va.distanceTo(vb), h, w);
    const mesh = add(parent, g, material, edge);
    mesh.position.copy(va).add(vb).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(X, vb.clone().sub(va).normalize());
    return mesh;
  };
  const tube = (parent, pts, r, material) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    return add(parent, new THREE.TubeGeometry(curve, 64, r, 10), material, null);
  };
  const decal = (canvas, w, h) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
    );
  };
  return {
    M,
    EDGE,
    lineMat,
    lineMaterials,
    add,
    shapeFrom,
    extrudeXY,
    extrudeZY,
    box,
    wheelGeo,
    rod,
    beam,
    tube,
    decal,
    gradientMap,
  };
}

// Key from the front left, cool rim from behind so dark parts separate from the black.
export function addLights(THREE, scene) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x303236, 1.1);
  const key = new THREE.DirectionalLight(0xfff3e6, 2.6);
  key.position.set(3, 5, 4);
  const rim = new THREE.DirectionalLight(0xcfe2ff, 2.2);
  rim.position.set(-4, 3, -4);
  scene.add(hemi, key, rim);
  return { hemi, key, rim };
}

// A faint grid on the black floor that fades out at the edges, with an orange glow.
export function buildFloor(THREE, size = 24, opts = {}) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext("2d");
  const cells = opts.cells || 48;
  g.strokeStyle = "rgba(255,255,255,0.32)";
  g.lineWidth = 2;
  for (let i = 0; i <= cells; i++) {
    const p = (i / cells) * 1024;
    g.beginPath();
    g.moveTo(p, 0);
    g.lineTo(p, 1024);
    g.moveTo(0, p);
    g.lineTo(1024, p);
    g.stroke();
  }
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
  floor.position.y = 0.002;

  const gc = document.createElement("canvas");
  gc.width = 256;
  gc.height = 256;
  const gg = gc.getContext("2d");
  const glow = gg.createRadialGradient(128, 128, 0, 128, 128, 128);
  glow.addColorStop(0, "rgba(237,126,12,0.35)");
  glow.addColorStop(1, "rgba(237,126,12,0)");
  gg.fillStyle = glow;
  gg.fillRect(0, 0, 256, 256);
  const glowSize = opts.glow || [7, 5];
  const glowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(glowSize[0], glowSize[1]),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(gc),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  glowMesh.rotation.x = -Math.PI / 2;
  glowMesh.position.y = 0.004;
  const group = new THREE.Group();
  group.add(floor, glowMesh);
  return { group, floor, glow: glowMesh };
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`core3d: could not load ${src}`));
    img.src = src;
  });
}

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const span = (t, a, b) => clamp01((t - a) / (b - a));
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

// One stage per scene: renderer, lights, floor, the machine from `build`, a camera and helpers.
export async function createStage(THREE, canvas, build, opts = {}) {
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
  const floor = buildFloor(THREE, opts.floorSize ?? 24, opts.floor ?? {});
  scene.add(floor.group);
  const kit = makeKit(THREE);
  const machine = await build(THREE, kit);
  scene.add(machine.root);
  const camera = new THREE.PerspectiveCamera(opts.fov ?? 30, width / height, 0.1, 200);
  scene.add(camera);
  const target = new THREE.Vector3();
  // Azimuth from +X (the front) towards +Z (the machine's right side).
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
    machine,
    kit,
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

// Place an HTML wrapper at a projected point (animate its child with GSAP).
export function pin(el, p, dx = 0, dy = 0) {
  if (!el) return;
  el.style.transform = `translate(${(p.x + dx).toFixed(1)}px, ${(p.y + dy).toFixed(1)}px)`;
}
