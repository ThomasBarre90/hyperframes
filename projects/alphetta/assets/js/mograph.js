// 3D motion-design pieces that explain the machine: arcs, arrows, dimension lines, text in
// the scene, pulse rings, radio waves and a scan sweep. Every piece exposes `set(...)` so a
// scene poses it from its own timeline (pure function of time, no internal clock).

export const ORANGE = "#ED7E0C";
export const WHITE = "#FFFFFF";

export function makeMograph(THREE) {
  const basic = (color, opts = {}) =>
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      ...opts,
    });

  // Make sure the display face is ready before drawing text into a canvas.
  const ensureFont = async () => {
    await Promise.all([
      document.fonts.load('800 100px "Montserrat"'),
      document.fonts.load('600 100px "Montserrat"'),
    ]);
  };

  // Text drawn into a canvas on a plane. `height` is the cap height in metres.
  const textPlane = (text, opts = {}) => {
    const {
      height = 0.2,
      color = WHITE,
      weight = 800,
      family = "Montserrat",
      spacing = 0,
      bg = null,
      pad = 0.35,
    } = opts;
    const px = 160;
    const c = document.createElement("canvas");
    const g = c.getContext("2d");
    const font = `${weight} ${px}px "${family}", sans-serif`;
    g.font = font;
    g.letterSpacing = `${spacing}px`;
    const textW = g.measureText(text).width;
    c.width = Math.ceil(textW + px * pad * 2);
    c.height = Math.ceil(px * 1.5);
    g.font = font;
    g.letterSpacing = `${spacing}px`;
    if (bg) {
      g.fillStyle = bg;
      const r = c.height * 0.22;
      g.beginPath();
      g.roundRect(0, 0, c.width, c.height, r);
      g.fill();
    }
    g.fillStyle = color;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, c.width / 2, c.height * 0.53);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const h = (height * c.height) / (px * 0.72);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry((h * c.width) / c.height, h),
      basic("#ffffff", { map: tex }),
    );
    mesh.renderOrder = 10;
    mesh.userData.setOpacity = (o) => (mesh.material.opacity = o);
    return mesh;
  };

  // Straight bar between two points with square section; grows from `a` with progress.
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  unitBox.translate(0.5, 0, 0);
  const X = new THREE.Vector3(1, 0, 0);
  const bar = (a, b, thickness = 0.012, color = ORANGE) => {
    const mesh = new THREE.Mesh(unitBox, basic(color));
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    mesh.position.copy(va);
    mesh.quaternion.setFromUnitVectors(X, dir.normalize());
    mesh.scale.set(0.0001, thickness, thickness);
    mesh.renderOrder = 5;
    mesh.userData.set = (progress, opacity = 1) => {
      mesh.scale.x = Math.max(0.0001, len * progress);
      mesh.visible = progress > 0.001 && opacity > 0.001;
      mesh.material.opacity = opacity;
    };
    mesh.userData.length = len;
    return mesh;
  };

  // Cone head pointing along +Y in its own frame.
  const cone = (radius = 0.035, length = 0.08, color = ORANGE) => {
    const g = new THREE.ConeGeometry(radius, length, 20);
    g.translate(0, -length / 2, 0);
    const m = new THREE.Mesh(g, basic(color));
    m.renderOrder = 6;
    return m;
  };

  // Arrow from `a` to `b`: the shaft grows, the head rides the tip.
  const arrow = (a, b, opts = {}) => {
    const { thickness = 0.02, head = 0.05, color = ORANGE } = opts;
    const group = new THREE.Group();
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va).normalize();
    const shaftEnd = vb.clone().addScaledVector(dir, -head * 1.6);
    const shaft = bar(a, shaftEnd.toArray(), thickness, color);
    const tip = cone(head * 0.75, head * 1.8, color);
    tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    group.add(shaft, tip);
    group.userData.set = (progress, opacity = 1) => {
      shaft.userData.set(progress, opacity);
      tip.position.lerpVectors(va, vb, progress);
      tip.visible = progress > 0.05 && opacity > 0.001;
      tip.material.opacity = opacity;
    };
    return group;
  };

  // Flat arc band in the XY plane of its group (orient the group to place it).
  const arcBand = (radius = 0.5, width = 0.03, color = ORANGE) => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), basic(color));
    mesh.renderOrder = 5;
    let last = "";
    mesh.userData.set = (start, length, opacity = 1) => {
      const key = `${start.toFixed(4)}:${length.toFixed(4)}`;
      if (key !== last) {
        mesh.geometry.dispose();
        mesh.geometry = new THREE.RingGeometry(
          radius - width / 2,
          radius + width / 2,
          Math.max(2, Math.ceil(64 * (Math.abs(length) / (Math.PI * 2)))),
          1,
          start,
          Math.max(0.0001, length),
        );
        last = key;
      }
      mesh.visible = length > 0.002 && opacity > 0.001;
      mesh.material.opacity = opacity;
    };
    return mesh;
  };

  // Filled pie sector (for an angle): same plane convention as arcBand.
  const sector = (radius = 0.5, color = ORANGE, opacity = 0.18) => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), basic(color, { opacity }));
    mesh.renderOrder = 4;
    let last = -1;
    mesh.userData.set = (length, o = opacity) => {
      if (Math.abs(length - last) > 1e-4) {
        mesh.geometry.dispose();
        mesh.geometry = new THREE.CircleGeometry(radius, 48, 0, Math.max(0.0001, length));
        last = length;
      }
      mesh.visible = length > 0.002 && o > 0.001;
      mesh.material.opacity = o;
    };
    return mesh;
  };

  // Curved arrow around the group's Z axis: band plus a head at the end of the sweep.
  const curvedArrow = (radius = 0.3, sweep = Math.PI * 1.4, opts = {}) => {
    const { width = 0.025, color = ORANGE, start = 0 } = opts;
    const group = new THREE.Group();
    const band = arcBand(radius, width, color);
    const head = cone(width * 1.6, width * 3.4, color);
    group.add(band, head);
    group.userData.set = (progress, opacity = 1, offset = 0) => {
      const len = sweep * progress;
      band.userData.set(start + offset, len, opacity);
      const a = start + offset + len;
      head.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
      head.rotation.set(0, 0, a); // cone +Y becomes the tangent direction
      head.visible = progress > 0.08 && opacity > 0.001;
      head.material.opacity = opacity;
    };
    return group;
  };

  // CAD-style dimension: two extension lines, a main line drawn from the middle outwards,
  // end ticks, and the value as text lying in the same plane.
  const dimension = (a, b, offset, text, opts = {}) => {
    const { color = WHITE, textHeight = 0.09, textUp = [0, 1, 0], textGap = 0.09 } = opts;
    const group = new THREE.Group();
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const off = new THREE.Vector3(...offset);
    const pa = va.clone().add(off);
    const pb = vb.clone().add(off);
    const mid = pa.clone().add(pb).multiplyScalar(0.5);
    const extA = bar(
      va.toArray(),
      pa.clone().addScaledVector(off.clone().normalize(), 0.04).toArray(),
      0.006,
      color,
    );
    const extB = bar(
      vb.toArray(),
      pb.clone().addScaledVector(off.clone().normalize(), 0.04).toArray(),
      0.006,
      color,
    );
    const halfA = bar(mid.toArray(), pa.toArray(), 0.011, color);
    const halfB = bar(mid.toArray(), pb.toArray(), 0.011, color);
    const dir = pb.clone().sub(pa).normalize();
    const tickA = cone(0.022, 0.06, color);
    tickA.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().negate());
    tickA.position.copy(pa);
    const tickB = cone(0.022, 0.06, color);
    tickB.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    tickB.position.copy(pb);
    group.add(extA, extB, halfA, halfB, tickA, tickB);
    // The label sits beside the line, lying in the plane of the line and `textUp`.
    const label = textPlane(text, { height: textHeight, color, weight: 700 });
    const up = new THREE.Vector3(...textUp).normalize();
    const normal = new THREE.Vector3().crossVectors(dir, up).normalize();
    const basis = new THREE.Matrix4().makeBasis(dir, up, normal);
    label.quaternion.setFromRotationMatrix(basis);
    label.position.copy(mid).addScaledVector(up, textGap);
    group.add(label);
    group.userData.mid = mid;
    group.userData.label = label;
    group.userData.set = (progress, opacity = 1) => {
      const ext = Math.min(1, progress * 3);
      const main = Math.min(1, Math.max(0, (progress - 0.2) / 0.6));
      extA.userData.set(ext, opacity);
      extB.userData.set(ext, opacity);
      halfA.userData.set(main, opacity);
      halfB.userData.set(main, opacity);
      tickA.visible = tickB.visible = main > 0.98 && opacity > 0.001;
      tickA.material.opacity = tickB.material.opacity = opacity;
      const lo = Math.min(1, Math.max(0, (progress - 0.75) / 0.25)) * opacity;
      label.material.opacity = lo;
      label.visible = lo > 0.001;
    };
    return group;
  };

  // Expanding ring lying on the ground (XZ plane).
  const pulseRing = (r0 = 0.4, r1 = 1.6, width = 0.025, color = ORANGE) => {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(1 - width, 1, 96), basic(color));
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 3;
    mesh.userData.set = (phase, opacity = 1) => {
      const p = Math.min(1, Math.max(0, phase));
      const r = r0 + (r1 - r0) * p;
      mesh.scale.set(r, r, 1);
      mesh.material.opacity = opacity * (1 - p) * Math.min(1, p * 8);
      mesh.visible = p > 0 && p < 1 && opacity > 0.001;
    };
    return mesh;
  };

  // Soft vertical light sheet used to scan the machine into existence.
  const scanSheet = (w = 1.5, h = 1.2, color = ORANGE) => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 256;
    const g = c.getContext("2d");
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.5, "rgba(255,255,255,1)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 256);
    const mat = basic(color, {
      map: new THREE.CanvasTexture(c),
      blending: THREE.AdditiveBlending,
      opacity: 0.55,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.rotation.y = Math.PI / 2; // plane faces +X: a sheet across the machine
    mesh.renderOrder = 8;
    return mesh;
  };

  // Small glowing dot (a callout anchor).
  const dot = (radius = 0.03, color = ORANGE) => {
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 20, 14),
      basic(color, { depthTest: false }),
    );
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(radius * 1.6, radius * 2.1, 40),
      basic(color, { depthTest: false }),
    );
    core.renderOrder = halo.renderOrder = 12;
    g.add(core, halo);
    g.userData.halo = halo;
    g.userData.set = (scale, opacity = 1, pulse = 0) => {
      g.scale.setScalar(Math.max(0.0001, scale));
      core.material.opacity = opacity;
      halo.scale.setScalar(1 + pulse * 1.5);
      halo.material.opacity = opacity * (1 - pulse);
      g.visible = scale > 0.001 && opacity > 0.001;
    };
    return g;
  };

  return {
    basic,
    ensureFont,
    textPlane,
    bar,
    cone,
    arrow,
    arcBand,
    sector,
    curvedArrow,
    dimension,
    pulseRing,
    scanSheet,
    dot,
  };
}

// Turn a part's outlines bright (or back) to point at it.
export function highlightOutlines(THREE, object, color, opacity = 1) {
  const mat = new THREE.LineBasicMaterial({
    color: new THREE.Color(color),
    transparent: true,
    opacity,
  });
  const originals = [];
  object.traverse((o) => {
    if (o.isLineSegments) {
      originals.push([o, o.material]);
      o.material = mat;
    }
  });
  return {
    material: mat,
    restore: () => originals.forEach(([o, m]) => (o.material = m)),
  };
}

// Give an object its own copies of its materials so a scene can fade or tint it alone.
export function ownMaterials(object) {
  const map = new Map();
  object.traverse((o) => {
    if (!o.material || Array.isArray(o.material)) return;
    if (!map.has(o.material)) map.set(o.material, o.material.clone());
    o.material = map.get(o.material);
  });
  return [...map.values()];
}
