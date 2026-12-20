/**
 * 5 Nights at Shornjays — Custom Sculpted 3D PS1 Character Models & Animations
 *
 * Builds six distinct, recognizable low-poly semi-pixelated 3D character models
 * derived directly from the supplied visual references:
 *   1. Rohan  — Messy voluminous curly black hair, expressive heavy-lidded eyes, navy/electric-blue office shirt
 *   2. Shorn  — Night-only Mamu-inspired dual-form entity (Form A: Quadruped Lamb; Form B: Upright Crimson Mamu)
 *   3. Bailey — Average adult build, navy wide-brimmed bucket hat w/ crest, sky-blue button-up shirt, backpack straps, navy shorts, white socks, black shoes
 *   4. Davud  — Slender build, navy bucket hat, dark rectangular glasses, mint & navy raglan polo + SEPARATE ANIMATED 3D GREEN/YELLOW TOOTHY BUDGEE on his shoulder!
 *   5. Arkin  — Broad/stocky build, messy short black hair with side tuft, thin rectangular glasses, pursed smirk, dusty mauve shirt
 *   6. Sanjay — Medium-lean build, thick forward-swept black bangs/fringe, serious half-lidded eyes, maroon shirt with white left sleeve band
 */

import * as THREE from 'three';
import { createPS1Material, makeCanvasTexture } from './graphics.js';
import {
  makeGrittyClothTexture,
  makeGrittySkinTexture,
  makeElongatedHorrorFaceTexture,
  makeBudgeeFaceTexture,
  makeShornUprightFaceTexture,
  makeGrittyWoolTexture,
} from './character_art.js';

/**
 * Generates a custom 128x128 semi-pixelated PS1 facial skin texture mapped onto a
 * sculpted 3D SphereGeometry head (u=0.5 is front face center, u=0/1 is back seam).
 */
function buildFaceTexture(spec) {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    // Base skin tone
    ctx.fillStyle = spec.skin;
    ctx.fillRect(0, 0, w, h);

    // Subtle facial contour shading (cheekbones, temples, under-chin, eye sockets)
    const shade = (x, y, rx, ry, col, alpha) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // Soft side-of-head shadow & cheek warmth
    shade(32, 68, 18, 32, spec.skinDark, 0.30);
    shade(96, 68, 18, 32, spec.skinDark, 0.30);
    shade(64, 102, 24, 14, spec.skinDark, 0.34);
    shade(47, 74, 10, 8, spec.cheekTint || spec.skinLight, 0.24);
    shade(81, 74, 10, 8, spec.cheekTint || spec.skinLight, 0.24);
    // Forehead & nose-bridge highlight
    shade(64, 48, 18, 10, spec.skinLight, 0.22);
    shade(64, 68, 5, 11, spec.skinLight, 0.25);

    // Back hairline & nape hair tint
    ctx.fillStyle = spec.hairColor;
    ctx.fillRect(0, 0, w, 34);
    ctx.fillRect(0, 28, 22, 54);
    ctx.fillRect(106, 28, 22, 54);

    // Hairline forehead edge
    if (spec.foreheadFringe) {
      ctx.fillStyle = spec.hairColor;
      ctx.fillRect(30, 26, 68, 22);
      for (let x = 32; x < 96; x += 4) {
        ctx.fillRect(x, 46, 3, 4 + ((x * 7) % 5));
      }
    }

    // Eyebrows
    ctx.fillStyle = spec.browColor || spec.hairColor;
    const browY = spec.browY ?? 51;
    const browH = spec.browThick ?? 4;
    ctx.fillRect(43, browY, 15, browH);
    ctx.fillRect(70, browY, 15, browH);

    // Eyes (sclera, iris, dark pupil, upper eyelid)
    const eyeY = spec.eyeY ?? 60;
    const eyeH = spec.eyeHeight ?? 7;
    const drawEye = (cx) => {
      // Socket shadow
      shade(cx, eyeY + 1, 9, 6, spec.skinDark, 0.45);
      // Sclera
      ctx.fillStyle = spec.sclera || '#e8e4da';
      ctx.fillRect(cx - 6, eyeY - Math.floor(eyeH / 2), 12, eyeH);
      // Iris & pupil
      ctx.fillStyle = spec.eyeColor || '#261812';
      ctx.fillRect(cx - 3, eyeY - Math.floor(eyeH / 2) + 1, 6, Math.max(4, eyeH - 1));
      ctx.fillStyle = '#090707';
      ctx.fillRect(cx - 1, eyeY - 1, 3, 3);
      // Tiny catchlight
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 2, eyeY - 2, 1, 1);
      // Upper eyelid crease (heavy-lidded for Rohan / Sanjay!)
      ctx.fillStyle = spec.lidColor || '#1e1410';
      const lidH = spec.heavyLids ? 3 : 2;
      ctx.fillRect(cx - 7, eyeY - Math.floor(eyeH / 2) - 1, 14, lidH);
    };
    drawEye(51);
    drawEye(77);

    // Nose shadow & nostrils (supports sculpted 3D nose mesh!)
    ctx.fillStyle = spec.skinDark;
    ctx.fillRect(61, 74, 6, 3);
    ctx.fillStyle = '#2d1c16';
    ctx.fillRect(60, 75, 2, 2);
    ctx.fillRect(66, 75, 2, 2);

    // Distinct mouth expressions matching each reference person!
    const mouthY = spec.mouthY ?? 86;
    if (spec.mouth === 'big_smile') {
      // Bailey's happy open-mouth laugh!
      ctx.fillStyle = '#733534';
      ctx.fillRect(52, mouthY - 1, 24, 10);
      ctx.fillStyle = '#2b1214';
      ctx.fillRect(54, mouthY + 1, 20, 6);
      ctx.fillStyle = '#ece8df';
      ctx.fillRect(55, mouthY + 1, 18, 2);
      ctx.fillStyle = '#b45c58';
      ctx.fillRect(57, mouthY + 5, 14, 2);
    } else if (spec.mouth === 'pursed_smirk') {
      // Arkin's unmistakable expressive pursed lips + smile creases!
      ctx.fillStyle = spec.skinDark;
      ctx.fillRect(48, mouthY - 2, 3, 9);
      ctx.fillRect(77, mouthY - 2, 3, 9);
      ctx.fillStyle = '#a35d67';
      ctx.fillRect(53, mouthY - 1, 22, 8);
      ctx.fillStyle = '#c47b86';
      ctx.fillRect(55, mouthY, 18, 6);
      ctx.fillStyle = '#381d22';
      ctx.fillRect(56, mouthY + 2, 16, 2);
      ctx.fillStyle = '#e5e0d8';
      ctx.fillRect(61, mouthY + 2, 6, 1);
    } else if (spec.mouth === 'slight_smirk') {
      // Davud's slight cool smirk
      ctx.fillStyle = '#9e5c58';
      ctx.fillRect(56, mouthY, 16, 5);
      ctx.fillStyle = '#472222';
      ctx.fillRect(57, mouthY + 2, 14, 1);
    } else if (spec.mouth === 'full_neutral') {
      // Sanjay's calm full lips
      ctx.fillStyle = '#7d4d48';
      ctx.fillRect(55, mouthY - 1, 18, 6);
      ctx.fillStyle = '#9c6660';
      ctx.fillRect(57, mouthY + 2, 14, 3);
      ctx.fillStyle = '#331c1a';
      ctx.fillRect(55, mouthY + 1, 18, 1);
    } else {
      // Rohan's calm slight smile
      ctx.fillStyle = '#825045';
      ctx.fillRect(54, mouthY, 20, 5);
      ctx.fillStyle = '#3b201b';
      ctx.fillRect(55, mouthY + 2, 18, 1);
    }

    // Subtle PS1 pixel grit across skin
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    for (let y = 0; y < h; y += 2) {
      for (let x = (y % 4); x < w; x += 4) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });
}

/**
 * Builds an elongated sculpted low-poly indie-horror human head (Fears to Fathom / PS1-PS2 style
 * matching References 1–3) with recessed orbital sockets, tapered chin, sculpted nose bridge,
 * 3D ears, and cohesive painterly facial artwork.
 */
function buildSculptedHumanHead(spec, charId = null) {
  const headGroup = new THREE.Group();
  const useHorrorArt = charId && ['rohan', 'bailey', 'davud', 'arkin', 'sanjay'].includes(charId);
  const faceTex = useHorrorArt ? makeElongatedHorrorFaceTexture(charId, spec) : buildFaceTexture(spec);
  const faceMat = createPS1Material({ map: faceTex });
  const skinTex = makeGrittySkinTexture(spec.skin, spec.skinDark, (charId ? charId.charCodeAt(0) : 7) * 19);
  const skinMat = createPS1Material({ map: skinTex });

  // phiStart = -PI/2 puts UV u=0.5 dead-center on +Z (front face) and seam cleanly on -Z!
  const geo = new THREE.SphereGeometry(0.162, 16, 12, -Math.PI / 2, Math.PI * 2);
  const pos = geo.attributes.position;
  const jawWidth = spec.jawWidth ?? 0.84;
  const headWidth = spec.headWidth ?? 0.88;
  const headDepth = spec.headDepth ?? 1.02;
  const elongation = useHorrorArt ? 1.32 : 1.18;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Deliberately elongated vertical indie-horror skull proportions (References 1–3!)
    x *= headWidth;
    y *= elongation;
    z *= headDepth;

    // Subtle cheekbone flare + gaunt lower cheek hollow + tapered chin
    if (y < -0.01) {
      const t = Math.min(1, (-y - 0.01) / (0.17 * elongation));
      x *= 1.0 - t * (1.0 - jawWidth);
      if (z > 0) z *= 1.0 - t * 0.11;
    }
    // Slight recessed eye-socket indentation & gentle front facial plane flattening
    if (z > 0.105 && Math.abs(x) < 0.115 && y > -0.12 && y < 0.12) {
      z = 0.105 + (z - 0.105) * 0.72;
      if (y > 0.005 && y < 0.068 && Math.abs(x) > 0.024 && Math.abs(x) < 0.088) {
        z -= 0.010; // Subtle sunken orbital socket catching shadows like References 1 & 3!
      }
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();

  const skull = new THREE.Mesh(geo, faceMat);
  headGroup.add(skull);

  // Subtle sculpted low-poly Nose Bridge integrated smoothly into the painted nose artwork
  const noseW = (spec.noseWidth ?? 0.034) * 0.88;
  const noseGeo = new THREE.ConeGeometry(noseW, 0.072, 5);
  noseGeo.rotateX(Math.PI * 0.30);
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.position.set(0, -0.022, 0.146 * headDepth);
  headGroup.add(nose);

  // Sculpted low-poly Ears tucked cleanly on sides of head
  const earGeo = new THREE.BoxGeometry(0.028, 0.078, 0.040);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(-0.146 * headWidth, -0.01, -0.005);
  const earR = earL.clone();
  earR.position.x = 0.146 * headWidth;
  headGroup.add(earL, earR);

  // Tapered gritty-shaded neck cylinder
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.074, 0.16, 8), skinMat);
  neck.position.set(0, -0.225, -0.008);
  headGroup.add(neck);

  return { headGroup, faceMat, skinMat };
}

/**
 * Helper: Low-poly PS1 Removable Christmas Santa Hat (reusable for cast & office decor!)
 * Never attached to Shorn.
 */
export function buildChristmasHat(scale = 1.0) {
  const g = new THREE.Group();
  const redMat = createPS1Material({ color: 0xc82228 });
  const redShade = createPS1Material({ color: 0xa41b20 });
  const furMat = createPS1Material({ color: 0xf4f4ee });

  // Soft white fur trim ring seated around crown
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.182, 0.196, 0.074, 10), furMat);
  brim.position.y = 0.025;
  g.add(brim);

  // Scalloped low-poly fur puffs along the rim for genuine PS1 holiday charm
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.042, 0), furMat);
    puff.position.set(Math.cos(ang) * 0.175, 0.02, Math.sin(ang) * 0.175);
    g.add(puff);
  }

  // Lower tapered red felt cone angled slightly back/right
  const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.172, 0.18, 9), redMat);
  lower.position.set(0.02, 0.135, -0.02);
  lower.rotation.set(-0.14, 0, -0.18);
  g.add(lower);

  // Upper drooping bent Santa tip
  const tipPivot = new THREE.Group();
  tipPivot.position.set(0.055, 0.215, -0.045);
  tipPivot.rotation.set(-0.22, 0, -0.78);
  const upper = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.23, 8), redShade);
  upper.position.y = 0.11;
  tipPivot.add(upper);

  // White fluffy pom-pom hanging from the drooping tip
  const pom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.054, 0), furMat);
  pom.position.set(0, 0.235, 0);
  tipPivot.add(pom);
  g.add(tipPivot);

  g.scale.setScalar(scale);
  return g;
}

/**
 * Helper: Sculpted 3D Navy Bucket Hat (for Bailey & Davud!)
 */
function buildBucketHat(emblemColor = 0xdce6f5, scale = 1.0) {
  const g = new THREE.Group();
  const hatMat = createPS1Material({ color: 0x1a2844 });
  const rimMat = createPS1Material({ color: 0x152038 });
  const badgeMat = createPS1Material({ color: emblemColor });

  // Crown
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.172, 0.125, 10), hatMat);
  crown.position.y = 0.06;
  // Wide sloping bucket brim
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.255, 0.052, 12), rimMat);
  brim.position.y = -0.015;
  // Small crisp white crest emblem on front of hat!
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.046, 0.018), badgeMat);
  badge.position.set(0, 0.062, 0.155);

  g.add(crown, brim, badge);
  g.scale.setScalar(scale);
  return g;
}

/**
 * Helper: Sculpted 3D Rectangular Glasses (for Davud & Arkin!)
 */
function buildGlasses(frameColor = 0x1b1d22, lensColor = 0x263240, lensOpacity = 0.35, width = 1.0) {
  const g = new THREE.Group();
  const fMat = createPS1Material({ color: frameColor });
  const lMat = createPS1Material({ color: lensColor, transparent: true, opacity: lensOpacity });

  const makeRim = (cx) => {
    const rim = new THREE.Group();
    rim.position.x = cx;
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.011, 0.014), fMat);
    top.position.y = 0.025;
    const bot = top.clone();
    bot.position.y = -0.025;
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.056, 0.014), fMat);
    left.position.x = -0.032;
    const right = left.clone();
    right.position.x = 0.032;
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.058, 0.044), lMat);
    lens.position.z = 0.002;
    rim.add(top, bot, left, right, lens);
    return rim;
  };

  g.add(makeRim(-0.048), makeRim(0.048));
  // Nose bridge & side temple arms
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.010, 0.014), fMat);
  bridge.position.y = 0.016;
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.010, 0.15), fMat);
  armL.position.set(-0.084, 0.02, -0.075);
  const armR = armL.clone();
  armR.position.x = 0.084;
  g.add(bridge, armL, armR);
  g.scale.set(width, 1, 1);
  return g;
}

/**
 * Builds Davud's Iconic Separate 3D Animated Budgee (Reference 8 — yellow/green budgie
 * with elongated painterly horror face artwork, wide glossy eyes, and huge human-teeth grin!)
 */
function buildDavudBudgee() {
  const budgee = new THREE.Group();

  const greenTex = makeGrittyClothTexture('#5d9d38', '#35641e', { seed: 408, darkening: 0.25 });
  const greenMat = createPS1Material({ map: greenTex });
  const tailMat = createPS1Material({ color: 0x2f6848 });
  const clawMat = createPS1Material({ color: 0x8e867c });

  // Scalloped yellow-and-black barred budgie wing feather texture
  const wingTex = makeCanvasTexture(64, 64, (ctx) => {
    ctx.fillStyle = '#569434';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#e0cc50';
    ctx.fillRect(0, 0, 64, 22);
    ctx.fillStyle = '#181a18';
    for (let y = 4; y < 52; y += 8) {
      ctx.fillRect(4, y, 56, 3);
    }
  });
  const wingMat = createPS1Material({ map: wingTex });

  // Original painterly indie-horror Budgee face artwork matching Reference 8!
  const birdFaceTex = makeBudgeeFaceTexture();
  const birdHeadMat = createPS1Material({ map: birdFaceTex });

  // Plump feathered green budgie chest & body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.086, 10, 8), greenMat);
  body.scale.set(0.88, 1.20, 0.96);
  body.position.set(0, 0.095, 0);
  budgee.add(body);

  // Folded barred wings
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.135, 0.105), wingMat);
  wingL.position.set(-0.072, 0.095, -0.015);
  wingL.rotation.z = 0.16;
  const wingR = wingL.clone();
  wingR.position.x = 0.072;
  wingR.rotation.z = -0.16;
  budgee.add(wingL, wingR);

  // Long tapered tail feathers extending back/down
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.17, 5), tailMat);
  tail.rotation.x = -Math.PI * 0.78;
  tail.position.set(0, 0.01, -0.098);
  budgee.add(tail);

  // Gripping budgie feet
  const footL = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.035, 0.048), clawMat);
  footL.position.set(-0.032, 0.012, 0.015);
  const footR = footL.clone();
  footR.position.x = 0.032;
  budgee.add(footL, footR);

  // Elongated Articulated Budgee Head (pivots independently!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.20, 0.02);
  const headGeo = new THREE.SphereGeometry(0.074, 12, 10, -Math.PI / 2, Math.PI * 2);
  const headMesh = new THREE.Mesh(headGeo, birdHeadMat);
  headMesh.scale.set(0.92, 1.18, 0.96);
  headPivot.add(headMesh);

  // Sculpted little fleshy hooked beak centered above the uncanny grin!
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.040, 5), createPS1Material({ color: 0xc2986e }));
  beak.rotation.x = Math.PI * 0.62;
  beak.position.set(0, 0.008, 0.072);
  headPivot.add(beak);

  budgee.add(headPivot);

  return { group: budgee, headPivot, wingL, wingR };
}

/**
 * Builds SHORN — Dual-Form Night-Only Entity!
 *   Form A (formBlend = 0): Quadruped Lamb/Wolf stalking on all fours with realistic canine IK
 *                           (ground floor hallways, Main Hall, Opening Road Encounter)
 *   Form B (formBlend = 1): Towering Upright Analog-Horror Shorn (Reference 4!) — pitch-black
 *                           hunched monolithic shoulders, wide crimson diamond-shaped head,
 *                           huge hollow black staring eyes, gaping toothed maw, and asymmetric
 *                           spiky tendrils (triggers smoothly on 2F or approaching/at Security Office!)
 * Single unified skeleton transforms smoothly in BOTH directions with zero model swapping/popping.
 */
export const SHORN_STRIDE_LENGTH = 1.12;

