import { nightTasks } from './night_tasks.js';
import { DAY_INSPECTABLES, SYSTEM_DEFS, GAME_CONFIG } from './config.js';
import { NIGHTLY_LORE_CLUES, RYAN_OUTSIDE_NOTE } from './night_director.js';
import { OFFICE_INTRO_LINES } from './opening.js';

const el = id => document.getElementById(id);
const papers = [...DAY_INSPECTABLES, ...NIGHTLY_LORE_CLUES, RYAN_OUTSIDE_NOTE];

function record(game, id) {
  const mail = game.winXS.emailRegistry.get(id);
  if (mail) return { title: mail.subject, location: 'Windows XS Mail · ' + mail.senderShort, text: mail.body };
  return papers.find(p => p.id === id);
}

export function addEvidence(game, id, notify = true, night = game.currentNight) {
  if (game.evidence.some(e => e.id === id)) return;
  const item = record(game, id);
  if (!item) return;
  game.evidence.push({ id, night });
  if (notify) {
    el('fieldNotice').textContent = 'Evidence filed · ' + item.title + '  [TAB]';
    game.noticeUntil = game.elapsed + 4;
  }
}

export function restoreEvidence(game, save) {
  game.evidence = [];
  for (const { id, night } of save.evidence || []) addEvidence(game, id, false, night);
  // Legacy campaigns stored IDs only. Keep their original collection order.
  for (const id of [...game.discoveredClues, ...(save.readEmails || [])]) {
    addEvidence(game, id, false, 'unknown');
  }
}

export function showEvidence(game) {
  const box = el('evidenceList');
  box.replaceChildren();
  if (!game.evidence.length) box.textContent = 'No records collected yet.';
  for (const entry of game.evidence) {
    const item = record(game, entry.id);
    if (!item) continue;
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Night ' + entry.night + ' · ' + item.title + ' — ' + item.location;
    const p = document.createElement('p');
    p.textContent = item.text;
    details.append(summary, p);
    box.append(details);
  }
}

function task(game) {
  const h = game.handover;
  if (game.mp.active && game.mode === 'night' && game.teamTasks?.length) {
    const next = nightTasks.find(item => game.teamTasks.includes(item.id));
    return ['Team tasks ' + (nightTasks.length - game.teamTasks.length) + '/' + nightTasks.length,
      next.name + ' [E] · Monsters roam', next.room + ' · 1F', next.id];
  }
  if (game.mode === 'day') {
    if (h.stage >= 3) {
      if (!h.acknowledged) {
        const p = game.charMgr.agents.find(a => a.id === 'bailey').mesh.position;
        return ['Report to Bailey', 'Speak to Bailey [E] after filing.', game.world.getPlayerLocationName(p.x,p.y,p.z), 'bailey'];
      }
      return ['Begin the night shift', 'Press N when ready. Exploration is optional.', 'Any location'];
    }
    if (!h.carrierPlayerId && h.droppedPos) {
      const p = h.droppedPos;
      return ['Recover the packet', 'Pick up the dropped handover [E].',
        game.world.getPlayerLocationName(p.x, p.y || 0, p.z), 'handover_docs'];
    }
    if (!h.carrierPlayerId) return ['Collect the packet', 'Take the printed handover [E].', '1F · Main hall printer', 'handover_docs'];
    if (game.mp.active && h.carrierPlayerId !== game.mp.localPlayerId && h.reviewed)
      return ['Handover in progress', 'The carrier files the packet upstairs.', '2F · Bailey’s desk'];
    if (!h.reviewed) return ['Review build 4.8', 'Use the terminal [E] and confirm the review.', '1F · Main hall PC', 'handover_terminal'];
    return ['File the packet', 'Place it in the desk inbox [E].', '2F · Bailey’s suite', 'handover_tray'];
  }
  if (game.temperature >= GAME_CONFIG.TEMP_WARN)
    return ['Lower the temperature', 'Open safe doors and pulse the cooler.', '1F · Security desk', 'cooler'];
  const fault = Object.keys(SYSTEM_DEFS).find(k => game.maintenance.systems[k]?.broken);
  if (fault) {
    const def = SYSTEM_DEFS[fault];
    const target = fault === 'OFFICE_FUSES' ? 'fuseBox' : game.insideVent ? fault : game.doors.ventClosed ? 'ventHatch' : 'ventCrawl';
    return ['Repair · ' + def.label, target === 'ventHatch' ? 'Open the west hatch [E].' :
      target === 'ventCrawl' ? 'Enter the west duct [E].' : 'Inspect the fault [E].', '1F · ' + def.location, target];
  }
  const home = game.playerFloor === 1 && game.playerPos.x < -7.4 && game.playerPos.x > -16 &&
    game.playerPos.z > -2.4 && game.playerPos.z < 6.4;
  return ['Survive until 6 AM', home ? 'Check cameras briefly. Keep watch on both doors.' :
    'Return to the security desk.', '1F · Security office', home ? null : 'monitor'];
}

