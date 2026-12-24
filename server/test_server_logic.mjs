/**
 * Comprehensive Server Authority, Security, Persistence & Co-op Mechanics Verification
 * Exercises LobbyManager, GameSession, CampaignStore & Socket.IO rules directly under Node.js.
 */
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { CampaignStore } from './storage.js';
import { LobbyManager } from './lobby_manager.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shornjays-mp-test-'));
const dbPath = path.join(tmpDir, 'test_campaigns.sqlite');

// Lightweight Socket.IO mock capturing all room/player emits cleanly
const events = [];
const socketMap = new Map();
const ioMock = {
  sockets: { sockets: socketMap },
  to(target) {
    return {
      emit(event, payload) {
        events.push({ target, event, payload });
      },
    };
  },
};

function makeSock(id, ip = '127.0.0.1') {
  const s = {
    id,
    handshake: { address: ip },
    joinedRooms: [],
    join(r) { this.joinedRooms.push(r); },
    leave(r) { this.joinedRooms = this.joinedRooms.filter(x => x !== r); },
    emit(event, payload) { events.push({ target: id, event, payload }); },
  };
  socketMap.set(id, s);
  return s;
}

const store = new CampaignStore(dbPath);
const mgr = new LobbyManager({ io: ioMock, store, reconnectGraceMs: 60000 });

console.log('1. Testing Private Lobby Creation, Privacy & Invalid/Full/Locked Join Rejection...');
const s1 = makeSock('sock1', '10.0.0.1');
const s2 = makeSock('sock2', '10.0.0.2');
const s3 = makeSock('sock3', '10.0.0.3');
const s4 = makeSock('sock4', '10.0.0.4');

const cRes = mgr.createLobby(s1, { displayName: 'Alice', maxPlayers: 2 });
assert.equal(cRes.ok, true);
assert.match(cRes.lobbyCode, /^[A-Z2-9]{6}$/);
// Ensure zero IP addresses or private tokens leak inside public lobby snapshot!
const pubStr = JSON.stringify(cRes.lobby);
assert.equal(pubStr.includes('10.0.0'), false, 'IP leaked into lobby state!');
assert.equal(pubStr.includes(cRes.sessionToken), false, 'Private sessionToken leaked into lobby state!');

const badJoin = mgr.joinLobby(s2, { lobbyCode: 'ZZZZZZ', displayName: 'Bob' });
assert.equal(badJoin.ok, false);

const j2 = mgr.joinLobby(s2, { lobbyCode: cRes.lobbyCode, displayName: 'Bob' });
assert.equal(j2.ok, true);
assert.equal(j2.lobby.players.length, 2);

// Lobby full (maxPlayers=2) rejects 3rd player!
const j3Full = mgr.joinLobby(s3, { lobbyCode: cRes.lobbyCode, displayName: 'Charlie' });
assert.equal(j3Full.ok, false);
assert.match(j3Full.error, /full/i);

// Host increases maxPlayers to 3 -> Charlie joins -> Host kicks Charlie!
assert.equal(mgr.setMaxPlayers(s1.id, 3).ok, true);
const j3 = mgr.joinLobby(s3, { lobbyCode: cRes.lobbyCode, displayName: 'Charlie' });
assert.equal(j3.ok, true);
assert.equal(mgr.kickPlayer(s1.id, j3.playerId).ok, true);
const lob = mgr.getContext(s1.id).session;
assert.equal(lob.players.size, 2);

console.log('2. Testing Ready Check, Start Lock & Opening -> Evening Transition...');
// Cannot start until Bob is ready
const startNotReady = mgr.startGame(s1.id, { skipOpening: false });
assert.equal(startNotReady.ok, false);
assert.equal(mgr.setReady(s2.id, true).ok, true);
const startOk = mgr.startGame(s1.id, { skipOpening: false });
assert.equal(startOk.ok, true);
assert.equal(lob.locked, true);
assert.equal(lob.status, 'opening');

// New random outsider cannot join locked active game!
const j4Locked = mgr.joinLobby(s4, { lobbyCode: cRes.lobbyCode, displayName: 'Intruder' });
assert.equal(j4Locked.ok, false);

// Host finishes opening drive -> transitions to Evening Shift
lob.handleDriveUpdate(cRes.playerId, { t: 75.0, carDist: 1000, speed: 0, finished: true });
assert.equal(lob.status, 'playing');
assert.equal(lob.world.mode, 'day');

