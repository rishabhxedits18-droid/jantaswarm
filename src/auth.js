import crypto from 'node:crypto';

const SESSION_COOKIE = 'jsw_admin_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

/**
 * Hash a plaintext password using scrypt with a random 16-byte salt.
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verify a plaintext password against a stored `salt:hash` string using constant-time comparison.
 */
export function verifyPasswordHash(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

/**
 * Verify admin password against DB hash if customized, otherwise against ADMIN_PASSWORD env/default.
 */
export async function verifyAdminPassword(db, candidatePassword) {
  if (typeof candidatePassword !== 'string' || !candidatePassword.length) return false;
  const row = await db.get('SELECT value FROM site_settings WHERE key = ?', ['admin_password_hash']);
  if (row && row.value) {
    return verifyPasswordHash(candidatePassword, row.value);
  }
  const fallback = process.env.ADMIN_PASSWORD || 'JantaAdmin#2026';
  const a = Buffer.from(candidatePassword);
  const b = Buffer.from(fallback);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function createSession(db) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  await db.run('DELETE FROM admin_sessions WHERE expires_at < ?', [Date.now()]);
  await db.run('INSERT INTO admin_sessions (token, expires_at) VALUES (?, ?)', [token, expiresAt]);
  return { token, expiresAt };
}

export async function getSession(db, req) {
  const cookies = parseCookies(req.headers.cookie || '');
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;
  const row = await db.get('SELECT token, expires_at FROM admin_sessions WHERE token = ?', [token]);
  if (!row) return null;
  if (Number(row.expires_at) < Date.now()) {
    await db.run('DELETE FROM admin_sessions WHERE token = ?', [token]);
    return null;
  }
  return row;
}

export async function deleteSession(db, req) {
  const cookies = parseCookies(req.headers.cookie || '');
  const token = cookies[SESSION_COOKIE];
  if (token) {
    await db.run('DELETE FROM admin_sessions WHERE token = ?', [token]);
  }
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    if (key) out[key] = val;
  }
  return out;
}

export function makeSessionCookie(token, maxAgeSec = 60 * 60 * 24 * 7) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`;
}