function buildShornModel() {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const wolfBlackTex = makeGrittyClothTexture('#181b22', '#0b0c10', { seed: 701, darkening: 0.30 });
  const wolfShagTex  = makeGrittyClothTexture('#272c38', '#14171f', { seed: 702, darkening: 0.28 });
  const fleeceTex    = makeGrittyWoolTexture('#dedbd0', '#a9a495', 703);
  const fleeceShTex  = makeGrittyWoolTexture('#c2beb0', '#8f8a7c', 704);

  const wolfBlack = createPS1Material({ map: wolfBlackTex });
  const wolfShag  = createPS1Material({ map: wolfShagTex });
  const pitchBlack = createPS1Material({ color: 0x070709 });
  const fleeceMat = createPS1Material({ map: fleeceTex });
  const fleeceShade = createPS1Material({ map: fleeceShTex });
  const lambPink = createPS1Material({ color: 0xc4b1a4 });
  const toothMat = createPS1Material({ color: 0xede6d5, emissive: 0x2a2620, emissiveIntensity: 0.4 });
  const eyeRingMat = createPS1Material({ color: 0xdde6ee, emissive: 0x8ea6ba, emissiveIntensity: 0.85 });
  const pupilMat = createPS1Material({ color: 0x050507 });
  const gumMat = createPS1Material({ color: 0x4f1a1c });

  // === PELVIS / LOWER BACK ROOT ===
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.94, 0);
  rig.add(pelvisGroup);

  const haunch = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.44, 8), wolfBlack);
  haunch.position.set(0, 0.16, 0);
  pelvisGroup.add(haunch);

  // Shaggy dark tail (visible in quadruped Form A; tucks away seamlessly in upright Form B!)
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, -0.02, -0.14);
  const tailBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.040, 0.34, 6), wolfBlack);
  tailBase.position.set(0, -0.14, -0.06);
  tailBase.rotation.x = 0.42;
  const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.28, 5), wolfShag);
  tailTip.position.set(0, -0.34, -0.18);
  tailTip.rotation.x = 0.78;
  tailPivot.add(tailBase, tailTip);
  pelvisGroup.add(tailPivot);

  // === UPPER TORSO / CHEST PIVOT ===
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.38, 0);
  pelvisGroup.add(torsoPivot);

  const coreTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.19, 0.58, 8), wolfBlack);
  coreTorso.position.set(0, 0.23, 0.01);
  torsoPivot.add(coreTorso);

  // FORM A VISUAL LAYER: Thick layered white woolly lamb pelt along shoulders & back!
  const lambPeltGroup = new THREE.Group();
  const peltCoords = [
    [-0.23, 0.38, -0.06, 0.155], [0.23, 0.38, -0.06, 0.155],
    [-0.17, 0.46, -0.14, 0.165], [0.17, 0.46, -0.14, 0.165],
    [ 0.00, 0.49, -0.16, 0.185], [-0.24, 0.20, -0.10, 0.145],
    [ 0.24, 0.20, -0.10, 0.145], [ 0.00, 0.24, -0.18, 0.195],
    [-0.15, 0.02, -0.17, 0.155], [ 0.15, 0.02, -0.17, 0.155],
    [ 0.00, -0.14, -0.17, 0.150], [ 0.00, 0.34, 0.10, 0.135],
  ];
  peltCoords.forEach(([x, y, z, r], i) => {
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), i % 2 === 0 ? fleeceMat : fleeceShade);
    puff.position.set(x, y, z);
    lambPeltGroup.add(puff);
  });
  torsoPivot.add(lambPeltGroup);

  // FORM B VISUAL LAYER: Towering Pitch-Black Hunched Monolithic Silhouette & Shoulder Spikes (Reference 4!)
  const uprightCloakGroup = new THREE.Group();
  const cloakUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.68, 7), pitchBlack);
  cloakUpper.scale.set(1.18, 1.0, 0.72);
  cloakUpper.position.set(0, 0.28, -0.02);
  const humpL = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), pitchBlack);
  humpL.position.set(-0.24, 0.48, -0.05);
  const humpR = new THREE.Mesh(new THREE.DodecahedronGeometry(0.27, 0), pitchBlack);
  humpR.position.set(0.26, 0.52, -0.04); // Asymmetric looming right shoulder like Reference 4!
  const cloakSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.38, 0.76, 7), pitchBlack);
  cloakSkirt.scale.set(1.06, 1.0, 0.68);
  cloakSkirt.position.set(0, -0.34, -0.03);
  uprightCloakGroup.add(cloakUpper, humpL, humpR, cloakSkirt);
  // Thin wiry black tendrils jutting off his looming shoulders (Reference 4!)
  for (const [sx, sy, sz, rz, len] of [
    [-0.42, 0.44, 0.0,  1.25, 0.36],
    [ 0.44, 0.48, 0.0, -1.32, 0.42],
    [ 0.38, 0.20, 0.02,-1.50, 0.34],
    [-0.36, 0.16, 0.02, 1.48, 0.30],
  ]) {
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.011, len, 4), pitchBlack);
    sp.position.set(sx, sy, sz);
    sp.rotation.z = rz;
    uprightCloakGroup.add(sp);
  }
  uprightCloakGroup.scale.setScalar(0.001);
  uprightCloakGroup.visible = false;
  torsoPivot.add(uprightCloakGroup);

  // === ARTICULATED NECK & DUAL-FORM HEAD ASSEMBLY ===
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.50, 0.04);
  torsoPivot.add(neckPivot);

  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.28, 7), wolfShag);
  neckMesh.position.set(0, 0.11, 0.03);
  neckMesh.rotation.x = 0.24;
  neckPivot.add(neckMesh);

  const headGroup = new THREE.Group();
  headGroup.rotation.order = 'YXZ';
  headGroup.position.set(0, 0.24, 0.08);
  neckPivot.add(headGroup);

  // --- FORM A HEAD: Wolf-Under-Sheep Lamb Head (Quadruped Form) ---
  const lambVisualHead = new THREE.Group();
  headGroup.add(lambVisualHead);

  const wolfSkull = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8), wolfBlack);
  wolfSkull.scale.set(1.02, 0.96, 1.10);
  lambVisualHead.add(wolfSkull);

  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.17, 5), k === 1 ? wolfShag : wolfBlack);
      tuft.rotation.z = s * (1.25 + k * 0.22);
      tuft.position.set(s * 0.20, -0.02 - k * 0.05, 0.02);
      lambVisualHead.add(tuft);
    }
  }

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.105, 0.24), wolfShag);
  snout.position.set(0, -0.04, 0.20);
  lambVisualHead.add(snout);
  const wolfNose = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.055, 0.05), createPS1Material({ color: 0x0c0e12 }));
  wolfNose.position.set(0, -0.015, 0.32);
  lambVisualHead.add(wolfNose);

  for (const s of [-1, 1]) {
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.050, 0.025, 10), eyeRingMat);
    outer.rotation.x = Math.PI / 2;
    outer.position.set(s * 0.095, 0.055, 0.185);
    const pupil = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.032, 8), pupilMat);
    pupil.rotation.x = Math.PI / 2;
    pupil.position.set(s * 0.095, 0.055, 0.192);
    lambVisualHead.add(outer, pupil);
  }

  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.11, 0.14);
  lambVisualHead.add(jawGroup);
  const mouthCav = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.105, 0.18), gumMat);
  mouthCav.position.set(0, -0.02, 0.04);
  jawGroup.add(mouthCav);
  for (let t = -3; t <= 3; t++) {
    const tx = t * 0.024;
    const isFang = Math.abs(t) === 2 || Math.abs(t) === 3;
    const upperTooth = new THREE.Mesh(new THREE.ConeGeometry(0.011, isFang ? 0.050 : 0.032, 4), toothMat);
    upperTooth.rotation.x = Math.PI;
    upperTooth.position.set(tx, 0.02, 0.13);
    const lowerTooth = new THREE.Mesh(new THREE.ConeGeometry(0.010, isFang ? 0.042 : 0.028, 4), toothMat);
    lowerTooth.position.set(tx, -0.062, 0.125);
    jawGroup.add(upperTooth, lowerTooth);
  }

  // White woolly lamb hood resting cleanly atop the wolf cranium
  const lambHood = new THREE.Group();
  lambHood.position.set(0, 0.24, 0.02);
  lambVisualHead.add(lambHood);
  const lambSkull = new THREE.Mesh(new THREE.SphereGeometry(0.188, 12, 9), fleeceMat);
  lambSkull.scale.set(1.06, 0.90, 1.14);
  lambHood.add(lambSkull);

  const woolRing = [
    [-0.17, 0.04, 0.02], [0.17, 0.04, 0.02], [-0.14, 0.13, 0.04],
    [ 0.14, 0.13, 0.04], [0.00, 0.16, 0.03], [-0.21, -0.09, -0.04],
    [ 0.21, -0.09, -0.04], [0.00, 0.06, -0.17],
  ];
  woolRing.forEach(([x, y, z]) => {
    const p = new THREE.Mesh(new THREE.DodecahedronGeometry(0.088, 0), fleeceMat);
    p.position.set(x, y, z);
    lambHood.add(p);
  });

  const lambSnout = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.085, 0.14), fleeceShade);
  lambSnout.position.set(0, -0.04, 0.18);
  lambHood.add(lambSnout);
  const lambNose = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.035, 0.025), lambPink);
  lambNose.position.set(0, -0.055, 0.252);
  lambHood.add(lambNose);
  for (const s of [-1, 1]) {
    const lEye = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.024, 0.02), pupilMat);
    lEye.position.set(s * 0.072, 0.025, 0.185);
    lEye.rotation.z = s * 0.28;
    lambHood.add(lEye);
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.068, 0.042), fleeceMat);
    ear.position.set(s * 0.25, 0.05, 0.01);
    ear.rotation.z = s * -0.20;
    const earInner = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.034, 0.045), lambPink);
    earInner.position.set(s * 0.25, 0.045, 0.012);
    earInner.rotation.z = s * -0.20;
    lambHood.add(ear, earInner);
  }

  // --- FORM B HEAD: Towering Analog-Horror Crimson Wide-Diamond Head w/ Spiky Tendrils (Reference 4!) ---
  const uprightHeadGroup = new THREE.Group();
  uprightHeadGroup.position.set(0, 0.12, 0.02);
  const upFaceTex = makeShornUprightFaceTexture();
  const upFaceMat = createPS1Material({
    map: upFaceTex,
    emissive: 0x3b0b0a,
    emissiveMap: upFaceTex,
    emissiveIntensity: 0.42,
  });

  // Sculpt unmistakable Reference 4 wide-flanged hammered-diamond cranium with long narrow screaming jaw!
  const upGeo = new THREE.SphereGeometry(0.24, 18, 14, -Math.PI / 2, Math.PI * 2);
  const upPos = upGeo.attributes.position;
  for (let i = 0; i < upPos.count; i++) {
    let x = upPos.getX(i);
    let y = upPos.getY(i);
    let z = upPos.getZ(i);

    // Flatten slightly front-to-back, flare sharply outward at upper-side temple lobes, narrow to long jaw!
    z *= 0.68;
    y *= 1.32;
    if (y > 0.02) {
      // Wide dramatic flattened top-lobe flare (signature Reference 4 silhouette!)
      const lobe = Math.sin(Math.min(1, (y - 0.02) / 0.22) * Math.PI * 0.72);
      x *= 1.18 + lobe * 0.56;
      // Slightly flatten top crown
      if (y > 0.20) y = 0.20 + (y - 0.20) * 0.45;
    } else {
      // Taper steeply downward into narrow elongated screaming chin!
      const jawT = Math.min(1, (-y) / 0.30);
      x *= 1.15 - jawT * 0.56;
    }
    // Slight front face flattening so hollow eyes & elongated screaming mouth read clearly!
    if (z > 0.11) z = 0.11 + (z - 0.11) * 0.55;
    upPos.setXYZ(i, x, y, z);
  }
  upGeo.computeVertexNormals();
  const upHeadMesh = new THREE.Mesh(upGeo, upFaceMat);
  uprightHeadGroup.add(upHeadMesh);

  // Dark crimson-black elongated fleshy neck connecting wide head into hunched black cloak
  const upNeck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.16, 0.34, 8),
    createPS1Material({ color: 0x3e1010 })
  );
  upNeck.position.set(0, -0.26, -0.02);
  uprightHeadGroup.add(upNeck);

  // 16 Asymmetric Thin Wiry Black Spiky Tendrils & Hanging Filaments radiating from head rim (Reference 4!)
  const tendrilSpecs = [
    [-0.36,  0.16, 0.00,  1.25, 0.00, 0.34],
    [-0.38,  0.04, 0.02,  1.88, 0.12, 0.38],
    [-0.32, -0.08, 0.00,  2.35, 0.00, 0.28],
    [-0.24,  0.25, 0.00,  0.65, 0.00, 0.32],
    [-0.08,  0.28, 0.01,  0.14, 0.00, 0.26],
    [ 0.10,  0.29, 0.00, -0.20, 0.00, 0.30],
    [ 0.28,  0.24, 0.00, -0.78, 0.00, 0.36],
    [ 0.39,  0.12, 0.01, -1.35, -0.1, 0.35],
    [ 0.37, -0.02, 0.02, -1.78, 0.00, 0.32],
    [ 0.26, -0.14, 0.00, -2.55, 0.00, 0.24],
    [-0.20, -0.18, 0.01,  2.85, 0.00, 0.24],
    // Thin vertical dripping wiry strands beneath temple lobes
    [-0.33, -0.04, 0.02,  3.10, 0.00, 0.26],
    [ 0.34, -0.06, 0.02,  3.12, 0.00, 0.28],
    [-0.27, -0.12, 0.01,  3.02, 0.00, 0.22],
    [ 0.28, -0.12, 0.01, -3.02, 0.00, 0.22],
    [ 0.00,  0.29, -0.04, 0.04, 0.12, 0.22],
  ];
  for (const [tx, ty, tz, rz, rx, len] of tendrilSpecs) {
    const spike = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.0085, len, 4), pitchBlack);
    spike.position.set(tx, ty, tz);
    spike.rotation.set(rx, 0, rz);
    uprightHeadGroup.add(spike);
  }

  uprightHeadGroup.scale.setScalar(0.001);
  uprightHeadGroup.visible = false;
  headGroup.add(uprightHeadGroup);

  // === ARTICULATED 2-BONE FORELIMBS (Shoulder -> Elbow -> Forearm -> Articulated Paw!) ===
  const FORE_L1 = 0.48;
  const FORE_L2 = 0.48;
  const makeForeleg = (s) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(s * 0.23, 0.36, 0.03);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.056, FORE_L1, 6), wolfBlack);
    upper.position.y = -FORE_L1 / 2;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -FORE_L1, 0);
    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.056, 6, 5), wolfBlack);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.040, FORE_L2, 6), wolfShag);
    fore.position.y = -FORE_L2 / 2;
    elbow.add(elbowJoint, fore);

    const pawPivot = new THREE.Group();
    pawPivot.position.set(0, -FORE_L2, 0);
    const pawPad = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.060, 0.165), wolfBlack);
    pawPad.position.set(0, -0.002, 0.042);
    pawPivot.add(pawPad);
    elbow.add(pawPivot);

    shoulder.add(elbow);
    torsoPivot.add(shoulder);
    return { shoulder, elbow, pawPivot };
  };
  const fl = makeForeleg(-1);
  const fr = makeForeleg(1);

  // === ARTICULATED 2-BONE HINDLIMBS (Hip -> Stifle/Knee -> Lower Leg -> Articulated Paw!) ===
  const HIND_L1 = 0.50;
  const HIND_L2 = 0.50;
  const makeHindleg = (s) => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.16, 0.0, 0.0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.066, HIND_L1, 6), wolfBlack);
    thigh.position.y = -HIND_L1 / 2;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -HIND_L1, 0);
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.064, 6, 5), wolfBlack);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.044, HIND_L2, 6), wolfShag);
    shin.position.y = -HIND_L2 / 2;
    knee.add(kneeCap, shin);

    const pawPivot = new THREE.Group();
    pawPivot.position.set(0, -HIND_L2, 0);
    const paw = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.064, 0.175), wolfBlack);
    paw.position.set(0, -0.002, 0.045);
    pawPivot.add(paw);
    knee.add(pawPivot);

    hip.add(knee);
    pelvisGroup.add(hip);
    return { hip, knee, pawPivot };
  };
  const hl = makeHindleg(-1);
  const hr = makeHindleg(1);

  return {
    root,
    rig,
    isShorn: true,
    shornFormBlend: 0.0, // 0 = Quadruped Lamb Form A, 1 = Towering Upright Analog-Horror Form B!
    parts: {
      pelvisGroup,
      torsoPivot,
      neckPivot,
      tailPivot,
      headGroup,
      jawGroup,
      lambPeltGroup,
      lambVisualHead,
      uprightCloakGroup,
      uprightHeadGroup,
      leftArmPivot: fl.shoulder,
      rightArmPivot: fr.shoulder,
      leftElbowPivot: fl.elbow,
      rightElbowPivot: fr.elbow,
      leftFrontPawPivot: fl.pawPivot,
      rightFrontPawPivot: fr.pawPivot,
      leftLegPivot: hl.hip,
      rightLegPivot: hr.hip,
      leftKneePivot: hl.knee,
      rightKneePivot: hr.knee,
      leftHindPawPivot: hl.pawPivot,
      rightHindPawPivot: hr.pawPivot,
    },
    budgee: null,
    height: 2.08,
  };
}

/**
 * Builds a low-poly PS1 sculpted adult human torso geometry (10 radial x 5 height segments)
 * with sloped trapezius shoulders, fuller chest volume, subtle ribcage-to-waist taper,
 * and gentle hip flare. Preserves phiStart = -PI/2 so front shirt details stay centered on +Z.
 */
function buildSculptedTorsoGeometry(torsoW, torsoD, belly = 0) {
  const height = 0.67;
  const geo = new THREE.CylinderGeometry(1, 1, height, 10, 5, false, -Math.PI / 2);
  const pos = geo.attributes.position;
  // Profile rows from bottom (t=0, shirt hem/upper hip) to top (t=1, base of neck/trapezius)
  const rows = [
    { t: 0.00, rx: torsoW * 0.47, rz: torsoD * 0.49, zOff:  0.002 }, // Upper hip / hem
    { t: 0.20, rx: torsoW * 0.43, rz: torsoD * 0.46 + belly * 0.45, zOff:  0.004 + belly * 0.35 }, // Subtle waist taper
    { t: 0.44, rx: torsoW * 0.48, rz: torsoD * 0.51 + belly * 0.30, zOff:  0.008 + belly * 0.20 }, // Lower ribcage
    { t: 0.68, rx: torsoW * 0.54, rz: torsoD * 0.55, zOff:  0.012 }, // Full chest volume
    { t: 0.86, rx: torsoW * 0.56, rz: torsoD * 0.48, zOff:  0.002 }, // Natural shoulder breadth
    { t: 1.00, rx: torsoW * 0.33, rz: torsoD * 0.40, zOff: -0.004 }, // Sloped trapezius into neck
  ];
  const sample = (t) => {
    for (let i = 0; i < rows.length - 1; i++) {
      const a = rows[i], b = rows[i + 1];
      if (t >= a.t - 1e-4 && t <= b.t + 1e-4) {
        const u = Math.max(0, Math.min(1, (t - a.t) / Math.max(1e-5, b.t - a.t)));
        return {
          rx: a.rx + (b.rx - a.rx) * u,
          rz: a.rz + (b.rz - a.rz) * u,
          zOff: a.zOff + (b.zOff - a.zOff) * u,
        };
      }
    }
    return rows[rows.length - 1];
  };

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (uy + height / 2) / height));
    const p = sample(t);
    // Subtle natural chest flatness in front & gentle shoulder-blade contour in back (non-cylindrical!)
    const frontSoft = uz > 0 ? 1.0 + Math.sin(t * Math.PI) * 0.05 : 1.0;
    pos.setXYZ(i, ux * p.rx, uy, uz * p.rz * frontSoft + p.zOff);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a low-poly sculpted limb segment (arm, forearm, thigh, calf, or full pant leg)
 * along a lightweight anatomical profile [[tFromBottom, rx, rz, zOff], ...].
 */
