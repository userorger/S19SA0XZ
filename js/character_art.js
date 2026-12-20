/**
 * 5 Nights at Shornjays — Cohesive Indie-Horror Painterly Character Art Generator
 *
 * Generates original, intentionally illustrated low-res PS1/PS2 indie-horror facial artwork
 * (inspired by the Fears to Fathom / Puppet Combo style of References 1–3) and matching
 * gritty shaded cloth/skin/fleece textures so every head, face, and body feels part of one
 * cohesive horror art style (zero pasted photos, zero blocky flat squares).
 *
 * Character Reference Order:
 *   1. Rohan   | 2. Bailey | 3. Davud | 4. Davud's Budgee | 5. Arkin | 6. Sanjay
 *   + Upright Shorn analog-horror crimson head artwork (Reference 4)
 */

import * as THREE from 'three';

function makePainterlyTex(w, h, drawFn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random for consistent subtle PS1/PS2 surface grit (no flickering!)
function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function addGrittyFilmGrain(ctx, w, h, seed, strength = 12) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const rnd = seededRand(seed);
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * strength * 2;
    d[i]     = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n * 0.95));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.92));
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Generates gritty, softly shaded PS1/PS2 cloth/fabric textures with collar shadows,
 * subtle vertical folds, seam lines, and grime so bodies match the painterly faces!
 */
