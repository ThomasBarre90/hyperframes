// The two machines of the film, drawn with Three.js on a transparent band that the meadow
// slips between its own layers of grass: the roboCOMPACT with its snow blower on the horizon,
// then the Alphetta, driving along the same horizon while its arm reaches all the way to the
// lens, seen by an ultra-wide camera lying in the grass. Poses are pure functions of time.
//
// Positions are in the meadow's world pixels: x across the frame, y down, ground at GROUND.

import * as THREE from "three";
import { buildRobo, loadImage } from "./robo3d.js";
import { buildTools } from "./extras.js";
import { buildAlphetta, armNameCanvas } from "./alphetta.js";
import { makeKit } from "./core3d.js";

export const BAND = { x: -40, y: 440, w: 1160, h: 960 };
const GROUND = 1306;
const ROBO_PX = 214; // pixels per metre at the robot
const DIST = 13; // camera distance, in metres

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, k) => a + (b - a) * k;

// The toon look belongs to the product films: here the machines stand in natural light.
function natural(root, lineOpacity) {
  const done = new Map();
  root.traverse((o) => {
    if (o.isLineSegments) {
      o.material.opacity = lineOpacity;
      o.visible = lineOpacity > 0;
      return;
    }
    if (!o.isMesh || !o.material?.isMeshToonMaterial) return;
    const m = o.material;
    if (!done.has(m)) {
      const c = m.color.clone();
      const metal = c.r < 0.5 && Math.abs(c.r - c.b) < 0.12 && c.r > 0.12;
      done.set(
        m,
        new THREE.MeshStandardMaterial({
          color: c,
          roughness: metal ? 0.42 : 0.5,
          metalness: metal ? 0.35 : 0.0,
          side: m.side,
          transparent: m.transparent,
          opacity: m.opacity,
          map: m.map ?? null,
        }),
      );
    }
    o.material = done.get(m);
  });
}

// A camera level with the scene whose picture lines up with the meadow's pixels.
function bandCamera(pxPerMetre) {
  const cam = new THREE.PerspectiveCamera(
    (2 * Math.atan(960 / pxPerMetre / DIST) * 180) / Math.PI,
    1080 / 1920,
    1,
    60,
  );
  cam.setViewOffset(1080, 1920, BAND.x, BAND.y, BAND.w, BAND.h);
  cam.position.set(0, (GROUND - 960) / pxPerMetre, DIST);
  cam.updateMatrixWorld();
  return cam;
}

// The Alphetta's camera: ultra-wide, flat on the ground, the end of the flail head almost
// touching the lens. Lens shift keeps the horizon where the meadow has it.
export const WIDE = {
  f: 620, // focal length in pixels: 82 degrees across the frame
  horizon: 1296,
  eye: 0.05, // height above the ground, metres
  head: 1.72, // depth of the head's centre; its near end is 0.77 m closer
  pivot: 6.1, // depth of the arm's pivot, on the machine's centre line
  split: 1.3, // the digits stand at this depth
};
function wideCamera(near, far) {
  const cam = new THREE.PerspectiveCamera(
    (2 * Math.atan(960 / WIDE.f) * 180) / Math.PI,
    1080 / 1920,
    near,
    far,
  );
  cam.setViewOffset(1080, 1920, BAND.x, BAND.y + 960 - WIDE.horizon, BAND.w, BAND.h);
  cam.position.set(0, WIDE.eye, 0);
  cam.updateMatrixWorld();
  return cam;
}

