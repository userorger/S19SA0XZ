/**
 * Expanded Building Maintenance System & 5 Distinct Real-Time Repair Minigames
 *
 * All repair minigames run LIVE without pausing the 3D world — enemies keep moving,
 * vents stay dangerous, and players can abort cleanly at any moment with [ESC].
 */

import { SYSTEM_DEFS } from './config.js';

export class MaintenanceSystem {
  constructor(audio, callbacks) {
    this.audio = audio;
    this.callbacks = callbacks; // { onSystemBroken, onSystemRepaired, onClose, onToast }
    this.systems = {};
    this.activeMinigame = null; // { systemId, type, state }
    this.containerEl = null;
    this.titleEl = null;
    this.reset();
  }

  bindUI(panelEl, titleEl, contentEl) {
    this.panelEl = panelEl;
    this.titleEl = titleEl;
    this.containerEl = contentEl;
  }

  reset() {
    this.systems = {};
    for (const [id, def] of Object.entries(SYSTEM_DEFS)) {
      this.systems[id] = {
        id,
        health: 100,
        broken: false,
        warnedDegraded: false,
      };
    }
    this.closeMinigame();
  }

  getBrokenCount() {
    return Object.values(this.systems).filter(s => s.broken).length;
  }

  /**
   * Gradual equipment degradation driven by night progression and actual facility load.
   */
  updateSystems(dt, state, difficulty) {
    const mult = difficulty.decayMult;

    for (const [id, sys] of Object.entries(this.systems)) {
      if (sys.broken) continue;
      const def = SYSTEM_DEFS[id];
      let rate = def.decayRate * mult;

      // Realistic load-based wear factors
      if (id === 'COOLER_COIL') {
        rate *= state.coolerOn ? 3.2 : 0.25;
      } else if (id === 'OFFICE_FUSES') {
        const closedDoors = (state.doors.leftClosed ? 1 : 0) + (state.doors.rightClosed ? 1 : 0) + (state.doors.ventClosed ? 1 : 0);
        rate *= (0.45 + closedDoors * 1.15);
      } else if (id === 'WIRING') {
        const lightsOn = (state.officeLightOn ? 1 : 0) + (state.doors.leftLight ? 1 : 0) + (state.doors.rightLight ? 1 : 0);
        rate *= (0.55 + lightsOn * 0.55);
      } else if (id === 'WEST_FAN' || id === 'AIR_VALVE') {
        if (state.temperature > 40) rate *= 1.35;
      }

      sys.health = Math.max(0, sys.health - rate * dt);

      if (sys.health <= 0) {
        sys.health = 0;
        sys.broken = true;
        this.audio.playSpark(0);
        this.callbacks.onSystemBroken?.(id, def);
      }
    }

    // Update live animation loop for active real-time minigame (oscilloscope / boiler PSI / fan spinup)
    if (this.activeMinigame) {
      this._tickMinigame(dt);
    }
  }

  openRepair(systemId, force = false) {
    const sys = this.systems[systemId];
    const def = SYSTEM_DEFS[systemId];
    if (!sys || !def) return false;

    if (!force && !sys.broken && sys.health >= 88) {
      this.callbacks.onToast?.(`${def.label} IS OPERATING NOMINALLY (${Math.round(sys.health)}%)`);
      return false;
    }

    this.audio.playSwitchClick(1.1);
    this.titleEl.textContent = `REPAIR // ${def.label}`;
    this.panelEl.classList.remove('hidden');

    if (def.minigame === 'wire_route') this._initWireRoute(systemId);
    else if (def.minigame === 'cooler_timing') this._initCoolerTiming(systemId);
    else if (def.minigame === 'valve_pressure') this._initValvePressure(systemId);
    else if (def.minigame === 'fan_jam') this._initFanJam(systemId);
    else if (def.minigame === 'fuse_replace') this._initFuseReplace(systemId);

    return true;
  }

  closeMinigame() {
    this.activeMinigame = null;
    if (this.panelEl) this.panelEl.classList.add('hidden');
  }

