/**
 * 5 Nights at Shornjays — Windows XS Simulated Security Workstation OS
 *
 * Authentic early-2000s desktop operating system running on the physical
 * Security Office desktop computer:
 *   - Classic Windows XS desktop, taskbar, Start menu, draggable windows, system tray clock
 *   - Store Application (currently empty storefront, structured for future catalog items)
 *   - Emails Application (classic office mail client with read/unread tracking & extensible registry
 *     ready for progressive story correspondence such as Ryan Thomas & lore threads)
 *   - Security Camera Application (locked during Evening Shift; hosts the live 14-camera 2-floor
 *     3D CCTV surveillance system during Night Shift with zero system duplication!)
 */

import { RYAN_EMAIL_DEFS } from './night_director.js';
import { EVENING_HANDOVER_META } from './config.js';

export const INITIAL_EMAIL_REGISTRY = [
  {
    id: 'bailey_handover',
    sender: 'Bailey <bailey@shornjays.local>',
    senderShort: 'Bailey',
    subject: 'Evening Shift Handover & Merry Kyrsmas',
    date: 'Dec 24 · 6 PM',
    preview: 'Welcome aboard for the holiday shift. Team is staying late on the Deepwoken build...',
    unlockedByDefault: true,
    body: [
      'Hey,',
      '',
      'Glad you made it through the forest road alright. Merry Kyrsmas.',
      '',
      'Rohan, Davud, Arkin, Sanjay and I are still in the main hall and upstairs suites wrapping up a few bugs on the new Deepwoken update before we head out.',
      '',
      'Feel free to walk around 1F and check out the upstairs suites during the Evening Shift. Once everyone clears out for Night Shift at 12 AM, the Security Cameras app on this computer will automatically unlock.',
      '',
      '— Bailey',
    ].join('\n'),
  },
  {
    id: 'kai_windows_xs',
    sender: 'Kai (IT Support) <it@shornjays.local>',
    senderShort: 'Kai (IT)',
    subject: 'Security Desk Upgraded to Windows XS',
    date: 'Dec 23 · 4 PM',
    preview: 'Replaced the old standalone CCTV monitor with a full Windows XS workstation...',
    unlockedByDefault: true,
    body: [
      'SECURITY DESK IT NOTICE',
      '-----------------------',
      'The old wall-mounted camera CRT has been replaced with a standard Shornjays Windows XS workstation.',
      '',
      'Installed applications:',
      '  • Security Cameras (CCTV-Net) — Scheduled active window: 12 AM – 6 AM (Night Shift only)',
      '  • Emails (XS Mail) — Internal shift memos and facility correspondence',
      '  • Store — Internal requisition catalog (currently unstocked)',
      '',
      'If any camera feeds develop heavy static interference overnight, inspect the 1F maintenance ducts.',
      '',
      '— Kai, IT Support',
    ].join('\n'),
  },
  {
    id: 'arkin_vent_memo',
    sender: 'Arkin <arkin@shornjays.local>',
    senderShort: 'Arkin',
    subject: 'Reminder: Office Temperature & West Vent Hatch',
    date: 'Dec 24 · 5 PM',
    preview: 'Quick note before midnight—keeping both blast shutters sealed heats the room fast...',
    unlockedByDefault: true,
    body: [
      'Quick heads-up for your shift tonight:',
      '',
      '1. Keeping both North and East blast doors sealed causes the Security Office temperature to climb rapidly. Open them whenever the halls are clear.',
      '2. The HVAC Cooler on your desk drops the room temperature quickly, though the compressor noise travels down the hall and attracts unwanted attention.',
      '3. The West Vent Hatch connects directly to our 1F maintenance panels (West Fan, Cooler Coil, Wiring, and Rear Valve).',
      '',
      'Stay sharp after midnight.',
      '— Arkin',
    ].join('\n'),
  },
];

export class WindowsXS {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;

    this.isOpen = false;
    this.mode = 'day';       // 'day' | 'night'
    this.devTestActive = false;

    // Store catalog (intentionally empty for now; structured for future items!)
    this.storeItems = [];
    this.storeCategory = 'all';