function buildSculptedLimbGeometry(len, profile, radialSegs = 8) {
  const segsY = Math.max(2, profile.length - 1);
  const geo = new THREE.CylinderGeometry(1, 1, len, radialSegs, segsY);
  const pos = geo.attributes.position;
  const sample = (t) => {
    for (let i = 0; i < profile.length - 1; i++) {
      const a = profile[i], b = profile[i + 1];
      if (t >= a[0] - 1e-4 && t <= b[0] + 1e-4) {
        const u = Math.max(0, Math.min(1, (t - a[0]) / Math.max(1e-5, b[0] - a[0])));
        return [
          a[1] + (b[1] - a[1]) * u,
          a[2] + (b[2] - a[2]) * u,
          (a[3] || 0) + ((b[3] || 0) - (a[3] || 0)) * u,
        ];
      }
    }
    const last = profile[profile.length - 1];
    return [last[1], last[2], last[3] || 0];
  };

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (uy + len / 2) / len));
    const [rx, rz, zOff] = sample(t);
    pos.setXYZ(i, ux * rx, uy, uz * rz + zOff);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds any of the 5 Human Coworker Characters (Rohan, Bailey, Davud+Budgee, Arkin, Sanjay)
 * with naturally proportioned low-poly PS1 adult human anatomy, custom clothing, sculpted
 * facial structure, hairstyles, hats, glasses, and articulated joints.
 */
function buildHumanCharacter(charId) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  // Tailored natural adult proportions & visual specs matching References 1–3 & 5–10!
  const specs = {
    rohan: {
      height: 1.80, torsoW: 0.48, torsoD: 0.255, belly: 0.0, legR: 0.092, armR: 0.072,
      skin: '#a97b5c', skinDark: '#734f38', skinLight: '#c49676', skinShadow: '#382218',
      hairColor: '#121318', eyeColor: '#281812', heavyLids: true, browThick: 4.8,
      headWidth: 0.88, jawWidth: 0.78, noseWidth: 0.036,
      shirtColor: '#243a64', shirtShadow: '#13203b', sleeveColor: '#243a64', collarColor: '#4074bd',
      pantsColor: '#1c2029', pantsShadow: '#0f1218', shoeColor: '#15171b', shorts: false,
    },
    bailey: {
      height: 1.78, torsoW: 0.49, torsoD: 0.265, belly: 0.0, legR: 0.096, armR: 0.075,
      skin: '#deb69c', skinDark: '#ad826c', skinLight: '#f0cdb8', skinShadow: '#5e3f32', cheekWarmth: 'rgba(205,112,102,0.22)',
      hairColor: '#36271e', eyeColor: '#2a221c', heavyLids: false, browThick: 4.0,
      headWidth: 0.90, jawWidth: 0.84, noseWidth: 0.036,
      shirtColor: '#78ace2', shirtShadow: '#4973a2', sleeveColor: '#78ace2', collarColor: '#5d8ec2',
      pantsColor: '#1b253d', pantsShadow: '#0f1526', shoeColor: '#141518',
      shorts: true, whiteSocks: true, backpack: true, bucketHat: true,
    },
    davud: {
      height: 1.73, torsoW: 0.44, torsoD: 0.235, belly: 0.0, legR: 0.084, armR: 0.066,
      skin: '#cfa180', skinDark: '#966d52', skinLight: '#e3ba9b', skinShadow: '#4f3526', cheekWarmth: 'rgba(195,115,95,0.18)',
      hairColor: '#1a1512', eyeColor: '#241a15', heavyLids: false, browThick: 4.0,
      headWidth: 0.82, jawWidth: 0.74, noseWidth: 0.032,
      shirtColor: '#1d3054', shirtShadow: '#101b33', poloPanelHex: '#84ccae', sleeveColor: '#1d3054', collarColor: '#172644',
      pantsColor: '#1a2235', pantsShadow: '#0e1320', shoeColor: '#181a20',
      shorts: false, bucketHat: true, glasses: { frame: 0x1a1c22, lens: 0x262e3c, opacity: 0.40 }, budgee: true,
    },
    arkin: {
      height: 1.76, torsoW: 0.52, torsoD: 0.285, belly: 0.025, legR: 0.100, armR: 0.078,
      skin: '#b5876b', skinDark: '#7d5943', skinLight: '#c99f83', skinShadow: '#442b20',
      hairColor: '#141316', eyeColor: '#221712', heavyLids: true, browThick: 5.0,
      headWidth: 0.96, jawWidth: 0.92, noseWidth: 0.044,
      shirtColor: '#91767a', shirtShadow: '#5e494d', sleeveColor: '#91767a', collarColor: '#7a6165',
      pantsColor: '#22242c', pantsShadow: '#121318', shoeColor: '#17191d',
      shorts: false, glasses: { frame: 0x1c1e24, lens: 0x303c4a, opacity: 0.22 },
    },
    sanjay: {
      height: 1.79, torsoW: 0.47, torsoD: 0.250, belly: 0.0, legR: 0.090, armR: 0.070,
      skin: '#946a50', skinDark: '#5e3f2d', skinLight: '#ad8064', skinShadow: '#2f1c14',
      hairColor: '#101013', eyeColor: '#1e1410', heavyLids: true, browThick: 4.8,
      foreheadFringe: true, headWidth: 0.87, jawWidth: 0.78, noseWidth: 0.038,
      shirtColor: '#723337', shirtShadow: '#451c1f', sleeveColor: '#723337', collarColor: '#582528',
      pantsColor: '#1b1d24', pantsShadow: '#0e1015', shoeColor: '#16181c',
      shorts: false, whiteSleeveBand: true,
    },
  };

  const s = specs[charId] || specs.rohan;
  const seedBase = charId.charCodeAt(0) * 17 + charId.length * 7;
  const shirtTex = makeGrittyClothTexture(s.shirtColor, s.shirtShadow, {
    seed: seedBase + 1,
    placket: charId === 'bailey',
    pocket: charId === 'bailey',
    poloPanelHex: s.poloPanelHex || null,
  });
  const sleeveTex = makeGrittyClothTexture(s.sleeveColor, s.shirtShadow, { seed: seedBase + 2 });
  const pantsTex  = makeGrittyClothTexture(s.pantsColor, s.pantsShadow, { seed: seedBase + 3, darkening: 0.28 });
  const skinTex   = makeGrittySkinTexture(s.skin, s.skinDark, seedBase + 4);

  const shirtMat  = createPS1Material({ map: shirtTex });
  const sleeveMat = createPS1Material({ map: sleeveTex });
  const collarMat = createPS1Material({ color: s.collarColor });
  const pantsMat  = createPS1Material({ map: pantsTex });
  const skinMat   = createPS1Material({ map: skinTex });
  const shoeMat   = createPS1Material({ color: s.shoeColor });
  const hairMat   = createPS1Material({ color: s.hairColor });

  // Natural Pelvis / Hip Bridge seated cleanly beneath shirt hem (zero z-fighting!)
  const pelvisGeo = buildSculptedLimbGeometry(0.17, [
    [0.00, s.torsoW * 0.42, s.torsoD * 0.44, -0.004],
    [0.48, s.torsoW * 0.46, s.torsoD * 0.48,  0.000],
    [1.00, s.torsoW * 0.41, s.torsoD * 0.42,  0.000],
  ], 10);
  const pelvisMesh = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvisMesh.position.set(0, 0.80, 0);
  rig.add(pelvisMesh);

  // Torso Pivot (Hips at Y=0.86 so seated & leaning animations bend organically!)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.86, 0);
  rig.add(torsoPivot);

  // Sculpted Low-Poly Adult Torso (sloped shoulders, chest fullness, subtle waist taper, hip hem!)
  const torsoGeo = buildSculptedTorsoGeometry(s.torsoW, s.torsoD, s.belly);
  const torsoMesh = new THREE.Mesh(torsoGeo, shirtMat);
  torsoMesh.position.y = 0.34;
  torsoPivot.add(torsoMesh);

  // Tapered Shirt Collar connecting sloped trapezius cleanly into the neck
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.132, 0.072, 8), collarMat);
  collar.position.set(0, 0.652, -0.002);
  torsoPivot.add(collar);

  // Bailey's Backpack + Shoulder Straps contoured to the fuller chest & shoulder profile!
  if (s.backpack) {
    const packMat = createPS1Material({ map: makeGrittyClothTexture('#191f2b', '#0d1018', { seed: 55 }) });
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.41, 0.145), packMat);
    pack.position.set(0, 0.36, -(s.torsoD * 0.56 + 0.06));
    torsoPivot.add(pack);
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.50, s.torsoD * 1.12), packMat);
      strap.position.set(side * (s.torsoW * 0.33), 0.38, 0.008);
      torsoPivot.add(strap);
    }
  }

  // === ELONGATED SCULPTED HEAD, PAINTERLY FACE, HAIRSTYLE, HATS & GLASSES ===
  const { headGroup } = buildSculptedHumanHead(s, charId);
  headGroup.position.set(0, 0.858, 0.008);
  torsoPivot.add(headGroup);

  if (charId === 'rohan') {
    // Voluminous thick messy curly black hair crowning Rohan's elongated head (Ref 5!)
    const curls = [
      [0, 0.20, 0.02, 0.095], [-0.10, 0.18, 0.06, 0.085], [0.10, 0.18, 0.06, 0.085],
      [-0.14, 0.11, 0.04, 0.075], [0.14, 0.11, 0.04, 0.075], [-0.06, 0.20, 0.10, 0.072],
      [0.06, 0.20, 0.10, 0.072], [0, 0.21, -0.07, 0.095], [-0.12, 0.14, -0.08, 0.088],
      [0.12, 0.14, -0.08, 0.088], [-0.15, 0.02, -0.04, 0.070], [0.15, 0.02, -0.04, 0.070],
      [0, 0.07, -0.15, 0.095], [-0.09, 0.03, -0.14, 0.082], [0.09, 0.03, -0.14, 0.082],
    ];
    curls.forEach(([x, y, z, r]) => {
      const c = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), hairMat);
      c.position.set(x, y, z);
      headGroup.add(c);
    });
  } else if (charId === 'arkin') {
    // Thick messy short black hair + signature spiky side tuft sticking out upper right (Ref 9!)
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.178, 10, 8), hairMat);
    cap.scale.set(1.02, 0.78, 1.04);
    cap.position.set(0, 0.135, -0.015);
    headGroup.add(cap);
    for (let i = -3; i <= 3; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.085, 4), hairMat);
      spike.rotation.x = Math.PI * 0.85;
      spike.position.set(i * 0.036, 0.15, 0.140);
      headGroup.add(spike);
    }
    const tuft1 = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.13, 5), hairMat);
    tuft1.rotation.z = -1.05;
    tuft1.position.set(0.185, 0.175, 0.03);
    const tuft2 = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.10, 5), hairMat);
    tuft2.rotation.z = -1.28;
    tuft2.position.set(0.195, 0.135, 0.01);
    headGroup.add(tuft1, tuft2);
  } else if (charId === 'sanjay') {
    // Heavy fluffy jet-black bowl/fringe hairstyle with thick forward-swept bangs (Ref 10!)
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.180, 12, 8), hairMat);
    dome.scale.set(1.02, 0.90, 1.08);
    dome.position.set(0, 0.135, -0.01);
    headGroup.add(dome);
    const bangs = [
      [-0.10, 0.125, 0.130, 0.066], [-0.04, 0.135, 0.150, 0.070],
      [ 0.04, 0.135, 0.150, 0.070], [ 0.10, 0.125, 0.130, 0.066],
      [-0.14, 0.06,  0.055, 0.058], [ 0.14, 0.06,  0.055, 0.058],
    ];
    bangs.forEach(([x, y, z, r]) => {
      const b = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), hairMat);
      b.scale.set(1.05, 0.82, 0.72);
      b.position.set(x, y, z);
      headGroup.add(b);
    });
  } else {
    // Short neat dark hair peeking beneath bucket hat (Bailey / Davud)
    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.165, 10, 8), hairMat);
    hairBack.scale.set(s.headWidth, 0.82, 1.02);
    hairBack.position.set(0, 0.12, -0.02);
    headGroup.add(hairBack);
  }

  if (s.bucketHat) {
    const hat = buildBucketHat(0xe5eef8, charId === 'bailey' ? 1.02 : 0.96);
    hat.position.set(0, 0.168, 0.0);
    hat.rotation.x = -0.05;
    headGroup.add(hat);
  }

  // === SEPARATE REMOVABLE 3D CHRISTMAS HAT (Evening Shift ONLY; tailored per elongated head, NEVER on Shorn!) ===
  const hatFits = {
    rohan:  { pos: [0, 0.252, -0.015], rot: [-0.10, 0,  0.06], scale: 1.05 },
    bailey: { pos: [0, 0.306, -0.010], rot: [-0.05, 0,  0.03], scale: 0.90 },
    davud:  { pos: [0, 0.298, -0.010], rot: [-0.05, 0, -0.04], scale: 0.86 },
    arkin:  { pos: [0, 0.226, -0.015], rot: [-0.08, 0, -0.06], scale: 1.04 },
    sanjay: { pos: [0, 0.236, -0.015], rot: [-0.09, 0,  0.05], scale: 1.04 },
  };
  const hFit = hatFits[charId] || hatFits.rohan;
  const christmasHat = buildChristmasHat(hFit.scale);
  christmasHat.position.set(...hFit.pos);
  christmasHat.rotation.set(...hFit.rot);
  christmasHat.visible = false;
  headGroup.add(christmasHat);
  const christmasHatBase = {
    pos: new THREE.Vector3(...hFit.pos),
    rot: new THREE.Euler(...hFit.rot),
  };

  if (s.glasses) {
    const gl = buildGlasses(s.glasses.frame, s.glasses.lens, s.glasses.opacity, charId === 'arkin' ? 1.04 : 0.94);
    gl.position.set(0, 0.022, 0.156);
    headGroup.add(gl);
  }

  // === ARTICULATED ANATOMICAL ARMS (Rounded shoulder caps, contoured upper arms & forearms!) ===
  const shortSleeved = charId !== 'rohan';
  const makeArm = (side) => {
    const p = new THREE.Group();
    p.position.set(side * (s.torsoW * 0.55), 0.562, 0.002);

    // Smooth rounded shoulder cap bridging torso-to-arm with zero mechanical gap!
    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(s.armR * 1.16, 8, 6), sleeveMat);
    shoulderCap.scale.set(0.96, 1.04, 1.04);
    shoulderCap.position.set(-side * s.armR * 0.18, -0.014, 0);
    p.add(shoulderCap);

    // Sculpted upper arm (fuller upper sleeve/arm tapering naturally toward elbow)
    const upperLen = shortSleeved ? 0.25 : 0.32;
    const upperGeo = buildSculptedLimbGeometry(upperLen, [
      [0.00, s.armR * (shortSleeved ? 1.00 : 0.84), s.armR * (shortSleeved ? 1.02 : 0.86), 0.000],
      [0.50, s.armR * 1.04, s.armR * 1.06, 0.003],
      [1.00, s.armR * 1.08, s.armR * 1.08, 0.000],
    ], 8);
    const upper = new THREE.Mesh(upperGeo, sleeveMat);
    upper.position.y = -upperLen / 2 - 0.006;
    p.add(upper);

    // Sanjay's unmistakable crisp white athletic band on his left sleeve!
    if (s.whiteSleeveBand && side === 1) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(s.armR * 1.05, s.armR * 1.03, 0.042, 8),
        createPS1Material({ color: 0xf0f0ec })
      );
      band.position.y = -0.185;
      p.add(band);
    }

    // Subtle elbow bridge + contoured forearm (fuller just below elbow, tapering cleanly to wrist!)
    const lowerLen = shortSleeved ? 0.36 : 0.29;
    const lowerGeo = buildSculptedLimbGeometry(lowerLen, [
      [0.00, s.armR * 0.62, s.armR * 0.66, 0.006], // Wrist
      [0.42, s.armR * 0.78, s.armR * 0.82, 0.008], // Mid forearm
      [0.78, s.armR * 0.88, s.armR * 0.90, 0.004], // Upper forearm volume
      [1.00, s.armR * 0.82, s.armR * 0.84, 0.000], // Elbow junction
    ], 8);
    const lower = new THREE.Mesh(lowerGeo, shortSleeved ? skinMat : sleeveMat);
    lower.position.y = -upperLen - lowerLen / 2 + 0.015;
    p.add(lower);

    // Natural proportioned low-poly hand seated cleanly at the wrist
    const hand = new THREE.Mesh(new THREE.BoxGeometry(s.armR * 1.12, 0.115, s.armR * 1.18), skinMat);
    hand.position.set(0, -upperLen - lowerLen - 0.032, 0.008);
    p.add(hand);

    torsoPivot.add(p);
    return p;
  };
  const leftArmPivot = makeArm(-1);
  const rightArmPivot = makeArm(1);
  const handProps = attachWorkplaceHandProps(leftArmPivot, rightArmPivot, s.id === 'rohan' ? 0x2c6894 : s.id === 'bailey' ? 0x22683a : 0xb03030);

  // === DAVUD'S SEPARATE ANIMATED 3D BUDGEE PERCHED ON HIS RIGHT SHOULDER! ===
  let budgee = null;
  if (s.budgee) {
    budgee = buildDavudBudgee();
    budgee.group.position.set(-(s.torsoW * 0.50), 0.625, 0.02); // Seated cleanly on right shoulder
    budgee.group.rotation.y = 0.22;
    torsoPivot.add(budgee.group);
  }

  // === ARTICULATED ANATOMICAL LEGS (Balanced upper thigh / knee / calf / ankle proportions!) ===
  const whiteSockMat = createPS1Material({ color: 0xeaece8 });
  const makeLeg = (side) => {
    const p = new THREE.Group();
    const hipX = side * (s.torsoW * 0.25);
    p.position.set(hipX, 0.86, 0);

    // Rounded hip cap so leg swing blends smoothly into the pelvis with zero boxy seam
    const hipCap = new THREE.Mesh(new THREE.SphereGeometry(s.legR * 1.08, 8, 6), pantsMat);
    hipCap.scale.set(1.0, 0.86, 1.04);
    hipCap.position.set(0, -0.02, 0);
    p.add(hipCap);

    if (s.shorts) {
      // Bailey: fuller relaxed navy shorts (thigh) -> contoured natural skin knee & calf -> crew sock!
      const shortsGeo = buildSculptedLimbGeometry(0.39, [
        [0.00, s.legR * 0.98, s.legR * 1.02,  0.000], // Above-knee hem
        [0.52, s.legR * 1.10, s.legR * 1.14,  0.004], // Mid-thigh volume
        [1.00, s.legR * 1.16, s.legR * 1.18,  0.000], // Upper hip/thigh
      ], 8);
      const shortPart = new THREE.Mesh(shortsGeo, pantsMat);
      shortPart.position.y = -0.195;

      const calfGeo = buildSculptedLimbGeometry(0.31, [
        [0.00, s.legR * 0.64, s.legR * 0.68, -0.002], // Lower shin above sock
        [0.56, s.legR * 0.84, s.legR * 0.90, -0.010], // Natural calf volume
        [0.85, s.legR * 0.80, s.legR * 0.84,  0.004], // Knee
        [1.00, s.legR * 0.86, s.legR * 0.88,  0.002], // Under-shorts junction
      ], 8);
      const calf = new THREE.Mesh(calfGeo, skinMat);
      calf.position.y = -0.525;

      const sockGeo = buildSculptedLimbGeometry(0.145, [
        [0.00, s.legR * 0.62, s.legR * 0.66, 0.000],
        [1.00, s.legR * 0.68, s.legR * 0.72, -0.002],
      ], 8);
      const sock = new THREE.Mesh(sockGeo, whiteSockMat);
      sock.position.y = -0.725;
      p.add(shortPart, calf, sock);
    } else {
      // Contoured adult trouser leg (full thigh -> natural knee taper -> subtle calf curve -> ankle cuff!)
      const pantGeo = buildSculptedLimbGeometry(0.79, [
        [0.00, s.legR * 0.70, s.legR * 0.74,  0.000], // Ankle hem
        [0.28, s.legR * 0.86, s.legR * 0.92, -0.009], // Natural calf fullness
        [0.49, s.legR * 0.84, s.legR * 0.86,  0.004], // Proportional knee (~51% leg height)
        [0.76, s.legR * 1.02, s.legR * 1.06,  0.005], // Mid-thigh volume
        [1.00, s.legR * 1.12, s.legR * 1.16,  0.000], // Upper thigh into pelvis
      ], 8);
      const pant = new THREE.Mesh(pantGeo, pantsMat);
      pant.position.y = -0.395;
      p.add(pant);
    }

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(s.legR * 1.48, 0.09, 0.235), shoeMat);
    shoe.position.set(0, -0.815, 0.048);
    p.add(shoe);

    rig.add(p);
    return p;
  };
  const leftLegPivot = makeLeg(-1);
  const rightLegPivot = makeLeg(1);

  const scale = s.height / 1.82;
  rig.scale.setScalar(scale);

  return {
    root,
    rig,
    parts: { torsoPivot, headGroup, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot },
    handProps,
    budgee,
    christmasHat,
    christmasHatBase,
    height: s.height,
  };
}