console.log('3. Testing Cooperative Evening Handover + Carrier Disconnect Recovery + Reconnect...');
const p1 = lob.players.get(cRes.playerId);
const p2 = lob.players.get(j2.playerId);
p2.x = -5.0; p2.z = -9.6; p2.floorY = 0;
lob.handleWorldInteract(p2.playerId, { targetId: 'handover_docs', kind: 'world' });
assert.equal(lob.world.handoverTask.carrierPlayerId, p2.playerId);
assert.equal(lob.world.handoverTask.stage, 1);

// Bob disconnects -> document automatically returns safely to 1F printer!
mgr.leaveLobby(s2, true);
assert.equal(lob.world.handoverTask.carrierPlayerId, null);
assert.equal(p2.connected, false);

// Bob reconnects within grace window using private token!
const s2New = makeSock('sock2_re', '10.0.0.2');
const rejoinRequest = { lobbyCode: cRes.lobbyCode, displayName: 'Bob', sessionToken: j2.sessionToken };
// Enforce expiry even if the next cleanup pass has not run.
const disconnectTime = p2.disconnectedAt;
p2.disconnectedAt -= mgr.reconnectGraceMs + 1;
assert.equal(mgr.joinLobby(s2New, rejoinRequest).expired, true);
assert.equal(p2.connected, false);
p2.disconnectedAt = disconnectTime;
const recon = mgr.joinLobby(s2New, rejoinRequest);
assert.equal(recon.ok, true);
assert.equal(recon.reconnected, true);
assert.equal(mgr.joinLobby(s2New, rejoinRequest).playerId, j2.playerId);
assert.equal(lob.players.get(j2.playerId), p2);
assert.equal(mgr.joinLobby(makeSock('duplicate'), rejoinRequest).ok, false);
assert.equal(p2.connected, true);

// Complete cooperative handover: Alice carries, Bob reviews, Alice files at 2F Bailey's desk!
p1.x = -5.0; p1.z = -9.6; p1.floorY = 0;
lob.handleWorldInteract(p1.playerId, { targetId: 'handover_docs', kind: 'world' });
lob.handleWorldInteract(p2.playerId, { targetId: 'handover_review_confirm', kind: 'world' });
assert.equal(lob.world.handoverTask.reviewed, true);
p1.x = -13.9; p1.z = -9.2; p1.floorY = 4.0; p1.floor = 2;
lob.handleWorldInteract(p1.playerId, { targetId: 'handover_tray', kind: 'world' });
assert.equal(lob.world.handoverTask.stage, 3);
assert.equal(lob.progression.handoverCompleted, true);

console.log('4. Testing Night Shift Shared PC Lock, Shared CCTV, Doors, Strict Budgets & Elimination/Spectator...');
lob.enterNightShift();
assert.equal(lob.world.mode, 'night');
assert.equal(lob.world.currentNight, 1);
assert.equal(lob.director.getRules().maxAttacks, 0, 'Night 1 must enforce strictly 0 regular door attacks!');

// Move both into Security Office
p1.x = -11.5; p1.z = 2.0; p1.floorY = 0; p1.floor = 1;
p2.x = -11.0; p2.z = 2.5; p2.floorY = 0; p2.floor = 1;

// 1-at-a-time PC lock & observer mode
lob.handlePcRequest(p1.playerId, 'open', {});
assert.equal(lob.world.pcOperatorId, p1.playerId);
events.length = 0;
lob.handlePcRequest(p2.playerId, 'open', {});
const obsEv = events.find(e => e.target === p2.socketId && e.event === 'pc:granted');
assert.equal(obsEv?.payload?.observerOnly, true);

// Non-operator cannot hijack CCTV camera
lob.handlePcRequest(p2.playerId, 'cctv_select', { camIndex: 5 });
assert.equal(lob.world.activeCamIndex, 0);
lob.handlePcRequest(p1.playerId, 'cctv_select', { camIndex: 5 });
assert.equal(lob.world.activeCamIndex, 5);

// Eliminate Bob while Alice survives -> Bob enters spectator mode, game keeps running!
const rohan = lob.npcs.find(a => a.id === 'rohan');
lob._killTargetPlayer(rohan, p2, 'Test catch');
assert.equal(p2.alive, false);
assert.equal(lob.status, 'playing', 'Session must continue while surviving teammates remain!');