  _completeRepair(systemId) {
    const sys = this.systems[systemId];
    const def = SYSTEM_DEFS[systemId];
    if (sys) {
      sys.health = 100;
      sys.broken = false;
      sys.warnedDegraded = false;
    }
    this.audio.playRepairDone();
    this.closeMinigame();
    this.callbacks.onSystemRepaired?.(systemId, def);
    this.callbacks.onClose?.();
  }

  handleKeyDown(code) {
    if (!this.activeMinigame) return false;
    const mg = this.activeMinigame;
    if (code === 'Space') {
      if (mg.type === 'cooler_timing') {
        this._attemptTimingLock();
        return true;
      }
      if (mg.type === 'valve_pressure') {
        mg.state.holding = true;
        return true;
      }
    }
    return false;
  }

  handleKeyUp(code) {
    if (!this.activeMinigame) return;
    if (code === 'Space' && this.activeMinigame.type === 'valve_pressure') {
      this.activeMinigame.state.holding = false;
    }
  }

  // =========================================================================
  // MINIGAME 1: COLOR-CODED TERMINAL WIRE ROUTING (CENTRAL VENT — WIRING)
  // =========================================================================
  _initWireRoute(systemId) {
    const colors = [
      { id: 'RED',    hex: '#e0483e' },
      { id: 'BLUE',   hex: '#4e8cff' },
      { id: 'AMBER',  hex: '#e8b339' },
      { id: 'GREEN',  hex: '#52c962' },
    ];
    const ports = ['P-1', 'P-2', 'P-3', 'P-4'];
    // Shuffle required port assignments
    const shuffled = [...ports].sort(() => Math.random() - 0.5);
    const pairs = colors.map((c, i) => ({ color: c, port: shuffled[i], done: false }));

    this.activeMinigame = {
      systemId,
      type: 'wire_route',
      state: { pairs, step: 0, selectedColor: null, status: 'Select wire in schematic order, then its target port.' },
    };
    this._renderWireRoute();
  }

  _renderWireRoute() {
    const st = this.activeMinigame.state;
    const cur = st.pairs[st.step];
    const ports = ['P-1', 'P-2', 'P-3', 'P-4'];

    this.containerEl.innerHTML = `
      <p class="mg-desc">LIVE CONDUIT — ROUTE TERMINALS IN SCHEMATIC ORDER (WORLD REMAINS LIVE!)</p>
      <div class="mg-schematic">
        ${st.pairs.map((p, idx) => `
          <span class="mg-schem-item ${p.done ? 'done' : idx === st.step ? 'active' : ''}">
            ${idx + 1}. <b style="color:${p.color.hex}">${p.color.id}</b> → ${p.port}
          </span>
        `).join('')}
      </div>
      <div class="mg-wire-grid">
        <div class="mg-col">
          <div class="mg-col-hdr">SOURCE LEADS</div>
          ${st.pairs.map(p => `
            <button class="mg-btn wire-src ${p.done ? 'done' : ''} ${st.selectedColor === p.color.id ? 'selected' : ''}"
                    data-wire="${p.color.id}" style="border-color:${p.color.hex};color:${p.color.hex}" ${p.done ? 'disabled' : ''}>
              ■ ${p.color.id} ${p.done ? '[OK]' : ''}
            </button>
          `).join('')}
        </div>
        <div class="mg-col">
          <div class="mg-col-hdr">TARGET SOCKETS</div>
          ${ports.map(port => {
            const linked = st.pairs.find(p => p.port === port && p.done);
            return `
              <button class="mg-btn wire-dst ${linked ? 'done' : ''}" data-port="${port}" ${linked ? 'disabled' : ''}>
                ${port} ${linked ? `[${linked.color.id}]` : '[OPEN]'}
              </button>
            `;
          }).join('')}
        </div>
      </div>
      <p class="mg-status">${st.status} ${cur ? `(NEXT: ${cur.color.id} → ${cur.port})` : ''}</p>
    `;

    this.containerEl.querySelectorAll('.wire-src').forEach(btn => {
      btn.onclick = () => {
        const w = btn.dataset.wire;
        const expected = st.pairs[st.step];
        if (w !== expected.color.id) {
          this.audio.playSpark(0);
          st.selectedColor = null;
          st.status = `WRONG LEAD! Follow schematic order: pick ${expected.color.id} first.`;
        } else {
          this.audio.playSwitchClick(1.2);
          st.selectedColor = w;
          st.status = `${w} lead gripped — connect to ${expected.port}.`;
        }
        this._renderWireRoute();
      };
    });

    this.containerEl.querySelectorAll('.wire-dst').forEach(btn => {
      btn.onclick = () => {
        if (!st.selectedColor) {
          st.status = 'Pick the active source wire on the left first!';
          this._renderWireRoute();
          return;
        }
        const expected = st.pairs[st.step];
        if (btn.dataset.port === expected.port) {
          expected.done = true;
          st.selectedColor = null;
          st.step++;
          this.audio.playRepairTick(true);
          if (st.step >= st.pairs.length) {
            this._completeRepair(this.activeMinigame.systemId);
            return;
          }
          st.status = `CONNECTION LOCKED (${st.step}/${st.pairs.length}).`;
        } else {
          this.audio.playSpark(0);
          st.selectedColor = null;
          st.status = `SHORT CIRCUIT! Wrong socket — reconnect ${expected.color.id} to ${expected.port}.`;
        }
        this._renderWireRoute();
      };
    });
  }

