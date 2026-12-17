import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const DB_PATH = process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'qrmaster.db');

function ensureDir(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

ensureDir(DB_PATH);

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    telegram_id TEXT PRIMARY KEY,
    username TEXT DEFAULT '',
    first_name TEXT DEFAULT '',
    last_name TEXT DEFAULT '',
    role TEXT NOT NULL DEFAULT 'user',
    is_banned INTEGER NOT NULL DEFAULT 0,
    default_fg TEXT NOT NULL DEFAULT '#0F172A',
    default_bg TEXT NOT NULL DEFAULT '#FFFFFF',
    default_shape TEXT NOT NULL DEFAULT 'square',
    default_format TEXT NOT NULL DEFAULT 'png',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_active_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS qr_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    qr_type TEXT NOT NULL,
    title TEXT NOT NULL,
    payload TEXT NOT NULL,
    fg_color TEXT NOT NULL DEFAULT '#0F172A',
    bg_color TEXT NOT NULL DEFAULT '#FFFFFF',
    shape TEXT NOT NULL DEFAULT 'square',
    has_logo INTEGER NOT NULL DEFAULT 0,
    format TEXT NOT NULL DEFAULT 'png',
    logo_base64 TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(telegram_id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS scan_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    decoded_type TEXT NOT NULL,
    decoded_preview TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(telegram_id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS media_files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL,
    media_type TEXT NOT NULL,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL DEFAULT 0,
    file_path TEXT NOT NULL,
    view_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_qr_history_user ON qr_history(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_scan_logs_user ON scan_logs(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_media_token ON media_files(token);
`);

export function getAdminIdSet() {
  const raw = process.env.ADMIN_IDS || '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

export function isAdminId(telegramId) {
  const idStr = String(telegramId);
  if (getAdminIdSet().has(idStr)) return true;
  const row = db.prepare('SELECT role FROM users WHERE telegram_id = ?').get(idStr);
  return row?.role === 'admin';
}

export function upsertUser(tgUser) {
  const idStr = String(tgUser.id);
  const adminIds = getAdminIdSet();
  const role = adminIds.has(idStr) ? 'admin' : 'user';
  const username = tgUser.username || '';
  const firstName = tgUser.first_name || '';
  const lastName = tgUser.last_name || '';

  const existing = db.prepare('SELECT telegram_id, role FROM users WHERE telegram_id = ?').get(idStr);
  if (existing) {
    const resolvedRole = adminIds.has(idStr) ? 'admin' : existing.role;
    db.prepare(`
      UPDATE users
      SET username = ?, first_name = ?, last_name = ?, role = ?, last_active_at = datetime('now')
      WHERE telegram_id = ?
    `).run(username, firstName, lastName, resolvedRole, idStr);
  } else {
    db.prepare(`
      INSERT INTO users (telegram_id, username, first_name, last_name, role)
      VALUES (?, ?, ?, ?, ?)
    `).run(idStr, username, firstName, lastName, role);
  }

  return getUser(idStr);
}

/** @returns {any} */
export function getUser(telegramId) {
  return db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(String(telegramId)) || null;
}

export function updateUserDefaults(telegramId, updates) {
  const allowed = ['default_fg', 'default_bg', 'default_shape', 'default_format'];
  const fields = [];
  const values = [];
  for (const key of allowed) {
    if (updates[key] !== undefined) {
      fields.push(`${key} = ?`);
      values.push(updates[key]);
    }
  }
  if (fields.length === 0) return getUser(telegramId);
  values.push(String(telegramId));
  db.prepare(`UPDATE users SET ${fields.join(', ')}, last_active_at = datetime('now') WHERE telegram_id = ?`).run(...values);
  return getUser(telegramId);
}

/**
 * @param {object} opts
 * @param {string} opts.userId
 * @param {string} opts.qrType
 * @param {string} opts.title
 * @param {string} opts.payload
 * @param {string} [opts.fgColor]
 * @param {string} [opts.bgColor]
 * @param {string} [opts.shape]
 * @param {boolean} [opts.hasLogo]
 * @param {string} [opts.format]
 * @param {string|null} [opts.logoBase64]
 */
export function saveQrHistory({
  userId,
  qrType,
  title,
  payload,
  fgColor = '#0F172A',
  bgColor = '#FFFFFF',
  shape = 'square',
  hasLogo = false,
  format = 'png',
  logoBase64 = null,
}) {
  const stmt = db.prepare(`
    INSERT INTO qr_history (user_id, qr_type, title, payload, fg_color, bg_color, shape, has_logo, format, logo_base64)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(
    String(userId),
    qrType,
    String(title).slice(0, 120),
    payload,
    fgColor,
    bgColor,
    shape,
    hasLogo ? 1 : 0,
    format,
    logoBase64
  );
  return getHistoryItemById(info.lastInsertRowid);
}

export function getUserHistory(userId, limit = 5, offset = 0) {
  const idStr = String(userId);
  const items = db
    .prepare(
      `SELECT id, user_id, qr_type, title, payload, fg_color, bg_color, shape, has_logo, format, created_at
       FROM qr_history
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT ? OFFSET ?`
    )
    .all(idStr, limit, offset);
  const totalRow = db.prepare('SELECT COUNT(*) as total FROM qr_history WHERE user_id = ?').get(idStr);
  return { items, total: totalRow?.total || 0 };
}

export function getAllHistory({ limit = 50, offset = 0, type = '', search = '' } = {}) {
  const where = [];
  const params = [];
  if (type && type !== 'all') {
    where.push('h.qr_type = ?');
    params.push(type);
  }
  if (search) {
    where.push('(h.title LIKE ? OR h.payload LIKE ? OR u.username LIKE ? OR u.first_name LIKE ?)');
    const q = `%${search}%`;
    params.push(q, q, q, q);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const items = db
    .prepare(
      `SELECT h.id, h.user_id, h.qr_type, h.title, h.payload, h.fg_color, h.bg_color, h.shape, h.has_logo, h.format, h.created_at,
              u.username, u.first_name
       FROM qr_history h
       LEFT JOIN users u ON u.telegram_id = h.user_id
       ${whereSql}
       ORDER BY h.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);
  const totalRow = db
    .prepare(
      `SELECT COUNT(*) as total
       FROM qr_history h
       LEFT JOIN users u ON u.telegram_id = h.user_id
       ${whereSql}`
    )
    .get(...params);
  return { items, total: totalRow?.total || 0 };
}

/** @returns {any} */
export function getHistoryItemById(id) {
  return db.prepare('SELECT * FROM qr_history WHERE id = ?').get(Number(id)) || null;
}

export function deleteHistoryItem(id, userId = null) {
  if (userId) {
    const res = db.prepare('DELETE FROM qr_history WHERE id = ? AND user_id = ?').run(Number(id), String(userId));
    return res.changes > 0;
  }
  const res = db.prepare('DELETE FROM qr_history WHERE id = ?').run(Number(id));
  return res.changes > 0;
}

export function logScan(userId, decodedType, decodedPreview) {
  db.prepare(`
    INSERT INTO scan_logs (user_id, decoded_type, decoded_preview)
    VALUES (?, ?, ?)
  `).run(String(userId), decodedType, String(decodedPreview).slice(0, 200));
}

export function getAllUsers({ limit = 50, offset = 0, search = '' } = {}) {
  const where = search
    ? 'WHERE telegram_id LIKE ? OR username LIKE ? OR first_name LIKE ? OR last_name LIKE ?'
    : '';
  const params = search ? Array(4).fill(`%${search}%`) : [];
  const items = db
    .prepare(
      `SELECT u.*,
              (SELECT COUNT(*) FROM qr_history q WHERE q.user_id = u.telegram_id) as qr_count,
              (SELECT COUNT(*) FROM scan_logs s WHERE s.user_id = u.telegram_id) as scan_count
       FROM users u
       ${where}
       ORDER BY u.last_active_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);
  const totalRow = db.prepare(`SELECT COUNT(*) as total FROM users ${where}`).get(...params);
  return { items, total: totalRow?.total || 0 };
}

export function toggleUserBan(telegramId, banned) {
  db.prepare('UPDATE users SET is_banned = ? WHERE telegram_id = ?').run(banned ? 1 : 0, String(telegramId));
  return getUser(telegramId);
}

export function getAllActiveUserIds() {
  return db
    .prepare("SELECT telegram_id FROM users WHERE is_banned = 0 AND telegram_id NOT LIKE 'web_%'")
    .all()
    .map((r) => r.telegram_id);
}

export function getAdminStats() {
  const totalUsers = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  const telegramUsers = db.prepare("SELECT COUNT(*) as c FROM users WHERE telegram_id NOT LIKE 'web_%'").get().c;
  const activeToday = db
    .prepare("SELECT COUNT(*) as c FROM users WHERE date(last_active_at) = date('now')")
    .get().c;
  const bannedUsers = db.prepare('SELECT COUNT(*) as c FROM users WHERE is_banned = 1').get().c;
  const totalQrs = db.prepare('SELECT COUNT(*) as c FROM qr_history').get().c;
  const qrsToday = db.prepare("SELECT COUNT(*) as c FROM qr_history WHERE date(created_at) = date('now')").get().c;
  const totalScans = db.prepare('SELECT COUNT(*) as c FROM scan_logs').get().c;
  const logoQrs = db.prepare('SELECT COUNT(*) as c FROM qr_history WHERE has_logo = 1').get().c;

  const byType = db
    .prepare('SELECT qr_type, COUNT(*) as count FROM qr_history GROUP BY qr_type ORDER BY count DESC')
    .all();
  const byShape = db
    .prepare('SELECT shape, COUNT(*) as count FROM qr_history GROUP BY shape ORDER BY count DESC')
    .all();
  const byFormat = db
    .prepare('SELECT format, COUNT(*) as count FROM qr_history GROUP BY format ORDER BY count DESC')
    .all();
  const recentScans = db
    .prepare(
      `SELECT s.*, u.username, u.first_name
       FROM scan_logs s
       LEFT JOIN users u ON u.telegram_id = s.user_id
       ORDER BY s.id DESC
       LIMIT 10`
    )
    .all();

  return {
    totalUsers,
    telegramUsers,
    activeToday,
    bannedUsers,
    totalQrs,
    qrsToday,
    totalScans,
    logoQrs,
    byType,
    byShape,
    byFormat,
    recentScans,
  };
}

/**
 * @param {object} opts
 * @param {string} opts.token
 * @param {string} opts.userId
 * @param {string} opts.mediaType
 * @param {string} opts.originalName
 * @param {string} opts.mimeType
 * @param {number} opts.fileSize
 * @param {string} opts.filePath
 */
export function saveMediaFile({
  token,
  userId,
  mediaType,
  originalName,
  mimeType,
  fileSize,
  filePath,
}) {
  db.prepare(`
    INSERT INTO media_files (token, user_id, media_type, original_name, mime_type, file_size, file_path)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    token,
    String(userId),
    mediaType,
    String(originalName).slice(0, 180),
    mimeType,
    Number(fileSize) || 0,
    filePath
  );
  return getMediaByToken(token);
}

/** @returns {any} */
export function getMediaByToken(token) {
  return db.prepare('SELECT * FROM media_files WHERE token = ?').get(String(token)) || null;
}

export function incrementMediaViews(token) {
  db.prepare('UPDATE media_files SET view_count = view_count + 1 WHERE token = ?').run(String(token));
}
