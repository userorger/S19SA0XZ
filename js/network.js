/**
 * 5 Nights at Shornjays — Multiplayer-Ready State & Action Bus
 */

export class NetworkBus {
  constructor() {
    this.localPlayerId = 'player_1';
    this.mode = 'local';
    this.handlers = new Map();
    this.transport = null;
  }

  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(fn);
    return () => this.handlers.get(type)?.delete(fn);
  }

  dispatch(type, payload = {}, senderId = this.localPlayerId) {
    const evt = { type, payload, senderId, t: performance.now() };
    if (this.mode === 'client' && this.transport) {
      this.transport.send(JSON.stringify({ kind: 'action', evt }));
      return;
    }
    const listeners = this.handlers.get(type);
    if (listeners) for (const fn of listeners) fn(payload, senderId, evt);
    if (this.mode === 'host' && this.transport) {
      this.transport.broadcast(JSON.stringify({ kind: 'action', evt }));
    }
  }

  serializeSnapshot(state) {
    return {
      mode: state.mode,
      floor: state.playerFloor,
      nightSeconds: +state.nightSeconds.toFixed(2),
      temperature: +state.temperature.toFixed(2),
      coolerOn: !!state.coolerOn,
      officeLightOn: !!state.officeLightOn,
      doors: {
        northClosed: !!state.doors.northClosed,
        eastClosed: !!state.doors.eastClosed,
        ventClosed: !!state.doors.ventClosed,
        northLight: !!state.doors.northLight,
        eastLight: !!state.doors.eastLight,
      },
      systems: Object.fromEntries(
        Object.entries(state.systems).map(([k, v]) => [k, { health: Math.round(v.health), broken: v.broken }])
      ),
      characters: state.agents.map(a => ({
        id: a.id,
        visible: a.mesh.visible,
        node: a.currentNode,
        state: a.state,
        x: +a.mesh.position.x.toFixed(2),
        y: +a.mesh.position.y.toFixed(2),
        z: +a.mesh.position.z.toFixed(2),
      })),
    };
  }
}