/**
 * Factory creating any of the 6 characters of 5 Nights at Shornjays.
 */
export function createCharacterModel(charId) {
  if (charId === 'shorn') return buildShornModel();
  return buildHumanCharacter(charId);
}

/**
 * Creates a visually neutral, featureless geometric AI Test Placeholder for Developer Testing Mode.
 * Zero faces, zero eyes, zero unsettling proportions — cleanly animates walking/crawling
 * with a crisp overhead debug label so developers can track AI paths comfortably.
 */
export function createBlankPlaceholderModel(charId, displayName = 'AI', accentHex = null) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  // Distinct muted-pastel neutral tag colors per character ID for instant debugging clarity
  const tagColors = {
    rohan:  '#6da4d8',
    shorn:  '#8f9ab0',
    bailey: '#69b8c8',
    davud:  '#78b88a',
    arkin:  '#c8a66c',
    sanjay: '#9d8bc4',
  };
  const accentCss = accentHex || tagColors[charId] || '#8ea2b8';

  const bodyMat   = new THREE.MeshLambertMaterial({ color: 0xd0d6de });
  const limbMat   = new THREE.MeshLambertMaterial({ color: 0x9aa4b2 });
  const jointMat  = new THREE.MeshLambertMaterial({ color: 0x768292 });
  const accentMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(accentCss) });

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.86, 0);
  rig.add(torsoPivot);

  // Clean cylindrical neutral torso + subtle colored chest badge band
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.17, 0.62, 10), bodyMat);
  torso.position.y = 0.32;
  torsoPivot.add(torso);

  const chestBand = new THREE.Mesh(new THREE.CylinderGeometry(0.206, 0.195, 0.12, 10), accentMat);
  chestBand.position.y = 0.44;
  torsoPivot.add(chestBand);

  // Forward direction chevron on chest (purely functional heading cue, zero face!)
  const dirArrow = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.11, 4), accentMat);
  dirArrow.rotation.x = Math.PI / 2;
  dirArrow.position.set(0, 0.44, 0.23);
  torsoPivot.add(dirArrow);

  // Featureless blank sphere head (NO eyes, NO mouth, NO face!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.80, 0);
  const blankHead = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), bodyMat);
  headGroup.add(blankHead);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 8), jointMat);
  neck.position.y = -0.16;
  headGroup.add(neck);
  torsoPivot.add(headGroup);

  // Crisp floating overhead developer name tag sprite
  const labelTex = makeCanvasTexture(256, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(14, 20, 28, 0.84)';
    ctx.fillRect(6, 10, w - 12, h - 20);
    ctx.strokeStyle = accentCss;
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 12, w - 16, h - 24);
    ctx.fillStyle = '#e8f1fa';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayName, w / 2, h / 2 + 1);
  });
  const labelSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false }));
  labelSprite.scale.set(1.05, 0.27, 1);
  labelSprite.position.set(0, 2.08, 0);
  labelSprite.renderOrder = 10;
  root.add(labelSprite);

  // Simple articulated neutral limbs
  const makeArm = (side) => {
    const p = new THREE.Group();
    p.position.set(side * 0.25, 0.56, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.56, 8), limbMat);
    arm.position.y = -0.28;
    p.add(arm);
    torsoPivot.add(p);
    return p;
  };
  const leftArmPivot = makeArm(-1);
  const rightArmPivot = makeArm(1);

  const makeLeg = (side) => {
    const p = new THREE.Group();
    p.position.set(side * 0.11, 0.86, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.052, 0.78, 8), limbMat);
    leg.position.y = -0.39;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.19), jointMat);
    foot.position.set(0, -0.82, 0.03);
    p.add(leg, foot);
    rig.add(p);
    return p;
  };
  const leftLegPivot = makeLeg(-1);
  const rightLegPivot = makeLeg(1);

  return {
    root,
    rig,
    parts: { torsoPivot, headGroup, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot },
    budgee: null,
    labelSprite,
    accentCss,
    height: 1.78,
    isPlaceholder: true,
  };
}

/**
 * Creates a clean semi-pixelated PS1 background office worker model (Day Shift ONLY).
 */
export function createAmbientWorkerModel(workerDef) {
  const app = workerDef.appearance || {};
  const skinHex  = app.skin  || '#d6b092';
  const hairHex  = app.hair  || '#2b2018';
  const shirtHex = app.shirt || '#526878';
  const pantsHex = app.pants || '#24272f';
  const style    = app.hairStyle || 'short';
  const height   = app.height || 1.74;

  // Derive darker/lighter skin contours simply
  const cSkin = new THREE.Color(skinHex);
  const skinDark  = '#' + cSkin.clone().multiplyScalar(0.74).getHexString();
  const skinLight = '#' + cSkin.clone().lerp(new THREE.Color(0xffffff), 0.18).getHexString();

  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const shirtMat  = createPS1Material({ color: shirtHex });
  const collarMat = createPS1Material({ color: new THREE.Color(shirtHex).lerp(new THREE.Color(0xffffff), 0.25) });
  const pantsMat  = createPS1Material({ color: pantsHex });
  const skinMat   = createPS1Material({ color: skinHex });
  const shoeMat   = createPS1Material({ color: 0x1b1d22 });
  const hairMat   = createPS1Material({ color: hairHex });

  const torsoW = 0.45;
  const torsoD = 0.24;
  const armR = 0.068;
  const legR = 0.086;

  const pelvisGeo = buildSculptedLimbGeometry(0.16, [
    [0.00, torsoW * 0.42, torsoD * 0.44, -0.004],
    [0.48, torsoW * 0.46, torsoD * 0.48,  0.000],
    [1.00, torsoW * 0.41, torsoD * 0.42,  0.000],
  ], 8);
  const pelvisMesh = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvisMesh.position.set(0, 0.80, 0);
  rig.add(pelvisMesh);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.86, 0);
  rig.add(torsoPivot);

  const torsoGeo = buildSculptedTorsoGeometry(torsoW, torsoD, 0.0);
  const torsoMesh = new THREE.Mesh(torsoGeo, shirtMat);
  torsoMesh.position.y = 0.34;
  torsoPivot.add(torsoMesh);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.128, 0.068, 8), collarMat);
  collar.position.set(0, 0.65, 0);
  torsoPivot.add(collar);

  // Subtle office ID lanyard badge on chest!
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.085, 0.015), createPS1Material({ color: 0xe6edf5 }));
  badge.position.set(0.085, 0.44, torsoD * 0.54 + 0.01);
  torsoPivot.add(badge);

  // Calm friendly PS1 sculpted head
  const { headGroup } = buildSculptedHumanHead({
    skin: skinHex, skinDark, skinLight, cheekTint: skinLight,
    hairColor: hairHex, eyeColor: '#251a14', heavyLids: false, browThick: 3, mouth: 'calm',
    headWidth: 0.92, jawWidth: 0.84, noseWidth: 0.034,
  });
  headGroup.position.set(0, 0.84, 0.01);
  torsoPivot.add(headGroup);

  // Varied PS1 office hairstyles
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.174, 10, 8), hairMat);
  cap.scale.set(0.98, 0.78, 1.04);
  cap.position.set(0, 0.10, -0.015);
  headGroup.add(cap);

  if (style === 'bob') {
    for (const s of [-1, 1]) {
      const sideHair = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.22, 0.18), hairMat);
      sideHair.position.set(s * 0.15, -0.02, -0.02);
      headGroup.add(sideHair);
    }
    const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.09), hairMat);
    backHair.position.set(0, -0.02, -0.14);
    headGroup.add(backHair);
  } else if (style === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 7), hairMat);
    bun.position.set(0, 0.13, -0.17);
    headGroup.add(bun);
  } else if (style === 'parted') {
    const sweep = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.12), hairMat);
    sweep.position.set(0.03, 0.14, 0.10);
    sweep.rotation.z = -0.14;
    headGroup.add(sweep);
  }

  // Long-sleeved business-casual arms with rounded shoulders & natural taper
  const makeArm = (side) => {
    const p = new THREE.Group();
    p.position.set(side * (torsoW * 0.55), 0.56, 0);
    const capMesh = new THREE.Mesh(new THREE.SphereGeometry(armR * 1.14, 7, 5), shirtMat);
    capMesh.position.set(-side * armR * 0.16, -0.014, 0);
    const sleeveGeo = buildSculptedLimbGeometry(0.56, [
      [0.00, armR * 0.64, armR * 0.68, 0.005],
      [0.36, armR * 0.84, armR * 0.88, 0.006],
      [0.54, armR * 0.82, armR * 0.84, 0.000],
      [1.00, armR * 1.06, armR * 1.08, 0.000],
    ], 7);
    const sleeve = new THREE.Mesh(sleeveGeo, shirtMat);
    sleeve.position.y = -0.285;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(armR * 1.08, 0.105, armR * 1.12), skinMat);
    hand.position.set(0, -0.59, 0.006);
    p.add(capMesh, sleeve, hand);
    torsoPivot.add(p);
    return p;
  };
  const leftArmPivot = makeArm(-1);
  const rightArmPivot = makeArm(1);
  const handProps = attachWorkplaceHandProps(leftArmPivot, rightArmPivot, 0x3b7a57);

  const makeLeg = (side) => {
    const p = new THREE.Group();
    p.position.set(side * (torsoW * 0.25), 0.86, 0);
    const hipCap = new THREE.Mesh(new THREE.SphereGeometry(legR * 1.06, 7, 5), pantsMat);
    hipCap.scale.set(1.0, 0.85, 1.04);
    hipCap.position.set(0, -0.02, 0);
    const pantGeo = buildSculptedLimbGeometry(0.79, [
      [0.00, legR * 0.70, legR * 0.74,  0.000],
      [0.28, legR * 0.86, legR * 0.90, -0.008],
      [0.49, legR * 0.84, legR * 0.86,  0.004],
      [0.78, legR * 1.02, legR * 1.06,  0.004],
      [1.00, legR * 1.10, legR * 1.14,  0.000],
    ], 7);
    const pant = new THREE.Mesh(pantGeo, pantsMat);
    pant.position.y = -0.395;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(legR * 1.46, 0.085, 0.225), shoeMat);
    shoe.position.set(0, -0.815, 0.045);
    p.add(hipCap, pant, shoe);
    rig.add(p);
    return p;
  };
  const leftLegPivot = makeLeg(-1);
  const rightLegPivot = makeLeg(1);

  rig.scale.setScalar(height / 1.82);

  return {
    root,
    rig,
    parts: { torsoPivot, headGroup, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot },
    handProps,
    budgee: null,
    height,
  };
}

/**
 * Attaches lightweight removable workplace props (festive mug, phone, folder) to character hands.
 * Strictly hidden by default; toggled visible ONLY during matching Evening Shift animations!
 */
function attachWorkplaceHandProps(leftArmPivot, rightArmPivot, mugHex = 0xa83232) {
  // 1. Coffee/Festive Mug held in right hand
  const mugProp = new THREE.Group();
  const mugBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.038, 0.10, 7),
    createPS1Material({ color: mugHex })
  );
  const mugStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.043, 0.043, 0.022, 7),
    createPS1Material({ color: 0xf2eee4 })
  );
  mugStripe.position.y = 0.028;
  mugProp.add(mugBody, mugStripe);
  mugProp.position.set(0.0, -0.60, 0.055);
  mugProp.rotation.x = Math.PI * 0.48;
  mugProp.visible = false;
  rightArmPivot.add(mugProp);

  // 2. Office Smartphone held in right hand
  const phoneProp = new THREE.Group();
  const pBody = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.13, 0.014), createPS1Material({ color: 0x20242c }));
  const pScr = new THREE.Mesh(
    new THREE.PlaneGeometry(0.058, 0.112),
    createPS1Material({ color: 0x90d0ff, emissive: 0x4ca2e0, emissiveIntensity: 0.55 })
  );
  pScr.position.z = 0.008;
  phoneProp.add(pBody, pScr);
  phoneProp.position.set(0.0, -0.59, 0.05);
  phoneProp.rotation.x = -0.45;
  phoneProp.visible = false;
  rightArmPivot.add(phoneProp);

  // 3. Printed Folder / Document held in left hand
  const docProp = new THREE.Group();
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.016), createPS1Material({ color: 0xd4a858 }));
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.25, 0.008), createPS1Material({ color: 0xf2eee2 }));
  sheet.position.z = 0.011;
  docProp.add(cover, sheet);
  docProp.position.set(0.06, -0.60, 0.07);
  docProp.rotation.set(-0.65, 0.25, -0.15);
  docProp.visible = false;
  leftArmPivot.add(docProp);

  return { mugProp, phoneProp, docProp };
}

/**
 * Creates a distinct low-poly PS1 Security-Worker Multiplayer Avatar (Slots 0..3).
 * NEVER uses Rohan, Bailey, Davud, Arkin, Sanjay, or Shorn models — preserves cast identity!
 */
// Painted skin details for the multiplayer guards. UV center faces forward.
function makePlayerFaceTexture(base, shadow, light, hair, variant) {
  return makeCanvasTexture(256, 256, (ctx) => {
    ctx.scale(2, 2);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 128, 128);
    const wash = (x, y, rx, ry, color, opacity) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, color);
      g.addColorStop(1, 'transparent');
      ctx.globalAlpha = opacity;
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    };
    wash(64, 48, 25, 20, light, 0.7);
    wash(30, 75, 18, 33, shadow, 0.8);
    wash(98, 75, 18, 33, shadow, 0.8);
    wash(64, 100, 24, 13, shadow, 0.65);
    wash(46, 74, 11, 8, light, 0.55);
    wash(82, 74, 11, 8, light, 0.55);
    wash(64, 67, 5, 13, light, 0.65);
    wash(59, 72, 4, 8, shadow, 0.65);
    wash(69, 72, 4, 8, shadow, 0.65);
    ctx.fillStyle = hair;
    ctx.fillRect(0, 0, 128, 30);
    ctx.fillRect(0, 28, 22, 51);
    ctx.fillRect(106, 28, 22, 51);
    for (const x of [51, 77]) {
      wash(x, 61, 11, 8, shadow, 0.85);
      ctx.strokeStyle = hair;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 6, 54);
      ctx.quadraticCurveTo(x, 51 + (variant % 2), x + 6, 54);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 5.5, 61);
      ctx.quadraticCurveTo(x, 56.5, x + 5.5, 61);
      ctx.quadraticCurveTo(x, 64, x - 5.5, 61);
      ctx.fillStyle = '#b8aaa0';
      ctx.fill();
      ctx.fillStyle = '#45352a';
      ctx.beginPath();
      ctx.arc(x, 60.7, 2.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#171311';
      ctx.beginPath();
      ctx.arc(x, 60.7, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#493329';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - 5.5, 61);
      ctx.quadraticCurveTo(x, 56.5, x + 5.5, 61);
      ctx.stroke();
      wash(x, 66, 7, 3, shadow, 0.55);
    }
    wash(64, 75, 7, 4, shadow, 0.65);
    ctx.fillStyle = '#604335';
    for (const x of [60.5, 67.5]) {
      ctx.beginPath();
      ctx.ellipse(x, 75, 1.5, 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    wash(64, 85, 11, 5, shadow, 0.45);
    ctx.fillStyle = '#95665b';
    ctx.beginPath();
    ctx.moveTo(54, 86);
    ctx.quadraticCurveTo(59, 83, 64, 85);
    ctx.quadraticCurveTo(69, 83, 74, 86);
    ctx.quadraticCurveTo(64, 91, 54, 86);
    ctx.fill();
    ctx.strokeStyle = '#543b34';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(54, 86);
    ctx.quadraticCurveTo(64, 88, 74, 86);
    ctx.stroke();
    wash(64, 94, 10, 4, light, 0.5);
    let seed = 137 + variant * 29;
    for (let i = 0; i < 1800; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = 31 + (seed / 4294967296) * 66;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const y = 36 + (seed / 4294967296) * 63;
      ctx.fillStyle = y > 79 ? 'rgba(45,31,26,0.13)' : 'rgba(70,45,35,0.055)';
      ctx.fillRect(x, y, 0.65, 0.65);
    }
  });
}

