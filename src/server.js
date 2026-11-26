import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDb } from './db.js';
import {
  clearSessionCookie,
  createSession,
  deleteSession,
  getSession,
  hashPassword,
  makeSessionCookie,
  verifyAdminPassword
} from './auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const VALID_VERDICTS = new Set(['FALSE', 'MISLEADING', 'NEEDS CONTEXT', 'VERIFIED']);
const VALID_SUB_TYPES = new Set(['FACT_CHECK_REQUEST', 'HELP_TIP', 'CIVIC_ISSUE']);
const VALID_SUB_STATUS = new Set(['PENDING', 'APPROVED', 'REJECTED']);
const VALID_PROMISE_STATUS = new Set(['KEPT', 'DELAYED', 'BROKEN', 'STILL WAITING']);
const VALID_AUDIT_STATUS = new Set(['OPEN', 'VERIFIED', 'RESOLVED', 'HIDDEN']);
const VALID_AVATARS = new Set(['shield', 'roach', 'owl', 'megaphone', 'chai', 'scales']);

/**
 * Load simple KEY=VALUE pairs from .env if present (without overriding existing env vars).
 */
export function loadDotEnv(envPath = path.join(ROOT_DIR, '.env')) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function sendJson(res, status, data, extraHeaders = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(payload);
}

function readJsonBody(req, maxBytes = 1024 * 512) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function safeStr(v, maxLen = 4000) {
  if (typeof v !== 'string') return '';
  return v.trim().slice(0, maxLen);
}

function parseJsonArray(raw, fallback = []) {
  if (Array.isArray(raw)) return raw.map((x) => String(x).trim()).filter(Boolean);
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((x) => String(x).trim()).filter(Boolean);
    } catch {
      return raw
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return fallback;
}

async function recordAudit(db, action, targetType, targetId, summary) {
  await db.run(
    'INSERT INTO audit_logs (action, target_type, target_id, summary) VALUES (?, ?, ?, ?)',
    [action, targetType, String(targetId ?? ''), safeStr(summary, 300)]
  );
}

async function formatSettings(db) {
  const rows = await db.all('SELECT key, value FROM site_settings WHERE key != ?', ['admin_password_hash']);
  const map = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }
  let manifesto = [];
  try {
    manifesto = JSON.parse(map.manifesto_json || '[]');
  } catch {
    manifesto = [];
  }
  return {
    site_name: map.site_name || 'JantaSwarm',
    site_tagline: map.site_tagline || "The People's Ministry",
    alert_banner: map.alert_banner || '',
    alert_enabled: map.alert_enabled === '1',
    manifesto
  };
}

function hydrateMember(row) {
  if (!row) return null;
  let badges = [];
  try {
    badges = JSON.parse(row.badges_json || '[]');
  } catch {
    badges = [];
  }
  return {
    id: Number(row.id),
    member_code: row.member_code,
    name: row.name,
    location: row.location,
    ministry: row.ministry,
    satirical_title: row.satirical_title,
    motto: row.motto,
    badges,
    avatar_icon: VALID_AVATARS.has(row.avatar_icon) ? row.avatar_icon : 'shield',
    is_verified: Boolean(row.is_verified),
    created_at: row.created_at
  };
}

