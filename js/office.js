export const OFFICE = {
  nightSeconds: 280,
  // Percentage points per second. Short activations pay at least 250 ms.
  rates: { pc: .045, camera: .14, lamp: .11, northLight: .19, eastLight: .19,
    northClosed: .31, eastClosed: .31, ventClosed: .20, cooler: .33 },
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
      if (!devices[id]) {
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
    return warning + 'POWER ' + Math.ceil(this.power) + '%  ' +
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
  game.office = new Office(game.currentNight, saved);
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
  const trip = office.tick(dt, { ...doors, pc: winXS.isOpen, camera: watching,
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
  const meter = document.getElementById('officePower');
  meter.textContent = office.label();
  meter.dataset.level = office.power <= 10 ? 'critical' : office.power <= 25 ? 'low' : '';
  meter.classList.toggle('desktop', winXS.isOpen);
  if (office.power > 0) return;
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
  document.getElementById('blackout').classList.remove('hidden');
}

export function tickBlackout(game, dt) {
  game.outage -= dt;
  game.world.update(dt, game.elapsed, game._getSharedState());
  if (game.outage > 0) return;
  document.getElementById('blackout').classList.add('hidden');
  game.audio.setMuted(game.audio.muted);
  game.audio.setDevSilent(game.devTestActive || !!game.preview);
  const enemy = game.charMgr.agents.find(a => a.id === 'shorn');
  game._triggerJumpscare(enemy, 'Office power failed.');
}