  // =========================================================================
  // MINIGAME 2: OSCILLOSCOPE COMPRESSOR TIMING (EAST VENT — COOLER COIL)
  // =========================================================================
  _initCoolerTiming(systemId) {
    this.activeMinigame = {
      systemId,
      type: 'cooler_timing',
      state: {
        cycle: 0,
        needed: 3,
        pos: 10,
        dir: 1,
        zoneStart: 38,
        zoneWidth: 24,
        status: 'Press [SPACE] or LOCK PHASE inside the green frequency band.',
      },
    };
    this._renderCoolerTiming();
  }

  _randomizeTimingZone(st) {
    st.zoneWidth = Math.max(13, 24 - st.cycle * 4.5);
    st.zoneStart = 14 + Math.random() * (72 - st.zoneWidth);
  }

  _renderCoolerTiming() {
    const st = this.activeMinigame.state;
    this.containerEl.innerHTML = `
      <p class="mg-desc">COMPRESSOR FREQUENCY CALIBRATION — LOCK 3 CYCLES TO RESTART COIL</p>
      <div class="mg-meter-wrap">
        <div class="mg-zone" id="mgTimingZone" style="left:${st.zoneStart}%;width:${st.zoneWidth}%"></div>
        <div class="mg-needle" id="mgTimingNeedle" style="left:${st.pos}%"></div>
      </div>
      <div class="mg-cycle-row">
        CYCLES LOCKED: <strong>${st.cycle} / ${st.needed}</strong>
      </div>
      <div class="actions">
        <button class="mg-btn" id="mgLockBtn">LOCK PHASE [SPACE]</button>
      </div>
      <p class="mg-status" id="mgTimingStatus">${st.status}</p>
    `;
    const btn = this.containerEl.querySelector('#mgLockBtn');
    if (btn) btn.onclick = () => this._attemptTimingLock();
  }

  _attemptTimingLock() {
    const st = this.activeMinigame.state;
    const hit = st.pos >= st.zoneStart && st.pos <= st.zoneStart + st.zoneWidth;
    if (hit) {
      st.cycle++;
      this.audio.playRepairTick(true);
      if (st.cycle >= st.needed) {
        this._completeRepair(this.activeMinigame.systemId);
        return;
      }
      this._randomizeTimingZone(st);
      st.status = `CYCLE ${st.cycle} LOCKED! Frequency narrowing...`;
    } else {
      st.cycle = Math.max(0, st.cycle - 1);
      this.audio.playRepairTick(false);
      st.status = 'MISSED PHASE — Compressor slipped back!';
    }
    this._renderCoolerTiming();
  }