export function createPlayerAvatarModel(slotIndex = 0, displayName = 'GUARD') {
  const palettes = [
    { jacket: '#233248', trim: '#c8a64b', shirt: '#d8e0e8', pants: '#1a1e26', cap: '#1c283a', skin: '#d8b496', hair: '#2a1f16', badge: '#f0c858' },
    { jacket: '#2d4654', trim: '#d47c38', shirt: '#d6dce2', pants: '#1e2128', cap: '#243a46', skin: '#c49674', hair: '#18181c', badge: '#64c8ff' },
    { jacket: '#2d4436', trim: '#c4c8ce', shirt: '#e0dfd6', pants: '#1e2220', cap: '#22362a', skin: '#e0bc9e', hair: '#4a301d', badge: '#84e096' },
    { jacket: '#4a2b34', trim: '#d8b464', shirt: '#dad8d4', pants: '#1d1c22', cap: '#382026', skin: '#a87b5c', hair: '#141214', badge: '#ff9678' },
  ];
  const pal = palettes[Math.abs(slotIndex) % palettes.length];
  const cSkin = new THREE.Color(pal.skin);
  const skinDark  = '#' + cSkin.clone().multiplyScalar(0.75).getHexString();
  const skinLight = '#' + cSkin.clone().lerp(new THREE.Color(0xffffff), 0.16).getHexString();

  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const jacketMat = createPS1Material({
    map: makeGrittyClothTexture(pal.jacket, new THREE.Color(pal.jacket).multiplyScalar(0.68).getStyle(), {
      seed: 131 + slotIndex * 17, placket: true, pocket: true, darkening: 0.18,
    }),
  });
  const trimMat   = createPS1Material({ color: pal.trim });
  const shirtMat  = createPS1Material({ color: pal.shirt });
  const pantsMat  = createPS1Material({ color: pal.pants });
  const skinMat = createPS1Material({ map: makeGrittySkinTexture(pal.skin, skinDark, 73 + slotIndex * 13) });
  const capMat    = createPS1Material({ color: pal.cap });
  const shoeMat   = createPS1Material({ color: 0x16181d });

  const torsoW = 0.46;
  const torsoD = 0.245;
  const armR = 0.070;
  const legR = 0.088;

  const pelvisGeo = buildSculptedLimbGeometry(0.16, [
    [0.00, torsoW * 0.43, torsoD * 0.45, -0.004],
    [0.50, torsoW * 0.46, torsoD * 0.48,  0.000],
    [1.00, torsoW * 0.42, torsoD * 0.44,  0.000],
  ], 8);
  const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvis.position.set(0, 0.80, 0);
  rig.add(pelvis);

  // Utility security belt
  const belt = new THREE.Mesh(new THREE.BoxGeometry(torsoW * 0.90, 0.06, torsoD * 0.96), createPS1Material({ color: 0x14161a }));
  belt.position.set(0, 0.87, 0);
  rig.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.052, 0.025), trimMat);
  buckle.position.set(0, 0.87, torsoD * 0.49);
  rig.add(buckle);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.86, 0);
  rig.add(torsoPivot);

  const torsoMesh = new THREE.Mesh(buildSculptedTorsoGeometry(torsoW, torsoD, 0.0), jacketMat);
  torsoMesh.position.y = 0.34;
  torsoPivot.add(torsoMesh);

  // Security collar, chest ID badge & reflective shoulder trim
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.132, 0.07, 8), shirtMat);
  collar.position.set(0, 0.65, 0);
  torsoPivot.add(collar);
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.086, 0.016), trimMat);
  badge.position.set(0.105, 0.45, torsoD * 0.54 + 0.008);
  torsoPivot.add(badge);
  const backStripe = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.065, 0.014), trimMat);
  backStripe.position.set(0, 0.48, -(torsoD * 0.52));
  torsoPivot.add(backStripe);

  // Sculpted PS1 security guard head + security cap/beanie
  const { headGroup, faceMat } = buildSculptedHumanHead({
    skin: pal.skin, skinDark, skinLight, cheekTint: skinLight,
    hairColor: pal.hair, eyeColor: '#1f1814', heavyLids: false, browThick: 3, mouth: 'calm',
    headWidth: 0.92, jawWidth: 0.84, noseWidth: 0.034,
  });
  faceMat.map = makePlayerFaceTexture(pal.skin, skinDark, skinLight, pal.hair, slotIndex);
  faceMat.needsUpdate = true;
  headGroup.position.set(0, 0.84, 0.01);
  torsoPivot.add(headGroup);

  const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.178, 16, 10), capMat);
  capDome.scale.set(1.00, 0.76, 1.05);
  capDome.position.set(0, 0.105, -0.008);
  headGroup.add(capDome);
  if (slotIndex % 2 === 0) {
    const visor = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), createPS1Material({ color: 0x12161c }));
    visor.scale.set(0.125, 0.014, 0.095);
    visor.position.set(0, 0.072, 0.18);
    visor.rotation.x = 0.14;
    const capPatch = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.014), trimMat);
    capPatch.position.set(0, 0.135, 0.162);
    headGroup.add(visor, capPatch);
  } else {
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.180, 0.178, 0.06, 10), trimMat);
    cuff.position.set(0, 0.092, -0.005);
    headGroup.add(cuff);
  }

  const makeArm = (side) => {
    const p = new THREE.Group();
    p.position.set(side * (torsoW * 0.56), 0.56, 0);
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(armR * 1.08, 12, 8), jacketMat);
    shoulder.scale.set(1, 1.15, 1);
    shoulder.position.y = -0.015;
    const upper = new THREE.Mesh(buildSculptedLimbGeometry(0.29, [
      [0, armR * 0.72, armR * 0.76, 0],
      [0.45, armR * 0.94, armR * 0.98, 0],
      [1, armR, armR * 1.02, 0],
    ], 12), jacketMat);
    upper.position.y = -0.15;
    const elbow = new THREE.Group();
    elbow.position.y = -0.285;
    elbow.rotation.x = -0.10;
    const joint = new THREE.Mesh(new THREE.SphereGeometry(armR * 0.73, 10, 8), jacketMat);
    const forearm = new THREE.Mesh(buildSculptedLimbGeometry(0.27, [
      [0, armR * 0.57, armR * 0.59, 0],
      [0.45, armR * 0.78, armR * 0.82, 0],
      [1, armR * 0.72, armR * 0.76, 0],
    ], 12), jacketMat);
    forearm.position.y = -0.13;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(armR * 0.62, armR * 0.61, 0.036, 12), jacketMat);
    cuff.position.y = -0.265;
    const hand = new THREE.Group();
    hand.position.y = -0.29;
    const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), skinMat);
    palm.scale.set(0.038, 0.058, 0.024);
    palm.position.y = -0.043;
    hand.add(palm);
    for (let i = 0; i < 4; i++) {
      const finger = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), skinMat);
      finger.scale.set(0.009, [0.031, 0.038, 0.036, 0.028][i], 0.010);
      finger.position.set((i - 1.5) * 0.016, -0.092, 0.003);
      finger.rotation.x = -0.16;
      hand.add(finger);
    }
    const thumb = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), skinMat);
    thumb.scale.set(0.014, 0.036, 0.014);
    thumb.position.set(-side * 0.036, -0.047, 0.012);
    thumb.rotation.z = -side * 0.35;
    hand.add(thumb);
    elbow.add(joint, forearm, cuff, hand);
    p.add(shoulder, upper, elbow);
    torsoPivot.add(p);
    return p;
  };
  const leftArmPivot = makeArm(-1);
  const rightArmPivot = makeArm(1);

  // Visible carried Handover Packet mesh in right hand (shown when carrying Stage 1-3 documents!)
  const carryDocProp = new THREE.Group();
  const cCover = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.30, 0.025), createPS1Material({ color: 0xdcb464 }));
  const cBand = new THREE.Mesh(new THREE.BoxGeometry(0.246, 0.065, 0.028), createPS1Material({ color: 0xc42b2b }));
  carryDocProp.add(cCover, cBand);
  carryDocProp.position.set(0.02, -0.60, 0.09);
  carryDocProp.rotation.set(-0.45, 0.18, 0);
  carryDocProp.visible = false;
  rightArmPivot.add(carryDocProp);

  const makeLeg = (side) => {
    const p = new THREE.Group();
    p.position.set(side * (torsoW * 0.25), 0.86, 0);
    const hipCap = new THREE.Mesh(new THREE.SphereGeometry(legR * 1.02, 12, 8), pantsMat);
    hipCap.position.y = -0.02;
    const thigh = new THREE.Mesh(buildSculptedLimbGeometry(0.40, [
      [0, legR * 0.76, legR * 0.80, 0],
      [0.55, legR * 1.02, legR * 1.08, 0],
      [1, legR * 1.08, legR * 1.12, 0],
    ], 12), pantsMat);
    thigh.position.y = -0.195;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(legR * 0.76, 12, 8), pantsMat);
    knee.position.y = -0.39;
    const calf = new THREE.Mesh(buildSculptedLimbGeometry(0.39, [
      [0, legR * 0.70, legR * 0.74, 0],
      [0.50, legR * 0.88, legR * 0.93, -0.008],
      [1, legR * 0.76, legR * 0.80, 0],
    ], 12), pantsMat);
    calf.position.y = -0.595;
    const shoe = new THREE.Group();
    shoe.position.set(0, -0.815, 0.035);
    const upper = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), shoeMat);
    upper.scale.set(0.068, 0.061, 0.139);
    upper.position.set(0, 0.012, 0.028);
    const sole = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 6), createPS1Material({ color: 0x101114 }));
    sole.scale.set(0.069, 0.023, 0.14);
    sole.position.set(0, -0.029, 0.029);
    shoe.add(upper, sole);
    p.add(hipCap, thigh, knee, calf, shoe);
    rig.add(p);
    return p;
  };
  const leftLegPivot = makeLeg(-1);
  const rightLegPivot = makeLeg(1);

  // Compact nearby nameplate sprite (faded/hidden when far away — never clutters screen!)
  const nameCanvas = document.createElement('canvas');
  nameCanvas.width = 256;
  nameCanvas.height = 56;
  const nameTex = new THREE.CanvasTexture(nameCanvas);
  nameTex.magFilter = THREE.NearestFilter;
  nameTex.minFilter = THREE.NearestFilter;
  nameTex.generateMipmaps = false;

  const drawLabel = (text, statusTag = '') => {
    const ctx = nameCanvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 56);
    const label = statusTag ? `${text} [${statusTag}]` : text;
    ctx.fillStyle = 'rgba(8, 12, 16, 0.76)';
    ctx.fillRect(10, 8, 236, 40);
    ctx.strokeStyle = pal.badge;
    ctx.lineWidth = 2;
    ctx.strokeRect(11, 9, 234, 38);
    ctx.fillStyle = '#eef4f8';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.slice(0, 18), 128, 29);
    nameTex.needsUpdate = true;
  };
  drawLabel(displayName);

  const labelMat = new THREE.SpriteMaterial({ map: nameTex, transparent: true, opacity: 0.9, depthTest: true });
  const labelSprite = new THREE.Sprite(labelMat);
  labelSprite.scale.set(0.84, 0.19, 1);
  labelSprite.position.set(0, 1.98, 0);
  root.add(labelSprite);

  rig.scale.setScalar(1.74 / 1.82);

  return {
    root,
    rig,
    parts: { torsoPivot, headGroup, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot },
    carryDocProp,
    labelSprite,
    labelMat,
    updateLabel: drawLabel,
    accentCss: pal.badge,
    height: 1.74,
    isPlayerAvatar: true,
  };
}

/**
 * Unobtrusive First-Person Held Handover Folder Mesh attached to the local camera
 * while carrying the Evening Update Handover documents (Stage 1 -> Stage 3).
 */
export function createFirstPersonDocRig() {
  const g = new THREE.Group();
  const folder = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.018), createPS1Material({ color: 0xdcb464 }));
  const page = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.215, 0.010), createPS1Material({ color: 0xf4f0e4 }));
  page.position.z = 0.012;
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.184, 0.045, 0.022), createPS1Material({ color: 0xc42b2b }));
  band.position.y = 0.02;
  const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.24, 0.085), createPS1Material({ color: 0x233248 }));
  sleeve.position.set(0.09, -0.17, 0.04);
  sleeve.rotation.z = 0.22;
  g.add(folder, page, band, sleeve);
  g.position.set(0.28, -0.25, -0.44);
  g.rotation.set(-0.32, -0.35, 0.12);
  g.visible = false;
  return g;
}

/**
 * Builds an independent flying 3D Budgee model for the ENRAGED DAVUD special event
 * (or a neutral blank geometric glider placeholder in Developer Testing Mode).
 */
export function createIndependentBudgeeModel(blankMode = false) {
  if (blankMode) {
    const root = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0x78b88a });
    const wingMat = new THREE.MeshLambertMaterial({ color: 0xd0d6de });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), mat);
    body.scale.set(0.9, 0.9, 1.3);
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.14), wingMat);
    wingL.position.set(-0.16, 0.02, 0);
    const wingR = wingL.clone();
    wingR.position.x = 0.16;
    root.add(body, wingL, wingR);

    const lblTex = makeCanvasTexture(256, 64, (ctx, w, h) => {
      ctx.fillStyle = 'rgba(14,20,28,0.88)';
      ctx.fillRect(6, 10, w - 12, h - 20);
      ctx.strokeStyle = '#78b88a';
      ctx.lineWidth = 3;
      ctx.strokeRect(8, 12, w - 16, h - 24);
      ctx.fillStyle = '#e8f8ec';
      ctx.font = 'bold 22px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BUDGEE [RUSH]', w / 2, h / 2 + 1);
    });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: lblTex, transparent: true, depthTest: false }));
    sp.scale.set(1.0, 0.25, 1);
    sp.position.set(0, 0.36, 0);
    root.add(sp);
    return { root, wingL, wingR, headPivot: body, isPlaceholder: true };
  }

  const p = buildDavudBudgee();
  p.group.scale.setScalar(1.38);
  const root = new THREE.Group();
  root.add(p.group);
  return { root, wingL: p.wingL, wingR: p.wingR, headPivot: p.headPivot, isPlaceholder: false };
}

/**
 * Builds the VINCENT LIEW 2F Bathroom Easter Egg Character Model!
 * Based directly on the supplied reference photo: lean build, short clean undercut sides
 * with textured forward-swept black fringe, thick dark brows, thin gold chain,
 * holding a cream smartphone with MagSafe ring while sitting on the 2F Bathroom toilet in Day Shift,
 * plus non-graphic theatrical campy PS1 stage-prop knife & pixelated red floor tile for Night Shift.
 */