function hydrateKit(row) {
  return {
    id: Number(row.id),
    ministry: row.ministry,
    title: row.title,
    tldr: row.tldr,
    bare_minimum_10m: row.bare_minimum_10m,
    guru_lie: row.guru_lie,
    steps: parseJsonArray(row.steps_json),
    script_template: row.script_template,
    is_published: Boolean(row.is_published),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function hydratePack(row) {
  return {
    id: Number(row.id),
    title: row.title,
    category: row.category,
    urgency: row.urgency,
    description: row.description,
    checklist: parseJsonArray(row.checklist_json),
    template_text: row.template_text,
    is_published: Boolean(row.is_published),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function hydratePoll(row) {
  if (!row) return null;
  let options = [];
  try {
    options = JSON.parse(row.options_json || '[]');
  } catch {
    options = [];
  }
  return {
    id: Number(row.id),
    question: row.question,
    options,
    is_active: Boolean(row.is_active),
    created_at: row.created_at
  };
}

function serveStatic(res, reqPath) {
  let target = reqPath;
  if (target === '/' || target === '') target = '/index.html';
  else if (target === '/admin' || target === '/admin/') target = '/admin.html';

  const resolved = path.resolve(PUBLIC_DIR, `.${target}`);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }

  const ext = path.extname(resolved).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache'
  });
  fs.createReadStream(resolved).pipe(res);
}

export async function createAppServer(dbPath = path.join(ROOT_DIR, 'data', 'jantaswarm.db')) {
  const db = await initDb(dbPath);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = url.pathname;
      const method = req.method || 'GET';

      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, { ok: true, db_mode: db.mode });
      }

      // --- PUBLIC API ---
      if (pathname === '/api/bootstrap' && method === 'GET') {
        const [
          settings,
          factChecks,
          kitsRows,
          packsRows,
          approvedSubmissions,
          membersRows,
          totalRow,
          promises,
          civicAudits,
          vaultResources,
          pollRow,
          cityLeaderboard
        ] = await Promise.all([
          formatSettings(db),
          db.all('SELECT * FROM fact_checks WHERE is_published = 1 ORDER BY is_featured DESC, id DESC'),
          db.all('SELECT * FROM survival_kits WHERE is_published = 1 ORDER BY id DESC'),
          db.all('SELECT * FROM action_packs WHERE is_published = 1 ORDER BY id DESC'),
          db.all("SELECT * FROM community_submissions WHERE status = 'APPROVED' ORDER BY id DESC LIMIT 30"),
          db.all('SELECT * FROM members ORDER BY id DESC LIMIT 24'),
          db.get('SELECT COUNT(*) AS c FROM members'),
          db.all('SELECT * FROM promises WHERE is_published = 1 ORDER BY id DESC'),
          db.all("SELECT * FROM civic_audits WHERE status != 'HIDDEN' ORDER BY cosign_count DESC, id DESC LIMIT 40"),
          db.all('SELECT * FROM vault_resources WHERE is_published = 1 ORDER BY id DESC'),
          db.get('SELECT * FROM polls WHERE is_active = 1 ORDER BY id DESC LIMIT 1'),
          db.all(
            `SELECT location, COUNT(*) AS count
             FROM members
             GROUP BY location
             ORDER BY count DESC, location ASC
             LIMIT 10`
          )
        ]);

        const survivalKits = kitsRows.map(hydrateKit);
        const actionPacks = packsRows.map(hydratePack);
        const members = membersRows.map(hydrateMember);
        const totalMembers = Number(totalRow?.c || 0);

        return sendJson(res, 200, {
          settings,
          fact_checks: factChecks,
          survival_kits: survivalKits,
          action_packs: actionPacks,
          community_board: approvedSubmissions,
          members,
          promises,
          civic_audits: civicAudits,
          vault_resources: vaultResources,
          active_poll: hydratePoll(pollRow),
          city_leaderboard: cityLeaderboard.map((c) => ({ location: c.location, count: Number(c.count) })),
          stats: {
            total_members: totalMembers,
            total_fact_checks: factChecks.length,
            total_kits: survivalKits.length,
            total_packs: actionPacks.length,
            total_promises: promises.length,
            total_audits: civicAudits.length,
            total_vault: vaultResources.length
          }
        });
      }

      const memberMatch = pathname.match(/^\/api\/members\/([A-Za-z0-9-]+)$/);
      if (memberMatch && method === 'GET') {
        const row = await db.get('SELECT * FROM members WHERE member_code = ?', [memberMatch[1]]);
        if (!row) return sendJson(res, 404, { error: 'Citizen ID not found' });
        return sendJson(res, 200, { member: hydrateMember(row) });
      }

      if (pathname === '/api/members' && method === 'POST') {
        const body = await readJsonBody(req);
        const name = safeStr(body.name, 80);
        const location = safeStr(body.location, 80) || 'Earth / Online';
        const ministry = safeStr(body.ministry, 80) || 'Ministry of Democracy & Truth';
        const satirical_title = safeStr(body.satirical_title, 80) || 'Chief Receipt Collector';
        const motto = safeStr(body.motto, 160);
        const badges = parseJsonArray(body.badges, ['Swarm Citizen', 'Fact-Checker']).slice(0, 4);
        const avatar_icon = VALID_AVATARS.has(body.avatar_icon) ? body.avatar_icon : 'shield';

        if (!name || name.length < 2) {
          return sendJson(res, 400, { error: 'Please enter a name (at least 2 characters).' });
        }

        const seqRow = await db.get('SELECT COALESCE(MAX(id), 0) + 1 AS n FROM members');
        const nextSeq = Number(seqRow?.n || 1);
        const memberCode = `JSW-2026-${String(nextSeq).padStart(4, '0')}`;

        const info = await db.run(
          `INSERT INTO members (member_code, name, location, ministry, satirical_title, motto, badges_json, avatar_icon, is_verified)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [memberCode, name, location, ministry, satirical_title, motto, JSON.stringify(badges), avatar_icon]
        );

        const created = await db.get('SELECT * FROM members WHERE id = ?', [info.lastInsertRowid]);
        const totalRow = await db.get('SELECT COUNT(*) AS c FROM members');
        return sendJson(res, 201, {
          member: hydrateMember(created),
          total_members: Number(totalRow?.c || 0)
        });
      }

      if (pathname === '/api/submissions' && method === 'POST') {
        const body = await readJsonBody(req);
        const submission_type = VALID_SUB_TYPES.has(body.submission_type)
          ? body.submission_type
          : 'FACT_CHECK_REQUEST';
        const author_name = safeStr(body.author_name, 80) || 'Anonymous Citizen';
        const location = safeStr(body.location, 80);
        const title = safeStr(body.title, 180);
        const details = safeStr(body.details, 2000);

        if (!title || !details) {
          return sendJson(res, 400, { error: 'Title and details are required.' });
        }

        const info = await db.run(
          `INSERT INTO community_submissions (submission_type, author_name, location, title, details, status)
           VALUES (?, ?, ?, ?, ?, 'PENDING')`,
          [submission_type, author_name, location, title, details]
        );

        const row = await db.get('SELECT * FROM community_submissions WHERE id = ?', [info.lastInsertRowid]);
        return sendJson(res, 201, { submission: row });
      }

      // Civic Audits (Public create + "+1 Happened to Me" co-sign)
      if (pathname === '/api/audits' && method === 'POST') {
        const body = await readJsonBody(req);
        const title = safeStr(body.title, 180);
        const category = safeStr(body.category, 80) || 'Local Infrastructure';
        const city = safeStr(body.city, 80) || 'India / Online';
        const details = safeStr(body.details, 2000);
        const evidence_url = safeStr(body.evidence_url, 400);
        const author_name = safeStr(body.author_name, 80) || 'Citizen Auditor';

        if (!title || !details) {
          return sendJson(res, 400, { error: 'Issue title and details are required.' });
        }

        const info = await db.run(
          `INSERT INTO civic_audits (title, category, city, details, evidence_url, author_name, cosign_count, status)
           VALUES (?, ?, ?, ?, ?, ?, 1, 'OPEN')`,
          [title, category, city, details, evidence_url, author_name]
        );
        const audit = await db.get('SELECT * FROM civic_audits WHERE id = ?', [info.lastInsertRowid]);
        return sendJson(res, 201, { audit });
      }

      const cosignMatch = pathname.match(/^\/api\/audits\/(\d+)\/cosign$/);
      if (cosignMatch && method === 'POST') {
        const id = Number(cosignMatch[1]);
        const existing = await db.get('SELECT * FROM civic_audits WHERE id = ?', [id]);
        if (!existing || existing.status === 'HIDDEN') {
          return sendJson(res, 404, { error: 'Civic audit not found' });
        }
        await db.run('UPDATE civic_audits SET cosign_count = cosign_count + 1 WHERE id = ?', [id]);
        const updated = await db.get('SELECT * FROM civic_audits WHERE id = ?', [id]);
        return sendJson(res, 200, { audit: updated });
      }

      // Live Pulse Poll Vote
      const pollVoteMatch = pathname.match(/^\/api\/polls\/(\d+)\/vote$/);
      if (pollVoteMatch && method === 'POST') {
        const id = Number(pollVoteMatch[1]);
        const body = await readJsonBody(req);
        const optionId = safeStr(body.option_id, 60);
        const pollRow = await db.get('SELECT * FROM polls WHERE id = ? AND is_active = 1', [id]);
        if (!pollRow) return sendJson(res, 404, { error: 'Active poll not found' });

        const options = JSON.parse(pollRow.options_json || '[]');
        const target = options.find((o) => o.id === optionId);
        if (!target) return sendJson(res, 400, { error: 'Invalid poll option' });

        target.votes = Number(target.votes || 0) + 1;
        await db.run('UPDATE polls SET options_json = ? WHERE id = ?', [JSON.stringify(options), id]);
        return sendJson(res, 200, { poll: hydratePoll(await db.get('SELECT * FROM polls WHERE id = ?', [id])) });
      }

      // Search Telemetry
      if (pathname === '/api/telemetry/search' && method === 'POST') {
        const body = await readJsonBody(req);
        const term = safeStr(body.term, 60).toLowerCase();
        if (term.length >= 2) {
          await db.run(
            `INSERT INTO search_logs (term, hits, last_searched_at) VALUES (?, 1, datetime('now'))
             ON CONFLICT(term) DO UPDATE SET hits = hits + 1, last_searched_at = datetime('now')`,
            [term]
          );
        }
        return sendJson(res, 200, { ok: true });
      }

      // --- ADMIN AUTH ---
      if (pathname === '/api/admin/me' && method === 'GET') {
        const sess = await getSession(db, req);
        return sendJson(res, 200, { authenticated: Boolean(sess) });
      }

      if (pathname === '/api/admin/login' && method === 'POST') {
        const body = await readJsonBody(req);
        if (!(await verifyAdminPassword(db, body.password || ''))) {
          return sendJson(res, 401, { error: 'Incorrect admin password.' });
        }
        const sess = await createSession(db);
        await recordAudit(db, 'LOGIN', 'admin_session', '', 'Admin unlocked command panel');
        return sendJson(
          res,
          200,
          { authenticated: true },
          { 'Set-Cookie': makeSessionCookie(sess.token) }
        );
      }

      if (pathname === '/api/admin/logout' && method === 'POST') {
        await deleteSession(db, req);
        return sendJson(
          res,
          200,
          { authenticated: false },
          { 'Set-Cookie': clearSessionCookie() }
        );
      }

      // --- ADMIN PROTECTED API ---
      if (pathname.startsWith('/api/admin/')) {
        const sess = await getSession(db, req);
        if (!sess) {
          return sendJson(res, 401, { error: 'Admin authentication required.' });
        }

        if (pathname === '/api/admin/overview' && method === 'GET') {
          const [
            settings,
            fact_checks,
            kitsRows,
            packsRows,
            submissions,
            membersRows,
            promises,
            civic_audits,
            vault_resources,
            pollsRows,
            search_logs,
            audit_logs
          ] = await Promise.all([
            formatSettings(db),
            db.all('SELECT * FROM fact_checks ORDER BY id DESC'),
            db.all('SELECT * FROM survival_kits ORDER BY id DESC'),
            db.all('SELECT * FROM action_packs ORDER BY id DESC'),
            db.all('SELECT * FROM community_submissions ORDER BY id DESC'),
            db.all('SELECT * FROM members ORDER BY id DESC'),
            db.all('SELECT * FROM promises ORDER BY id DESC'),
            db.all('SELECT * FROM civic_audits ORDER BY cosign_count DESC, id DESC'),
            db.all('SELECT * FROM vault_resources ORDER BY id DESC'),
            db.all('SELECT * FROM polls ORDER BY id DESC'),
            db.all('SELECT * FROM search_logs ORDER BY hits DESC, last_searched_at DESC LIMIT 25'),
            db.all('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 40')
          ]);

          return sendJson(res, 200, {
            settings,
            fact_checks,
            survival_kits: kitsRows.map(hydrateKit),
            action_packs: packsRows.map(hydratePack),
            submissions,
            members: membersRows.map(hydrateMember),
            promises,
            civic_audits,
            vault_resources,
            polls: pollsRows.map(hydratePoll),
            search_logs,
            audit_logs
          });
        }

        // Full JSON Backup Export
        if (pathname === '/api/admin/export' && method === 'GET') {
          const [settings, fact_checks, kitsRows, packsRows, submissions, membersRows, promises, civic_audits, vault_resources, pollsRows] =
            await Promise.all([
              formatSettings(db),
              db.all('SELECT * FROM fact_checks ORDER BY id DESC'),
              db.all('SELECT * FROM survival_kits ORDER BY id DESC'),
              db.all('SELECT * FROM action_packs ORDER BY id DESC'),
              db.all('SELECT * FROM community_submissions ORDER BY id DESC'),
              db.all('SELECT * FROM members ORDER BY id DESC'),
              db.all('SELECT * FROM promises ORDER BY id DESC'),
              db.all('SELECT * FROM civic_audits ORDER BY id DESC'),
              db.all('SELECT * FROM vault_resources ORDER BY id DESC'),
              db.all('SELECT * FROM polls ORDER BY id DESC')
            ]);

          await recordAudit(db, 'EXPORT', 'database', 'all', 'Exported full JSON database backup');
          const backup = {
            exported_at: new Date().toISOString(),
            settings,
            fact_checks,
            survival_kits: kitsRows.map(hydrateKit),
            action_packs: packsRows.map(hydratePack),
            promises,
            civic_audits,
            vault_resources,
            polls: pollsRows.map(hydratePoll),
            community_submissions: submissions,
            members: membersRows.map(hydrateMember)
          };
          return sendJson(res, 200, backup, {
            'Content-Disposition': `attachment; filename="jantaswarm-backup-${new Date().toISOString().slice(0, 10)}.json"`
          });
        }

        // Fact Checks CRUD
        if (pathname === '/api/admin/fact-checks' && method === 'POST') {
          const body = await readJsonBody(req);
          const claim = safeStr(body.claim, 500);
          const verdict = VALID_VERDICTS.has(body.verdict) ? body.verdict : 'MISLEADING';
          const category = safeStr(body.category, 80) || 'Democracy & Civic Rights';
          const summary = safeStr(body.summary, 2000);
          const evidence = safeStr(body.evidence, 3000);
          const source_url = safeStr(body.source_url, 500);
          const action_tip = safeStr(body.action_tip, 1000);
          const is_featured = body.is_featured ? 1 : 0;
          const is_published = body.is_published === false ? 0 : 1;

          if (!claim || !summary || !evidence) {
            return sendJson(res, 400, { error: 'Claim, summary, and evidence are required.' });
          }

          const info = await db.run(
            `INSERT INTO fact_checks (claim, verdict, category, summary, evidence, source_url, action_tip, is_featured, is_published)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [claim, verdict, category, summary, evidence, source_url, action_tip, is_featured, is_published]
          );
          await recordAudit(db, 'CREATE', 'fact_check', info.lastInsertRowid, `${verdict}: ${claim.slice(0, 80)}`);

          const item = await db.get('SELECT * FROM fact_checks WHERE id = ?', [info.lastInsertRowid]);
          return sendJson(res, 201, { item });
        }

        const fcMatch = pathname.match(/^\/api\/admin\/fact-checks\/(\d+)$/);
        if (fcMatch) {
          const id = Number(fcMatch[1]);
          const existing = await db.get('SELECT * FROM fact_checks WHERE id = ?', [id]);
          if (!existing) return sendJson(res, 404, { error: 'Fact check not found' });

          if (method === 'PUT') {
            const body = await readJsonBody(req);
            const claim = body.claim !== undefined ? safeStr(body.claim, 500) : existing.claim;
            const verdict = VALID_VERDICTS.has(body.verdict) ? body.verdict : existing.verdict;
            const category = body.category !== undefined ? safeStr(body.category, 80) : existing.category;
            const summary = body.summary !== undefined ? safeStr(body.summary, 2000) : existing.summary;
            const evidence = body.evidence !== undefined ? safeStr(body.evidence, 3000) : existing.evidence;
            const source_url = body.source_url !== undefined ? safeStr(body.source_url, 500) : existing.source_url;
            const action_tip = body.action_tip !== undefined ? safeStr(body.action_tip, 1000) : existing.action_tip;
            const is_featured = body.is_featured !== undefined ? (body.is_featured ? 1 : 0) : existing.is_featured;
            const is_published = body.is_published !== undefined ? (body.is_published ? 1 : 0) : existing.is_published;

            await db.run(
              `UPDATE fact_checks
               SET claim=?, verdict=?, category=?, summary=?, evidence=?, source_url=?, action_tip=?, is_featured=?, is_published=?, updated_at=datetime('now')
               WHERE id=?`,
              [claim, verdict, category, summary, evidence, source_url, action_tip, is_featured, is_published, id]
            );
            await recordAudit(db, 'UPDATE', 'fact_check', id, `Updated verdict=${verdict}`);

            return sendJson(res, 200, { item: await db.get('SELECT * FROM fact_checks WHERE id = ?', [id]) });
          }

          if (method === 'DELETE') {
            await db.run('DELETE FROM fact_checks WHERE id = ?', [id]);
            await recordAudit(db, 'DELETE', 'fact_check', id, `Deleted fact check: ${existing.claim.slice(0, 80)}`);
            return sendJson(res, 200, { deleted: true });
          }
        }

        // Survival Kits CRUD
        if (pathname === '/api/admin/survival-kits' && method === 'POST') {
          const body = await readJsonBody(req);
          const ministry = safeStr(body.ministry, 100) || 'Ministry of Being Broke';
          const title = safeStr(body.title, 200);
          const tldr = safeStr(body.tldr, 1000);
          const bare_minimum_10m = safeStr(body.bare_minimum_10m, 1000);
          const guru_lie = safeStr(body.guru_lie, 500);
          const steps = parseJsonArray(body.steps);
          const script_template = safeStr(body.script_template, 3000);
          const is_published = body.is_published === false ? 0 : 1;

          if (!title || !tldr || !bare_minimum_10m) {
            return sendJson(res, 400, { error: 'Title, TL;DR, and 10-minute move are required.' });
          }

          const info = await db.run(
            `INSERT INTO survival_kits (ministry, title, tldr, bare_minimum_10m, guru_lie, steps_json, script_template, is_published)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [ministry, title, tldr, bare_minimum_10m, guru_lie, JSON.stringify(steps), script_template, is_published]
          );
          await recordAudit(db, 'CREATE', 'survival_kit', info.lastInsertRowid, title);

          const item = hydrateKit(await db.get('SELECT * FROM survival_kits WHERE id = ?', [info.lastInsertRowid]));
          return sendJson(res, 201, { item });
        }

        const kitMatch = pathname.match(/^\/api\/admin\/survival-kits\/(\d+)$/);
        if (kitMatch) {
          const id = Number(kitMatch[1]);
          const existing = await db.get('SELECT * FROM survival_kits WHERE id = ?', [id]);
          if (!existing) return sendJson(res, 404, { error: 'Survival kit not found' });

          if (method === 'PUT') {
            const body = await readJsonBody(req);
            const ministry = body.ministry !== undefined ? safeStr(body.ministry, 100) : existing.ministry;
            const title = body.title !== undefined ? safeStr(body.title, 200) : existing.title;
            const tldr = body.tldr !== undefined ? safeStr(body.tldr, 1000) : existing.tldr;
            const bare_minimum_10m =
              body.bare_minimum_10m !== undefined ? safeStr(body.bare_minimum_10m, 1000) : existing.bare_minimum_10m;
            const guru_lie = body.guru_lie !== undefined ? safeStr(body.guru_lie, 500) : existing.guru_lie;
            const steps_json =
              body.steps !== undefined ? JSON.stringify(parseJsonArray(body.steps)) : existing.steps_json;
            const script_template =
              body.script_template !== undefined ? safeStr(body.script_template, 3000) : existing.script_template;
            const is_published =
              body.is_published !== undefined ? (body.is_published ? 1 : 0) : existing.is_published;

            await db.run(
              `UPDATE survival_kits
               SET ministry=?, title=?, tldr=?, bare_minimum_10m=?, guru_lie=?, steps_json=?, script_template=?, is_published=?, updated_at=datetime('now')
               WHERE id=?`,
              [ministry, title, tldr, bare_minimum_10m, guru_lie, steps_json, script_template, is_published, id]
            );
            await recordAudit(db, 'UPDATE', 'survival_kit', id, title);

            return sendJson(res, 200, {
              item: hydrateKit(await db.get('SELECT * FROM survival_kits WHERE id = ?', [id]))
            });
          }

          if (method === 'DELETE') {
            await db.run('DELETE FROM survival_kits WHERE id = ?', [id]);
            await recordAudit(db, 'DELETE', 'survival_kit', id, existing.title);
            return sendJson(res, 200, { deleted: true });
          }
        }

        // Action Packs CRUD
        if (pathname === '/api/admin/action-packs' && method === 'POST') {
          const body = await readJsonBody(req);
          const title = safeStr(body.title, 200);
          const category = safeStr(body.category, 80) || 'Saving Democracy & RTI';
          const urgency = safeStr(body.urgency, 40) || 'ESSENTIAL';
          const description = safeStr(body.description, 1500);
          const checklist = parseJsonArray(body.checklist);
          const template_text = safeStr(body.template_text, 4000);
          const is_published = body.is_published === false ? 0 : 1;

          if (!title || !description || !template_text) {
            return sendJson(res, 400, { error: 'Title, description, and template text are required.' });
          }

          const info = await db.run(
            `INSERT INTO action_packs (title, category, urgency, description, checklist_json, template_text, is_published)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [title, category, urgency, description, JSON.stringify(checklist), template_text, is_published]
          );
          await recordAudit(db, 'CREATE', 'action_pack', info.lastInsertRowid, title);

          const item = hydratePack(await db.get('SELECT * FROM action_packs WHERE id = ?', [info.lastInsertRowid]));
          return sendJson(res, 201, { item });
        }

        const packMatch = pathname.match(/^\/api\/admin\/action-packs\/(\d+)$/);
        if (packMatch) {
          const id = Number(packMatch[1]);
          const existing = await db.get('SELECT * FROM action_packs WHERE id = ?', [id]);
          if (!existing) return sendJson(res, 404, { error: 'Action pack not found' });

          if (method === 'PUT') {
            const body = await readJsonBody(req);
            const title = body.title !== undefined ? safeStr(body.title, 200) : existing.title;
            const category = body.category !== undefined ? safeStr(body.category, 80) : existing.category;
            const urgency = body.urgency !== undefined ? safeStr(body.urgency, 40) : existing.urgency;
            const description = body.description !== undefined ? safeStr(body.description, 1500) : existing.description;
            const checklist_json =
              body.checklist !== undefined ? JSON.stringify(parseJsonArray(body.checklist)) : existing.checklist_json;
            const template_text =
              body.template_text !== undefined ? safeStr(body.template_text, 4000) : existing.template_text;
            const is_published =
              body.is_published !== undefined ? (body.is_published ? 1 : 0) : existing.is_published;

            await db.run(
              `UPDATE action_packs
               SET title=?, category=?, urgency=?, description=?, checklist_json=?, template_text=?, is_published=?, updated_at=datetime('now')
               WHERE id=?`,
              [title, category, urgency, description, checklist_json, template_text, is_published, id]
            );
            await recordAudit(db, 'UPDATE', 'action_pack', id, title);

            return sendJson(res, 200, {
              item: hydratePack(await db.get('SELECT * FROM action_packs WHERE id = ?', [id]))
            });
          }

          if (method === 'DELETE') {
            await db.run('DELETE FROM action_packs WHERE id = ?', [id]);
            await recordAudit(db, 'DELETE', 'action_pack', id, existing.title);
            return sendJson(res, 200, { deleted: true });
          }
        }

        // Promises Tracker CRUD
        if (pathname === '/api/admin/promises' && method === 'POST') {
          const body = await readJsonBody(req);
          const title = safeStr(body.title, 220);
          const authority = safeStr(body.authority, 120) || 'Public Authority';
          const deadline = safeStr(body.deadline, 60);
          const status = VALID_PROMISE_STATUS.has(body.status) ? body.status : 'STILL WAITING';
          const summary = safeStr(body.summary, 1500);
          const receipt_url = safeStr(body.receipt_url, 400);
          const is_published = body.is_published === false ? 0 : 1;

          if (!title || !summary) {
            return sendJson(res, 400, { error: 'Title and summary are required.' });
          }

          const info = await db.run(
            `INSERT INTO promises (title, authority, deadline, status, summary, receipt_url, is_published)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [title, authority, deadline, status, summary, receipt_url, is_published]
          );
          await recordAudit(db, 'CREATE', 'promise', info.lastInsertRowid, `${status}: ${title}`);
          return sendJson(res, 201, { item: await db.get('SELECT * FROM promises WHERE id = ?', [info.lastInsertRowid]) });
        }

        const promiseMatch = pathname.match(/^\/api\/admin\/promises\/(\d+)$/);
        if (promiseMatch) {
          const id = Number(promiseMatch[1]);
          const existing = await db.get('SELECT * FROM promises WHERE id = ?', [id]);
          if (!existing) return sendJson(res, 404, { error: 'Promise item not found' });

          if (method === 'PUT') {
            const body = await readJsonBody(req);
            const title = body.title !== undefined ? safeStr(body.title, 220) : existing.title;
            const authority = body.authority !== undefined ? safeStr(body.authority, 120) : existing.authority;
            const deadline = body.deadline !== undefined ? safeStr(body.deadline, 60) : existing.deadline;
            const status = VALID_PROMISE_STATUS.has(body.status) ? body.status : existing.status;
            const summary = body.summary !== undefined ? safeStr(body.summary, 1500) : existing.summary;
            const receipt_url = body.receipt_url !== undefined ? safeStr(body.receipt_url, 400) : existing.receipt_url;
            const is_published =
              body.is_published !== undefined ? (body.is_published ? 1 : 0) : existing.is_published;

            await db.run(
              `UPDATE promises
               SET title=?, authority=?, deadline=?, status=?, summary=?, receipt_url=?, is_published=?, updated_at=datetime('now')
               WHERE id=?`,
              [title, authority, deadline, status, summary, receipt_url, is_published, id]
            );
            await recordAudit(db, 'UPDATE', 'promise', id, `${status}: ${title}`);
            return sendJson(res, 200, { item: await db.get('SELECT * FROM promises WHERE id = ?', [id]) });
          }

          if (method === 'DELETE') {
            await db.run('DELETE FROM promises WHERE id = ?', [id]);
            await recordAudit(db, 'DELETE', 'promise', id, existing.title);
            return sendJson(res, 200, { deleted: true });
          }
        }

        // Civic Audits Moderation
        const adminAuditMatch = pathname.match(/^\/api\/admin\/audits\/(\d+)$/);
        if (adminAuditMatch) {
          const id = Number(adminAuditMatch[1]);
          const existing = await db.get('SELECT * FROM civic_audits WHERE id = ?', [id]);
          if (!existing) return sendJson(res, 404, { error: 'Civic audit not found' });

          if (method === 'PUT') {
            const body = await readJsonBody(req);
            const status = VALID_AUDIT_STATUS.has(body.status) ? body.status : existing.status;
            await db.run('UPDATE civic_audits SET status = ? WHERE id = ?', [status, id]);
            await recordAudit(db, 'UPDATE', 'civic_audit', id, `Status -> ${status}`);
            return sendJson(res, 200, { item: await db.get('SELECT * FROM civic_audits WHERE id = ?', [id]) });
          }

          if (method === 'DELETE') {
            await db.run('DELETE FROM civic_audits WHERE id = ?', [id]);
            await recordAudit(db, 'DELETE', 'civic_audit', id, existing.title);
            return sendJson(res, 200, { deleted: true });
          }
        }

        // Zero-Rupee Vault CRUD
        if (pathname === '/api/admin/vault' && method === 'POST') {
          const body = await readJsonBody(req);
          const title = safeStr(body.title, 180);
          const category = safeStr(body.category, 80) || 'Civic & Legal Rights';
          const description = safeStr(body.description, 1000);
          const urlVal = safeStr(body.url, 400);
          const cost_tag = safeStr(body.cost_tag, 40) || '100% FREE';
          const is_published = body.is_published === false ? 0 : 1;

          if (!title || !description || !urlVal) {
            return sendJson(res, 400, { error: 'Title, description, and URL are required.' });
          }

          const info = await db.run(
            `INSERT INTO vault_resources (title, category, description, url, cost_tag, is_published)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [title, category, description, urlVal, cost_tag, is_published]
          );
          await recordAudit(db, 'CREATE', 'vault_resource', info.lastInsertRowid, title);
          return sendJson(res, 201, { item: await db.get('SELECT * FROM vault_resources WHERE id = ?', [info.lastInsertRowid]) });
        }

        const vaultMatch = pathname.match(/^\/api\/admin\/vault\/(\d+)$/);
        if (vaultMatch) {
          const id = Number(vaultMatch[1]);
          const existing = await db.get('SELECT * FROM vault_resources WHERE id = ?', [id]);
          if (!existing) return sendJson(res, 404, { error: 'Vault resource not found' });

          if (method === 'PUT') {
            const body = await readJsonBody(req);
            const title = body.title !== undefined ? safeStr(body.title, 180) : existing.title;
            const category = body.category !== undefined ? safeStr(body.category, 80) : existing.category;
            const description = body.description !== undefined ? safeStr(body.description, 1000) : existing.description;
            const urlVal = body.url !== undefined ? safeStr(body.url, 400) : existing.url;
            const cost_tag = body.cost_tag !== undefined ? safeStr(body.cost_tag, 40) : existing.cost_tag;
            const is_published =
              body.is_published !== undefined ? (body.is_published ? 1 : 0) : existing.is_published;

            await db.run(
              `UPDATE vault_resources SET title=?, category=?, description=?, url=?, cost_tag=?, is_published=? WHERE id=?`,
              [title, category, description, urlVal, cost_tag, is_published, id]
            );
            await recordAudit(db, 'UPDATE', 'vault_resource', id, title);
            return sendJson(res, 200, { item: await db.get('SELECT * FROM vault_resources WHERE id = ?', [id]) });
          }

          if (method === 'DELETE') {
            await db.run('DELETE FROM vault_resources WHERE id = ?', [id]);
            await recordAudit(db, 'DELETE', 'vault_resource', id, existing.title);
            return sendJson(res, 200, { deleted: true });
          }
        }

        // Polls Management
        if (pathname === '/api/admin/polls' && method === 'POST') {
          const body = await readJsonBody(req);
          const question = safeStr(body.question, 240);
          const rawOpts = parseJsonArray(body.options);
          if (!question || rawOpts.length < 2) {
            return sendJson(res, 400, { error: 'Poll question and at least 2 options are required.' });
          }
          const options = rawOpts.slice(0, 6).map((label, idx) => ({
            id: `opt_${idx + 1}`,
            label: safeStr(label, 120),
            votes: 0
          }));
          await db.run('UPDATE polls SET is_active = 0');
          const info = await db.run('INSERT INTO polls (question, options_json, is_active) VALUES (?, ?, 1)', [
            question,
            JSON.stringify(options)
          ]);
          await recordAudit(db, 'CREATE', 'poll', info.lastInsertRowid, question);
          return sendJson(res, 201, { poll: hydratePoll(await db.get('SELECT * FROM polls WHERE id = ?', [info.lastInsertRowid])) });
        }

        // Community Submissions Moderation
        const subMatch = pathname.match(/^\/api\/admin\/submissions\/(\d+)$/);
        if (subMatch) {
          const id = Number(subMatch[1]);
          const existing = await db.get('SELECT * FROM community_submissions WHERE id = ?', [id]);
          if (!existing) return sendJson(res, 404, { error: 'Submission not found' });

          if (method === 'PUT') {
            const body = await readJsonBody(req);
            const status = VALID_SUB_STATUS.has(body.status) ? body.status : existing.status;
            const admin_note = body.admin_note !== undefined ? safeStr(body.admin_note, 500) : existing.admin_note;

            await db.run('UPDATE community_submissions SET status = ?, admin_note = ? WHERE id = ?', [
              status,
              admin_note,
              id
            ]);

            let promotedFactCheck = null;
            if (body.promote_to_fact_check) {
              const info = await db.run(
                `INSERT INTO fact_checks (claim, verdict, category, summary, evidence, source_url, action_tip, is_featured, is_published)
                 VALUES (?, 'NEEDS CONTEXT', 'Democracy & Civic Rights', ?, ?, '', 'Submitted by community member for verification.', 0, 0)`,
                [existing.title, existing.details, `Submitted by ${existing.author_name}. Pending full editorial evidence.`]
              );
              promotedFactCheck = await db.get('SELECT * FROM fact_checks WHERE id = ?', [info.lastInsertRowid]);
            }
            await recordAudit(
              db,
              body.promote_to_fact_check ? 'PROMOTE' : 'MODERATE',
              'submission',
              id,
              `${status}: ${existing.title.slice(0, 70)}`
            );

            return sendJson(res, 200, {
              submission: await db.get('SELECT * FROM community_submissions WHERE id = ?', [id]),
              promoted_fact_check: promotedFactCheck
            });
          }

          if (method === 'DELETE') {
            await db.run('DELETE FROM community_submissions WHERE id = ?', [id]);
            await recordAudit(db, 'DELETE', 'submission', id, existing.title);
            return sendJson(res, 200, { deleted: true });
          }
        }

        // Members management
        const adminMemberMatch = pathname.match(/^\/api\/admin\/members\/(\d+)$/);
        if (adminMemberMatch) {
          const id = Number(adminMemberMatch[1]);
          const existing = await db.get('SELECT * FROM members WHERE id = ?', [id]);
          if (!existing) return sendJson(res, 404, { error: 'Member not found' });

          if (method === 'PUT') {
            const body = await readJsonBody(req);
            const is_verified = body.is_verified !== undefined ? (body.is_verified ? 1 : 0) : existing.is_verified;
            await db.run('UPDATE members SET is_verified = ? WHERE id = ?', [is_verified, id]);
            await recordAudit(db, 'UPDATE', 'member', id, `${existing.member_code} verified=${is_verified}`);
            return sendJson(res, 200, {
              member: hydrateMember(await db.get('SELECT * FROM members WHERE id = ?', [id]))
            });
          }

          if (method === 'DELETE') {
            await db.run('DELETE FROM members WHERE id = ?', [id]);
            await recordAudit(db, 'DELETE', 'member', id, existing.member_code);
            return sendJson(res, 200, { deleted: true });
          }
        }

        // Site Settings & Manifesto
        if (pathname === '/api/admin/settings' && method === 'PUT') {
          const body = await readJsonBody(req);
          const upsertSql = `
            INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
          `;

          if (body.site_name !== undefined) await db.run(upsertSql, ['site_name', safeStr(body.site_name, 80)]);
          if (body.site_tagline !== undefined)
            await db.run(upsertSql, ['site_tagline', safeStr(body.site_tagline, 240)]);
          if (body.alert_banner !== undefined)
            await db.run(upsertSql, ['alert_banner', safeStr(body.alert_banner, 400)]);
          if (body.alert_enabled !== undefined)
            await db.run(upsertSql, ['alert_enabled', body.alert_enabled ? '1' : '0']);
          if (Array.isArray(body.manifesto)) {
            const clean = body.manifesto
              .map((item, idx) => ({
                num: safeStr(item.num || String(idx + 1).padStart(2, '0'), 6),
                title: safeStr(item.title, 120),
                body: safeStr(item.body, 600)
              }))
              .filter((item) => item.title && item.body);
            await db.run(upsertSql, ['manifesto_json', JSON.stringify(clean)]);
          }
          await recordAudit(db, 'UPDATE', 'site_settings', 'global', 'Updated site banner, tagline, or manifesto');

          return sendJson(res, 200, { settings: await formatSettings(db) });
        }

        // Password Update
        if (pathname === '/api/admin/password' && method === 'PUT') {
          const body = await readJsonBody(req);
          const current = body.current_password || '';
          const next = body.new_password || '';

          if (!(await verifyAdminPassword(db, current))) {
            return sendJson(res, 401, { error: 'Current password is incorrect.' });
          }
          if (typeof next !== 'string' || next.length < 8) {
            return sendJson(res, 400, { error: 'New password must be at least 8 characters.' });
          }

          const hashed = hashPassword(next);
          await db.run(
            `INSERT INTO site_settings (key, value, updated_at) VALUES ('admin_password_hash', ?, datetime('now'))
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
            [hashed]
          );
          await recordAudit(db, 'SECURITY', 'admin_password', '', 'Rotated admin login password');

          return sendJson(res, 200, { updated: true });
        }

        return sendJson(res, 404, { error: 'Admin endpoint not found' });
      }

      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { error: 'API endpoint not found' });
      }

      return serveStatic(res, pathname);
    } catch (err) {
      const status = err.status || 500;
      sendJson(res, status, { error: err.message || 'Internal server error' });
    }
  });

  server.db = db;
  server.on('close', () => {
    Promise.resolve(db.close()).catch(() => {});
  });

  return server;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  loadDotEnv();
  const port = Number(process.env.PORT || 3000);
  const server = await createAppServer();
  server.listen(port, () => {
    console.log(`JantaSwarm running at http://localhost:${port} (db: ${server.db.mode})`);
    console.log(`Admin Portal at http://localhost:${port}/admin`);
  });
}
