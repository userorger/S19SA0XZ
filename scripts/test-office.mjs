import assert from 'node:assert/strict';
import { Office, OFFICE } from '../js/office.js';
import { NightDirector, NIGHT_RULES, ROOM_PRESET_SPOTS } from '../js/night_director.js';

assert.ok(OFFICE.nightSeconds >= 270 && OFFICE.nightSeconds <= 288);
const camp = { northClosed: true, eastClosed: true, cooler: true };
for (let night = 1; night <= 5; night++) {
  const battery = new Office(night);
  battery.tick(10, camp);
  assert.ok(battery.power > 89, 'short emergency use');
  battery.tick(OFFICE.nightSeconds * .6, camp);
  assert.equal(battery.power, 0, 'camping must exhaust power');
  const ordinary = new Office(night);
  ordinary.tick(OFFICE.nightSeconds - 100, { lamp: true });
  ordinary.tick(70, { pc: true, camera: true });
  ordinary.tick(30, camp);
  assert.ok(ordinary.power > 0);
  const idle = new Office(night);
  const sealed = new Office(night);
  idle.tick(10, {});
  sealed.tick(10, { northClosed:true, eastClosed:true, ventClosed:true });
  assert.equal(sealed.power, idle.power);
  assert.ok(idle.power < 100);
  for (const id of ['lamp','northLight','eastLight','camera','fuseFault']) {
    const active = new Office(night);
    active.tick(10, { [id]: true });
    assert.ok(active.power < idle.power, id);
    active.tick(1, {});
    assert.equal(active.load, idle.load);
  }
  const director = new NightDirector();
  director.startNight(night, { duration: OFFICE.nightSeconds });
  const { minAttacks, maxAttacks } = NIGHT_RULES[night];
  assert.ok(director.targetAttacks >= minAttacks && director.targetAttacks <= maxAttacks);
  if (night === 1) {
    assert.equal(director.tryReserveOfficeApproach({ id: 'bailey' }, 5, 240), false);
    assert.equal(director.isOutsideSafeExplorationOpen(2.99), true);
    assert.equal(director.isOutsideSafeExplorationOpen(3), false);
  }
  const monitor = new Office(night);
  const limit = OFFICE.watchSeconds[night - 1];
  monitor.tick(limit - .1, { pc: true, camera: true }, 'a', true);
  monitor.tick(.1, { pc: true, camera: true }, 'b', true);
  monitor.tick(.1, {}, null, true);
  assert.ok(monitor.feeds.a.pressure > limit - .2);
  assert.equal(monitor.tick(.2, { pc: true, camera: true }, 'a', true, () => .5), true);
  const restored = new Office(night, JSON.parse(JSON.stringify(monitor)));
  assert.equal(restored.feeds.a.loss, 1.5);
  assert.equal(restored.power, monitor.power);
  assert.equal(restored.tick(.5, {}, null, true), false);
  assert.equal(restored.tick(1, {}, 'a', true), false);
  assert.equal(restored.feeds.a.loss, 0);
  restored.tick(1, {}, 'a', true);
  assert.equal(restored.feeds.a.pressure, 0);
}
const toggle = new Office(5);
for (let i = 0; i < 10; i++) {
  toggle.tick(.01, { cooler: true });
  toggle.tick(.01, {});
}
assert.ok(toggle.power < 99.2);
const director = new NightDirector();
for (let i = 0; i < ROOM_PRESET_SPOTS.MAIN_CENTER.length; i++) {
  assert.ok(director.reserveRoomSpot(String(i), 'MAIN_CENTER'));
}
assert.equal(director.reserveRoomSpot('extra', 'MAIN_CENTER'), null);
console.log('Office power, signal recovery, reservations and night rules passed.');