// Verify Host Migration when Alice disconnects!
mgr.leaveLobby(s1, true);
assert.equal(lob.hostId, p2.playerId, 'Host must migrate cleanly to remaining connected player!');
const s1New = makeSock('sock1_re', '10.0.0.1');
assert.equal(mgr.joinLobby(s1New, { lobbyCode: cRes.lobbyCode, displayName: 'Alice', sessionToken: cRes.sessionToken }).ok, true);

console.log('5. Testing Shared Night 5 Progression, Ryan Note Unlock & Majority Ending Vote...');
lob.progression.currentNight = 5;
lob.progression.ryanThomasNoteFound = true;
lob.enterNightShift();
assert.equal(lob.world.currentNight, 5);
assert.equal(lob.director.getRules().maxAttacks, 8);
assert.equal(p2.alive, true, 'Eliminated player must revive on next Night!');

lob.world.nightSeconds = 60;
lob._tickNightShift(.1);
assert.equal(lob.teamTasks.length, 5);
const guard = [...lob.players.values()].find(p => p.connected && p.alive);
const interact = targetId => lob.handleWorldInteract(guard.playerId, {targetId, kind:'world'});
interact('mainFuse');
assert.equal(lob.teamTasks.length, 5);
Object.assign(guard, {x:0, z:-14.5, floorY:0, room:'Back Room'});
interact('mainFuse');
interact('mainFuse');
assert.equal(lob.teamTasks.length, 4);
for (const [id,x,z] of [['pcNW',-3.4,-8.8],['pcNE',3.4,-8.8],['pcSW',-3.8,-4.8],['pcSE',3.8,-4.8]]) {
  Object.assign(guard, {x,z,room:'Main Hall'});
  interact(id);
}
assert.equal(lob.teamTasks.length, 0);
lob.enterNightShift();
lob.world.nightSeconds = 60;
lob._tickNightShift(.1);
Object.assign(guard, {x:0,z:-7.4,room:'Main Hall'});
const hunter = lob.npcs[0];
Object.assign(hunter, {x:0,y:0,z:-7.4,state:'patrolling',currentNode:'MAIN_NORTH',targetNode:'MAIN_NORTH'});
lob._tickNightShift(.1);
assert.equal(guard.alive, false);
lob.enterNightShift();
lob.office.power = .001;
lob.world.doors.northClosed = lob.world.doors.eastLight = true;
lob.world.cctvOpen = lob.world.coolerOn = true;
lob._tickNightShift(.1);
assert.equal(lob.office.power, 0);
assert.equal(lob.world.officeLightOn || lob.world.cctvOpen || lob.world.coolerOn ||
  lob.world.doors.northClosed || lob.world.doors.eastLight, false);
lob._tickNightShift(4);
assert.equal(lob.status, 'playing');
lob._tickNightShift(.6);
assert.equal(lob.status, 'gameover');
assert.equal(lob.world.gameOverInfo.blackout, true);
lob.enterNightShift();
assert.equal(lob.office.power, 100);

// Simulate reaching 6:00 AM on Night 5 via real _tickNightShift -> opens ending_choice
lob.world.nightSeconds = 359.95;
lob._tickNightShift(0.1);
assert.equal(lob.status, 'ending_choice');
assert.equal(lob.world.endingState.choiceOpen, true);

// Tie vote: Host (Bob) votes the_bridge, Alice votes shorn_escapes -> Host breaks tie to the_bridge!
lob.handleEndingVote(p1.playerId, 'shorn_escapes');
assert.equal(lob.status, 'ending_choice');
lob.handleEndingVote(p2.playerId, 'the_bridge');
assert.equal(lob.status, 'ending');
assert.equal(lob.world.endingState.endingType, 'the_bridge');

// Verify campaign persisted cleanly in CampaignStore (SQLite / JSON)!
const saved = store.loadCampaign(lob.campaignId);
assert.ok(saved);
const prog = saved.progression || saved;
assert.equal(prog.ryanThomasNoteFound, true);
assert.equal(prog.handoverCompleted, true);

lob.stopLoop();
mgr.shutdown();
store.close();
fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('SERVER_AUTHORITY_TESTS_PASSED_100%');