  // =========================================================================
  // MINIGAME 3: TORQUE CRANK & BOILER PSI BALANCER (REAR VENT — AIR VALVE)
  // =========================================================================
  _initValvePressure(systemId) {
    this.activeMinigame = {
      systemId,
      type: 'valve_pressure',
      state: {
        progress: 0,
        psi: 20,
        holding: false,
        blowbackTimer: 0,
        status: 'HOLD crank to free rusted valve. RELEASE before boiler PSI hits red!',
      },
    };
    this._renderValvePressure();
  }

  _renderValvePressure() {
    const st = this.activeMinigame.state;
    this.containerEl.innerHTML = `
      <p class="mg-desc">SEIZED AIRFLOW DAMPER — CRANK TO 100% WITHOUT OVER-PRESSURIZING</p>
      <div class="mg-bar-label">VALVE OPEN PROGRESS: <span id="mgValvePct">${Math.round(st.progress)}%</span></div>
      <div class="mg-bar"><div class="mg-bar-fill good" id="mgValveFill" style="width:${st.progress}%"></div></div>
      <div class="mg-bar-label">BOILER PRESSURE (SAFE &lt; 86 PSI): <span id="mgPsiVal">${Math.round(st.psi)} PSI</span></div>
      <div class="mg-bar">
        <div class="mg-psi-danger"></div>
        <div class="mg-bar-fill warn" id="mgPsiFill" style="width:${st.psi}%"></div>
      </div>
      <div class="actions">
        <button class="mg-btn" id="mgCrankBtn">HOLD TO CRANK VALVE [SPACE]</button>
      </div>
      <p class="mg-status" id="mgValveStatus">${st.status}</p>
    `;
    const btn = this.containerEl.querySelector('#mgCrankBtn');
    if (btn) {
      btn.onmousedown = () => { st.holding = true; };
      btn.onmouseup = () => { st.holding = false; };
      btn.onmouseleave = () => { st.holding = false; };
      btn.ontouchstart = (e) => { e.preventDefault(); st.holding = true; };
      btn.ontouchend = () => { st.holding = false; };
    }
  }

  // =========================================================================
  // MINIGAME 4: BREAKER LOCKOUT & DEBRIS PIN CLEAR (WEST VENT — WEST FAN)
  // =========================================================================
  _initFanJam(systemId) {
    const pins = [1, 2, 3, 4].sort(() => Math.random() - 0.5).map(order => ({
      order,
      pulled: false,
    }));
    this.activeMinigame = {
      systemId,
      type: 'fan_jam',
      state: {
        powerOn: true,
        pins,
        nextPin: 1,
        spinUp: 0,
        status: 'STEP 1: Flip Motor Breaker OFF before touching jammed blades.',
      },
    };
    this._renderFanJam();
  }

  _renderFanJam() {
    const st = this.activeMinigame.state;
    const allPulled = st.pins.every(p => p.pulled);
    this.containerEl.innerHTML = `
      <p class="mg-desc">EXHAUST FAN LOCKOUT — 1) CUT POWER  2) PULL PINS 1→4  3) RESTORE POWER</p>
      <div class="mg-fan-row">
        <button class="mg-btn ${st.powerOn ? 'danger' : 'safe'}" id="mgBreakerBtn">
          MOTOR BREAKER: ${st.powerOn ? 'LIVE [ON]' : 'LOCKED [OFF]'}
        </button>
        <div class="mg-rpm">ROTOR RPM: <strong id="mgRpmVal">${allPulled && st.powerOn ? Math.round(st.spinUp * 1200) : 0}</strong></div>
      </div>
      <div class="mg-pin-grid">
        ${st.pins.map(p => `
          <button class="mg-btn pin-btn ${p.pulled ? 'done' : ''}" data-order="${p.order}" ${p.pulled ? 'disabled' : ''}>
            ${p.pulled ? 'CLEARED' : `JAM PIN #${p.order}`}
          </button>
        `).join('')}
      </div>
      <p class="mg-status" id="mgFanStatus">${st.status}</p>
    `;

    this.containerEl.querySelector('#mgBreakerBtn').onclick = () => {
      st.powerOn = !st.powerOn;
      this.audio.playSwitchClick(st.powerOn ? 1.1 : 0.75);
      if (!st.powerOn && !allPulled) {
        st.status = 'Power isolated. Pull jammed pins in tension order #1 → #4.';
      } else if (st.powerOn && allPulled) {
        st.status = 'Power restored! Spinning exhaust turbine to 1200 RPM...';
      } else if (st.powerOn && !allPulled) {
        st.status = 'MOTOR STILL JAMMED! Cut power before pulling pins.';
      }
      this._renderFanJam();
    };

    this.containerEl.querySelectorAll('.pin-btn').forEach(btn => {
      btn.onclick = () => {
        if (st.powerOn) {
          this.audio.playSpark(0);
          st.status = 'DANGER! Motor breaker is LIVE — switch breaker OFF first!';
          this._renderFanJam();
          return;
        }
        const ord = Number(btn.dataset.order);
        if (ord === st.nextPin) {
          const pin = st.pins.find(p => p.order === ord);
          pin.pulled = true;
          st.nextPin++;
          this.audio.playRepairTick(true);
          if (st.nextPin > 4) {
            st.status = 'All debris cleared! Flip Motor Breaker back ON to spin up fan.';
          } else {
            st.status = `Pin #${ord} cleared. Pull Pin #${st.nextPin} next.`;
          }
        } else {
          this.audio.playRepairTick(false);
          st.status = `Wrong torque sequence! Pull Pin #${st.nextPin} first.`;
        }
        this._renderFanJam();
      };
    });
  }

