import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createAppServer } from '../src/server.js';

async function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jantaswarm-test-'));
  const dbPath = path.join(tmpDir, 'test.db');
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

test('Public endpoints, health check, Citizen ID minting, Admin Auth & CRUD workflow', async () => {
  const ctx = await startTestServer();
  try {
    // 0. Health check
    const healthRes = await fetch(`${ctx.baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal((await healthRes.json()).ok, true);

    // 1. HTML routes serve cleanly
    const homeRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(homeRes.status, 200);
    const homeHtml = await homeRes.text();
    assert.match(homeHtml, /JantaSwarm/);

    const adminPageRes = await fetch(`${ctx.baseUrl}/admin`);
    assert.equal(adminPageRes.status, 200);
    assert.match(await adminPageRes.text(), /Admin Password Login/);

    // 2. Bootstrap returns seeded content
    const bootRes = await fetch(`${ctx.baseUrl}/api/bootstrap`);
    assert.equal(bootRes.status, 200);
    const boot = await bootRes.json();
    assert.ok(boot.fact_checks.length >= 4);
    assert.ok(boot.survival_kits.length >= 4);
    assert.ok(boot.action_packs.length >= 3);
    assert.ok(boot.members.length >= 4);

    // 3. Mint a new Citizen ID
    const mintRes = await fetch(`${ctx.baseUrl}/api/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Citizen',
        location: 'Bengaluru',
        ministry: 'Ministry of Democracy & Truth',
        satirical_title: 'Inspector of Broken Promises',
        motto: 'Receipts first.'
      })
    });
    assert.equal(mintRes.status, 201);
    const minted = await mintRes.json();
    assert.match(minted.member.member_code, /^JSW-2026-\d{4}$/);

    const lookupRes = await fetch(`${ctx.baseUrl}/api/members/${minted.member.member_code}`);
    assert.equal(lookupRes.status, 200);

    // 4. Community submission enters queue
    const subRes = await fetch(`${ctx.baseUrl}/api/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        submission_type: 'FACT_CHECK_REQUEST',
        author_name: 'Tester',
        location: 'Delhi',
        title: 'Claim about metro pass price hike',
        details: 'Circulating screenshot without date.'
      })
    });
    assert.equal(subRes.status, 201);
    const subData = await subRes.json();
    assert.equal(subData.submission.status, 'PENDING');

    // 5. Unauthenticated admin access is rejected
    const unauthRes = await fetch(`${ctx.baseUrl}/api/admin/overview`);
    assert.equal(unauthRes.status, 401);

    // 6. Wrong admin password rejected
    const badLogin = await fetch(`${ctx.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'wrong-password' })
    });
    assert.equal(badLogin.status, 401);

    // 7. Correct admin password sets session cookie
    const loginRes = await fetch(`${ctx.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: process.env.ADMIN_PASSWORD || 'JantaAdmin#2026' })
    });
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers.get('set-cookie');
    assert.ok(setCookie && setCookie.includes('jsw_admin_session='));
    const cookieHeader = setCookie.split(';')[0];

    // 8. Admin creates and updates a Fact Check
    const createFc = await fetch(`${ctx.baseUrl}/api/admin/fact-checks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        claim: 'Test viral claim',
        verdict: 'FALSE',
        category: 'Democracy & Civic Rights',
        summary: 'Verified false by primary record.',
        evidence: 'Official gazette link confirms no change.',
        is_featured: true,
        is_published: true
      })
    });
    assert.equal(createFc.status, 201);
    const createdFc = await createFc.json();

    const updateFc = await fetch(`${ctx.baseUrl}/api/admin/fact-checks/${createdFc.item.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ verdict: 'VERIFIED' })
    });
    assert.equal(updateFc.status, 200);
    assert.equal((await updateFc.json()).item.verdict, 'VERIFIED');

    // 9. Admin promotes submission to fact-check draft
    const promoteRes = await fetch(`${ctx.baseUrl}/api/admin/submissions/${subData.submission.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ status: 'APPROVED', promote_to_fact_check: true })
    });
    assert.equal(promoteRes.status, 200);
    const promoted = await promoteRes.json();
    assert.ok(promoted.promoted_fact_check);

    // 10. Admin updates banner & password, then verifies new password works
    const settingsRes = await fetch(`${ctx.baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ alert_banner: 'Updated Live Democracy Alert', alert_enabled: true })
    });
    assert.equal(settingsRes.status, 200);
    assert.equal((await settingsRes.json()).settings.alert_banner, 'Updated Live Democracy Alert');

    const pwRes = await fetch(`${ctx.baseUrl}/api/admin/password`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        current_password: process.env.ADMIN_PASSWORD || 'JantaAdmin#2026',
        new_password: 'NewStrongPassword#99'
      })
    });
    assert.equal(pwRes.status, 200);

    const newLogin = await fetch(`${ctx.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'NewStrongPassword#99' })
    });
    assert.equal(newLogin.status, 200);
  } finally {
    await ctx.cleanup();
  }
});