    // Extensible Email client state (supports progressive unlocks & Master Prompt 2 messages!)
    this.emailRegistry = new Map();
    this.unlockedEmailIds = new Set();
    this.readEmailIds = new Set();
    this.selectedEmailId = null;

    for (const em of INITIAL_EMAIL_REGISTRY) {
      this.registerEmail(em, Boolean(em.unlockedByDefault));
    }
    for (const ryanEm of RYAN_EMAIL_DEFS) {
      this.registerEmail({ ...ryanEm, unlockedByDefault: false }, false);
    }

    // Window manager state
    this.zTop = 20;
    this.startMenuOpen = false;
    this.cctvMaximized = true;
    this.windows = {
      store:   { open: false, minimized: false, title: 'Store — Shornjays Catalog', icon: 'store' },
      emails:  { open: false, minimized: false, title: 'XS Mail — Inbox',           icon: 'mail' },
      cameras: { open: false, minimized: false, title: 'CCTV-Net — Security Cameras', icon: 'cam' },
      camLock: { open: false, minimized: false, title: 'Security Cameras — Offline', icon: 'lock' },
      update:  { open: false, minimized: false, title: 'Deepwoken Build 4.8 — Status', icon: 'update' },
    };
    this.handoverReviewed = false;
    this.handoverStage = 0;
    this.observerOnly = false;
    this.operatorName = '';