export function createVincentLiewModel() {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const skinHex = '#d4aa88';
  const skinDark = '#9d7458';
  const skinLight = '#e8c4a4';
  const hairHex = '#141316';

  const skinMat   = createPS1Material({ color: skinHex });
  const shirtMat  = createPS1Material({ color: 0xbac0c8 }); // Casual heather grey tee
  const shortsMat = createPS1Material({ color: 0x20242c }); // Dark athletic shorts
  const hairMat   = createPS1Material({ color: hairHex });
  const goldMat   = createPS1Material({ color: 0xd9b24c });
  const shoeMat   = createPS1Material({ color: 0x2f333a });

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.86, 0);
  rig.add(torsoPivot);

  // Lean athletic torso
  const torsoGeo = new THREE.CylinderGeometry(0.195, 0.165, 0.62, 8);
  torsoGeo.scale(1, 1, 0.56);
  const torsoMesh = new THREE.Mesh(torsoGeo, shirtMat);
  torsoMesh.position.y = 0.32;
  torsoPivot.add(torsoMesh);

  // Thin gold necklace chain + tiny pendant (matches reference photo!)
  const chain = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.008, 6, 12), goldMat);
  chain.rotation.x = Math.PI * 0.44;
  chain.position.set(0, 0.61, 0.04);
  torsoPivot.add(chain);
  const pendant = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.032, 0.012), goldMat);
  pendant.position.set(0, 0.535, 0.115);
  torsoPivot.add(pendant);

  // Sculpted head with clean jawline, strong brows, expressive eyes
  const { headGroup } = buildSculptedHumanHead({
    skin: skinHex, skinDark, skinLight, cheekTint: '#cc9780',
    hairColor: hairHex, eyeColor: '#1e1510', heavyLids: false, browThick: 4, mouth: 'slight_smirk',
    headWidth: 0.90, jawWidth: 0.80, noseWidth: 0.034,
  });
  headGroup.position.set(0, 0.83, 0.01);
  torsoPivot.add(headGroup);

  // Signature undercut sides + voluminous textured black top & swept fringe!
  const topHair = new THREE.Mesh(new THREE.SphereGeometry(0.172, 10, 8), hairMat);
  topHair.scale.set(0.98, 0.72, 1.06);
  topHair.position.set(0, 0.125, 0.0);
  headGroup.add(topHair);
  const fringePuffs = [
    [-0.08, 0.12, 0.13, 0.056], [0.0, 0.135, 0.145, 0.062],
    [ 0.08, 0.125, 0.13, 0.058], [0.12, 0.11, 0.07, 0.050],
    [-0.11, 0.11, 0.07, 0.050], [0.0, 0.14, -0.09, 0.072],
  ];
  fringePuffs.forEach(([x, y, z, r]) => {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), hairMat);
    m.scale.set(1.05, 0.75, 0.85);
    m.position.set(x, y, z);
    headGroup.add(m);
  });

  // Short-sleeved arms
  const makeArm = (side) => {
    const p = new THREE.Group();
    p.position.set(side * 0.225, 0.56, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.048, 0.22, 7), shirtMat);
    sleeve.position.y = -0.11;
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.34, 7), skinMat);
    fore.position.y = -0.37;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.095, 0.060), skinMat);
    hand.position.y = -0.57;
    p.add(sleeve, fore, hand);
    torsoPivot.add(p);
    return p;
  };
  const leftArmPivot = makeArm(-1);
  const rightArmPivot = makeArm(1);

  // Cream smartphone with MagSafe ring held in right hand during Day Shift!
  const phoneMesh = new THREE.Group();
  const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.145, 0.014), createPS1Material({ color: 0xe6d8c3 }));
  const phoneRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.004, 5, 10), createPS1Material({ color: 0x625a52 }));
  phoneRing.position.z = -0.009;
  const phoneScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.066, 0.132),
    createPS1Material({ color: 0x8ad0ff, emissive: 0x4ca2e0, emissiveIntensity: 0.65 })
  );
  phoneScreen.position.z = 0.008;
  phoneMesh.add(phoneBody, phoneRing, phoneScreen);
  phoneMesh.position.set(0.01, -0.56, 0.055);
  phoneMesh.rotation.x = -0.35;
  rightArmPivot.add(phoneMesh);

  // Pelvis/hips seat cap so bent sitting pose never leaves a gap between torso & thighs!
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.142, 0.14, 8), shortsMat);
  pelvis.scale.set(1.06, 1, 0.72);
  pelvis.position.set(0, 0.83, 0.01);
  rig.add(pelvis);

  // Articulated Athletic Shorts + Thigh + Real Knee Joint + Calf + Slides (natural bent toilet-sitting posture!)
  const makeLeg = (side) => {
    const thighPivot = new THREE.Group();
    thighPivot.position.set(side * 0.105, 0.85, 0.01);

    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.40, 8), shortsMat);
    sh.position.y = -0.19;
    thighPivot.add(sh);

    // Articulated Knee Joint at end of thigh (y = -0.39) so lower legs bend naturally downward over toilet rim!
    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.39, 0);
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.058, 7, 6), skinMat);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.044, 0.45, 7), skinMat);
    calf.position.y = -0.225;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.065, 0.21), shoeMat);
    foot.position.set(0, -0.465, 0.055);
    kneePivot.add(kneeCap, calf, foot);
    thighPivot.add(kneePivot);

    rig.add(thighPivot);
    return { thighPivot, kneePivot };
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  const leftLegPivot = leftLeg.thighPivot;
  const rightLegPivot = rightLeg.thighPivot;
  const leftKneePivot = leftLeg.kneePivot;
  const rightKneePivot = rightLeg.kneePivot;

  // === NON-GRAPHIC THEATRICAL NIGHT SHIFT PROP ATTACHMENTS (Hidden during Day Shift!) ===
  // Campy exaggerated PS1 stage-prop kitchen knife perched upright on chest shirt
  const knifeProp = new THREE.Group();
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.24, 0.012),
    createPS1Material({ color: 0xd0d8e0, emissive: 0x20252a, emissiveIntensity: 0.25 })
  );
  blade.position.y = 0.08;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.025, 0.028), createPS1Material({ color: 0x484d54 }));
  guard.position.y = 0.20;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.14, 0.032), createPS1Material({ color: 0x1e1818 }));
  handle.position.y = 0.28;
  knifeProp.add(blade, guard, handle);
  knifeProp.rotation.x = Math.PI / 2; // Sticks straight up out of chest when lying flat on back!
  knifeProp.position.set(0.02, 0.38, 0.12);
  knifeProp.visible = false;
  torsoPivot.add(knifeProp);

  // Stylized low-poly PS1 pixelated crimson comic-horror floor puddle tile beneath body (non-graphic!)
  const puddleTex = makeCanvasTexture(32, 32, (ctx) => {
    ctx.clearRect(0, 0, 32, 32);
    ctx.fillStyle = '#7a1216';
    ctx.fillRect(6, 6, 20, 20);
    ctx.fillRect(3, 10, 26, 12);
    ctx.fillRect(10, 3, 12, 26);
    ctx.fillStyle = '#9e1c20';
    ctx.fillRect(9, 9, 14, 14);
  });
  const puddleProp = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.35),
    createPS1Material({ map: puddleTex, transparent: true })
  );
  puddleProp.rotation.x = -Math.PI / 2;
  puddleProp.position.set(0, 0.018, -0.35);
  puddleProp.visible = false;
  root.add(puddleProp);

  rig.scale.setScalar(1.74 / 1.82);

  return {
    root,
    rig,
    parts: { torsoPivot, headGroup, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, leftKneePivot, rightKneePivot },
    budgee: null,
    phoneMesh,
    knifeProp,
    puddleProp,
    height: 1.74,
  };
}

/**
 * Attaches or hides a character's removable Christmas hat accessory cleanly
 * without modifying the underlying character model. (Shorn never has a hat!)
 */
export function setChristmasHatVisible(model, visible) {
  if (!model || !model.christmasHat) return;
  model.christmasHat.visible = Boolean(visible);
  if (model.christmasHatBase) {
    model.christmasHat.position.copy(model.christmasHatBase.pos);
    model.christmasHat.rotation.copy(model.christmasHatBase.rot);
  }
}

/**
 * Analytical 2-Bone Sagittal-Plane Inverse Kinematics Solver for Canine Limbs.
 * Guarantees exact paw-to-ground contact with zero hyperextension snapping or foot sliding.
 * bendDir: +1 = foreleg (elbow bends backward -Z), -1 = hindleg (knee/stifle bends forward +Z).
 */
function solveCanineLegIK(dz, dy, L1, L2, bendDir) {
  const minD = Math.abs(L1 - L2) + 0.03;
  const maxD = L1 + L2 - 0.015;
  const rawD = Math.hypot(dz, dy);
  const d = Math.max(minD, Math.min(maxD, rawD));
  const baseAngle = Math.atan2(-dz, -dy); // In Three.js Rx: negative swings (0,-1,0) toward +Z!
  const cosA = Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
  const cosB = Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2)));
  const angA = Math.acos(cosA);
  const angB = Math.PI - Math.acos(cosB);
  const upperWorld = baseAngle + bendDir * angA;
  const lowerRel = -bendDir * angB;
  return { upperWorld, lowerRel };
}

/**
 * Evaluates exact zero-slide canine lateral walk paw target (z, y, pawFlex) for cycle fraction phi in [0, 1).
 * Duty factor beta = 0.68 matches Dog_Walking_Animation_Reference.mp4 (68% planted stance, 32% arc swing).
 */
function evalDogFootCycle(phi, strideLen, walkAmp, liftHeight) {
  const beta = 0.68;
  const f = ((phi % 1) + 1) % 1;
  const stanceSpan = strideLen * beta * walkAmp;
  if (f < beta) {
    // STANCE PHASE: Paw is firmly planted on ground (y = 0) and sweeps backward at EXACT -worldSpeed!
    const s = f / beta;
    const zOff = 0.5 * stanceSpan * (1.0 - 2.0 * s);
    return { zOff, yLift: 0.0, pawFlex: 0.0 };
  } else {
    // SWING PHASE: Paw lifts smoothly in a parabolic arc and reaches forward to next plant point!
    const w = (f - beta) / (1.0 - beta);
    const ease = w * w * (3.0 - 2.0 * w);
    const zOff = -0.5 * stanceSpan + stanceSpan * ease;
    const liftShape = Math.sin(w * Math.PI);
    const yLift = Math.pow(liftShape, 1.3) * liftHeight * walkAmp;
    // Slight wrist/ankle plantar flexion during lift-off & mid-swing, straightening before touchdown!
    const pawFlex = Math.sin(w * Math.PI) * 0.58 * walkAmp;
    return { zOff, yLift, pawFlex };
  }
}

/**
 * Full-Body Physically-Coupled Quadruped Canine Walk Driver for SHORN
 * Directly modelled after Dog_Walking_Animation_Reference.mp4:
 *   - 4-beat lateral gait sequence: LH (0.00) -> LF (0.25) -> RH (0.50) -> RF (0.75)
 *   - Analytical 2-bone IK locks all planted paws dead-flush to Y=0 with ZERO foot sliding
 *   - Coordinated pelvis & shoulder heave, lateral weight shift, spine pitch/yaw undulation,
 *     counter-bobbing head carriage, and subtle tail counter-sway!
 */
function animateShornQuadruped(model, cycleU, time, extra = null) {
  const p = model.parts;
  const walkAmp = Math.max(0, Math.min(1, extra?.walkAmp ?? 1.0));
  const crouchAmt = Math.max(0, Math.min(1, extra?.crouch ?? 0.0));
  const headYaw = extra?.headYaw ?? 0.0;
  const headRoll = extra?.headRoll ?? 0.0;
  const headPitchExtra = extra?.headPitch ?? 0.0;
  const jawOpen = extra?.jawOpen ?? (0.08 + Math.max(0, Math.sin(time * 2.2) * 0.08));

  const u = ((cycleU % 1) + 1) % 1;
  const tau = u * Math.PI * 2;

  // Whole-body coupled weight shifts & vertical double-bounce heave (observed in front/rear/side ref views!)
  const hipHeave = Math.cos(tau * 2.0 - 0.55) * 0.026 * walkAmp;
  const chestHeave = Math.cos(tau * 2.0 + 0.55) * 0.024 * walkAmp;
  const lateralSway = Math.sin(tau) * 0.032 * walkAmp;
  const bodyRoll = -Math.sin(tau) * 0.055 * walkAmp;
  const spineYaw = Math.sin(tau) * 0.075 * walkAmp;
  const breath = Math.sin(time * 2.1) * 0.012;

  const basePelvisY = 0.83 - crouchAmt * 0.14 + hipHeave + breath * 0.5;
  const spinePitch = 1.50 + (hipHeave - chestHeave) * 0.65 + crouchAmt * 0.06; // ~86° horizontal canine spine!
  const midFlex = (chestHeave - hipHeave) * 0.75 + Math.sin(tau * 2.0) * 0.035 * walkAmp;

  model.rig.position.set(0, 0, 0);
  model.rig.rotation.set(0, 0, 0);

  // Pelvis sits cleanly at rear (-0.37m), chest/shoulders reach forward (+0.37m)!
  p.pelvisGroup.position.set(lateralSway, basePelvisY, -0.37);
  p.pelvisGroup.rotation.set(spinePitch, -spineYaw * 0.5, bodyRoll);

  p.torsoPivot.position.set(0, 0.38, 0);
  p.torsoPivot.rotation.set(midFlex, spineYaw, -bodyRoll * 0.45);

  // Compute exact instantaneous sagittal joint positions in rig space so IK stays dead-accurate!
  const hipZ = -0.37;
  const hipY = basePelvisY;
  const totalChestPitch = spinePitch + midFlex;
  const shZ = hipZ + 0.38 * Math.sin(spinePitch) + 0.36 * Math.sin(totalChestPitch) + 0.03 * Math.cos(totalChestPitch);
  const shY = hipY + 0.38 * Math.cos(spinePitch) + 0.36 * Math.cos(totalChestPitch) - 0.03 * Math.sin(totalChestPitch);

  // Lateral 4-beat canine gait phase offsets: LH=0.00, LF=0.25, RH=0.50, RF=0.75
  const pawSoleY = 0.032;
  const liftH = 0.17;
  const fLH = evalDogFootCycle(u + 0.00, SHORN_STRIDE_LENGTH, walkAmp, liftH);
  const fLF = evalDogFootCycle(u + 0.25, SHORN_STRIDE_LENGTH, walkAmp, liftH);
  const fRH = evalDogFootCycle(u + 0.50, SHORN_STRIDE_LENGTH, walkAmp, liftH);
  const fRF = evalDogFootCycle(u + 0.75, SHORN_STRIDE_LENGTH, walkAmp, liftH);

  // Natural stance home offsets relative to hip & shoulder (slightly swept back on hindlegs, right under shoulders on forelegs!)
  const hindHomeZ = hipZ - 0.07;
  const foreHomeZ = shZ + 0.04;

  // Compensate subtle hip/shoulder Z displacement from natural spine yaw so planted paws stay 100% locked to ground!
  const hipYawDz = 0.16 * Math.sin(-spineYaw * 0.5);
  const shYawDz  = 0.23 * Math.sin(spineYaw * 0.5);

  // Solve 2-Bone IK for all 4 limbs (with per-side yaw compensation -> near-zero stance sliding!)
  const ikLH = solveCanineLegIK((hindHomeZ + fLH.zOff) - (hipZ + hipYawDz), (pawSoleY + fLH.yLift) - hipY, 0.50, 0.50, -1);
  const ikRH = solveCanineLegIK((hindHomeZ + fRH.zOff) - (hipZ - hipYawDz), (pawSoleY + fRH.yLift) - hipY, 0.50, 0.50, -1);
  const ikLF = solveCanineLegIK((foreHomeZ + fLF.zOff) - (shZ  + shYawDz),  (pawSoleY + fLF.yLift) - shY,  0.48, 0.48, +1);
  const ikRF = solveCanineLegIK((foreHomeZ + fRF.zOff) - (shZ  - shYawDz),  (pawSoleY + fRF.yLift) - shY,  0.48, 0.48, +1);

  // Apply Hindlimb IK (subtracting pelvis pitch)
  p.leftLegPivot.rotation.set(ikLH.upperWorld - spinePitch, 0, -bodyRoll * 0.6);
  p.leftKneePivot.rotation.set(ikLH.lowerRel, 0, 0);
  p.leftHindPawPivot.rotation.set(-(ikLH.upperWorld + ikLH.lowerRel) + fLH.pawFlex, 0, 0);

  p.rightLegPivot.rotation.set(ikRH.upperWorld - spinePitch, 0, -bodyRoll * 0.6);
  p.rightKneePivot.rotation.set(ikRH.lowerRel, 0, 0);
  p.rightHindPawPivot.rotation.set(-(ikRH.upperWorld + ikRH.lowerRel) + fRH.pawFlex, 0, 0);

  // Apply Forelimb IK (subtracting total chest pitch)
  p.leftArmPivot.rotation.set(ikLF.upperWorld - totalChestPitch, 0, -bodyRoll * 0.4);
  p.leftElbowPivot.rotation.set(ikLF.lowerRel, 0, 0);
  p.leftFrontPawPivot.rotation.set(-(ikLF.upperWorld + ikLF.lowerRel) + fLF.pawFlex, 0, 0);

  p.rightArmPivot.rotation.set(ikRF.upperWorld - totalChestPitch, 0, -bodyRoll * 0.4);
  p.rightElbowPivot.rotation.set(ikRF.lowerRel, 0, 0);
  p.rightFrontPawPivot.rotation.set(-(ikRF.upperWorld + ikRF.lowerRel) + fRF.pawFlex, 0, 0);

  // Counter-bobbing canine neck & upright world-aligned head carriage!
  const headBob = -Math.cos(tau * 2.0 + 0.7) * 0.055 * walkAmp;
  p.neckPivot.rotation.set(-totalChestPitch + headBob, -spineYaw * 0.45, -bodyRoll * 0.5);
  p.headGroup.rotation.set(0.06 + headPitchExtra - headBob * 0.4, headYaw, headRoll);
  if (p.jawGroup) p.jawGroup.rotation.x = jawOpen;

  // Shaggy wolf tail gently sways opposite pelvis roll
  if (p.tailPivot) {
    p.tailPivot.rotation.set(-0.65 + Math.cos(tau * 2.0) * 0.08 * walkAmp, Math.sin(tau) * 0.24 * walkAmp, 0);
  }
}

/**
 * Smoothly blends any animatronic character into a distinctive, unsettling stationary
 * Night Shift CCTV pose when observed on the active security camera feed!
 * blend in [0 .. 1]: 0 = normal live animation, 1 = completely still deliberate pose.
 */