  // =========================================================================
  // MINIGAME 5: CIRCUIT FUSE TESTING & AMPERAGE SWAP (OFFICE SW FUSE BOX)
  // =========================================================================
  _initFuseReplace(systemId) {
    const ratings = ['15A', '20A', '30A', '20A'];
    // Pick 2 distinct slots to be blown
    const blownIdx = new Set();
    while (blownIdx.size < 2) blownIdx.add(Math.floor(Math.random() * 4));
    const slots = ratings.map((amp, i) => ({
      name: `SLOT ${String.fromCharCode(65 + i)}`,
      requiredAmp: amp,
      state: blownIdx.has(i) ? 'blown' : 'ok', // 'ok' | 'blown' | 'empty'
    }));

    this.activeMinigame = {
      systemId,
      type: 'fuse_replace',
      state: {
        slots,
        selectedSpare: null,
        status: 'Click BLOWN fuses to pull them out, then install matching spare amperage.',
      },
    };
    this._renderFuseReplace();
  }

  _renderFuseReplace() {
    const st = this.activeMinigame.state;
    const spares = ['15A', '20A', '30A'];
    this.containerEl.innerHTML = `
      <p class="mg-desc">OFFICE DISTRIBUTION PANEL — PULL BLOWN CARTRIDGES & MATCH AMPERAGE</p>
      <div class="mg-fuse-grid">
        ${st.slots.map((s, idx) => `
          <button class="mg-btn fuse-slot ${s.state}" data-idx="${idx}">
            <div class="fuse-hdr">${s.name} (${s.requiredAmp})</div>
            <div class="fuse-state">${s.state === 'ok' ? '● OK · 0.2Ω' : s.state === 'blown' ? '✖ BLOWN (PULL)' : '□ EMPTY (INSERT)'}</div>
          </button>
        `).join('')}
      </div>
      <div class="mg-spare-row">
        <span>SPARE TRAY:</span>
        ${spares.map(amp => `
          <button class="mg-btn spare-btn ${st.selectedSpare === amp ? 'selected' : ''}" data-amp="${amp}">${amp} FUSE</button>
        `).join('')}
      </div>
      <p class="mg-status">${st.status}</p>
    `;

    this.containerEl.querySelectorAll('.spare-btn').forEach(btn => {
      btn.onclick = () => {
        st.selectedSpare = btn.dataset.amp;
        this.audio.playSwitchClick(1.15);
        st.status = `Holding ${st.selectedSpare} spare fuse. Click an EMPTY ${st.selectedSpare} slot.`;
        this._renderFuseReplace();
      };
    });

    this.containerEl.querySelectorAll('.fuse-slot').forEach(btn => {
      btn.onclick = () => {
        const s = st.slots[Number(btn.dataset.idx)];
        if (s.state === 'ok') {
          st.status = `${s.name} is already intact — leave it installed.`;
        } else if (s.state === 'blown') {
          s.state = 'empty';
          this.audio.playRepairTick(true);
          st.status = `Pulled charred fuse from ${s.name}. Select a ${s.requiredAmp} spare below.`;
        } else if (s.state === 'empty') {
          if (!st.selectedSpare) {
            st.status = `Pick a ${s.requiredAmp} fuse from the spare tray first.`;
          } else if (st.selectedSpare === s.requiredAmp) {
            s.state = 'ok';
            st.selectedSpare = null;
            this.audio.playRepairTick(true);
            if (st.slots.every(x => x.state === 'ok')) {
              this._completeRepair(this.activeMinigame.systemId);
              return;
            }
            st.status = `${s.name} restored! Replace remaining blown fuse.`;
          } else {
            this.audio.playSpark(0);
            st.selectedSpare = null;
            st.status = `AMPERAGE MISMATCH! ${s.name} requires ${s.requiredAmp}!`;
          }
        }
        this._renderFuseReplace();
      };
    });
  }

