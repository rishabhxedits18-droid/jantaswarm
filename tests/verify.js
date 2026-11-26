import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { createAppServer } from '../src/server.js';

async function startTestServer(preSeedOldSchema = false) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jantaswarm-test-'));
  const dbPath = path.join(tmpDir, 'test.db');

  if (preSeedOldSchema) {
    const oldDb = new DatabaseSync(dbPath);
    oldDb.exec(`
      CREATE TABLE members (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        member_code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        location TEXT NOT NULL,
        ministry TEXT NOT NULL,
        satirical_title TEXT NOT NULL,
        motto TEXT DEFAULT '',
        badges_json TEXT DEFAULT '["Founding Swarm"]',
        is_verified INTEGER DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now'))
      );
      INSERT INTO members (member_code, name, location, ministry, satirical_title)
      VALUES ('JSW-2026-0001', 'Legacy User', 'Delhi', 'Ministry of Democracy & Truth', 'Receipt Keeper');
    `);
    oldDb.close();
  }

  const server = await createAppServer(dbPath);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`,
        cleanup: () =>
          new Promise((res) => {
            server.close(() => {
              fs.rmSync(tmpDir, { recursive: true, force: true });
              res();
            });
          })
      });
    });
  });
}

test('Full JantaSwarm suite: public, promises, audits, vault, polls, telemetry, export & admin CRUD', async () => {
  const ctx = await startTestServer();
  try {
    // Health & HTML routes
    const healthRes = await fetch(`${ctx.baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal((await healthRes.json()).ok, true);

    const homeRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(homeRes.status, 200);
    assert.match(await homeRes.text(), /Zero-Rupee Vault/);

    const adminPageRes = await fetch(`${ctx.baseUrl}/admin`);
    assert.equal(adminPageRes.status, 200);
    assert.match(await adminPageRes.text(), /Export JSON Backup/);

    // Bootstrap check
    const bootRes = await fetch(`${ctx.baseUrl}/api/bootstrap`);
    assert.equal(bootRes.status, 200);
    const boot = await bootRes.json();
    assert.ok(boot.fact_checks.length >= 4);
    assert.ok(boot.promises.length >= 3);
    assert.ok(boot.civic_audits.length >= 3);
    assert.ok(boot.vault_resources.length >= 5);
    assert.ok(boot.active_poll && boot.active_poll.options.length >= 2);
    assert.ok(boot.city_leaderboard.length >= 1);

    // Mint Citizen ID with mascot
    const mintRes = await fetch(`${ctx.baseUrl}/api/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Citizen',
        location: 'Bengaluru',
        ministry: 'Ministry of Democracy & Truth',
        avatar_icon: 'roach',
        satirical_title: 'Inspector of Broken Promises',
        motto: 'Receipts first.'
      })
    });
    assert.equal(mintRes.status, 201);
    const minted = await mintRes.json();
    assert.equal(minted.member.avatar_icon, 'roach');

    // Create & Co-sign Civic Audit
    const auditRes = await fetch(`${ctx.baseUrl}/api/audits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Waterlogged underpass unfixed for 2 months',
        category: 'Local Infrastructure',
        city: 'Pune, MH',
        details: 'Drainage pump never installed.'
      })
    });
    assert.equal(auditRes.status, 201);
    const createdAudit = (await auditRes.json()).audit;
    assert.equal(createdAudit.cosign_count, 1);

    const cosignRes = await fetch(`${ctx.baseUrl}/api/audits/${createdAudit.id}/cosign`, { method: 'POST' });
    assert.equal(cosignRes.status, 200);
    assert.equal((await cosignRes.json()).audit.cosign_count, 2);

    // Vote in active poll
    const voteRes = await fetch(`${ctx.baseUrl}/api/polls/${boot.active_poll.id}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ option_id: boot.active_poll.options[0].id })
    });
    assert.equal(voteRes.status, 200);
    assert.equal(
      (await voteRes.json()).poll.options[0].votes,
      boot.active_poll.options[0].votes + 1
    );

    // Search telemetry
    const telRes = await fetch(`${ctx.baseUrl}/api/telemetry/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ term: 'rent deposit' })
    });
    assert.equal(telRes.status, 200);

    // Admin login
    const loginRes = await fetch(`${ctx.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: process.env.ADMIN_PASSWORD || 'JantaAdmin#2026' })
    });
    assert.equal(loginRes.status, 200);
    const cookieHeader = loginRes.headers.get('set-cookie').split(';')[0];

    // Admin Promise CRUD
    const prRes = await fetch(`${ctx.baseUrl}/api/admin/promises`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        title: 'Publish Open Ward Audit',
        authority: 'City Council',
        deadline: 'Dec 2026',
        status: 'STILL WAITING',
        summary: 'Pending quarterly upload.'
      })
    });
    assert.equal(prRes.status, 201);

    // Admin Vault CRUD
    const vRes = await fetch(`${ctx.baseUrl}/api/admin/vault`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        title: 'CPGRAMS Public Grievance Portal',
        category: 'Civic & Legal Rights',
        url: 'https://pgportal.gov.in',
        description: 'Official central/state public grievance tracking portal.',
        cost_tag: '100% FREE'
      })
    });
    assert.equal(vRes.status, 201);

    // Admin Poll Creation
    const pollRes = await fetch(`${ctx.baseUrl}/api/admin/polls`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        question: 'Next kit priority?',
        options: ['Rent disputes', 'Freelance contracts']
      })
    });
    assert.equal(pollRes.status, 201);

    // Overview includes search telemetry & audit logs
    const ovRes = await fetch(`${ctx.baseUrl}/api/admin/overview`, {
      headers: { Cookie: cookieHeader }
    });
    assert.equal(ovRes.status, 200);
    const ov = await ovRes.json();
    assert.ok(ov.search_logs.some((s) => s.term === 'rent deposit'));
    assert.ok(ov.audit_logs.length >= 3);

    // Full JSON backup export
    const expRes = await fetch(`${ctx.baseUrl}/api/admin/export`, {
      headers: { Cookie: cookieHeader }
    });
    assert.equal(expRes.status, 200);
    const exp = await expRes.json();
    assert.ok(Array.isArray(exp.fact_checks));
    assert.ok(Array.isArray(exp.promises));
    assert.ok(Array.isArray(exp.vault_resources));
  } finally {
    await ctx.cleanup();
  }
});

test('Safe schema migration on pre-existing database without avatar_icon column', async () => {
  const ctx = await startTestServer(true);
  try {
    const bootRes = await fetch(`${ctx.baseUrl}/api/bootstrap`);
    assert.equal(bootRes.status, 200);
    const boot = await bootRes.json();
    assert.equal(boot.members[0].name, 'Legacy User');
    assert.equal(boot.members[0].avatar_icon, 'shield');
  } finally {
    await ctx.cleanup();
  }
});