export function blendIntoCCTVPose(model, charId, blend, inVent = false) {
  if (!model || blend <= 0.001) return;
  const b = Math.max(0, Math.min(1, blend));
  const lerp = (cur, tgt) => cur + (tgt - cur) * b;
  const lerpEuler = (e, tx, ty, tz) => {
    if (!e) return;
    e.set(lerp(e.x, tx), lerp(e.y, ty), lerp(e.z, tz));
  };

  const p = model.parts;

  // Placeholder blank models in Developer Mode get a clean neutral freeze pose
  if (model.isPlaceholder) {
    lerpEuler(p.leftLegPivot?.rotation, 0, 0, 0);
    lerpEuler(p.rightLegPivot?.rotation, 0, 0, 0);
    lerpEuler(p.leftArmPivot?.rotation, -0.18, 0, 0.08);
    lerpEuler(p.rightArmPivot?.rotation, -0.18, 0, -0.08);
    lerpEuler(p.torsoPivot?.rotation, 0.04, 0, 0);
    lerpEuler(p.headGroup?.rotation, 0, 0, 0);
    return;
  }

  if (charId === 'shorn' && model.isShorn) {
    const fb = model.shornFormBlend ?? 0;
    if (fb >= 0.5) {
      // SHORN FORM B (UPRIGHT REFERENCE 4) CCTV POSE:
      // Towering pitch-black hunched monolith leaning toward the lens, wide crimson diamond
      // head & spiky black tendrils cocked sharply sideways, staring hollow-eyed into the camera!
      model.rig.position.set(0, lerp(model.rig.position.y, 0), 0);
      lerpEuler(model.rig.rotation, 0, 0, 0);
      p.pelvisGroup.position.set(
        lerp(p.pelvisGroup.position.x, 0),
        lerp(p.pelvisGroup.position.y, 0.96),
        lerp(p.pelvisGroup.position.z, 0)
      );
      lerpEuler(p.pelvisGroup.rotation, 0.06, 0, 0);
      lerpEuler(p.torsoPivot.rotation, 0.18, 0.08, 0.09);
      lerpEuler(p.neckPivot.rotation, 0.20, 0.0, -0.06);
      lerpEuler(p.headGroup.rotation, -0.24, -0.06, 0.30);

      lerpEuler(p.leftLegPivot.rotation, -0.18, 0, 0.06);
      lerpEuler(p.leftKneePivot.rotation, 0.36, 0, 0);
      lerpEuler(p.leftHindPawPivot.rotation, -0.18, 0, 0);
      lerpEuler(p.rightLegPivot.rotation, -0.22, 0, -0.06);
      lerpEuler(p.rightKneePivot.rotation, 0.42, 0, 0);
      lerpEuler(p.rightHindPawPivot.rotation, -0.20, 0, 0);

      lerpEuler(p.leftArmPivot.rotation, -0.28, 0, 0.22);
      lerpEuler(p.leftElbowPivot.rotation, -0.32, 0, 0);
      lerpEuler(p.leftFrontPawPivot.rotation, 0.14, 0, 0);
      lerpEuler(p.rightArmPivot.rotation, -0.36, 0, -0.24);
      lerpEuler(p.rightElbowPivot.rotation, -0.34, 0, 0);
      lerpEuler(p.rightFrontPawPivot.rotation, 0.14, 0, 0);
      return;
    }

    // SHORN FORM A (QUADRUPED LAMB) CCTV POSE: Low predatory four-legged wolf crouch, lamb hood cocked sharply sideways,
    // jaw cracked wide open showing fangs, staring straight into the camera lens!
    const tmpPose = {
      rigY: 0,
      pelvisX: 0, pelvisY: 0.68, pelvisZ: -0.37,
      pelvisRot: [1.56, 0, 0.06],
      torsoRot: [0.06, 0, -0.04],
      neckRot: [-1.52, 0, -0.04],
      headRot: [-0.14, 0.0, 0.36],
      jawX: 0.40,
    };
    // Solve stationary crouched IK target cleanly then blend from current joints!
    const hipY = tmpPose.pelvisY;
    const shY = hipY + 0.74 * Math.cos(1.56);
    const ikLH = solveCanineLegIK(-0.12, 0.032 - hipY, 0.50, 0.50, -1);
    const ikRH = solveCanineLegIK(-0.04, 0.032 - hipY, 0.50, 0.50, -1);
    const ikLF = solveCanineLegIK( 0.14, 0.032 - shY,  0.48, 0.48, +1);
    const ikRF = solveCanineLegIK( 0.08, 0.032 - shY,  0.48, 0.48, +1);

    model.rig.position.y = lerp(model.rig.position.y, tmpPose.rigY);
    p.pelvisGroup.position.set(
      lerp(p.pelvisGroup.position.x, tmpPose.pelvisX),
      lerp(p.pelvisGroup.position.y, tmpPose.pelvisY),
      lerp(p.pelvisGroup.position.z, tmpPose.pelvisZ)
    );
    lerpEuler(p.pelvisGroup.rotation, ...tmpPose.pelvisRot);
    lerpEuler(p.torsoPivot.rotation, ...tmpPose.torsoRot);
    lerpEuler(p.neckPivot.rotation, ...tmpPose.neckRot);
    lerpEuler(p.headGroup.rotation, ...tmpPose.headRot);
    if (p.jawGroup) p.jawGroup.rotation.x = lerp(p.jawGroup.rotation.x, tmpPose.jawX);

    lerpEuler(p.leftLegPivot.rotation, ikLH.upperWorld - 1.56, 0, 0.08);
    lerpEuler(p.leftKneePivot.rotation, ikLH.lowerRel, 0, 0);
    lerpEuler(p.leftHindPawPivot.rotation, -(ikLH.upperWorld + ikLH.lowerRel), 0, 0);
    lerpEuler(p.rightLegPivot.rotation, ikRH.upperWorld - 1.56, 0, -0.08);
    lerpEuler(p.rightKneePivot.rotation, ikRH.lowerRel, 0, 0);
    lerpEuler(p.rightHindPawPivot.rotation, -(ikRH.upperWorld + ikRH.lowerRel), 0, 0);

    lerpEuler(p.leftArmPivot.rotation, ikLF.upperWorld - 1.62, 0, 0.14);
    lerpEuler(p.leftElbowPivot.rotation, ikLF.lowerRel, 0, 0);
    lerpEuler(p.leftFrontPawPivot.rotation, -(ikLF.upperWorld + ikLF.lowerRel), 0, 0);
    lerpEuler(p.rightArmPivot.rotation, ikRF.upperWorld - 1.62, 0, -0.14);
    lerpEuler(p.rightElbowPivot.rotation, ikRF.lowerRel, 0, 0);
    lerpEuler(p.rightFrontPawPivot.rotation, -(ikRF.upperWorld + ikRF.lowerRel), 0, 0);
    return;
  }

  // Human coworker animatronics — each has its own unmistakable eerie CCTV pose!
  let pose;
  if (charId === 'rohan') {
    // ROHAN: Eerie forward waist lean, right arm slowly reaching out toward the surveillance lens, head cocked sharply right!
    pose = {
      rigY: 0, rigRot: [0, 0, 0],
      torso: [0.22, -0.12, 0.05],
      head: [-0.24, 0.12, -0.34],
      lArm: [0.08, 0, 0.08],
      rArm: [-1.28, -0.10, -0.14],
      lLeg: [-0.08, 0, 0.05],
      rLeg: [0.10, 0, -0.05],
    };
  } else if (charId === 'bailey') {
    // BAILEY: Wide planted intimidating stance, arms slightly flared out, chin tucked peering up from under bucket hat brim!
    pose = {
      rigY: 0, rigRot: [0, 0, 0],
      torso: [-0.06, 0.0, 0.0],
      head: [0.24, 0.0, 0.08],
      lArm: [-0.14, 0, 0.30],
      rArm: [-0.14, 0, -0.30],
      lLeg: [0.0, 0, 0.12],
      rLeg: [0.0, 0, -0.12],
    };
  } else if (charId === 'davud') {
    // DAVUD: Body turned 3/4 with head snapped sharply straight at the camera, left hand raised presenting his grinning Budgee!
    pose = {
      rigY: 0, rigRot: [0, 0, 0],
      torso: [0.04, 0.34, 0.0],
      head: [-0.08, -0.34, 0.18],
      lArm: [-1.15, 0.22, 0.26],
      rArm: [0.12, 0, -0.10],
      lLeg: [0.06, 0, 0.06],
      rLeg: [-0.06, 0, -0.06],
    };
  } else if (charId === 'arkin') {
    if (inVent) {
      // ARKIN (INSIDE VENT): Claustrophobic braced vent crouch staring straight down the shaft lens!
      pose = {
        rigY: 0.38, rigRot: [Math.PI * 0.43, 0, 0],
        torso: [0.08, 0, 0],
        head: [-1.05, 0.0, -0.22],
        lArm: [-1.52, 0, 0.34],
        rArm: [-1.10, 0, -0.22],
        lLeg: [0.28, 0, 0.10],
        rLeg: [0.42, 0, -0.10],
      };
    } else {
      // ARKIN (HALLWAY/ROOM): Tense low predatory hunch peering coldly over his glasses!
      pose = {
        rigY: -0.14, rigRot: [0, 0, 0],
        torso: [0.36, 0.08, -0.04],
        head: [-0.36, -0.08, 0.20],
        lArm: [-0.62, 0, 0.24],
        rArm: [-0.54, 0, -0.24],
        lLeg: [-0.28, 0, 0.10],
        rLeg: [-0.24, 0, -0.10],
      };
    }
  } else {
    // SANJAY: Unnaturally rigid ramrod-straight silent posture, arms pinned dead still at sides, chin up under shadowed bangs!
    pose = {
      rigY: 0, rigRot: [0, 0, 0],
      torso: [-0.05, 0.0, 0.0],
      head: [-0.15, 0.06, -0.14],
      lArm: [0.08, 0, 0.02],
      rArm: [0.08, 0, -0.02],
      lLeg: [0.0, 0, 0.02],
      rLeg: [0.0, 0, -0.02],
    };
  }

  model.rig.position.y = lerp(model.rig.position.y, pose.rigY);
  lerpEuler(model.rig.rotation, ...pose.rigRot);
  lerpEuler(p.torsoPivot.rotation, ...pose.torso);
  lerpEuler(p.headGroup.rotation, ...pose.head);
  lerpEuler(p.leftArmPivot.rotation, ...pose.lArm);
  lerpEuler(p.rightArmPivot.rotation, ...pose.rArm);
  lerpEuler(p.leftLegPivot.rotation, ...pose.lLeg);
  lerpEuler(p.rightLegPivot.rotation, ...pose.rLeg);

  // Freeze Davud's Budgee dead-still staring straight into the CCTV camera too!
  if (model.budgee) {
    lerpEuler(model.budgee.headPivot.rotation, -0.05, -0.22, 0.10);
    model.budgee.wingL.rotation.z = lerp(model.budgee.wingL.rotation.z, 0.26);
    model.budgee.wingR.rotation.z = lerp(model.budgee.wingR.rotation.z, -0.26);
  }
}

/**
 * Full-Body Dual-Form Animation & Smooth Bidirectional Transformation Driver for SHORN.
 *
 * Smoothly transitions Shorn between:
 *   - formBlend = 0.0 -> FORM A: Quadruped Lamb/Wolf (1F hallways & Opening Road, zero-slide 2-bone IK gait)
 *   - formBlend = 1.0 -> FORM B: Towering Upright Analog-Horror Monolith (Reference 4 crimson diamond head,
 *                                spiky tendrils, hunched pitch-black shoulders — 2F & approaching/at Security Office!)
 */
function animateShornDualForm(model, mode, time, phase, nightMode, extra = null) {
  const p = model.parts;
  const isJumpscare = mode === 'jumpscare';
  const rawBlend = isJumpscare
    ? 1.0
    : Math.max(0, Math.min(1, extra?.formBlend ?? model.shornFormBlend ?? 0));
  model.shornFormBlend = rawBlend;

  // Smoothstepped physical transformation weight [0 -> 1]
  const fb = rawBlend * rawBlend * (3 - 2 * rawBlend);

  // Organic cross-scale of Form A (lamb wool/skull/tail) vs Form B (pitch-black cloak + Ref 4 crimson diamond head)
  const lambT = Math.max(0, Math.min(1, (0.62 - fb) / 0.47));
  const lambScale = lambT * lambT * (3 - 2 * lambT);
  const upT = Math.max(0, Math.min(1, (fb - 0.30) / 0.48));
  const upScale = upT * upT * (3 - 2 * upT);

  if (p.lambPeltGroup) {
    p.lambPeltGroup.visible = lambScale > 0.015;
    p.lambPeltGroup.scale.setScalar(Math.max(0.001, lambScale));
  }
  if (p.lambVisualHead) {
    p.lambVisualHead.visible = lambScale > 0.015;
    p.lambVisualHead.scale.setScalar(Math.max(0.001, lambScale));
  }
  if (p.tailPivot) {
    p.tailPivot.visible = lambScale > 0.015;
    p.tailPivot.scale.setScalar(Math.max(0.001, lambScale));
  }
  if (p.uprightCloakGroup) {
    p.uprightCloakGroup.visible = upScale > 0.015;
    p.uprightCloakGroup.scale.setScalar(Math.max(0.001, upScale));
  }
  if (p.uprightHeadGroup) {
    p.uprightHeadGroup.visible = upScale > 0.015;
    p.uprightHeadGroup.scale.setScalar(Math.max(0.001, upScale));
  }

  // Helper to evaluate Form A quadruped pose cleanly
  const evalQuadruped = () => {
    if (mode === 'shorn_dog_walk' || mode === 'shorn_road_crawl') {
      animateShornQuadruped(model, phase, time, extra);
    } else if (mode === 'walk') {
      animateShornQuadruped(model, phase / (Math.PI * 2), time, {
        walkAmp: 1.0,
        crouch: 0.08,
        headYaw: Math.sin(phase * 0.5) * 0.12,
        headRoll: Math.sin(phase * 0.5) * 0.08,
      });
    } else {
      const twitch = nightMode && !model.isPlaceholder && Math.sin(time * 9.3 + phase) > 0.96
        ? (Math.random() - 0.5) * 0.22
        : 0;
      animateShornQuadruped(model, 0.0, time, {
        walkAmp: 0.0,
        crouch: mode === 'crawl' ? 0.35 : 0.12,
        headYaw: Math.sin(time * 0.65 + phase) * 0.18,
        headRoll: twitch,
      });
    }
  };

  // Fast path: pure Form A Quadruped Lamb (100% untouched zero-slide canine IK!)
  if (fb <= 0.001) {
    evalQuadruped();
    return;
  }

  // Compute Form B Upright pose parameters
  let upPelvisPos, upPelvisRot, upTorsoRot, upNeckRot, upHeadRot;
  let upLLeg, upLKnee, upLPaw, upRLeg, upRKnee, upRPaw;
  let upLArm, upLElbow, upLFPaw, upRArm, upRElbow, upRFPaw;

  const horrorAnim = nightMode && !model.isPlaceholder;

  if (isJumpscare) {
    const shake = Math.sin(time * 38) * 0.26;
    upPelvisPos = [0, 0.98, 0];
    upPelvisRot = [0.04, 0, 0];
    upTorsoRot = [0.10, 0, 0];
    upNeckRot = [0.10, 0, 0];
    upHeadRot = [(Math.random() - 0.5) * 0.20, (Math.random() - 0.5) * 0.16, (Math.random() - 0.5) * 0.34];
    upLLeg = [-0.12, 0, 0.06]; upLKnee = [0.24, 0, 0]; upLPaw = [-0.12, 0, 0];
    upRLeg = [-0.12, 0, -0.06]; upRKnee = [0.24, 0, 0]; upRPaw = [-0.12, 0, 0];
    upLArm = [-1.78 + shake, 0, 0.26]; upLElbow = [-0.30, 0, 0]; upLFPaw = [0.12, 0, 0];
    upRArm = [-1.78 - shake, 0, -0.26]; upRElbow = [-0.30, 0, 0]; upRFPaw = [0.12, 0, 0];
  } else if (mode === 'walk') {
    // Towering heavy bipedal stalking gait (Reference 4 monolith advancing!)
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const lHipX = -0.18 + s * 0.44;
    const lKneeX = 0.32 + Math.max(0, -c) * 0.36;
    const rHipX = -0.18 - s * 0.44;
    const rKneeX = 0.32 + Math.max(0, c) * 0.36;

    upPelvisPos = [s * 0.042, 0.96 + Math.abs(s) * 0.032, 0];
    upPelvisRot = [0.08, s * 0.06, -s * 0.04];
    upTorsoRot = [0.14 + Math.abs(c) * 0.03, -s * 0.08, 0.06];
    upNeckRot = [0.16, 0, -0.04];
    upHeadRot = [-0.24, Math.sin(phase * 0.5) * 0.10, 0.12 + Math.sin(phase * 0.5) * 0.06];

    upLLeg = [lHipX, 0, 0.05]; upLKnee = [lKneeX, 0, 0]; upLPaw = [-(lHipX + lKneeX), 0, 0];
    upRLeg = [rHipX, 0, -0.05]; upRKnee = [rKneeX, 0, 0]; upRPaw = [-(rHipX + rKneeX), 0, 0];

    upLArm = [-0.20 - s * 0.32, 0, 0.14]; upLElbow = [-0.28 - Math.max(0, s) * 0.18, 0, 0]; upLFPaw = [0.15, 0, 0];
    upRArm = [-0.20 + s * 0.32, 0, -0.14]; upRElbow = [-0.28 - Math.max(0, -s) * 0.18, 0, 0]; upRFPaw = [0.15, 0, 0];
  } else {
    // Still towering hunched monolith staring down with subtle eerie breathing & head twitch
    const breath = Math.sin(time * 1.45) * 0.016;
    const twitch = horrorAnim && Math.sin(time * 8.7 + phase) > 0.955 ? (Math.random() - 0.5) * 0.24 : 0;

    upPelvisPos = [0, 0.96 + breath * 0.4, 0];
    upPelvisRot = [0.06, 0, 0];
    upTorsoRot = [0.14 + breath, 0, 0.06];
    upNeckRot = [0.18, 0, -0.05];
    upHeadRot = [-0.26, Math.sin(time * 0.55 + phase) * 0.14, 0.14 + twitch];

    upLLeg = [-0.18, 0, 0.05]; upLKnee = [0.36, 0, 0]; upLPaw = [-0.18, 0, 0];
    upRLeg = [-0.18, 0, -0.05]; upRKnee = [0.36, 0, 0]; upRPaw = [-0.18, 0, 0];

    upLArm = [-0.14 + breath, 0, 0.15]; upLElbow = [-0.24, 0, 0]; upLFPaw = [0.14, 0, 0];
    upRArm = [-0.16 - breath, 0, -0.15]; upRElbow = [-0.28, 0, 0]; upRFPaw = [0.14, 0, 0];
  }

  // Fast path: pure Form B Upright Reference 4 figure
  if (fb >= 0.999) {
    model.rig.position.set(0, 0, 0);
    model.rig.rotation.set(0, 0, 0);
    p.pelvisGroup.position.set(...upPelvisPos);
    p.pelvisGroup.rotation.set(...upPelvisRot);
    p.torsoPivot.position.set(0, 0.38, 0);
    p.torsoPivot.rotation.set(...upTorsoRot);
    p.neckPivot.rotation.set(...upNeckRot);
    p.headGroup.rotation.set(...upHeadRot);
    p.leftLegPivot.rotation.set(...upLLeg);
    p.leftKneePivot.rotation.set(...upLKnee);
    p.leftHindPawPivot.rotation.set(...upLPaw);
    p.rightLegPivot.rotation.set(...upRLeg);
    p.rightKneePivot.rotation.set(...upRKnee);
    p.rightHindPawPivot.rotation.set(...upRPaw);
    p.leftArmPivot.rotation.set(...upLArm);
    p.leftElbowPivot.rotation.set(...upLElbow);
    p.leftFrontPawPivot.rotation.set(...upLFPaw);
    p.rightArmPivot.rotation.set(...upRArm);
    p.rightElbowPivot.rotation.set(...upRElbow);
    p.rightFrontPawPivot.rotation.set(...upRFPaw);
    return;
  }

  // Mid-transformation (0.001 < fb < 0.999): smoothly interpolate every single joint from Form A -> Form B!
  evalQuadruped();
  const lerp = (a, b) => a + (b - a) * fb;
  const lerpE = (e, t) => e.set(lerp(e.x, t[0]), lerp(e.y, t[1]), lerp(e.z, t[2]));

  p.pelvisGroup.position.set(
    lerp(p.pelvisGroup.position.x, upPelvisPos[0]),
    lerp(p.pelvisGroup.position.y, upPelvisPos[1]),
    lerp(p.pelvisGroup.position.z, upPelvisPos[2])
  );
  lerpE(p.pelvisGroup.rotation, upPelvisRot);
  lerpE(p.torsoPivot.rotation, upTorsoRot);
  lerpE(p.neckPivot.rotation, upNeckRot);
  lerpE(p.headGroup.rotation, upHeadRot);
  lerpE(p.leftLegPivot.rotation, upLLeg);
  lerpE(p.leftKneePivot.rotation, upLKnee);
  lerpE(p.leftHindPawPivot.rotation, upLPaw);
  lerpE(p.rightLegPivot.rotation, upRLeg);
  lerpE(p.rightKneePivot.rotation, upRKnee);
  lerpE(p.rightHindPawPivot.rotation, upRPaw);
  lerpE(p.leftArmPivot.rotation, upLArm);
  lerpE(p.leftElbowPivot.rotation, upLElbow);
  lerpE(p.leftFrontPawPivot.rotation, upLFPaw);
  lerpE(p.rightArmPivot.rotation, upRArm);
  lerpE(p.rightElbowPivot.rotation, upRElbow);
  lerpE(p.rightFrontPawPivot.rotation, upRFPaw);
}

/**
 * Shared Reusable Animation Driver for Opening Sequence, Evening Shift NPCs, Multiplayer Avatars,
 * and Night Shift Enemies!
 * Modes: 'idle' | 'walk' | 'sit_work' | 'sit_slouch' | 'sit_turn' | 'sit_stretch' |
 *        'lean_desk' | 'lean_wall' | 'lean_counter' | 'lean_one_arm' |
 *        'work_mouse' | 'read_doc' | 'write_note' | 'shuffle_folder' |
 *        'drink_mug' | 'check_phone' | 'stretch' | 'cross_arms' | 'inspect_work' |
 *        'talk' | 'crawl' | 'shorn_dog_walk' | 'hat_remove' |
 *        'jumpscare' | 'cook' | 'cut_finger' | 'toilet_sit' | 'night_prop_floor'
 */