  // =========================================================================
  // REAL-TIME MINIGAME TICK (Oscilloscope sweep, Valve PSI, Fan Spin-up)
  // =========================================================================
  _tickMinigame(dt) {
    const mg = this.activeMinigame;
    if (!mg) return;

    if (mg.type === 'cooler_timing') {
      const st = mg.state;
      const speed = 58 + st.cycle * 24;
      st.pos += st.dir * speed * dt;
      if (st.pos >= 98) { st.pos = 98; st.dir = -1; }
      if (st.pos <= 2)  { st.pos = 2;  st.dir = 1; }
      const needle = this.containerEl?.querySelector('#mgTimingNeedle');
      if (needle) needle.style.left = `${st.pos.toFixed(1)}%`;
    } else if (mg.type === 'valve_pressure') {
      const st = mg.state;
      if (st.blowbackTimer > 0) {
        st.blowbackTimer -= dt;
        st.psi = Math.max(15, st.psi - 50 * dt);
      } else if (st.holding) {
        st.progress = Math.min(100, st.progress + 19.5 * dt);
        st.psi = Math.min(100, st.psi + 38.0 * dt);
        if (st.psi >= 88) {
          // Steam blowback!
          st.holding = false;
          st.blowbackTimer = 0.9;
          st.progress = Math.max(0, st.progress - 22);
          this.audio.playSpark(0);
          st.status = 'STEAM BLOWBACK! Release crank before 86 PSI!';
          const statusEl = this.containerEl?.querySelector('#mgValveStatus');
          if (statusEl) statusEl.textContent = st.status;
        }
      } else {
        st.psi = Math.max(15, st.psi - 44.0 * dt);
      }

      const pctEl = this.containerEl?.querySelector('#mgValvePct');
      const fillEl = this.containerEl?.querySelector('#mgValveFill');
      const psiEl = this.containerEl?.querySelector('#mgPsiVal');
      const psiFill = this.containerEl?.querySelector('#mgPsiFill');
      if (pctEl) pctEl.textContent = `${Math.round(st.progress)}%`;
      if (fillEl) fillEl.style.width = `${st.progress.toFixed(1)}%`;
      if (psiEl) psiEl.textContent = `${Math.round(st.psi)} PSI`;
      if (psiFill) psiFill.style.width = `${st.psi.toFixed(1)}%`;

      if (st.progress >= 100) {
        this._completeRepair(mg.systemId);
      }
    } else if (mg.type === 'fan_jam') {
      const st = mg.state;
      const allPulled = st.pins.every(p => p.pulled);
      if (allPulled && st.powerOn) {
        st.spinUp = Math.min(1, st.spinUp + dt * 0.65);
        const rpmEl = this.containerEl?.querySelector('#mgRpmVal');
        if (rpmEl) rpmEl.textContent = `${Math.round(st.spinUp * 1200)}`;
        if (st.spinUp >= 1) {
          this._completeRepair(mg.systemId);
        }
      }
    }
  }
}