export async function createMachines() {
  const canvas = document.createElement("canvas");
  // What stands behind the digits is copied here before the near part is drawn.
  const farCanvas = document.createElement("canvas");
  farCanvas.width = BAND.w;
  farCanvas.height = BAND.h;
  const far = farCanvas.getContext("2d");
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(BAND.w, BAND.h, false);
  renderer.setClearColor(0x000000, 0);

  const [roboLogo, energreenWhite, alphettaLogo] = await Promise.all([
    loadImage("assets/logos/robocompact.png"),
    loadImage("assets/logos/energreen-blanc.png"),
    loadImage("assets/logos/alphetta-blanc.png"),
    document.fonts.load('italic 800 96px "Montserrat"'),
  ]);

  const makeScene = () => {
    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    const key = new THREE.DirectionalLight(0xffffff, 1);
    key.position.set(-3, 5, 6);
    const back = new THREE.DirectionalLight(0xffffff, 1);
    back.position.set(1, 3, -6);
    scene.add(hemi, key, back);
    return { scene, hemi, key, back };
  };

  // ---- roboCOMPACT with the snow blower in place of the mower head
  const winter = makeScene();
  const robo = buildRobo(THREE, { images: { roboLogo, energreenWhite } });
  const tools = buildTools(THREE, robo);
  const blower = tools.fraise;
  blower.position.set(0.5, 0, 0);
  robo.root.add(blower);
  robo.parts.head.visible = false;
  robo.parts.hose.visible = false;
  // The chute throws back over the machine and away from us.
  const chute = blower.children[blower.children.length - 1];
  chute.position.set(0.4, 0, 0.24);
  chute.rotation.y = Math.PI;
  natural(robo.root, 0.16);
  winter.scene.add(robo.root);
  // Two work lights: the machine is on the job before the day comes.
  const lampCanvas = document.createElement("canvas");
  lampCanvas.width = lampCanvas.height = 128;
  {
    const g = lampCanvas.getContext("2d");
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,250,232,1)");
    gr.addColorStop(0.16, "rgba(255,236,190,0.75)");
    gr.addColorStop(1, "rgba(255,214,140,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }
  const lampTex = new THREE.CanvasTexture(lampCanvas);
  const lamps = [-0.26, 0.26].map((z) => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: lampTex, transparent: true, depthWrite: false }),
    );
    s.position.set(0.36, 0.7, z);
    s.scale.setScalar(0.34);
    robo.root.add(s);
    return s;
  });
  const roboCam = bandCamera(ROBO_PX);

  // ---- Alphetta: the whole machine, working with its arm on the right, towards us
  const spring = makeScene();
  const alphetta = await buildAlphetta(THREE, makeKit(THREE), {
    alphettaLogo,
    armName: armNameCanvas(),
  });
  natural(alphetta.root, 0.12);
  spring.scene.add(alphetta.root);
  // The head is turned so that its motor and hose are on the machine's side, away from the lens.
  alphetta.parts.arm.hoseInside = true;
  alphetta.parts.arm.tools.flail.userData.hose[0] = [0.75, 0.12, 0.24];
  const farCam = wideCamera(WIDE.split, 60);
  const nearCam = wideCamera(0.12, WIDE.split);
  const PIVOT = 0.98 + 1.2; // height of the first joint
  const L1 = 3.0;
  const L2 = 2.1;
  const HANG = 1.02; // from the end of the telescope down to the ground under the head

  const light = (set, dawn, sun, glare = 4.2) => {
    set.hemi.color.setRGB(lerp(0.42, 1.0, dawn), lerp(0.58, 0.8, dawn), lerp(0.78, 0.78, dawn));
    set.hemi.groundColor.setRGB(lerp(0.3, 0.3, dawn), lerp(0.4, 0.34, dawn), lerp(0.5, 0.16, dawn));
    set.hemi.intensity = lerp(1.5, 1.7, dawn);
    set.key.color.setRGB(lerp(0.62, 1, dawn), lerp(0.78, 0.86, dawn), lerp(1, 0.74, dawn));
    set.key.intensity = lerp(2.1, 1.55, dawn);
    set.back.color.setRGB(1, lerp(0.8, 0.72, sun), lerp(0.95, 0.4, sun));
    set.back.intensity = lerp(0.8, glare, sun);
  };

  // x: centre of the robot in world pixels (it drives to the right).
  const drawRobo = (x, t, state) => {
    const m = (x - 540) / ROBO_PX;
    robo.root.position.x = m - 0.19;
    // The tracks ride a little rough on the snow.
    robo.root.position.y = 0.006 * Math.sin(m * 9) + 0.004 * Math.sin(m * 23 + 1);
    robo.root.rotation.z = 0.007 * Math.sin(m * 7 + 0.6);
    robo.root.rotation.y = -0.24; // a little towards us, to show the auger
    robo.parts.setTravel(m);
    blower.userData.spinner.rotation.z = -t * 15;
    for (const l of lamps) l.material.opacity = 0.95 * (1 - state.dawn * 0.6);
    light(winter, state.dawn, state.sunPow);
    renderer.render(winter.scene, roboCam);
  };

  // mx: the machine, hx: the flail head, in metres across the frame (0 is its centre); lift:
  // metres above the ground. The arm swings to join the two, the telescope keeps the same bend
  // at the elbow and the rotator keeps the head square to the direction of travel.
  const BEND = 0.4;
  const drawPass = (mx, hx, lift, t, state) => {
    const dx = hx - (mx - 0.36);
    const dz = WIDE.pivot - WIDE.head;
    const reach = Math.hypot(dx, dz);
    const slew = -Math.atan2(dz, dx);
    const dy = HANG + lift - PIVOT;
    const wanted = Math.hypot(reach, dy);
    const tele = clamp01(
      (Math.sqrt(L1 * L1 + wanted * wanted - 2 * L1 * wanted * Math.cos(BEND)) - L2) / 1.3,
    );
    const b = L2 + 1.3 * tele;
    const d = Math.min(wanted, L1 + b - 0.002);
    const toHead = Math.atan2(dy, reach);
    const up = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - b * b) / (2 * L1 * d))));
    const knee = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + b * b - d * d) / (2 * L1 * b))));
    const boom1 = toHead + up;
    const boom2 = knee - Math.PI;
    alphetta.root.position.set(mx, 0.008 * Math.sin(mx * 5), -WIDE.pivot);
    alphetta.root.rotation.x = 0.004 * Math.sin(mx * 3.1);
    alphetta.parts.setTravel(mx);
    alphetta.parts.setArm({
      slew,
      boom1,
      boom2,
      tele,
      head: -(boom1 + boom2) + 0.008 * Math.sin(t * 31),
      rotator: Math.PI / 2 - slew,
    });
    light(spring, state.dawn, state.sunPow, 1.5);
    renderer.render(spring.scene, farCam);
    far.clearRect(0, 0, BAND.w, BAND.h);
    far.drawImage(canvas, 0, 0);
    renderer.render(spring.scene, nearCam);
  };
  return { canvas, farCanvas, drawRobo, drawPass };
}