export function makeGrittyClothTexture(baseHex, shadowHex, opts = {}) {
  const {
    seed = 101,
    placket = false,
    pocket = false,
    poloPanelHex = null,
    sleeveStripeHex = null,
    ribbed = false,
    darkening = 0.22,
  } = opts;

  return makePainterlyTex(96, 96, (ctx, w, h) => {
    // Base tonal gradient (slightly brighter on upper chest/shoulders, darker toward waist hem)
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, baseHex);
    bg.addColorStop(0.68, baseHex);
    bg.addColorStop(1, shadowHex);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle organic cloth fold shading & shoulder shadows
    const rnd = seededRand(seed);
    for (let i = 0; i < 14; i++) {
      const fx = rnd() * w;
      const fw = 5 + rnd() * 14;
      const g = ctx.createLinearGradient(fx, 0, fx + fw, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, i % 2 === 0 ? `rgba(0,0,0,${darkening * 0.55})` : 'rgba(255,255,255,0.06)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(fx, 0, fw, h);
    }

    // Subtle horizontal crease folds across torso waist
    for (let y = 26; y < h - 8; y += 15) {
      ctx.strokeStyle = 'rgba(0,0,0,0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(4, y + (rnd() - 0.5) * 4);
      ctx.quadraticCurveTo(w * 0.5, y + 5, w - 4, y + (rnd() - 0.5) * 4);
      ctx.stroke();
    }

    if (ribbed) {
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      for (let x = 0; x < w; x += 4) ctx.fillRect(x, 0, 1.5, h);
    }

    // Optional Davud mint-center / navy-side sporty polo panelling
    if (poloPanelHex) {
      ctx.fillStyle = poloPanelHex;
      ctx.fillRect(w * 0.16, 0, w * 0.68, h);
      // White athletic piping trim along raglan seam
      ctx.strokeStyle = 'rgba(232, 238, 244, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.16, 0); ctx.lineTo(w * 0.16, h);
      ctx.moveTo(w * 0.84, 0); ctx.lineTo(w * 0.84, h);
      ctx.stroke();
    }

    // Optional Bailey sky-blue button-up front placket, buttons & school crest pocket
    if (placket) {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(w * 0.46, 0, w * 0.08, h);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(w * 0.47, 0, w * 0.05, h);
      ctx.fillStyle = '#24344c';
      for (let by = 14; by < h - 10; by += 18) {
        ctx.beginPath();
        ctx.arc(w * 0.50, by, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (pocket) {
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fillRect(w * 0.61, 24, 18, 20);
      ctx.strokeStyle = '#253954';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(w * 0.61, 24, 18, 20);
      // Tiny stylized crest embroidery on pocket
      ctx.fillStyle = '#3a6294';
      ctx.fillRect(w * 0.66, 30, 8, 9);
    }

    if (sleeveStripeHex) {
      ctx.fillStyle = sleeveStripeHex;
      ctx.fillRect(0, h * 0.56, w, 7);
    }

    // Top neckline ambient occlusion shadow (blends smoothly under neck & collar!)
    const topAO = ctx.createLinearGradient(0, 0, 0, 18);
    topAO.addColorStop(0, 'rgba(0,0,0,0.42)');
    topAO.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topAO;
    ctx.fillRect(0, 0, w, 18);

    addGrittyFilmGrain(ctx, w, h, seed + 17, 9);
  });
}

/**
 * Generates gritty shaded skin texture for arms/legs/neck so exposed limbs match the face shader!
 */
export function makeGrittySkinTexture(skinHex, skinDarkHex, seed = 42) {
  return makePainterlyTex(64, 64, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, skinHex);
    g.addColorStop(1, skinDarkHex);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Subtle mottled shading & joint shadows
    const rnd = seededRand(seed);
    for (let i = 0; i < 12; i++) {
      const rx = rnd() * w, ry = rnd() * h, rr = 6 + rnd() * 14;
      const rg = ctx.createRadialGradient(rx, ry, 1, rx, ry, rr);
      rg.addColorStop(0, i % 2 === 0 ? 'rgba(0,0,0,0.11)' : 'rgba(255,240,225,0.08)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    }
    addGrittyFilmGrain(ctx, w, h, seed, 8);
  });
}

/**
 * Generates elongated, painterly Fears-to-Fathom / PS1-PS2 indie-horror facial artwork
 * wrapped smoothly onto our sculpted elongated head geometry!
 * UV mapping: u=0.50 is dead-center front of face, u∈[0.24..0.76] is visible face plane,
 * v=0 is top of crown, v=1 is bottom of chin.
 */
export function makeElongatedHorrorFaceTexture(charId, spec) {
  return makePainterlyTex(256, 256, (ctx, W, H) => {
    const cx = W * 0.50;

    // 1. Base painterly skin tone with realistic horror-lighting side falloff (like References 1 & 3!)
    ctx.fillStyle = spec.skinDark;
    ctx.fillRect(0, 0, W, H);

    const faceOval = ctx.createRadialGradient(cx, H * 0.46, 12, cx, H * 0.50, W * 0.34);
    faceOval.addColorStop(0.0, spec.skinLight);
    faceOval.addColorStop(0.55, spec.skin);
    faceOval.addColorStop(0.88, spec.skinDark);
    faceOval.addColorStop(1.0, spec.skinShadow || '#2c1f18');
    ctx.fillStyle = faceOval;
    ctx.fillRect(0, 0, W, H);

    // Subtle temple & side-jaw sculptural horror shading (gives that gaunt elongated Fears-to-Fathom cheek depth!)
    for (const s of [-1, 1]) {
      const cheekHollow = ctx.createRadialGradient(cx + s * 44, H * 0.62, 4, cx + s * 44, H * 0.62, 30);
      cheekHollow.addColorStop(0, 'rgba(18, 10, 8, 0.34)');
      cheekHollow.addColorStop(1, 'rgba(18, 10, 8, 0)');
      ctx.fillStyle = cheekHollow;
      ctx.fillRect(0, 0, W, H);

      // Subtle cheekbone highlight above hollow
      const cheekHi = ctx.createRadialGradient(cx + s * 32, H * 0.55, 2, cx + s * 32, H * 0.55, 18);
      cheekHi.addColorStop(0, 'rgba(255, 236, 220, 0.17)');
      cheekHi.addColorStop(1, 'rgba(255, 236, 220, 0)');
      ctx.fillStyle = cheekHi;
      ctx.fillRect(0, 0, W, H);
    }

    // Subtle rosy cheek warmth for Bailey & Davud
    if (spec.cheekWarmth) {
      for (const s of [-1, 1]) {
        const rg = ctx.createRadialGradient(cx + s * 28, H * 0.58, 2, cx + s * 28, H * 0.58, 20);
        rg.addColorStop(0, spec.cheekWarmth);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, W, H);
      }
    }

    // Soft forehead shadow under hair/hat rim & chin shadow at bottom
    const browShadow = ctx.createLinearGradient(0, H * 0.14, 0, H * 0.36);
    browShadow.addColorStop(0, 'rgba(14, 10, 10, 0.52)');
    browShadow.addColorStop(1, 'rgba(14, 10, 10, 0)');
    ctx.fillStyle = browShadow;
    ctx.fillRect(0, H * 0.14, W, H * 0.22);

    const chinShadow = ctx.createLinearGradient(0, H * 0.78, 0, H * 0.98);
    chinShadow.addColorStop(0, 'rgba(14, 8, 6, 0)');
    chinShadow.addColorStop(1, 'rgba(14, 8, 6, 0.52)');
    ctx.fillStyle = chinShadow;
    ctx.fillRect(0, H * 0.78, W, H * 0.20);

    // 2. Hairline / Back-of-head dark hair paint so zero skin seams peek through hair!
    ctx.fillStyle = spec.hairColor;
    ctx.fillRect(0, 0, W, H * 0.23);
    ctx.fillRect(0, 0, W * 0.18, H);
    ctx.fillRect(W * 0.82, 0, W * 0.18, H);

    // Soft painted hair fringes on forehead (character-specific!)
    if (charId === 'sanjay') {
      // Heavy feathered jet-black bangs hanging straight across upper forehead toward brows (Image 10!)
      ctx.fillStyle = '#0e0e11';
      ctx.beginPath();
      ctx.moveTo(cx - 64, H * 0.18);
      ctx.lineTo(cx + 64, H * 0.18);
      ctx.lineTo(cx + 58, H * 0.40);
      for (let x = 52; x >= -56; x -= 12) {
        ctx.lineTo(cx + x, H * (0.37 + ((x * x) % 5) * 0.014));
      }
      ctx.closePath();
      ctx.fill();
    } else if (charId === 'rohan') {
      // Curly dark hair wispy fringe framing forehead (Image 5!)
      ctx.fillStyle = '#111216';
      for (let x = -50; x <= 50; x += 14) {
        ctx.beginPath();
        ctx.arc(cx + x, H * (0.24 + Math.abs(x) * 0.0012), 13, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (charId === 'arkin') {
      // Textured uneven short bangs across upper forehead (Image 9!)
      ctx.fillStyle = '#141316';
      for (let x = -54; x <= 54; x += 13) {
        ctx.beginPath();
        ctx.moveTo(cx + x - 8, H * 0.18);
        ctx.lineTo(cx + x + 8, H * 0.18);
        ctx.lineTo(cx + x + 2, H * (0.31 + ((Math.abs(x) % 3) * 0.02)));
        ctx.closePath();
        ctx.fill();
      }
    } else if (charId === 'davud') {
      // Subtle tousled dark hair wisps peeking beneath bucket hat brim (Image 7!)
      ctx.fillStyle = '#1a1512';
      for (let x = -38; x <= 38; x += 14) {
        ctx.beginPath();
        ctx.moveTo(cx + x - 6, H * 0.20);
        ctx.lineTo(cx + x + 6, H * 0.20);
        ctx.lineTo(cx + x + 3, H * 0.30);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 3. DEEP SUNKEN EYE SOCKETS + ELONGATED PAINTERLY EYES (Iconic Fears-to-Fathom look!)
    const eyeY = H * (charId === 'arkin' ? 0.465 : 0.455);
    const eyeSep = charId === 'davud' ? 23 : charId === 'arkin' ? 25 : 24;
    const eyeW = charId === 'arkin' ? 14 : 15;
    const eyeH = charId === 'arkin' ? 6.5 : (spec.heavyLids ? 8.2 : 9.6);

    for (const s of [-1, 1]) {
      const ex = cx + s * eyeSep;

      // Deep shaded orbital socket & tired under-eye bag (gives that haunting indie-horror realism!)
      const sock = ctx.createRadialGradient(ex, eyeY + 2, 4, ex, eyeY + 3, 24);
      sock.addColorStop(0, 'rgba(18, 11, 10, 0.56)');
      sock.addColorStop(0.65, 'rgba(22, 13, 12, 0.22)');
      sock.addColorStop(1, 'rgba(22, 13, 12, 0)');
      ctx.fillStyle = sock;
      ctx.fillRect(ex - 26, eyeY - 22, 52, 46);

      // Almond-shaped off-white sclera (slightly desaturated & shaded at top under lid)
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, eyeW, eyeH, s * (spec.eyeTilt || 0.04), 0, Math.PI * 2);
      ctx.clip();

      const sclGrad = ctx.createLinearGradient(0, eyeY - eyeH, 0, eyeY + eyeH);
      sclGrad.addColorStop(0, '#9a948c');
      sclGrad.addColorStop(0.4, '#ddd7ce');
      sclGrad.addColorStop(1, '#bdb4a8');
      ctx.fillStyle = sclGrad;
      ctx.fillRect(ex - eyeW - 2, eyeY - eyeH - 2, eyeW * 2 + 4, eyeH * 2 + 4);

      // Iris + pupil + subtle catchlight
      const irisR = charId === 'arkin' ? 6.0 : 6.8;
      ctx.fillStyle = spec.eyeColor || '#261812';
      ctx.beginPath();
      ctx.arc(ex, eyeY + (spec.heavyLids ? 0.5 : 0), irisR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#070607';
      ctx.beginPath();
      ctx.arc(ex, eyeY + (spec.heavyLids ? 0.5 : 0), irisR * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,250,242,0.72)';
      ctx.beginPath();
      ctx.arc(ex - 2.0, eyeY - 1.8, 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Heavy-lidded upper eyelid drape (Rohan, Sanjay, Arkin!)
      if (spec.heavyLids) {
        ctx.fillStyle = spec.skinDark;
        ctx.fillRect(ex - eyeW - 2, eyeY - eyeH - 2, eyeW * 2 + 4, eyeH * (charId === 'arkin' ? 0.85 : 0.72));
      }
      ctx.restore();

      // Crisp painterly upper lash line & soft lower eyelid crease
      ctx.strokeStyle = '#19110e';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ex - eyeW, eyeY + 1);
      ctx.quadraticCurveTo(ex, eyeY - eyeH - 1.5, ex + eyeW, eyeY + 1);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(35, 22, 18, 0.50)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ex - eyeW + 2, eyeY + eyeH * 0.55);
      ctx.quadraticCurveTo(ex, eyeY + eyeH + 2.5, ex + eyeW - 2, eyeY + eyeH * 0.55);
      ctx.stroke();

      // Expressive painted Eyebrows matching each person!
      const browY = eyeY - eyeH - (charId === 'davud' ? 8 : 7);
      ctx.strokeStyle = spec.hairColor;
      ctx.lineWidth = spec.browThick || 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (charId === 'rohan') {
        // Thick softly arched brows (Image 5)
        ctx.moveTo(ex - s * 15, browY + 2);
        ctx.quadraticCurveTo(ex, browY - 4, ex + s * 16, browY + 3);
      } else if (charId === 'bailey') {
        // Cheerful raised brows (Image 6)
        ctx.moveTo(ex - s * 14, browY + 1);
        ctx.quadraticCurveTo(ex, browY - 5, ex + s * 15, browY + 1);
      } else if (charId === 'davud') {
        // Slightly raised curious brows under hat (Image 7)
        ctx.moveTo(ex - s * 14, browY + 1);
        ctx.quadraticCurveTo(ex, browY - 4.5, ex + s * 14, browY + 2);
      } else if (charId === 'arkin') {
        // Thick straight slightly mischievous brows (Image 9)
        ctx.moveTo(ex - s * 16, browY + 2.5);
        ctx.quadraticCurveTo(ex, browY - 2, ex + s * 16, browY + 3.5);
      } else {
        // Intense flat low brows under bangs (Sanjay, Image 10)
        ctx.moveTo(ex - s * 15, browY + 4);
        ctx.lineTo(ex + s * 15, browY + 2.5);
      }
      ctx.stroke();
    }

    // 4. ELONGATED SCULPTED NOSE BRIDGE, TIP HIGHLIGHT & SHADED NOSTRILS (Key Fears-to-Fathom cue!)
    const noseTopY = eyeY + 2;
    const noseBotY = H * 0.635;
    const noseW = charId === 'arkin' ? 14 : charId === 'bailey' ? 12 : 11;

    // Soft vertical shadow along both sides of nose bridge
    for (const s of [-1, 1]) {
      const ng = ctx.createLinearGradient(cx + s * 4, 0, cx + s * (noseW + 6), 0);
      ng.addColorStop(0, 'rgba(26, 14, 10, 0.36)');
      ng.addColorStop(1, 'rgba(26, 14, 10, 0)');
      ctx.fillStyle = ng;
      ctx.fillRect(cx + (s > 0 ? 4 : -(noseW + 6)), noseTopY, noseW + 2, noseBotY - noseTopY);
    }
    // Warm ridge highlight running down center of elongated nose bridge
    const ridgeG = ctx.createLinearGradient(cx - 5, 0, cx + 5, 0);
    ridgeG.addColorStop(0, 'rgba(255,240,224,0)');
    ridgeG.addColorStop(0.5, 'rgba(255,240,224,0.26)');
    ridgeG.addColorStop(1, 'rgba(255,240,224,0)');
    ctx.fillStyle = ridgeG;
    ctx.fillRect(cx - 5, noseTopY + 3, 10, noseBotY - noseTopY - 4);

    // Shadow under nose tip + painted nostrils
    ctx.fillStyle = 'rgba(22, 12, 10, 0.48)';
    ctx.beginPath();
    ctx.ellipse(cx, noseBotY + 3, noseW * 0.95, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b0f0d';
    ctx.beginPath();
    ctx.ellipse(cx - noseW * 0.45, noseBotY + 2, 3.2, 2.2, -0.25, 0, Math.PI * 2);
    ctx.ellipse(cx + noseW * 0.45, noseBotY + 2, 3.2, 2.2,  0.25, 0, Math.PI * 2);
    ctx.fill();

    // Subtle nasolabial smile/cheek creases (like Image 1 & Image 3!)
    ctx.strokeStyle = 'rgba(26, 14, 10, 0.25)';
    ctx.lineWidth = 2.0;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + s * (noseW + 4), noseBotY + 1);
      ctx.quadraticCurveTo(cx + s * (noseW + 14), H * 0.72, cx + s * (noseW + 10), H * 0.79);
      ctx.stroke();
    }

    // 5. CHARACTER-SPECIFIC EXPRESSIVE PAINTERLY MOUTH & LIPS!
    const mouthY = H * 0.745;

    if (charId === 'rohan') {
      // Subtle faint upper-lip fuzz + gentle calm slight smile (Image 5)
      ctx.fillStyle = 'rgba(26, 18, 16, 0.20)';
      ctx.fillRect(cx - 18, mouthY - 11, 36, 5);
      // Full natural shaded lips
      ctx.fillStyle = '#7e4d42';
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 2, 18, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9c6658';
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 5, 14, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#331c18';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx - 19, mouthY);
      ctx.quadraticCurveTo(cx, mouthY + 4.5, cx + 19, mouthY);
      ctx.stroke();
    } else if (charId === 'bailey') {
      // Big unmistakable open-mouth laughing smile showing upper teeth (Image 6!)
      ctx.fillStyle = '#381618';
      ctx.beginPath();
      ctx.moveTo(cx - 21, mouthY - 4);
      ctx.quadraticCurveTo(cx, mouthY - 8, cx + 21, mouthY - 4);
      ctx.quadraticCurveTo(cx + 15, mouthY + 15, cx, mouthY + 16);
      ctx.quadraticCurveTo(cx - 15, mouthY + 15, cx - 21, mouthY - 4);
      ctx.closePath();
      ctx.fill();
      // Shaded upper teeth row
      ctx.fillStyle = '#dfd8cc';
      ctx.fillRect(cx - 14, mouthY - 4, 28, 6.5);
      ctx.strokeStyle = '#9e8f84';
      ctx.lineWidth = 1;
      for (let tx = -10; tx <= 10; tx += 5) {
        ctx.beginPath(); ctx.moveTo(cx + tx, mouthY - 4); ctx.lineTo(cx + tx, mouthY + 2.5); ctx.stroke();
      }
      // Warm lower lip highlight
      ctx.strokeStyle = '#b46f6a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 17, mouthY + 9);
      ctx.quadraticCurveTo(cx, mouthY + 18, cx + 17, mouthY + 9);
      ctx.stroke();
    } else if (charId === 'davud') {
      // Cheeky pursed slight-smirk lips angled gently up (Image 7!)
      ctx.fillStyle = '#9e5d56';
      ctx.beginPath();
      ctx.ellipse(cx - 1, mouthY + 1, 14, 5.8, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3e1e1c';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx - 14, mouthY + 1);
      ctx.quadraticCurveTo(cx, mouthY + 3.5, cx + 14, mouthY - 2);
      ctx.stroke();
    } else if (charId === 'arkin') {
      // Unmistakable wide puckered / pursed cheeky lips + slight chin dimple shadow (Image 9!)
      ctx.fillStyle = '#8b4e54';
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 1, 22, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a8676e';
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 5, 17, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#241214';
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 0.5, 13, 3.0, 0, 0, Math.PI * 2);
      ctx.fill();
      // Tiny peek of teeth inside pursed smile
      ctx.fillStyle = '#d4cec6';
      ctx.fillRect(cx - 6, mouthY - 1, 12, 2.5);
      // Chin crease shadow underneath lower lip
      ctx.fillStyle = 'rgba(26, 12, 10, 0.36)';
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 19, 13, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Sanjay: full neutral-serious sculpted lips + faint chin shadow (Image 10!)
      ctx.fillStyle = '#734942';
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 2, 18, 7.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8f6058';
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 5.5, 15, 4.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2d1816';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx - 18, mouthY + 1);
      ctx.quadraticCurveTo(cx, mouthY + 3, cx + 18, mouthY + 1);
      ctx.stroke();
    }

    // Subtle painterly horror surface grit unifying face with gritty body shaders!
    addGrittyFilmGrain(ctx, W, H, charId.charCodeAt(0) * 31 + 7, 10);
  });
}

/**
 * Generates original cohesive painterly indie-horror artwork for DAVUD'S BUDGEE (Reference 8)!
 * Golden yellow crown & cheeks, fine black scalloped feather barring, wide glossy staring eyes,
 * fleshy hooked beak, and the unmistakable elongated human-teeth grin — matching body art style!
 */
export function makeBudgeeFaceTexture() {
  return makePainterlyTex(128, 128, (ctx, W, H) => {
    const cx = W * 0.5;
    // Soft yellow-to-green feather gradient
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0.0, '#ebd965');
    bg.addColorStop(0.58, '#d8c54f');
    bg.addColorStop(0.80, '#629c3a');
    bg.addColorStop(1.0, '#3e6e24');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle painterly feather strokes & side dark budgie cheek barring
    ctx.strokeStyle = 'rgba(28, 26, 20, 0.72)';
    ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        ctx.arc(cx + s * 46, 30 + k * 9, 8, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
      // Iconic black budgie cheek dot
      ctx.fillStyle = '#181a1f';
      ctx.beginPath();
      ctx.ellipse(cx + s * 40, 68, 3.8, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Deep shaded orbital rings & HUGE wide unblinking glossy eyes!
    const eyeY = 44;
    for (const s of [-1, 1]) {
      const ex = cx + s * 20;
      const ring = ctx.createRadialGradient(ex, eyeY, 5, ex, eyeY, 17);
      ring.addColorStop(0, 'rgba(38, 28, 18, 0.65)');
      ring.addColorStop(1, 'rgba(38, 28, 18, 0)');
      ctx.fillStyle = ring;
      ctx.fillRect(ex - 18, eyeY - 18, 36, 36);

      ctx.fillStyle = '#e8e2d6';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0d0c0f';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 3.0, eyeY - 3.2, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Painted shaded fleshy beak bridge centered between eyes
    const beakG = ctx.createLinearGradient(cx - 8, 44, cx + 8, 66);
    beakG.addColorStop(0, '#d9b588');
    beakG.addColorStop(1, '#8c6948');
    ctx.fillStyle = beakG;
    ctx.beginPath();
    ctx.moveTo(cx, 44);
    ctx.quadraticCurveTo(cx + 11, 52, cx, 67);
    ctx.quadraticCurveTo(cx - 11, 52, cx, 44);
    ctx.closePath();
    ctx.fill();

    // Unmistakable elongated uncanny grinning human-teeth mouth (Reference 8!)
    const my = 78;
    // Shaded fleshy lip border
    ctx.fillStyle = '#a87066';
    ctx.beginPath();
    ctx.moveTo(cx - 34, my - 10);
    ctx.quadraticCurveTo(cx, my - 4, cx + 34, my - 10);
    ctx.quadraticCurveTo(cx + 28, my + 24, cx, my + 25);
    ctx.quadraticCurveTo(cx - 28, my + 24, cx - 34, my - 10);
    ctx.closePath();
    ctx.fill();

    // Dark mouth cavity
    ctx.fillStyle = '#2c1113';
    ctx.beginPath();
    ctx.moveTo(cx - 29, my - 6);
    ctx.quadraticCurveTo(cx, my - 1, cx + 29, my - 6);
    ctx.quadraticCurveTo(cx + 22, my + 16, cx, my + 17);
    ctx.quadraticCurveTo(cx - 22, my + 16, cx - 29, my - 6);
    ctx.closePath();
    ctx.fill();

    // Upper & lower elongated grinning teeth rows with subtle horror grime shading!
    ctx.fillStyle = '#eee7d8';
    ctx.fillRect(cx - 23, my - 4, 46, 8);
    ctx.fillStyle = '#dfd5c3';
    ctx.fillRect(cx - 19, my + 5, 38, 7);
    ctx.strokeStyle = '#5c4640';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 23, my + 4.5);
    ctx.lineTo(cx + 23, my + 4.5);
    ctx.stroke();
    for (let tx = -18; tx <= 18; tx += 6) {
      ctx.beginPath();
      ctx.moveTo(cx + tx, my - 4);
      ctx.lineTo(cx + tx, my + 12);
      ctx.stroke();
    }

    addGrittyFilmGrain(ctx, W, H, 404, 9);
  });
}

/**
 * Generates the haunting analog-horror crimson face texture for SHORN'S UPRIGHT FORM (Reference 4)!
 * Mottled deep crimson-rust flesh, dark forehead veining/shadow, central nose crease,
 * hollow staring pitch-black eye sockets, and a huge vertically elongated gaping toothed maw.
 */
export function makeShornUprightFaceTexture() {
  return makePainterlyTex(256, 256, (ctx, W, H) => {
    const cx = W * 0.50;

    // Deep charred-crimson mottled flesh base (Reference 4 palette!)
    const bg = ctx.createRadialGradient(cx, H * 0.42, 16, cx, H * 0.50, W * 0.52);
    bg.addColorStop(0.0, '#a8443a');
    bg.addColorStop(0.45, '#7a2520');
    bg.addColorStop(0.78, '#461212');
    bg.addColorStop(1.0, '#140607');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Organic mottled dried-crimson brushwork & forehead blotches
    const rnd = seededRand(666);
    for (let i = 0; i < 42; i++) {
      const rx = rnd() * W, ry = rnd() * H, rr = 8 + rnd() * 26;
      const g = ctx.createRadialGradient(rx, ry, 2, rx, ry, rr);
      g.addColorStop(0, i % 3 === 0 ? 'rgba(18, 4, 5, 0.42)' : 'rgba(175, 58, 46, 0.22)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // Subtle central vertical forehead/nose crease line (iconic Reference 4 cue!)
    ctx.strokeStyle = 'rgba(20, 4, 5, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, H * 0.14);
    ctx.lineTo(cx, H * 0.48);
    ctx.stroke();

    // Two wide sunken pitch-black circular staring eyes set close above the gaping maw!
    const eyeY = H * 0.36;
    for (const s of [-1, 1]) {
      const ex = cx + s * 28;
      // Dark bruised eye socket halo
      const halo = ctx.createRadialGradient(ex, eyeY, 8, ex, eyeY, 26);
      halo.addColorStop(0, 'rgba(10, 2, 3, 0.90)');
      halo.addColorStop(1, 'rgba(10, 2, 3, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(ex - 28, eyeY - 28, 56, 56);

      // Hollow obsidian circular eye
      ctx.fillStyle = '#050203';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 15.5, 17.5, s * 0.10, 0, Math.PI * 2);
      ctx.fill();

      // Subtle eerie dark-red rim & faint glassy pinpoint glint
      ctx.strokeStyle = 'rgba(130, 38, 32, 0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(230, 195, 190, 0.45)';
      ctx.beginPath();
      ctx.arc(ex - 4, eyeY - 5, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Huge vertically stretched gaping pitch-black screaming mouth (Reference 4!)
    const mouthTop = H * 0.49;
    const mouthBot = H * 0.90;
    // Swollen crimson outer lip rim
    ctx.fillStyle = '#6e1e1c';
    ctx.beginPath();
    ctx.moveTo(cx - 50, mouthTop + 10);
    ctx.quadraticCurveTo(cx, mouthTop - 10, cx + 50, mouthTop + 10);
    ctx.quadraticCurveTo(cx + 36, mouthBot + 4, cx, mouthBot + 8);
    ctx.quadraticCurveTo(cx - 36, mouthBot + 4, cx - 50, mouthTop + 10);
    ctx.closePath();
    ctx.fill();

    // Abyssal pitch-black interior mouth cavity
    ctx.fillStyle = '#040102';
    ctx.beginPath();
    ctx.moveTo(cx - 41, mouthTop + 12);
    ctx.quadraticCurveTo(cx, mouthTop, cx + 41, mouthTop + 12);
    ctx.quadraticCurveTo(cx + 28, mouthBot - 4, cx, mouthBot);
    ctx.quadraticCurveTo(cx - 28, mouthBot - 4, cx - 41, mouthTop + 12);
    ctx.closePath();
    ctx.fill();

    // Faint pale jagged interior teeth emerging dimly from the dark lower/upper maw
    ctx.fillStyle = 'rgba(195, 145, 132, 0.52)';
    for (let t = -4; t <= 4; t++) {
      const tx = cx + t * 7.2;
      const arch = Math.abs(t) * 2.2;
      // Upper faint teeth
      ctx.beginPath();
      ctx.moveTo(tx - 2.5, mouthTop + 8 + arch);
      ctx.lineTo(tx + 2.5, mouthTop + 8 + arch);
      ctx.lineTo(tx, mouthTop + 19 + arch);
      ctx.closePath();
      ctx.fill();
      // Lower faint teeth
      ctx.beginPath();
      ctx.moveTo(tx - 2.4, mouthBot - 6 - arch);
      ctx.lineTo(tx + 2.4, mouthBot - 6 - arch);
      ctx.lineTo(tx, mouthBot - 16 - arch);
      ctx.closePath();
      ctx.fill();
    }

    addGrittyFilmGrain(ctx, W, H, 667, 14);
  });
}

/**
 * Generates gritty woolly sheepskin & dark mottled fur textures for Shorn's Lamb & Upright forms
 * so Shorn shares the exact same painterly texture craft as the rest of the cast!
 */
export function makeGrittyWoolTexture(baseHex = '#dad7ca', shadeHex = '#a8a394', seed = 909) {
  return makePainterlyTex(64, 64, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    const rnd = seededRand(seed);
    for (let i = 0; i < 45; i++) {
      const rx = rnd() * w, ry = rnd() * h, rr = 4 + rnd() * 9;
      ctx.fillStyle = i % 2 === 0 ? shadeHex : 'rgba(255,255,250,0.32)';
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fill();
    }
    addGrittyFilmGrain(ctx, w, h, seed, 12);
  });
}