export function animateCharacterModel(model, mode, time, phase, nightMode = false, extra = null) {
  const { rig, parts, budgee, isPlaceholder, handProps } = model;
  const { torsoPivot, headGroup, jawGroup, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, leftKneePivot, rightKneePivot } = parts;
  const horrorAnim = nightMode && !isPlaceholder;

  // Route Shorn cleanly to his unified dual-form transformation & gait driver!
  if (model.isShorn) {
    animateShornDualForm(model, mode, time, phase, nightMode, extra);
    return;
  }

  // Toggle optional workplace hand props cleanly based on active Evening Shift mode
  if (handProps) {
    handProps.mugProp.visible   = (mode === 'drink_mug');
    handProps.phoneProp.visible = (mode === 'check_phone');
    handProps.docProp.visible   = (mode === 'read_doc' || mode === 'write_note' || mode === 'shuffle_folder');
  }

  const smoothRate = extra?.smoothDt ? Math.min(1, extra.smoothDt * 8.5) : 1.0;
  const applyPose = (rigPos, rigRot, torsoRot, headRot, lArm, rArm, lLeg, rLeg, lKnee = null, rKnee = null) => {
    if (smoothRate >= 0.999) {
      rig.position.set(rigPos[0], rigPos[1], rigPos[2]);
      rig.rotation.set(rigRot[0], rigRot[1], rigRot[2]);
      torsoPivot.rotation.set(torsoRot[0], torsoRot[1], torsoRot[2]);
      headGroup.rotation.set(headRot[0], headRot[1], headRot[2]);
      leftArmPivot.rotation.set(lArm[0], lArm[1], lArm[2]);
      rightArmPivot.rotation.set(rArm[0], rArm[1], rArm[2]);
      leftLegPivot.rotation.set(lLeg[0], lLeg[1], lLeg[2]);
      rightLegPivot.rotation.set(rLeg[0], rLeg[1], rLeg[2]);
      if (leftKneePivot) leftKneePivot.rotation.set(...(lKnee || [0, 0, 0]));
      if (rightKneePivot) rightKneePivot.rotation.set(...(rKnee || [0, 0, 0]));
    } else {
      const k = smoothRate;
      const lerpV = (v, t) => v.set(v.x + (t[0] - v.x) * k, v.y + (t[1] - v.y) * k, v.z + (t[2] - v.z) * k);
      lerpV(rig.position, rigPos);
      lerpV(rig.rotation, rigRot);
      lerpV(torsoPivot.rotation, torsoRot);
      lerpV(headGroup.rotation, headRot);
      lerpV(leftArmPivot.rotation, lArm);
      lerpV(rightArmPivot.rotation, rArm);
      lerpV(leftLegPivot.rotation, lLeg);
      lerpV(rightLegPivot.rotation, rLeg);
      if (leftKneePivot) lerpV(leftKneePivot.rotation, lKnee || [0, 0, 0]);
      if (rightKneePivot) lerpV(rightKneePivot.rotation, rKnee || [0, 0, 0]);
    }
  };

  if (mode === 'hat_remove') {
    rig.position.set(0, 0, 0);
    rig.rotation.set(0, 0, 0);
    torsoPivot.rotation.set(0, 0, 0);
    const p = Math.max(0, Math.min(1, extra?.progress ?? 0));
    leftLegPivot.rotation.set(0, 0, 0);
    rightLegPivot.rotation.set(0, 0, 0);
    leftArmPivot.rotation.set(0.04, 0, 0.06);
    if (p < 0.35) {
      const k = p / 0.35;
      rightArmPivot.rotation.set(-2.55 * k, 0, -0.22 * k);
      headGroup.rotation.set(0.08 * k, -0.10 * k, 0);
      if (model.christmasHat && model.christmasHatBase) {
        model.christmasHat.visible = true;
        model.christmasHat.position.copy(model.christmasHatBase.pos);
        model.christmasHat.rotation.copy(model.christmasHatBase.rot);
      }
    } else if (p < 0.85) {
      const k = (p - 0.35) / 0.50;
      rightArmPivot.rotation.set(-2.55 + k * 2.25, 0, -0.22 - k * 0.18);
      headGroup.rotation.set(0.08 * (1 - k), -0.10 * (1 - k), 0);
      if (model.christmasHat && model.christmasHatBase) {
        model.christmasHat.visible = true;
        model.christmasHat.position.set(
          model.christmasHatBase.pos.x + k * 0.32,
          model.christmasHatBase.pos.y + Math.sin(k * Math.PI) * 0.18 - k * 0.34,
          model.christmasHatBase.pos.z + k * 0.14
        );
        model.christmasHat.rotation.set(
          model.christmasHatBase.rot.x + k * 0.5,
          model.christmasHatBase.rot.y,
          model.christmasHatBase.rot.z - k * 1.1
        );
      }
    } else {
      const k = (p - 0.85) / 0.15;
      rightArmPivot.rotation.set(-0.30 * (1 - k), 0, -0.40 * (1 - k));
      headGroup.rotation.set(0, 0, 0);
      if (model.christmasHat) model.christmasHat.visible = false;
    }
  } else if (mode === 'crawl') {
    const s = Math.sin(phase);
    applyPose(
      [0, 0.42 + Math.abs(s) * 0.03, 0],
      [Math.PI * 0.44, 0, 0],
      [0, 0, 0],
      [-0.95, 0, s * 0.08],
      [-1.35 + s * 0.48, 0, 0],
      [-1.35 - s * 0.48, 0, 0],
      [0.35 - s * 0.40, 0, 0],
      [0.35 + s * 0.40, 0, 0]
    );
  } else if (mode === 'sit_work') {
    const typeA = Math.sin(time * 9.5 + phase) * 0.11;
    const typeB = Math.cos(time * 8.2 + phase) * 0.11;
    applyPose(
      [0, -0.26, 0], [0, 0, 0],
      [0.06, 0, 0],
      [0.14, Math.sin(time * 0.7 + phase) * 0.14, 0],
      [-0.96 + typeA, 0, 0.08],
      [-0.96 + typeB, 0, -0.08],
      [-0.52, 0, 0],
      [-0.52, 0, 0]
    );
  } else if (mode === 'sit_slouch') {
    const mouseMv = Math.sin(time * 2.8 + phase) * 0.06;
    applyPose(
      [0, -0.28, -0.04], [0, 0, 0],
      [-0.10, 0.06, 0.04],
      [0.18, Math.sin(time * 0.55 + phase) * 0.18, -0.05],
      [-0.65, 0.12, 0.16],
      [-0.92, -0.14 + mouseMv, -0.12],
      [-0.64, 0.08, 0.06],
      [-0.58, -0.08, -0.05]
    );
  } else if (mode === 'sit_turn') {
    const turn = Math.sin(time * 0.65 + phase) * 0.42;
    applyPose(
      [0, -0.26, 0], [0, turn * 0.65, 0],
      [0.04, turn * 0.45, 0],
      [0.10, turn * 0.55, 0],
      [-0.86, 0.05, 0.10],
      [-0.88 + Math.sin(time * 4.2) * 0.05, -0.06, -0.10],
      [-0.54, 0, 0.05],
      [-0.54, 0, -0.05]
    );
  } else if (mode === 'sit_stretch') {
    const st = 0.5 + 0.5 * Math.sin(time * 1.4 + phase);
    applyPose(
      [0, -0.26, 0], [0, 0, 0],
      [-0.14 * st, 0, 0],
      [-0.16 * st, Math.sin(time * 0.8) * 0.08, 0],
      [-0.90 - st * 1.75, 0, 0.12 + st * 0.25],
      [-0.90 - st * 1.75, 0, -0.12 - st * 0.25],
      [-0.54, 0, 0.04],
      [-0.54, 0, -0.04]
    );
  } else if (mode === 'work_mouse') {
    const scan = Math.sin(time * 1.1 + phase) * 0.26;
    applyPose(
      [0, -0.26, 0], [0, 0, 0],
      [0.08, scan * 0.18, 0],
      [0.12, scan, 0],
      [-0.90 + Math.sin(time * 5.4) * 0.04, 0.06, 0.08],
      [-0.94, -0.18 + Math.sin(time * 3.8) * 0.09, -0.14],
      [-0.52, 0, 0],
      [-0.52, 0, 0]
    );
  } else if (mode === 'lean_desk') {
    const sway = Math.sin(time * 1.1 + phase) * 0.03;
    applyPose(
      [0, -0.06, 0.04], [0, 0, 0],
      [0.26, sway, 0.03],
      [-0.16, Math.sin(time * 0.7 + phase) * 0.22, -0.04],
      [-0.92, 0.12, 0.16],
      [-0.88, -0.14, -0.16],
      [0.10, 0, 0.06],
      [-0.12, 0, -0.07]
    );
  } else if (mode === 'lean_counter') {
    applyPose(
      [0, -0.05, 0.03], [0, 0, 0],
      [0.20, Math.sin(time * 0.9 + phase) * 0.04, -0.03],
      [-0.10, Math.sin(time * 0.65 + phase) * 0.26, 0.03],
      [-0.86, 0.16, 0.14],
      [-0.84, -0.16, -0.14],
      [0.06, 0, 0.08],
      [-0.10, 0, -0.06]
    );
  } else if (mode === 'lean_wall') {
    applyPose(
      [0, -0.03, -0.05], [-0.08, 0, 0],
      [-0.08, 0.04, 0.03],
      [0.10, Math.sin(time * 0.55 + phase) * 0.24, -0.04],
      [-0.68, 0.42, -0.26],
      [-0.72, -0.44, 0.26],
      [-0.16, 0, 0.05],
      [0.08, 0, -0.04]
    );
  } else if (mode === 'lean_one_arm') {
    applyPose(
      [0, -0.02, 0], [0, 0, 0],
      [0.10, -0.12, -0.09],
      [-0.04, 0.18 + Math.sin(time * 0.75 + phase) * 0.18, 0.06],
      [-0.62, 0.04, 0.34],
      [-0.28, -0.18, -0.30],
      [0.05, 0, 0.07],
      [-0.06, 0, -0.06]
    );
  } else if (mode === 'read_doc') {
    const pageTurn = Math.max(0, Math.sin(time * 1.6 + phase)) * 0.22;
    applyPose(
      [0, 0, 0], [0, 0, 0],
      [0.06, 0.04, 0],
      [0.32, -0.06 + Math.sin(time * 1.2) * 0.08, 0],
      [-0.98, 0.26, -0.16],
      [-0.84 - pageTurn, -0.24, 0.18],
      [0.02, 0, 0.03],
      [-0.02, 0, -0.03]
    );
  } else if (mode === 'write_note') {
    const scribble = Math.sin(time * 11.0 + phase) * 0.07;
    applyPose(
      [0, 0, 0], [0, 0, 0],
      [0.08, 0.05, 0],
      [0.34, -0.04, 0.04],
      [-1.02, 0.28, -0.16],
      [-1.00 + scribble, -0.26 + scribble * 0.8, 0.22],
      [0.0, 0, 0.03],
      [0.0, 0, -0.03]
    );
  } else if (mode === 'shuffle_folder') {
    const sh = Math.sin(time * 4.2 + phase) * 0.16;
    applyPose(
      [0, 0, 0], [0, 0, 0],
      [0.07, sh * 0.25, 0],
      [0.28, sh * 0.4, 0],
      [-0.95 + sh, 0.22, -0.12],
      [-0.92 - sh, -0.22, 0.14],
      [0, 0, 0.04],
      [0, 0, -0.04]
    );
  } else if (mode === 'drink_mug') {
    const cycle = (time * 0.38 + phase) % 1.0;
    const sip = cycle < 0.28 ? Math.sin((cycle / 0.28) * Math.PI) : 0.0;
    applyPose(
      [0, 0, 0], [0, 0, 0],
      [-0.04 * sip, 0, 0],
      [-0.14 * sip, Math.sin(time * 0.6 + phase) * 0.16 * (1 - sip), 0],
      [-0.10, 0, -0.06],
      [-0.78 - sip * 0.92, -0.18 * sip, 0.14 + sip * 0.12],
      [0.02, 0, 0.03],
      [-0.02, 0, -0.03]
    );
  } else if (mode === 'check_phone') {
    const scroll = Math.sin(time * 4.5 + phase) * 0.035;
    applyPose(
      [0, 0, 0], [0, 0, 0],
      [0.08, -0.04, 0],
      [0.36, 0.05 + Math.sin(time * 0.9) * 0.05, 0.03],
      [-0.22, 0.12, -0.08],
      [-1.08 + scroll, -0.20, 0.18],
      [0.03, 0, 0.04],
      [-0.04, 0, -0.04]
    );
  } else if (mode === 'stretch') {
    const st = 0.5 + 0.5 * Math.sin(time * 1.25 + phase);
    applyPose(
      [0, 0.015 * st, 0], [0, 0, 0],
      [-0.12 * st, 0, 0],
      [-0.18 * st, Math.sin(time * 0.7) * 0.08, 0],
      [-0.15 - st * 2.55, 0, -0.06 + st * 0.28],
      [-0.15 - st * 2.55, 0,  0.06 - st * 0.28],
      [0, 0, 0.04],
      [0, 0, -0.04]
    );
  } else if (mode === 'cross_arms') {
    const breath = Math.sin(time * 1.6 + phase) * 0.02;
    applyPose(
      [0, 0, 0], [0, 0, 0],
      [-0.03, Math.sin(time * 0.45 + phase) * 0.06, 0],
      [0.02, Math.sin(time * 0.7 + phase) * 0.28, 0.03],
      [-0.74 + breath, 0.46, -0.32],
      [-0.78 - breath, -0.46, 0.32],
      [0.04, 0, 0.05],
      [-0.04, 0, -0.05]
    );
  } else if (mode === 'inspect_work') {
    const look = Math.sin(time * 0.95 + phase) * 0.22;
    applyPose(
      [0, 0, 0], [0, 0, 0],
      [0.14, look * 0.25, 0],
      [-0.06 + Math.sin(time * 1.3) * 0.08, look, 0],
      [-0.30, 0.08, -0.08],
      [-0.86 + Math.sin(time * 2.2) * 0.14, -0.08, 0.08],
      [0.06, 0, 0.05],
      [-0.08, 0, -0.05]
    );
  } else if (mode === 'toilet_sit') {
    applyPose(
      [0, -0.225, 0], [0.05, 0, 0],
      [0.24, 0, 0],
      [0.26 + Math.sin(time * 1.4) * 0.035, Math.sin(time * 0.7) * 0.06, 0],
      [-0.88, 0, -0.12],
      [-1.14 + Math.sin(time * 3.0) * 0.035, -0.14, 0.14],
      [-1.38, 0.12, 0.14],
      [-1.38, -0.12, -0.14],
      [1.34, 0, -0.10],
      [1.34, 0, 0.10]
    );
  } else if (mode === 'night_prop_floor') {
    applyPose(
      [0, 0.14, 0], [-Math.PI / 2, 0, 0],
      [0, 0, 0],
      [0.12, 0.25, 0.18],
      [0, 0, 0.95],
      [0, 0, -1.05],
      [0, 0, 0.16],
      [0, 0, -0.22]
    );
  } else if (mode === 'cook') {
    const chop = Math.abs(Math.sin(time * 6.2)) * 0.34;
    applyPose(
      [0, 0, 0], [0, 0, 0],
      [0.08, 0, 0],
      [0.32, Math.sin(time * 1.1) * 0.08, 0],
      [-0.88, 0, 0.12],
      [-0.95 - chop, 0, -0.10],
      [0, 0, 0],
      [0, 0, 0]
    );
  } else if (mode === 'cut_finger') {
    const shake = Math.sin(time * 32) * 0.18;
    applyPose(
      [0, 0, 0], [0, 0, 0],
      [-0.18, 0, 0],
      [-0.35, shake * 0.6, shake * 0.5],
      [-1.45 + shake, 0, 0.35],
      [-1.35 - shake, 0, -0.32],
      [0, 0, 0],
      [0, 0, 0]
    );
  } else if (mode === 'walk') {
    const s = Math.sin(phase);
    applyPose(
      [0, Math.abs(s) * 0.045, 0], [0, 0, 0],
      [0, s * 0.06, 0],
      [0, Math.sin(phase * 0.5) * 0.06, horrorAnim ? Math.sin(phase * 0.5) * 0.10 : 0],
      [-s * 0.40, 0, -0.06],
      [ s * 0.40, 0,  0.06],
      [ s * 0.50, 0, 0],
      [-s * 0.50, 0, 0]
    );
  } else if (mode === 'talk') {
    applyPose(
      [0, 0, 0], [0, 0, 0],
      [0, Math.sin(time * 1.1) * 0.04, 0],
      [Math.sin(time * 2.4) * 0.07, Math.sin(time * 1.4) * 0.14, 0],
      [-0.35 + Math.sin(time * 3.8) * 0.20, 0, -0.10],
      [-0.42 + Math.cos(time * 3.1) * 0.22, 0,  0.10],
      [0, 0, 0],
      [0, 0, 0]
    );
  } else if (mode === 'jumpscare' && !isPlaceholder) {
    applyPose(
      [0, 0, 0], [0, 0, 0],
      [0, 0, 0],
      [(Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.18, (Math.random() - 0.5) * 0.35],
      [-1.85 + Math.sin(time * 38) * 0.28, 0, -0.22],
      [-1.85 - Math.sin(time * 38) * 0.28, 0,  0.22],
      [0, 0, 0],
      [0, 0, 0]
    );
    if (jawGroup) jawGroup.rotation.x = 0.25 + Math.abs(Math.sin(time * 35)) * 0.32;
  } else {
    const breath = Math.sin(time * 1.8 + phase) * 0.035;
    const twitch = horrorAnim && Math.sin(time * 11.3 + phase) > 0.96 ? (Math.random() - 0.5) * 0.28 : 0;
    applyPose(
      [0, 0, 0], [0, 0, 0],
      [0, 0, 0],
      [0, Math.sin(time * 0.6 + phase) * 0.14, twitch],
      [breath, 0, -0.07],
      [-breath, 0, 0.07],
      [0, 0, -0.025],
      [0, 0,  0.025]
    );
    if (jawGroup) jawGroup.rotation.x = Math.max(0, Math.sin(time * 2.5) * 0.12);
  }

  // Independent Idle & Alert Animation for Davud's 3D Shoulder Budgee!
  if (budgee) {
    const rate = nightMode ? 4.8 : 1.7;
    budgee.headPivot.rotation.y = Math.sin(time * rate) * (nightMode ? 0.55 : 0.42);
    budgee.headPivot.rotation.z = Math.cos(time * rate * 0.7) * 0.18;
    budgee.headPivot.rotation.x = Math.sin(time * rate * 1.3) * 0.10;
    const flap = Math.sin(time * (nightMode ? 12 : 2.2)) > 0.85 ? 0.26 : 0;
    budgee.wingL.rotation.z = 0.16 + flap;
    budgee.wingR.rotation.z = -0.16 - flap;
  }
}
