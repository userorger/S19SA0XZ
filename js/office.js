export const OFFICE = {
  nightSeconds: 280,
  // Percentage points per second. Short activations pay at least 250 ms.
  rates: { generator: .115, workstations: .12, fuseFault: .49, pc: .06, camera: .22, lamp: .115,
    northLight: .29, eastLight: .29, cooler: .74 },
  scale: [.68, .80, .88, .95, 1],
  watchSeconds: [12, 11, 10, 9, 8],
  decay: .28, grace: 1.5, minimumUse: .25, blackout: 4.5,
};

export class Office {
  constructor(night, saved) {
    this.night = night;
    this.power = 100;
    this.feeds = {};
    this.load = 0;
    this.billing = {};
    this.lastMoved = null;
    if (saved?.night === night && saved.power >= 0 && saved.power <= 100) {
      this.power = saved.power;
      this.feeds = saved.feeds || {};
      this.lastMoved = saved.lastMoved;
    }
  }

  // Charge the rising edge once and credit it against continuous use.
  tick(dt, devices, feed, online, random = Math.random) {
    const scale = OFFICE.scale[this.night - 1];
    this.load = 0;
    for (const [id, rate] of Object.entries(OFFICE.rates)) {
      if (id !== 'generator' && !devices[id]) {
        delete this.billing[id];
        continue;
      }
      this.load += rate * scale;
      const before = this.billing[id];
      const after = (before || 0) + dt;
      const billed = t => t === undefined ? 0 : Math.max(t, OFFICE.minimumUse);
      this.power = Math.max(0, this.power - (billed(after) - billed(before)) * rate * scale);
      this.billing[id] = after;
    }
    if (feed) this.feeds[feed] ??= { pressure: 0, loss: 0, grace: 0 };
    let interrupted = false;
    for (const [id, f] of Object.entries(this.feeds)) {
      if (f.loss > 0) {
        f.loss = Math.max(0, f.loss - dt);
        if (!f.loss) f.grace = OFFICE.grace;
      } else if (f.grace > 0) {
        f.grace = Math.max(0, f.grace - dt);
      } else if (id !== feed) {
        f.pressure = Math.max(0, f.pressure - dt * OFFICE.decay);
      } else if (online && this.power > 0) {
        f.pressure += dt;
        if (f.pressure >= OFFICE.watchSeconds[this.night - 1]) {
          f.loss = 1 + random();
          f.pressure = 0;
          interrupted = true;
        }
      }
    }
    return interrupted;
  }

  label() {
    const warning = this.power <= 10 ? 'CRITICAL · ' : this.power <= 25 ? 'LOW · ' : '';
    return (this.billing.fuseFault ? 'FUSE DRAIN · ' : '') + warning + 'POWER ' + Math.ceil(this.power) + '%  ' +
      '▮'.repeat(Math.min(5, Math.ceil(this.load * 4))).padEnd(5, '·');
  }
}

const key = 'shornjays_office_v1';

export function clearOffice() {
  try { localStorage.removeItem(key); } catch {}
}

export function beginOffice(game) {
  let saved;
  if (!game.devTestActive && !game.preview) {
    try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
  }
  // Every midnight starts a full shift. Retain CCTV pressure, never the previous charge.
  game.office = new Office(game.currentNight, saved);
  game.office.power = 100;
  displayPower(game.office, false);
  game.saveIn = 0;
  game.outage = 0;
}

export function persistOffice(game) {
  if (game.phase !== 'playing' || game.mode !== 'night' || game.mp?.active ||
      game.devTestActive || game.preview || !game.office) return;
  const { power, night, feeds, lastMoved } = game.office;
  try { localStorage.setItem(key, JSON.stringify({ power, night, feeds, lastMoved })); } catch {}
}

export function tickOffice(game, dt, watching, feed) {
  const { office, cameraSys, charMgr, winXS, doors, world } = game;
  const id = watching ? feed.def.id : null;
  const trip = office.tick(dt, { ...doors, pc: winXS.isOpen, camera: winXS.isCameraAppActive(), fuseFault: game.maintenance.systems.OFFICE_FUSES.broken,
    cooler: game.coolerOn, lamp: game.officeLightOn }, id, !feed.signalLost);
  if (trip) {
    office.lastMoved = charMgr.advanceOnLoss({
      world, state: game._getSharedState(), camerasOpen: true, activeCamera: feed.camera,
      hours: game.nightSeconds * 6 / OFFICE.nightSeconds, nightSeconds: game.nightSeconds,
    }, office.lastMoved);
  }
  if (id && office.feeds[id].loss > 0) feed.signalLost = true;
  game.saveIn -= dt;
  if (game.saveIn <= 0 || trip || office.power === 0) {
    persistOffice(game);
    game.saveIn = .4;
  }
  displayPower(office, winXS.isOpen);
  if (!office.power) startBlackout(game);
}

export function displayPower(office, desktop) {
  const meter = document.getElementById('officePower');
  const label = office.label();
  if (meter.textContent !== label) meter.textContent = label;
  const level = office.power <= 10 ? 'critical' : office.power <= 25 ? 'low' : '';
  if (meter.dataset.level !== level) meter.dataset.level = level;
  meter.classList.toggle('desktop', desktop);
}

export function startBlackout(game, previewFaces = false) {
  const { doors, winXS, cameraSys } = game;
  game.phase = 'blackout';
  game.outage = OFFICE.blackout;
  game.keys = {};
  game.coolerOn = game.officeLightOn = false;
  Object.assign(doors, { northClosed: false, eastClosed: false, ventClosed: false,
    northLight: false, eastLight: false });
  winXS.close(true);
  cameraSys.close();
  game.maintenance.closeMinigame();
  game._clearOverlays();
  game.flashlight.intensity = 0;
  game.audio.setDevSilent(true);
  game.audio.master?.gain.setTargetAtTime(0, game.audio.ctx.currentTime, .06);
  document.getElementById('hud').classList.add('hidden');
  const screen = document.getElementById('blackout');
  screen.style.overflow = "hidden";
  screen.replaceChildren('POWER LOST');
  screen.classList.remove('hidden');
  if (!previewFaces && (game.devTestActive || game.preview)) return;
  // Keep the scene black. Reveal the cast around the edges after a beat.
  const faces = Object.values(game.blackoutFaces);
  faces.forEach((src, i) => {
    const img = document.createElement('img');
    img.src = src;
    img.alt = '';
    const angle = i * Math.PI * 2 / faces.length;
    img.style.cssText = 'position:absolute;width:44vw;height:58vh;object-fit:cover;' +
      'transform:translate(-50%,-50%);opacity:0;filter:grayscale(1) brightness(.52);' +
      'mask-image:radial-gradient(ellipse,#000 26%,transparent 70%);' +
      'left:' + (50 + 36 * Math.cos(angle)) + '%;top:' + (50 + 32 * Math.sin(angle)) + '%';
    screen.append(img);
    img.animate([{opacity:0},{opacity:1}], {delay:850,duration:110,fill:'forwards'});
  });
}

export function endBlackout(game) {
  const screen = document.getElementById('blackout');
  screen.classList.add('hidden');
  screen.replaceChildren('POWER LOST');
  game.audio.setMuted(game.audio.muted);
  game.audio.setDevSilent(game.devTestActive || !!game.preview);
}

export function tickBlackout(game, dt) {
  game.outage -= dt;
  if (game.mp.active || game.outage > 0) return;
  endBlackout(game);
  const enemy = game.charMgr.agents.find(a => a.id === 'shorn');
  game._triggerJumpscare(enemy, 'Office power failed.');
}
