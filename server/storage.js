/**
 * 5 Nights at Shornjays — Shared Multiplayer Campaign Persistence
 *
 * Uses Node.js built-in SQLite (`node:sqlite` on Node 22+) with automatic fallback
 * to atomic JSON storage so zero native C++ build toolchains are required.
 * Stores shared lobby campaign progression completely separately from any player's
 * local single-player save (`localStorage`).
 */

import fs from 'node:fs';
import path from 'node:path';

export class CampaignStore {
  constructor(dbPath = './data/shornjays_campaigns.sqlite') {
    this.dbPath = path.resolve(dbPath);
    this.jsonFallbackPath = this.dbPath.replace(/\.sqlite$/i, '.json');
    this.db = null;
    this.backend = 'memory';
    this._mem = new Map();
  }

  async init() {
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    try {
      const sqliteMod = await import('node:sqlite');
      if (sqliteMod && typeof sqliteMod.DatabaseSync === 'function') {
        this.db = new sqliteMod.DatabaseSync(this.dbPath);
        this.db.exec(`
          CREATE TABLE IF NOT EXISTS campaigns (
            campaign_id TEXT PRIMARY KEY,
            lobby_code TEXT NOT NULL,
            data_json TEXT NOT NULL,
            updated_at INTEGER NOT NULL
          );
          CREATE INDEX IF NOT EXISTS idx_campaigns_lobby ON campaigns(lobby_code);
        `);
        this.backend = 'sqlite';
        return this.backend;
      }
    } catch {
      // Fallback cleanly to atomic JSON file persistence on Node < 22
    }

    this.backend = 'json';
    try {
      if (fs.existsSync(this.jsonFallbackPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.jsonFallbackPath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          for (const [k, v] of Object.entries(parsed)) this._mem.set(k, v);
        }
      }
    } catch {
      this._mem.clear();
    }
    return this.backend;
  }

  saveCampaign(campaignId, lobbyCode, progression) {
    if (!campaignId) return;
    const now = Date.now();
    const record = {
      campaignId,
      lobbyCode,
      progression,
      updatedAt: now,
    };

    if (this.backend === 'sqlite' && this.db) {
      const stmt = this.db.prepare(`
        INSERT INTO campaigns (campaign_id, lobby_code, data_json, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(campaign_id) DO UPDATE SET
          lobby_code = excluded.lobby_code,
          data_json = excluded.data_json,
          updated_at = excluded.updated_at
      `);
      stmt.run(campaignId, lobbyCode, JSON.stringify(progression), now);
      return;
    }

    this._mem.set(campaignId, record);
    try {
      const tmp = `${this.jsonFallbackPath}.tmp`;
      const out = Object.fromEntries(this._mem.entries());
      fs.writeFileSync(tmp, JSON.stringify(out, null, 2), 'utf8');
      fs.renameSync(tmp, this.jsonFallbackPath);
    } catch {
      // Non-fatal persistence error
    }
  }

  loadCampaign(campaignId) {
    if (!campaignId) return null;
    if (this.backend === 'sqlite' && this.db) {
      const row = this.db.prepare('SELECT data_json FROM campaigns WHERE campaign_id = ?').get(campaignId);
      if (!row?.data_json) return null;
      try {
        return JSON.parse(row.data_json);
      } catch {
        return null;
      }
    }
    return this._mem.get(campaignId)?.progression || null;
  }

  close() {
    if (this.db && typeof this.db.close === 'function') {
      try { this.db.close(); } catch { /* ignore */ }
    }
  }
}
