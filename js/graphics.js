/**
 * 5 Nights at Shornjays — PS1 Semi-Pixelated Graphics Pipeline & Office/Residential Texture Library
 *
 * Renders the two-storey 3D facility in crisp low-res PS1/late-90s style with
 * ordered 4x4 Bayer dithering, RGB555 color depth, subtle vertex snapping, and
 * seamless switching between bright Day Shift lighting and eerie Night Shift horror.
 */

import * as THREE from 'three';
import { GAME_CONFIG } from './config.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeCanvasTexture(w, h, drawFn, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, w, h);

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export function applyPS1VertexSnap(material, gridSize = GAME_CONFIG.VERTEX_SNAP_GRID) {
  if (!gridSize || gridSize <= 0) return material;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSnapGrid = { value: gridSize };
    shader.vertexShader = 'uniform float uSnapGrid;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      if (uSnapGrid > 0.0) {
        vec4 snapped = gl_Position;
        snapped.xyz = gl_Position.xyz / gl_Position.w;
        snapped.xy = floor(uSnapGrid * snapped.xy + 0.5) / uSnapGrid;
        snapped.xyz *= gl_Position.w;
        gl_Position = snapped;
      }`
    );
  };
  return material;
}

export function createPS1Material(opts = {}) {
  const mat = new THREE.MeshLambertMaterial({
    color: opts.color ?? 0xffffff,
    map: opts.map ?? null,
    emissive: opts.emissive ?? 0x000000,
    emissiveMap: opts.emissiveMap ?? null,
    emissiveIntensity: opts.emissiveIntensity ?? 1.0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1.0,
    side: opts.side ?? THREE.FrontSide,
  });
  if (opts.snap !== false) {
    applyPS1VertexSnap(mat, opts.snapGrid ?? GAME_CONFIG.VERTEX_SNAP_GRID);
  }
  return mat;
}

/**
 * Generates believable late-90s / early-2000s office & residential low-res PS1 textures.
 */
export function createTextureLibrary() {
  const lib = {};

  // 1. Corporate Office Carpet Tiles (1F Main Hall, Office, Party/Conference Room)
  lib.officeCarpet = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const rng = mulberry32(101);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const seam = x === 0 || y === 0 || x === 32 || y === 32;
        const alt = (((x >> 5) + (y >> 5)) & 1) ? 7 : -5;
        const weave = ((x + y) & 1) ? 4 : -4;
        const speck = (rng() - 0.5) * 18;
        const base = (seam ? 58 : 88) + alt + weave + speck;
        const r = Math.max(18, Math.min(200, base - 8));
        const g = Math.max(20, Math.min(205, base - 2));
        const b = Math.max(24, Math.min(220, base + 12));
        ctx.fillStyle = `rgb(${r|0},${g|0},${b|0})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // 2. Corporate Office Painted Drywall + Baseboard + Mid Chair-Rail (1F Workplace)
  lib.officeWall = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const rng = mulberry32(202);
    for (let y = 0; y < h; y++) {
      const lowerBand = y > 40;
      const baseboard = y >= 59;
      const rail = y === 39 || y === 40;
      for (let x = 0; x < w; x++) {
        const n = (rng() - 0.5) * 10;
        if (baseboard) {
          ctx.fillStyle = `rgb(${(48 + n * 0.4)|0},${(50 + n * 0.4)|0},${(54 + n * 0.4)|0})`;
        } else if (rail) {
          ctx.fillStyle = `rgb(${(105 + n * 0.5)|0},${(86 + n * 0.5)|0},${(66 + n * 0.5)|0})`;
        } else if (lowerBand) {
          const v = 136 + n;
          ctx.fillStyle = `rgb(${(v - 4)|0},${(v - 1)|0},${(v + 3)|0})`;
        } else {
          const v = 176 + n;
          ctx.fillStyle = `rgb(${(v + 2)|0},${(v + 1)|0},${(v - 6)|0})`;
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // 3. Acoustic Drop-Ceiling Grid Tiles (1F Office)
  lib.acousticCeiling = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const rng = mulberry32(303);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const grid = x <= 1 || y <= 1 || x === 32 || y === 32;
        if (grid) {
          const g = 92 + rng() * 10;
          ctx.fillStyle = `rgb(${g|0},${g|0},${(g - 3)|0})`;
        } else {
          const pinhole = rng() < 0.08 ? -24 : 0;
          const n = (rng() - 0.5) * 12;
          const v = Math.max(40, Math.min(235, 182 + n + pinhole));
          ctx.fillStyle = `rgb(${(v + 3)|0},${(v + 1)|0},${(v - 6)|0})`;
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // 4. Warm Oak Hardwood Floorboards (2F Residential Suites & Hallway)
  lib.woodFloor = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const rng = mulberry32(404);
    for (let y = 0; y < h; y++) {
      const plank = Math.floor(y / 16);
      const stagger = (plank % 2) * 32;
      const tone = ((plank * 19) % 18) - 9;
      for (let x = 0; x < w; x++) {
        const seam = y % 16 === 0 || (x + stagger) % 64 === 0;
        const grain = Math.sin(x * 0.25 + plank * 2.1) * 7;
        const n = (rng() - 0.5) * 12;
        const r = seam ? 56 : Math.max(30, Math.min(220, 148 + tone + grain + n));
        const g = seam ? 38 : Math.max(20, Math.min(180, 102 + tone * 0.7 + grain * 0.6 + n * 0.7));
        const b = seam ? 24 : Math.max(12, Math.min(140, 62 + tone * 0.4 + n * 0.5));
        ctx.fillStyle = `rgb(${r|0},${g|0},${b|0})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // 5. Warm Residential Plaster & Wainscoting Wall (2F Bedrooms & Living Room)
  lib.residentialWall = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const rng = mulberry32(505);
    for (let y = 0; y < h; y++) {
      const wainscot = y > 42;
      const trim = y === 41 || y === 42 || y >= 61;
      for (let x = 0; x < w; x++) {
        const n = (rng() - 0.5) * 9;
        if (trim) {
          ctx.fillStyle = `rgb(${(198 + n * 0.5)|0},${(192 + n * 0.5)|0},${(178 + n * 0.5)|0})`;
        } else if (wainscot) {
          const panel = (x % 16 === 0) ? -16 : 0;
          const v = 166 + panel + n;
          ctx.fillStyle = `rgb(${v|0},${(v - 4)|0},${(v - 14)|0})`;
        } else {
          const stripe = (x % 8 === 0) ? 4 : -2;
          const v = 186 + stripe + n;
          ctx.fillStyle = `rgb(${(v + 6)|0},${(v - 1)|0},${(v - 16)|0})`;
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // 6. Bailey's Suite Signature Soft Blue-Grey Accent Wall
  lib.baileyWall = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const rng = mulberry32(515);
    for (let y = 0; y < h; y++) {
      const trim = y >= 59 || y === 42;
      for (let x = 0; x < w; x++) {
        const n = (rng() - 0.5) * 10;
        if (trim) {
          ctx.fillStyle = `rgb(${(196 + n * 0.4)|0},${(196 + n * 0.4)|0},${(192 + n * 0.4)|0})`;
        } else {
          const base = (y > 42 ? 124 : 152) + n;
          ctx.fillStyle = `rgb(${(base - 14)|0},${(base + 2)|0},${(base + 22)|0})`;
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // 7. Bathroom Ceramic Tile (1F Restroom & 2F Bathroom)
  lib.bathroomTile = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const rng = mulberry32(606);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const grout = x % 16 === 0 || y % 16 === 0;
        const checker = (((x >> 4) + (y >> 4)) & 1) ? 10 : -8;
        const n = (rng() - 0.5) * 8;
        const base = (grout ? 112 : 184) + checker + n;
        ctx.fillStyle = `rgb(${(base - 12)|0},${(base + 4)|0},${(base + 8)|0})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // 8. Kitchenette Linoleum Tile (1F Kitchen & Entrance)
  lib.kitchenTile = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const rng = mulberry32(656);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const seam = x % 32 === 0 || y % 32 === 0;
        const alt = (((x >> 5) + (y >> 5)) & 1) ? 20 : -14;
        const n = (rng() - 0.5) * 12;
        const v = (seam ? 80 : 148) + alt + n;
        ctx.fillStyle = `rgb(${(v + 4)|0},${(v + 1)|0},${(v - 7)|0})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // 9. Industrial Concrete Floor & Cinderblock Wall (Storage / Back Room / Corridors)
  lib.industrialFloor = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const rng = mulberry32(707);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const seam = x % 32 === 0 || y % 32 === 0;
        const n = (rng() - 0.5) * 18;
        const v = (seam ? 54 : 88) + n;
        ctx.fillStyle = `rgb(${v|0},${(v + 1)|0},${(v + 2)|0})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  lib.cinderblock = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const rng = mulberry32(717);
    for (let y = 0; y < h; y++) {
      const row = Math.floor(y / 16);
      const off = (row % 2) * 16;
      for (let x = 0; x < w; x++) {
        const mortar = y % 16 === 0 || (x + off) % 32 === 0;
        const n = (rng() - 0.5) * 16;
        const v = (mortar ? 62 : 114) + (y > 42 ? -18 : 0) + n;
        ctx.fillStyle = `rgb(${v|0},${(v + 2)|0},${(v + 4)|0})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // 10. Riveted Galvanized Vent Duct Metal
  lib.ventMetal = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const rng = mulberry32(808);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const flange = y < 4 || y > 59 || x < 3 || x > 60;
        const cross = (Math.abs(x - y) <= 1 || Math.abs(x + y - 63) <= 1) ? -8 : 0;
        const rust = (rng() < 0.03 && (y < 14 || y > 50)) ? 1 : 0;
        const n = (rng() - 0.5) * 16;
        const base = (flange ? 54 : 82) + cross + n;
        ctx.fillStyle = `rgb(${(rust ? base + 32 : base)|0},${(rust ? base - 4 : base + 4)|0},${(rust ? base - 16 : base + 8)|0})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.fillStyle = '#b4bec4';
    for (let i = 6; i < 60; i += 10) {
      ctx.fillRect(i, 2, 2, 2);
      ctx.fillRect(i, 60, 2, 2);
    }
  });

  // 11. Security Blast Door (Hazard Striped Steel)
  lib.blastDoor = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const rng = mulberry32(909);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const rib = y % 8 === 0 ? -18 : (y % 8 === 1 ? 10 : 0);
        const n = (rng() - 0.5) * 14;
        if (y >= 52) {
          const stripe = ((x + y) >> 3) & 1;
          ctx.fillStyle = stripe ? `rgb(${(185 + n)|0},${(138 + n)|0},32)` : `rgb(${(24 + n * 0.3)|0},24,22)`;
        } else {
          const base = 78 + rib + n;
          ctx.fillStyle = `rgb(${base|0},${(base + 3)|0},${(base + 6)|0})`;
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.fillStyle = '#252a2e';
    ctx.fillRect(10, 26, 44, 6);
  });

  // 12. Office Desk Walnut Wood & Residential Wood Doors
  lib.deskWood = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const rng = mulberry32(950);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const grain = Math.sin(x * 0.3 + y * 0.08) * 8;
        const n = (rng() - 0.5) * 10;
        ctx.fillStyle = `rgb(${(122 + grain + n)|0},${(78 + grain * 0.6 + n * 0.6)|0},${(46 + n * 0.4)|0})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // 13. Office Computer Monitor Desktop Screen
  lib.pcScreen = makeCanvasTexture(64, 48, (ctx, w, h) => {
    ctx.fillStyle = '#245d66';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c8cfc8';
    ctx.fillRect(6, 5, 42, 30);
    ctx.fillStyle = '#1e3c82';
    ctx.fillRect(6, 5, 42, 6);
    ctx.fillStyle = '#222';
    for (let row = 0; row < 5; row++) ctx.fillRect(10, 14 + row * 4, 24 + (row % 3) * 5, 2);
    ctx.fillStyle = '#adb4ad';
    ctx.fillRect(0, 42, w, 6);
  });

  // 14. Corporate Lobby Sign ("SHORNJAYS")
  lib.shornjaysSign = makeCanvasTexture(128, 48, (ctx, w, h) => {
    ctx.fillStyle = '#1a222b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#9aa8b4';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = '#e8edf2';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SHORNJAYS', 64, 23);
    ctx.fillStyle = '#8cb4d8';
    ctx.font = '8px monospace';
    ctx.fillText('OFFICES & RESIDENTIAL SUITES', 64, 37);
  });

  // 15. Conference Room Whiteboard
  lib.whiteboard = makeCanvasTexture(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#d9dedc';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6c7375';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = '#1f4488';
    ctx.font = 'bold 8px monospace';
    ctx.fillText('SHORNJAYS Q4 OPS', 8, 14);
    ctx.fillStyle = '#2a2e30';
    ctx.font = '7px monospace';
    ctx.fillText('- FIX WEST VENT FAN', 8, 26);
    ctx.fillText('- CLEAN PARTY RM', 8, 36);
    ctx.fillStyle = '#9e2620';
    ctx.fillText('- NO 1F STAFF > 11PM', 8, 48);
    // Mini bar chart
    ctx.fillStyle = '#2c6c4a';
    ctx.fillRect(96, 36, 6, 18);
    ctx.fillRect(104, 28, 6, 26);
    ctx.fillRect(112, 20, 6, 34);
  });

  // 16. Bailey's & Office Corkboard with Polaroids & Sticky Notes
  lib.corkboard = makeCanvasTexture(128, 64, (ctx, w, h) => {
    const rng = mulberry32(980);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const frame = x < 4 || x > w - 5 || y < 4 || y > h - 5;
        const n = (rng() - 0.5) * 24;
        ctx.fillStyle = frame ? '#4a321f' : `rgb(${(156 + n)|0},${(112 + n * 0.8)|0},${(68 + n * 0.5)|0})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    // Blueprint paper
    ctx.fillStyle = '#335280';
    ctx.fillRect(12, 12, 38, 28);
    ctx.strokeStyle = '#bcd4f5';
    ctx.strokeRect(15, 15, 32, 22);
    // Yellow sticky notes
    ctx.fillStyle = '#ebd46c';
    ctx.fillRect(58, 12, 20, 18);
    ctx.fillRect(84, 34, 22, 18);
    // Polaroid
    ctx.fillStyle = '#eee';
    ctx.fillRect(86, 10, 22, 20);
    ctx.fillStyle = '#3c4952';
    ctx.fillRect(89, 12, 16, 12);
    // Red string connecting blueprint to sticky note
    ctx.strokeStyle = '#c42620';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(30, 24);
    ctx.lineTo(68, 20);
    ctx.lineTo(95, 42);
    ctx.stroke();
  });

  // 17. Cardboard Storage Crates / Banker Boxes
  lib.crate = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const rng = mulberry32(1010);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const lid = y < 14;
        const n = (rng() - 0.5) * 14;
        const v = (lid ? 205 : 190) + n;
        ctx.fillStyle = `rgb(${v|0},${(v - 4)|0},${(v - 14)|0})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.fillStyle = '#2d477a';
    ctx.fillRect(10, 24, 44, 16);
    ctx.fillStyle = '#e5ebf2';
    ctx.fillRect(16, 29, 32, 4);
  });

  // 18. Electrical Panel & Vent Grate
  lib.electricalBox = makeCanvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#2d3432';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#687670';
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, 58, 58);
    ctx.fillStyle = '#d4a635';
    ctx.beginPath();
    ctx.moveTo(32, 14); ctx.lineTo(44, 34); ctx.lineTo(20, 34); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.fillRect(31, 20, 2, 8);
    ctx.fillRect(31, 30, 2, 2);
    ctx.fillStyle = '#75827c';
    ctx.fillRect(12, 42, 16, 12);
    ctx.fillRect(36, 42, 16, 12);
  });

  lib.ventGrate = makeCanvasTexture(64, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#2b3134';
    ctx.fillRect(0, 0, w, 6); ctx.fillRect(0, h - 6, w, 6);
    ctx.fillRect(0, 0, 6, h); ctx.fillRect(w - 6, 0, 6, h);
    for (let y = 10; y < h - 6; y += 8) {
      ctx.fillStyle = '#3b4347';
      ctx.fillRect(6, y, w - 12, 3);
    }
    ctx.fillStyle = '#2e3438';
    ctx.fillRect(30, 6, 4, h - 12);
  });

  return lib;
}

/**
 * Full PS1 Post-Process Low-Res Renderer supporting Day Shift & Night Shift moods.
 */
export class PS1PostPipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.targetHeight = GAME_CONFIG.RENDER_HEIGHT;
    this.renderWidth = 456;
    this.renderHeight = this.targetHeight;

    this.rt = new THREE.WebGLRenderTarget(this.renderWidth, this.renderHeight, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
    });
    this.rt.texture.generateMipmaps = false;

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.uniforms = {
      tDiffuse:       { value: this.rt.texture },
      uResolution:    { value: new THREE.Vector2(this.renderWidth, this.renderHeight) },
      uTime:          { value: 0 },
      uColorSteps:    { value: GAME_CONFIG.COLOR_DEPTH_STEPS },
      uDitherAmt:     { value: GAME_CONFIG.DITHER_STRENGTH },
      uHeat:          { value: 0.0 },
      uFlash:         { value: 0.0 },
      uStatic:        { value: 0.0 },
      uTint:          { value: new THREE.Vector3(1.0, 1.0, 1.0) },
      uCctvMode:      { value: 0.0 },
      uDayMode:       { value: 0.0 },
    };

    this.postMat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 uResolution;
        uniform float uTime;
        uniform float uColorSteps;
        uniform float uDitherAmt;
        uniform float uHeat;
        uniform float uFlash;
        uniform float uStatic;
        uniform vec3 uTint;
        uniform float uCctvMode;
        uniform float uDayMode;
        varying vec2 vUv;

        float bayer4x4(vec2 p) {
          vec2 m = mod(floor(p), 4.0);
          int idx = int(m.y) * 4 + int(m.x);
          if (idx == 0)  return 0.0  / 16.0;
          if (idx == 1)  return 8.0  / 16.0;
          if (idx == 2)  return 2.0  / 16.0;
          if (idx == 3)  return 10.0 / 16.0;
          if (idx == 4)  return 12.0 / 16.0;
          if (idx == 5)  return 4.0  / 16.0;
          if (idx == 6)  return 14.0 / 16.0;
          if (idx == 7)  return 6.0  / 16.0;
          if (idx == 8)  return 3.0  / 16.0;
          if (idx == 9)  return 11.0 / 16.0;
          if (idx == 10) return 1.0  / 16.0;
          if (idx == 11) return 9.0  / 16.0;
          if (idx == 12) return 15.0 / 16.0;
          if (idx == 13) return 7.0  / 16.0;
          if (idx == 14) return 13.0 / 16.0;
          return 5.0 / 16.0;
        }

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        void main() {
          vec2 uv = vUv;
          if (uHeat > 0.05) {
            uv.x += sin(uv.y * 28.0 + uTime * 7.0) * 0.0026 * uHeat;
          }

          vec2 pixCoord = floor(uv * uResolution);
          vec2 snappedUv = (pixCoord + 0.5) / uResolution;
          vec3 col = texture2D(tDiffuse, snappedUv).rgb;

          float ca = mix(mix(0.0004, 0.0002, uDayMode), 0.0018, uCctvMode);
          col.r = texture2D(tDiffuse, snappedUv + vec2(ca, 0.0)).r;
          col.b = texture2D(tDiffuse, snappedUv - vec2(ca, 0.0)).b;

          if (uCctvMode > 0.5) {
            // Classic low-light IR CCTV gain + subtle monochrome security feed contrast
            col *= 1.54;
            float luma = dot(col, vec3(0.299, 0.587, 0.114));
            col = mix(col, vec3(luma), 0.36) * uTint;
            float bar = smoothstep(0.05, 0.0, abs(fract(uv.y + uTime * 0.14) - 0.5));
            col += vec3(0.035) * bar;
          } else {
            col *= uTint;
          }

          // Genuine pitch-black shadows at night (zero artificial ambient shadow-lift!)
          float n = hash(pixCoord + floor(uTime * 24.0) * 17.3);
          float rawLum = dot(col, vec3(0.299, 0.587, 0.114));
          // Keep pure-black darkness genuinely pitch black instead of noisy grey!
          float grainMask = uCctvMode > 0.5 ? 1.0 : smoothstep(0.005, 0.06, rawLum);
          float grainAmt = mix(0.028, 0.014, uDayMode);
          col += (n - 0.5) * (grainAmt * grainMask + uStatic * 0.42);

          if (uStatic > 0.34) {
            float tearAmt = (uStatic - 0.34) / 0.66;
            float band = step(0.84 - tearAmt * 0.48, hash(vec2(floor(pixCoord.y * 0.35), floor(uTime * 18.0))));
            col = mix(col, vec3(n * 0.85), band * tearAmt);
          }

          vec2 centered = uv * 2.0 - 1.0;
          float vig = dot(centered, centered);
          float vigAmt = mix(mix(0.18, 0.06, uDayMode), 0.28, uCctvMode);
          col *= 1.0 - vig * vigAmt;

          if (uHeat > 0.01) {
            col.r += vig * uHeat * 0.34;
            col.gb *= 1.0 - vig * uHeat * 0.22;
          }
          col += vec3(uFlash);

          float dither = (bayer4x4(pixCoord) - 0.5) * mix(uDitherAmt, uDitherAmt * 0.55, uDayMode);
          col = clamp(col, 0.0, 1.0);
          col = floor(col * uColorSteps + dither + 0.5) / uColorSteps;

          float scan = mix(1.0, 0.93, mod(pixCoord.y, 2.0) * mix(mix(0.14, 0.04, uDayMode), 0.42, uCctvMode));
          col *= scan;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMat);
    this.postScene.add(quad);
    this.resize(window.innerWidth, window.innerHeight);
  }

  resize(width, height) {
    const aspect = Math.max(0.5, width / Math.max(1, height));
    this.renderHeight = this.targetHeight;
    this.renderWidth = Math.max(256, Math.round(this.targetHeight * aspect));
    this.rt.setSize(this.renderWidth, this.renderHeight);
    this.uniforms.uResolution.value.set(this.renderWidth, this.renderHeight);
    // The scene already renders at retro resolution. Keep the post-process
    // backing canvas small too; CSS scales it to fit the viewport without
    // spending a full-HD shader pass on every frame.
    const outputScale = Math.min(1, 480 / Math.max(1, height));
    this.renderer.setSize(Math.max(1, Math.round(width * outputScale)),
      Math.max(1, Math.round(height * outputScale)), false);
  }

  render(scene, camera, opts = {}) {
    this.uniforms.uTime.value = opts.time ?? performance.now() * 0.001;
    this.uniforms.uHeat.value = opts.heat ?? 0;
    this.uniforms.uFlash.value = opts.flash ?? 0;
    this.uniforms.uStatic.value = opts.staticLevel ?? 0;
    this.uniforms.uCctvMode.value = opts.cctv ? 1.0 : 0.0;
    this.uniforms.uDayMode.value = opts.dayMode ? 1.0 : 0.0;
    const tint = opts.tint ?? [1, 1, 1];
    this.uniforms.uTint.value.set(tint[0], tint[1], tint[2]);

    this.renderer.setRenderTarget(this.rt);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }
}