    this._drag = null;
    this._bound = false;
    this.els = {};
  }

  /**
   * Registers an email in the client (and optionally unlocks it immediately).
   * Designed so future story threads (e.g. Ryan Thomas correspondence) plug straight in.
   */
  registerEmail(emailObj, unlockNow = false) {
    if (!emailObj || !emailObj.id) return;
    this.emailRegistry.set(emailObj.id, { ...emailObj });
    if (unlockNow) this.unlockedEmailIds.add(emailObj.id);
    if (this._bound) this._renderEmails();
  }

  unlockEmail(emailId) {
    if (!this.emailRegistry.has(emailId)) return false;
    const isNew = !this.unlockedEmailIds.has(emailId);
    this.unlockedEmailIds.add(emailId);
    if (this._bound) {
      this._renderEmails();
      this._syncDesktopBadges();
    }
    return isNew;
  }

  /**
   * Progressively unlocks Ryan Thomas's archived correspondence inside the existing
   * Windows XS Mail inbox based on the current Night & whether his outside note was found.
   */
  syncStoryEmails(currentNight = 1, ryanNoteFound = false) {
    const n = Math.max(1, Math.min(5, Number(currentNight) || 1));
    let newlyUnlocked = 0;
    if (n >= 1 && this.unlockEmail('ryan_01')) newlyUnlocked++;
    if ((n >= 3 || (n >= 2 && ryanNoteFound)) && this.unlockEmail('ryan_02')) newlyUnlocked++;
    if ((n >= 4 || (n >= 3 && ryanNoteFound)) && this.unlockEmail('ryan_03')) newlyUnlocked++;
    return newlyUnlocked;
  }

  addEmail(emailObj) {
    this.registerEmail(emailObj, true);
    if (this._bound) this._syncDesktopBadges();
  }

  setStoreItems(items) {
    this.storeItems = Array.isArray(items) ? [...items] : [];
    if (this._bound) this._renderStore();
  }

  addStoreItem(item) {
    if (!item) return;
    this.storeItems.push(item);
    if (this._bound) this._renderStore();
  }

  getEmailStateForSave() {
    return {
      unlockedEmails: Array.from(this.unlockedEmailIds),
      readEmails: Array.from(this.readEmailIds),
    };
  }

  loadEmailStateFromSave({ unlockedEmails, readEmails } = {}) {
    this.unlockedEmailIds.clear();
    for (const em of INITIAL_EMAIL_REGISTRY) {
      if (em.unlockedByDefault) this.unlockedEmailIds.add(em.id);
    }
    if (Array.isArray(unlockedEmails)) {
      for (const id of unlockedEmails) {
        if (this.emailRegistry.has(id)) this.unlockedEmailIds.add(id);
      }
    }
    this.readEmailIds = new Set(Array.isArray(readEmails) ? readEmails : []);
    this.selectedEmailId = null;
    if (this._bound) {
      this._renderEmails();
      this._syncDesktopBadges();
    }
  }

  resetEmailStateForNewGame() {
    this.loadEmailStateFromSave({ unlockedEmails: [], readEmails: [] });
  }

  getUnlockedEmails() {
    const out = [];
    for (const [id, em] of this.emailRegistry.entries()) {
      if (this.unlockedEmailIds.has(id)) out.push(em);
    }
    return out;
  }

  getUnreadCount() {
    let n = 0;
    for (const em of this.getUnlockedEmails()) {
      if (!this.readEmailIds.has(em.id)) n++;
    }
    return n;
  }

  bindDOM() {
    if (this._bound) return;
    const $ = (id) => document.getElementById(id);
    this.els = {
      overlay:        $('windowsXsOverlay'),
      desktop:        $('xsDesktop'),
      startBtn:       $('xsStartBtn'),
      startMenu:      $('xsStartMenu'),
      taskList:       $('xsTaskbarWindows'),
      trayClock:      $('xsTrayClock'),
      trayShift:      $('xsTrayShift'),
      trayMail:       $('xsTrayMail'),
      iconStore:      $('xsIconStore'),
      iconEmails:     $('xsIconEmails'),
      iconEmailsBadge:$('xsIconEmailsBadge'),
      iconCameras:    $('xsIconCameras'),
      iconCamLabel:   $('xsIconCamLabel'),
      iconUpdate:     $('xsIconUpdate'),
      iconLogOff:     $('xsIconLogOff'),
      logOffTopBtn:   $('xsMonitorPowerBtn'),
      winStore:       $('xsWinStore'),
      storeBody:      $('xsStoreBody'),
      winEmails:      $('xsWinEmails'),
      emailList:      $('xsEmailList'),
      emailReader:    $('xsEmailReader'),
      emailUnreadTxt: $('xsEmailUnreadText'),
      winCameras:     $('xsWinCameras'),
      winCamLock:     $('xsWinCamLock'),
      winUpdate:      $('xsWinUpdate'),
      updateBody:     $('xsUpdateBody'),
      updateConfirmBtn: $('xsUpdateConfirmBtn'),
      updateStatusTxt:  $('xsUpdateStatusTxt'),
      bezelBrand:     $('xsBezelBrand'),
      cctvCanvas:     $('xsCctvCanvas'),
      cctvCamName:    $('cctvCamName'),
      cctvClock:      $('cctvClock'),
      cctvSignalLost: $('cctvSignalLost'),
      cctvMaxBtn:     $('xsCctvMaxBtn'),
    };

    // Desktop Icons (snappy single-click launch so Night Shift security checks stay responsive!)
    this.els.iconStore?.addEventListener('click', () => this.openApp('store'));
    this.els.iconEmails?.addEventListener('click', () => this.openApp('emails'));
    this.els.iconCameras?.addEventListener('click', () => this.openApp('cameras'));
    this.els.iconUpdate?.addEventListener('click', () => this.openApp('update'));
    this.els.iconLogOff?.addEventListener('click', () => this.close(false));
    this.els.logOffTopBtn?.addEventListener('click', () => this.close(false));
    this.els.updateConfirmBtn?.addEventListener('click', () => {
      this.callbacks.onConfirmHandoverReview?.();
    });

    // Start Menu
    this.els.startBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._toggleStartMenu();
    });
    this.els.desktop?.addEventListener('mousedown', (e) => {
      if (this.startMenuOpen && !e.target.closest('#xsStartMenu') && !e.target.closest('#xsStartBtn')) {
        this._toggleStartMenu(false);
      }
    });
    document.querySelectorAll('[data-xs-launch]').forEach((el) => {
      el.addEventListener('click', () => {
        const app = el.dataset.xsLaunch;
        this._toggleStartMenu(false);
        if (app === 'logoff') this.close(false);
        else this.openApp(app);
      });
    });

    // Window controls (Minimize / Close / Focus / Drag)
    const winMap = {
      store: this.els.winStore,
      emails: this.els.winEmails,
      cameras: this.els.winCameras,
      camLock: this.els.winCamLock,
      update: this.els.winUpdate,
    };
    Object.entries(winMap).forEach(([key, winEl]) => {
      if (!winEl) return;
      winEl.addEventListener('mousedown', () => this._focusWindow(key));

      const bar = winEl.querySelector('.xs-titlebar');
      bar?.addEventListener('mousedown', (e) => {
        if (e.target.closest('button')) return;
        if (key === 'cameras' && this.cctvMaximized) return;
        this._focusWindow(key);
        const rect = winEl.getBoundingClientRect();
        const deskRect = this.els.desktop.getBoundingClientRect();
        this._drag = {
          winEl,
          offsetX: e.clientX - rect.left,
          offsetY: e.clientY - rect.top,
          deskRect,
        };
      });

      winEl.querySelector('[data-xs-min]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.minimizeApp(key);
      });
      winEl.querySelector('[data-xs-close]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.closeApp(key);
      });
    });

    // Camera Lock OK button
    document.getElementById('xsCamLockOkBtn')?.addEventListener('click', () => this.closeApp('camLock'));

    // Store Category Buttons
    document.querySelectorAll('[data-xs-store-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.storeCategory = btn.dataset.xsStoreCat || 'all';
        document.querySelectorAll('[data-xs-store-cat]').forEach(b => b.classList.toggle('active', b === btn));
        this._renderStore();
      });
    });

    // CCTV Maximize / Restore inside Windows XS
    this.els.cctvMaxBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cctvMaximized = !this.cctvMaximized;
      this.els.winCameras?.classList.toggle('maximized', this.cctvMaximized);
      this.els.cctvMaxBtn.textContent = this.cctvMaximized ? '❐' : '□';
    });

    // Tray mail quick shortcut
    this.els.trayMail?.addEventListener('click', () => this.openApp('emails'));

    // Window drag handlers
    window.addEventListener('mousemove', (e) => {
      if (!this._drag) return;
      const { winEl, offsetX, offsetY, deskRect } = this._drag;
      const x = Math.max(4, Math.min(deskRect.width - 140, e.clientX - deskRect.left - offsetX));
      const y = Math.max(4, Math.min(deskRect.height - 80, e.clientY - deskRect.top - offsetY));
      winEl.style.left = `${x}px`;
      winEl.style.top = `${y}px`;
    });
    window.addEventListener('mouseup', () => { this._drag = null; });

    this._bound = true;
    this._renderStore();
    this._renderEmails();
    this._syncDesktopBadges();
  }

  _getWinEl(key) {
    if (key === 'store') return this.els.winStore;
    if (key === 'emails') return this.els.winEmails;
    if (key === 'cameras') return this.els.winCameras;
    if (key === 'camLock') return this.els.winCamLock;
    if (key === 'update') return this.els.winUpdate;
    return null;
  }

  setHandoverReviewState({ stage = 0, reviewed = false, reviewedBy = '' } = {}) {
    this.handoverStage = stage;
    this.handoverReviewed = Boolean(reviewed);
    this.handoverReviewedBy = reviewedBy || '';
    if (this._bound) this._renderUpdateReview();
  }

  setMultiplayerMode({ observerOnly = false, operatorName = '' } = {}) {
    this.observerOnly = Boolean(observerOnly);
    this.operatorName = operatorName || '';
    if (this.els.bezelBrand) {
      if (this.observerOnly && this.operatorName) {
        this.els.bezelBrand.textContent = `SHORNJAYS MONITOR-17 // VIEW-ONLY (OPERATED BY ${this.operatorName.toUpperCase()})`;
      } else {
        this.els.bezelBrand.textContent = 'SHORNJAYS MONITOR-17 // WINDOWS XS';
      }
    }
    this.els.overlay?.classList.toggle('xs-observer-only', this.observerOnly);
  }

  _renderUpdateReview() {
    if (!this._bound || !this.els.updateBody) return;
    const lines = (EVENING_HANDOVER_META.buildNotes || []).map(l => this._esc(l)).join('<br>');
    this.els.updateBody.innerHTML =
      `<div style="font-weight:bold;color:#102b46;margin-bottom:6px">${this._esc(EVENING_HANDOVER_META.buildVersion)}</div>` +
      `<div style="line-height:1.55;font-family:monospace;font-size:12px">${lines}</div>`;
    if (this.els.updateStatusTxt) {
      if (this.handoverReviewed) {
        this.els.updateStatusTxt.textContent = this.handoverReviewedBy
          ? `REVIEW LOGGED BY ${this.handoverReviewedBy.toUpperCase()} — DELIVER DOCUMENTS TO 2F BAILEY'S SUITE`
          : "REVIEW LOGGED — DELIVER DOCUMENTS TO 2F BAILEY'S SUITE";
      } else {
        this.els.updateStatusTxt.textContent = 'PENDING EVENING SHIFT SIGN-OFF';
      }
    }
    if (this.els.updateConfirmBtn) {
      this.els.updateConfirmBtn.disabled = this.handoverReviewed || this.observerOnly;
      this.els.updateConfirmBtn.textContent = this.handoverReviewed ? 'UPDATE STATUS REVIEWED ✓' : 'CONFIRM UPDATE REVIEW';
    }
  }

  isCameraAppActive() {
    return this.isOpen && this.windows.cameras.open && !this.windows.cameras.minimized && this.isCamerasAllowed();
  }

  isCamerasAllowed() {
    return this.mode === 'night' || this.devTestActive;
  }

  setShiftContext(mode, devTestActive = false) {
    this.mode = mode;
    this.devTestActive = Boolean(devTestActive);
    if (!this.isCamerasAllowed() && this.windows.cameras.open) {
      this.closeApp('cameras');
    }
    this._syncShiftUI();
  }

  updateClock(hourText) {
    if (!this._bound) return;
    if (this.els.trayClock && this.els.trayClock.textContent !== hourText) this.els.trayClock.textContent = hourText;
    if (this.els.cctvClock && this.els.cctvClock.textContent !== hourText) this.els.cctvClock.textContent = hourText;
  }

  open({ mode = 'day', devTestActive = false, autoOpenApp = null } = {}) {
    if (!this._bound) this.bindDOM();
    this.setShiftContext(mode, devTestActive);
    this.isOpen = true;
    this._toggleStartMenu(false);
    this.els.overlay?.classList.remove('hidden');
    this._renderStore();
    this._renderEmails();
    this._syncDesktopBadges();
    this._syncTaskbar();

    if (autoOpenApp) {
      this.openApp(autoOpenApp);
    } else if (this.windows.cameras.open && !this.windows.cameras.minimized && this.isCamerasAllowed()) {
      this.callbacks.onCameraAppStateChange?.(true);
    }
    this.callbacks.onOpen?.();
  }

  close(forced = false) {
    if (!this.isOpen) return;
    this.isOpen = false;
    this._toggleStartMenu(false);
    this._drag = null;
    this.els.overlay?.classList.add('hidden');
    this.callbacks.onCameraAppStateChange?.(false);
    this.callbacks.onClose?.(forced);
  }

  openApp(key) {
    this.callbacks.onUiClick?.();
    if (key === 'cameras') {
      if (!this.isCamerasAllowed()) {
        // Evening Shift: Surveillance system not active yet!
        this.windows.camLock.open = true;
        this.windows.camLock.minimized = false;
        const el = this._getWinEl('camLock');
        el?.classList.remove('hidden');
        this._focusWindow('camLock');
        this._syncTaskbar();
        return;
      }
      this.closeApp('camLock');
      this.windows.cameras.open = true;
      this.windows.cameras.minimized = false;
      const el = this._getWinEl('cameras');
      el?.classList.remove('hidden');
      this._focusWindow('cameras');
      this._syncTaskbar();
      this.callbacks.onCameraAppStateChange?.(true);
      return;
    }

    const w = this.windows[key];
    if (!w) return;
    w.open = true;
    w.minimized = false;
    const el = this._getWinEl(key);
    el?.classList.remove('hidden');
    this._focusWindow(key);
    if (key === 'store') this._renderStore();
    if (key === 'emails') this._renderEmails();
    if (key === 'update') this._renderUpdateReview();
    this._syncTaskbar();
  }

  minimizeApp(key) {
    const w = this.windows[key];
    if (!w || !w.open) return;
    this.callbacks.onUiClick?.();
    w.minimized = true;
    this._getWinEl(key)?.classList.add('hidden');
    this._syncTaskbar();
    if (key === 'cameras') {
      this.callbacks.onCameraAppStateChange?.(false);
    }
  }

  closeApp(key) {
    const w = this.windows[key];
    if (!w) return;
    if (w.open) this.callbacks.onUiClick?.();
    w.open = false;
    w.minimized = false;
    this._getWinEl(key)?.classList.add('hidden');
    this._syncTaskbar();
    if (key === 'cameras') {
      this.callbacks.onCameraAppStateChange?.(false);
    }
  }

  _focusWindow(key) {
    const el = this._getWinEl(key);
    if (!el) return;
    this.zTop += 1;
    el.style.zIndex = String(this.zTop);
    Object.keys(this.windows).forEach((k) => {
      this._getWinEl(k)?.classList.toggle('focused', k === key);
    });
    this._syncTaskbar(key);
  }

  _toggleStartMenu(force = null) {
    this.startMenuOpen = force !== null ? Boolean(force) : !this.startMenuOpen;
    this.els.startMenu?.classList.toggle('hidden', !this.startMenuOpen);
    this.els.startBtn?.classList.toggle('active', this.startMenuOpen);
  }

  _syncShiftUI() {
    if (!this._bound) return;
    const allowed = this.isCamerasAllowed();
    this.els.iconCameras?.classList.toggle('locked', !allowed);
    if (this.els.iconCamLabel) {
      this.els.iconCamLabel.textContent = allowed ? 'Security Cameras' : 'Cameras [LOCKED]';
    }
    if (this.els.trayShift) {
      this.els.trayShift.textContent = this.devTestActive ? 'DEV LAB' : (this.mode === 'night' ? 'NIGHT SHIFT' : 'EVENING SHIFT');
    }
    const startCam = document.querySelector('[data-xs-launch="cameras"]');
    if (startCam) {
      startCam.classList.toggle('locked', !allowed);
      startCam.textContent = allowed ? 'Security Cameras (CCTV-Net)' : 'Security Cameras [OFFLINE]';
    }
  }

  _syncDesktopBadges() {
    if (!this._bound) return;
    const unread = this.getUnreadCount();
    if (this.els.iconEmailsBadge) {
      this.els.iconEmailsBadge.textContent = unread > 0 ? String(unread) : '';
      this.els.iconEmailsBadge.classList.toggle('hidden', unread <= 0);
    }
    if (this.els.trayMail) {
      this.els.trayMail.textContent = unread > 0 ? `MAIL (${unread})` : 'MAIL';
      this.els.trayMail.classList.toggle('has-unread', unread > 0);
    }
  }

  _syncTaskbar(focusedKey = null) {
    if (!this._bound || !this.els.taskList) return;
    this.els.taskList.innerHTML = '';
    Object.entries(this.windows).forEach(([key, w]) => {
      if (!w.open) return;
      const btn = document.createElement('button');
      btn.className = 'xs-task-btn' + (!w.minimized && (focusedKey === key || !focusedKey) ? ' active' : '');
      btn.textContent = w.title.split('—')[0].trim();
      btn.onclick = () => {
        if (w.minimized) {
          this.openApp(key);
        } else {
          this.minimizeApp(key);
        }
      };
      this.els.taskList.appendChild(btn);
    });
  }

  _renderStore() {
    if (!this._bound || !this.els.storeBody) return;
    const filtered = this.storeCategory === 'all'
      ? this.storeItems
      : this.storeItems.filter(it => it.category === this.storeCategory);

    if (filtered.length === 0) {
      this.els.storeBody.innerHTML =
        `<div class="xs-store-empty">` +
        `<div class="xs-store-empty-icon">[ EMPTY CATALOG ]</div>` +
        `<div class="xs-store-empty-title">No items currently available</div>` +
        `<div class="xs-store-empty-sub">The Shornjays internal Store currently has 0 listed products.<br>Check back later when requisition stock is added.</div>` +
        `</div>`;
      return;
    }

    // Ready for future store catalog additions without rebuilding Windows XS!
    this.els.storeBody.innerHTML = `<div class="xs-store-grid">` + filtered.map((it) => (
      `<div class="xs-store-card">` +
      `<div class="xs-store-card-title">${this._esc(it.name)}</div>` +
      `<div class="xs-store-card-desc">${this._esc(it.description || '')}</div>` +
      `</div>`
    )).join('') + `</div>`;
  }

  _renderEmails() {
    if (!this._bound || !this.els.emailList || !this.els.emailReader) return;
    const emails = this.getUnlockedEmails();
    const unread = this.getUnreadCount();
    if (this.els.emailUnreadTxt) {
      this.els.emailUnreadTxt.textContent = `${emails.length} message${emails.length === 1 ? '' : 's'} (${unread} unread)`;
    }

    if (emails.length === 0) {
      this.els.emailList.innerHTML = `<div class="xs-email-empty">Inbox is empty.</div>`;
      this.els.emailReader.innerHTML = `<div class="xs-email-reader-empty">Select a message to read.</div>`;
      return;
    }

    this.els.emailList.innerHTML = '';
    emails.forEach((em) => {
      const isRead = this.readEmailIds.has(em.id);
      const isSel = this.selectedEmailId === em.id;
      const row = document.createElement('div');
      row.className = 'xs-email-row' + (isRead ? ' read' : ' unread') + (isSel ? ' selected' : '');
      row.innerHTML =
        `<div class="xs-email-row-top">` +
        `<span class="xs-email-dot">${isRead ? '' : '●'}</span>` +
        `<span class="xs-email-sender">${this._esc(em.senderShort || em.sender)}</span>` +
        `<span class="xs-email-date">${this._esc(em.date || '')}</span>` +
        `</div>` +
        `<div class="xs-email-subj">${this._esc(em.subject)}</div>` +
        `<div class="xs-email-prev">${this._esc(em.preview || '')}</div>`;
      row.onclick = () => this.selectEmail(em.id);
      this.els.emailList.appendChild(row);
    });

    const active = emails.find(e => e.id === this.selectedEmailId);
    if (!active) {
      this.els.emailReader.innerHTML = `<div class="xs-email-reader-empty">Select a message from the inbox to view its contents.</div>`;
    } else {
      this.els.emailReader.innerHTML =
        `<div class="xs-mail-hdr">` +
        `<div><strong>From:</strong> ${this._esc(active.sender)}</div>` +
        `<div><strong>Subject:</strong> ${this._esc(active.subject)}</div>` +
        `<div><strong>Date:</strong> ${this._esc(active.date || '')}</div>` +
        `</div>` +
        `<div class="xs-mail-body">${this._esc(active.body).replace(/\n/g, '<br>')}</div>`;
    }
  }

  selectEmail(id) {
    if (!this.emailRegistry.has(id) || !this.unlockedEmailIds.has(id)) return;
    this.callbacks.onUiClick?.();
    this.selectedEmailId = id;
    const wasUnread = !this.readEmailIds.has(id);
    this.readEmailIds.add(id);
    this._renderEmails();
    this._syncDesktopBadges();
    if (wasUnread) {
      this.callbacks.onEmailRead?.(id);
    }
  }

  /**
   * Blits the live WebGL PS1/IR CCTV rendered frame directly into the Windows XS
   * Security Cameras application viewport canvas at full framerate!
   */
  blitCCTVFrame(sourceCanvas) {
    if (!this.isCameraAppActive() || !this.els.cctvCanvas || !sourceCanvas) return;
    const dst = this.els.cctvCanvas;
    const sw = sourceCanvas.width;
    const sh = sourceCanvas.height;
    if (sw > 0 && sh > 0 && (dst.width !== sw || dst.height !== sh)) {
      dst.width = sw;
      dst.height = sh;
    }
    const ctx = dst.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sourceCanvas, 0, 0, dst.width, dst.height);
  }

  _esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}