// Search the same walkable zones and furniture bounds as player collision.
// Cache the route until its destination changes or the player leaves it.
export function route(world, player, floorY, target, doors) {
  const step = .25;
  const start = { x: Math.round(player.x*4)/4, z: Math.round(player.z*4)/4, floorY };
  const queue = [start], seen = new Set();
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    if (Math.abs(p.floorY - target.y) < 2 && Math.hypot(p.x-target.x, p.z-target.z) <= 1.4) {
      const path = [];
      for (let q = p; q; q = q.prev) path.push(q);
      return path.reverse();
    }
    for (const [dx,dz] of [[step,0],[-step,0],[0,step],[0,-step]]) {
      const x = p.x+dx, z = p.z+dz;
      const key = (x*4+100)*256 + z*4+80 + (p.floorY >= 2 ? 65536 : 0);
      if (seen.has(key)) continue;
      const next = world.resolvePlayerPosition(p.x,p.floorY,p.z,x,z,doors);
      if (next.x !== x || next.z !== z) continue;
      seen.add(key);
      next.prev = p;
      queue.push(next);
    }
  }
  return [];
}

function bearing(game, id) {
  if (!id) return '';
  const goal = id === 'bailey' ? game.charMgr.agents.find(a => a.id === id)?.mesh.position :
    game.world.interactables.find(it => it.id === id || it.systemId === id)?.pos;
  if (!goal) return '';
  const p = game.playerPos;
  const distance = q => Math.hypot(p.x-q.x,p.z-q.z,game.playerFloorY-q.floorY);
  const key = [id, Math.round(goal.x), Math.round(goal.z), game.doors.bathClosed,
    game.doors.northClosed, game.doors.eastClosed, game.doors.ventClosed, game.doors.frontLocked].join('/');
  let path = game.routeCache?.path || [];
  while (path.length > 1 && distance(path[1]) <= distance(path[0])) path.shift();
  if (game.routeCache?.key !== key || (path.length && distance(path[0]) > 1)) {
    path = route(game.world, p, game.playerFloorY, goal, game.doors);
    game.routeCache = { key, path };
  }
  const next = path.length > 3 ? path[Math.min(5,path.length-1)] : goal;
  const angle = Math.atan2(next.x-p.x,p.z-next.z) + game.yaw;
  const turn = Math.round(angle*4/Math.PI);
  const dir = ['↑','↗','→','↘','↓','↙','←','↖'][((turn%8)+8)%8];
  return '  ' + dir + ' ' + (path.length > 3 ? Math.ceil(path.length/4) + ' m' : 'nearby');
}

export function updateGuidance(game) {
  if (game.elapsed < game.nextGuide) return;
  game.nextGuide = game.elapsed + .2;
  const tracker = el('taskTracker');
  tracker.hidden = game.devTestActive || game.spectating || game.dialogueOpen;
  if (tracker.hidden) return;
  const [title, action, location, id] = task(game);
  const message = title.toUpperCase() + bearing(game,id) + '\n' + action + '\n' + location;
  if (tracker.textContent !== message) tracker.textContent = message;
  if (game.elapsed < game.noticeUntil || game.toastTimer > 0 || game.mode !== 'night' || game.mp.active) return;
  const near = game.nearestTarget?.item?.id || '';
  const tip = game.winXS.isCameraAppActive() ? ['cctv','Only live CCTV holds visible enemies. A long watch cuts the signal.'] :
    /Door|Light/.test(near) ? ['doors','Seal the threatened door briefly. A timed hall light can turn Bailey or Sanjay back.'] :
    game.insideVent || near.startsWith('vent') ? ['vent','Keep the west hatch open to crawl. Use F to strobe a vent threat.'] :
    game.temperature >= GAME_CONFIG.TEMP_WARN || game.coolerOn ? ['heat','Closed doors trap heat. Open clear exits and use short cooler bursts.'] :
    Object.values(game.maintenance.systems).some(s => s.broken) ? ['repair','Find the failed unit and press E to repair it. The fuse box is in the office.'] : null;
  if (!tip || game.saveFlags['tip_'+tip[0]]) return;
  game.saveFlags['tip_'+tip[0]] = true;
  game._saveProgress();
  el('fieldNotice').textContent = tip[1];
  game.noticeUntil = game.elapsed + 5;
}

export function advanceIntro(game, skip = false) {
  const intro = game.officeIntro;
  if (!intro.active) return;
  if (skip && !intro.replay) return;
  intro.index = (intro.index ?? 0) + 1;
  intro.elapsed = 0;
  if (skip || intro.index >= OFFICE_INTRO_LINES.length) {
    intro.active = false;
    el('introSubtitleBar').classList.add('hidden');
    try { localStorage.setItem('shornjays_greeting_seen', 'yes'); } catch {}
  }
}

export function greeting(game, dt) {
  const intro = game.officeIntro;
  if (!intro.active) return false;
  const bar = el('introSubtitleBar');
  if (game.dialogueOpen || game._isAnyModalOpen()) {
    bar.classList.add('hidden');
    return false;
  }
  if (intro.index == null) {
    intro.index = 0;
    try { intro.replay = localStorage.getItem('shornjays_greeting_seen') === 'yes'; } catch {}
  }
  const line = OFFICE_INTRO_LINES[intro.index];
  if (intro.lastIdx !== intro.index) {
    intro.lastIdx = intro.index;
    game.audio.playDialogueBlip();
    el('introSubSpeaker').textContent = line.speaker + ' · ';
  }
  intro.elapsed += dt;
  const visible = Math.floor(intro.elapsed * 28);
  el('introSubText').textContent = line.text.slice(0, visible) +
    (visible >= line.text.length ? '  [SPACE] Next' + (intro.replay ? '  [X] Skip' : '') : '');
  bar.classList.remove('hidden');
  if (intro.elapsed > Math.max(6, line.text.length / 14 + 2)) advanceIntro(game);
  return true;
}
