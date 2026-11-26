const state = {
  overview: null
};

const toastEl = document.getElementById('toast');
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toastEl.classList.remove('show'), 2800);
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function setAuthUi(authed) {
  document.getElementById('login-view').style.display = authed ? 'none' : 'block';
  document.getElementById('dashboard-view').style.display = authed ? 'block' : 'none';
  document.getElementById('logout-btn').style.display = authed ? 'inline-flex' : 'none';
  document.getElementById('export-btn').style.display = authed ? 'inline-flex' : 'none';
}

async function loadOverview() {
  const data = await api('/api/admin/overview');
  state.overview = data;

  document.getElementById('adm-stat-fc').textContent = data.fact_checks.length;
  document.getElementById('adm-stat-promises').textContent = (data.promises || []).length;
  document.getElementById('adm-stat-audits').textContent = (data.civic_audits || []).length;
  document.getElementById('adm-stat-kits').textContent = data.survival_kits.length;
  document.getElementById('adm-stat-vault').textContent = (data.vault_resources || []).length;
  document.getElementById('adm-stat-pending').textContent = data.submissions.filter(
    (s) => s.status === 'PENDING'
  ).length;
  document.getElementById('adm-stat-members').textContent = data.members.length;

  renderFactChecks();
  renderPromises();
  renderAudits();
  renderKits();
  renderPacks();
  renderVault();
  renderQueue();
  renderTelemetry();
  renderSettings();
  renderMembers();
}

function renderFactChecks() {
  document.getElementById('fc-list').innerHTML = state.overview.fact_checks
    .map(
      (fc) => `
      <div class="admin-item">
        <div class="card-top">
          <span class="verdict-badge verdict-${fc.verdict.replace(/\s+/g, '-')}">${esc(fc.verdict)}</span>
          <span class="meta-chip">${esc(fc.category)}</span>
          <span class="meta-chip">${fc.is_published ? 'PUBLISHED' : 'DRAFT'}</span>
          ${fc.is_featured ? '<span class="meta-chip">FEATURED</span>' : ''}
        </div>
        <h4 style="margin:0.5rem 0 0.25rem;">${esc(fc.claim)}</h4>
        <p style="margin:0;font-size:0.86rem;color:#374151;">${esc(fc.summary)}</p>
        <div class="item-actions">
          <button type="button" class="btn btn-sm" data-edit-fc="${fc.id}">Edit</button>
          <button type="button" class="btn btn-sm danger-btn" data-del-fc="${fc.id}">Delete</button>
        </div>
      </div>
    `
    )
    .join('');
}

function renderPromises() {
  document.getElementById('pr-list').innerHTML = (state.overview.promises || [])
    .map(
      (p) => `
      <div class="admin-item">
        <div class="card-top">
          <span class="verdict-badge status-${p.status.replace(/\s+/g, '-')}">${esc(p.status)}</span>
          <span class="meta-chip">${esc(p.authority)}</span>
          <span class="meta-chip">${esc(p.deadline || 'Ongoing')}</span>
        </div>
        <h4 style="margin:0.5rem 0 0.25rem;">${esc(p.title)}</h4>
        <p style="margin:0;font-size:0.86rem;color:#374151;">${esc(p.summary)}</p>
        <div class="item-actions">
          <button type="button" class="btn btn-sm" data-edit-pr="${p.id}">Edit</button>
          <button type="button" class="btn btn-sm danger-btn" data-del-pr="${p.id}">Delete</button>
        </div>
      </div>
    `
    )
    .join('');
}

function renderAudits() {
  const list = document.getElementById('audits-admin-list');
  const items = state.overview.civic_audits || [];
  list.innerHTML = items.length
    ? items
        .map(
          (a) => `
      <div class="admin-item">
        <div class="card-top">
          <span class="meta-chip">${esc(a.category)}</span>
          <span class="meta-chip">${esc(a.city)}</span>
          <span class="meta-chip">Co-signs: ${a.cosign_count}</span>
          <span class="verdict-badge status-${esc(a.status)}">${esc(a.status)}</span>
        </div>
        <h4 style="margin:0.5rem 0 0.25rem;">${esc(a.title)}</h4>
        <p style="margin:0;font-size:0.86rem;">${esc(a.details)}</p>
        <div class="item-actions">
          <button type="button" class="btn btn-sm btn-teal" data-aud-status="VERIFIED" data-aud-id="${a.id}">Verify</button>
          <button type="button" class="btn btn-sm" data-aud-status="RESOLVED" data-aud-id="${a.id}">Mark Resolved</button>
          <button type="button" class="btn btn-sm" data-aud-status="HIDDEN" data-aud-id="${a.id}">Hide</button>
          <button type="button" class="btn btn-sm danger-btn" data-del-aud="${a.id}">Delete</button>
        </div>
      </div>
    `
        )
        .join('')
    : `<div class="admin-item"><p>No civic audits filed yet.</p></div>`;
}

function renderKits() {
  document.getElementById('kit-list').innerHTML = state.overview.survival_kits
    .map(
      (k) => `
      <div class="admin-item">
        <div class="card-top">
          <span class="meta-chip">${esc(k.ministry)}</span>
          <span class="meta-chip">${k.is_published ? 'PUBLISHED' : 'DRAFT'}</span>
        </div>
        <h4 style="margin:0.5rem 0 0.25rem;">${esc(k.title)}</h4>
        <p style="margin:0;font-size:0.86rem;color:#374151;">${esc(k.tldr)}</p>
        <div class="item-actions">
          <button type="button" class="btn btn-sm" data-edit-kit="${k.id}">Edit</button>
          <button type="button" class="btn btn-sm danger-btn" data-del-kit="${k.id}">Delete</button>
        </div>
      </div>
    `
    )
    .join('');
}

function renderPacks() {
  document.getElementById('pack-list').innerHTML = state.overview.action_packs
    .map(
      (p) => `
      <div class="admin-item">
        <div class="card-top">
          <span class="meta-chip">${esc(p.category)}</span>
          <span class="meta-chip">${esc(p.urgency)}</span>
          <span class="meta-chip">${p.is_published ? 'PUBLISHED' : 'DRAFT'}</span>
        </div>
        <h4 style="margin:0.5rem 0 0.25rem;">${esc(p.title)}</h4>
        <p style="margin:0;font-size:0.86rem;color:#374151;">${esc(p.description)}</p>
        <div class="item-actions">
          <button type="button" class="btn btn-sm" data-edit-pack="${p.id}">Edit</button>
          <button type="button" class="btn btn-sm danger-btn" data-del-pack="${p.id}">Delete</button>
        </div>
      </div>
    `
    )
    .join('');
}

function renderVault() {
  document.getElementById('vault-admin-list').innerHTML = (state.overview.vault_resources || [])
    .map(
      (v) => `
      <div class="admin-item">
        <div class="card-top">
          <span class="meta-chip">${esc(v.category)}</span>
          <span class="verdict-badge verdict-VERIFIED">${esc(v.cost_tag)}</span>
        </div>
        <h4 style="margin:0.5rem 0 0.25rem;">${esc(v.title)}</h4>
        <p style="margin:0;font-size:0.86rem;color:#374151;">${esc(v.description)}</p>
        <div style="font-family:var(--font-mono);font-size:0.74rem;margin-top:0.35rem;">${esc(v.url)}</div>
        <div class="item-actions">
          <button type="button" class="btn btn-sm" data-edit-vault="${v.id}">Edit</button>
          <button type="button" class="btn btn-sm danger-btn" data-del-vault="${v.id}">Delete</button>
        </div>
      </div>
    `
    )
    .join('');
}

function renderQueue() {
  const list = document.getElementById('queue-list');
  if (!state.overview.submissions.length) {
    list.innerHTML = `<div class="admin-item"><p>No community submissions yet.</p></div>`;
    return;
  }
  list.innerHTML = state.overview.submissions
    .map(
      (s) => `
      <div class="admin-item">
        <div class="card-top">
          <span class="meta-chip">${esc(s.submission_type.replace(/_/g, ' '))}</span>
          <span class="meta-chip">${esc(s.status)}</span>
          <span class="meta-chip">By ${esc(s.author_name)} (${esc(s.location || 'Online')})</span>
        </div>
        <h4 style="margin:0.5rem 0 0.25rem;">${esc(s.title)}</h4>
        <p style="margin:0;font-size:0.86rem;">${esc(s.details)}</p>
        <div class="item-actions">
          <button type="button" class="btn btn-sm btn-teal" data-sub-approve="${s.id}">Approve to Board</button>
          ${
            s.submission_type === 'FACT_CHECK_REQUEST'
              ? `<button type="button" class="btn btn-sm btn-primary" data-sub-promote="${s.id}">Promote to Fact-Check Draft</button>`
              : ''
          }
          <button type="button" class="btn btn-sm" data-sub-reject="${s.id}">Reject</button>
          <button type="button" class="btn btn-sm danger-btn" data-sub-del="${s.id}">Delete</button>
        </div>
      </div>
    `
    )
    .join('');
}

function renderTelemetry() {
  const searches = state.overview.search_logs || [];
  document.getElementById('search-logs-list').innerHTML = searches.length
    ? searches
        .map(
          (s) =>
            `<span class="meta-chip" style="display:inline-block;margin:0.2rem;">${esc(s.term)} (${s.hits})</span>`
        )
        .join('')
    : '<p style="font-size:0.85rem;color:var(--muted);">No search terms logged yet.</p>';

  const logs = state.overview.audit_logs || [];
  document.getElementById('audit-logs-list').innerHTML = logs.length
    ? logs
        .map(
          (l) =>
            `<div style="font-size:0.8rem;padding:0.35rem 0;border-bottom:1px solid #e5e7eb;">
               <strong>${esc(l.action)}</strong> [${esc(l.target_type)}] — ${esc(l.summary)}
               <span style="color:var(--muted);font-family:var(--font-mono);font-size:0.72rem;"> (${esc(l.created_at)})</span>
             </div>`
        )
        .join('')
    : '<p style="font-size:0.85rem;color:var(--muted);">No audit log entries yet.</p>';
}

function renderSettings() {
  const s = state.overview.settings;
  document.getElementById('set-name').value = s.site_name || '';
  document.getElementById('set-tagline').value = s.site_tagline || '';
  document.getElementById('set-banner').value = s.alert_banner || '';
  document.getElementById('set-banner-enabled').checked = Boolean(s.alert_enabled);
  document.getElementById('set-manifesto').value = JSON.stringify(s.manifesto || [], null, 2);
}

function renderMembers() {
  document.getElementById('members-list').innerHTML = state.overview.members
    .map(
      (m) => `
      <div class="admin-item">
        <div class="card-top">
          <span class="meta-chip">${esc(m.member_code)}</span>
          <span class="meta-chip">${esc(m.ministry)}</span>
        </div>
        <h4 style="margin:0.4rem 0 0.15rem;">${esc(m.name)} — ${esc(m.satirical_title)}</h4>
        <p style="margin:0;font-size:0.84rem;color:var(--muted);">${esc(m.location)} | "${esc(m.motto)}"</p>
        <div class="item-actions">
          <button type="button" class="btn btn-sm danger-btn" data-del-member="${m.id}">Remove</button>
        </div>
      </div>
    `
    )
    .join('');
}

function resetFcForm() {
  document.getElementById('fc-id').value = '';
  document.getElementById('fc-form-title').textContent = 'Add New Fact Check';
  document.getElementById('fc-form').reset();
  document.getElementById('fc-category').value = 'Democracy & Civic Rights';
  document.getElementById('fc-published').checked = true;
}

function resetPrForm() {
  document.getElementById('pr-id').value = '';
  document.getElementById('pr-form-title').textContent = 'Add Tracked Public Promise';
  document.getElementById('pr-form').reset();
  document.getElementById('pr-published').checked = true;
}

function resetKitForm() {
  document.getElementById('kit-id').value = '';
  document.getElementById('kit-form-title').textContent = 'Add Survival Kit';
  document.getElementById('kit-form').reset();
  document.getElementById('kit-published').checked = true;
}

function resetPackForm() {
  document.getElementById('pack-id').value = '';
  document.getElementById('pack-form-title').textContent = 'Add Civic Action Pack';
  document.getElementById('pack-form').reset();
  document.getElementById('pack-category').value = 'Saving Democracy & RTI';
  document.getElementById('pack-published').checked = true;
}

function resetVaultForm() {
  document.getElementById('vault-id').value = '';
  document.getElementById('vault-form-title').textContent = 'Add Free Vault Resource';
  document.getElementById('vault-form').reset();
  document.getElementById('vault-category').value = 'Civic & Legal Rights';
  document.getElementById('vault-cost').value = '100% FREE';
  document.getElementById('vault-published').checked = true;
}

function bindEvents() {
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('login-error');
    errEl.textContent = '';
    try {
      await api('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ password: document.getElementById('admin-password').value })
      });
      document.getElementById('admin-password').value = '';
      setAuthUi(true);
      await loadOverview();
      showToast('Admin panel unlocked!');
    } catch (err) {
      errEl.textContent = err.message;
    }
  });

  document.getElementById('logout-btn').addEventListener('click', async () => {
    await api('/api/admin/logout', { method: 'POST' });
    setAuthUi(false);
    showToast('Logged out.');
  });

  document.getElementById('admin-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (!btn) return;
    document.querySelectorAll('#admin-tabs .pill-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.admin-tab-pane').forEach((p) => (p.style.display = 'none'));
    document.getElementById(`tab-${btn.dataset.tab}`).style.display = 'block';
  });

  // Fact Check form
  document.getElementById('fc-reset').addEventListener('click', resetFcForm);
  document.getElementById('fc-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('fc-id').value;
    const payload = {
      claim: document.getElementById('fc-claim').value,
      verdict: document.getElementById('fc-verdict').value,
      category: document.getElementById('fc-category').value,
      summary: document.getElementById('fc-summary').value,
      evidence: document.getElementById('fc-evidence').value,
      source_url: document.getElementById('fc-source').value,
      action_tip: document.getElementById('fc-action').value,
      is_featured: document.getElementById('fc-featured').checked,
      is_published: document.getElementById('fc-published').checked
    };
    try {
      await api(id ? `/api/admin/fact-checks/${id}` : '/api/admin/fact-checks', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload)
      });
      showToast(id ? 'Fact check updated!' : 'Fact check published!');
      resetFcForm();
      await loadOverview();
    } catch (err) {
      showToast(err.message);
    }
  });

  // Promise form
  document.getElementById('pr-reset').addEventListener('click', resetPrForm);
  document.getElementById('pr-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('pr-id').value;
    const payload = {
      title: document.getElementById('pr-title').value,
      authority: document.getElementById('pr-authority').value,
      deadline: document.getElementById('pr-deadline').value,
      status: document.getElementById('pr-status').value,
      summary: document.getElementById('pr-summary').value,
      receipt_url: document.getElementById('pr-receipt').value,
      is_published: document.getElementById('pr-published').checked
    };
    try {
      await api(id ? `/api/admin/promises/${id}` : '/api/admin/promises', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload)
      });
      showToast(id ? 'Promise updated!' : 'Promise added!');
      resetPrForm();
      await loadOverview();
    } catch (err) {
      showToast(err.message);
    }
  });

  // Kit form
  document.getElementById('kit-reset').addEventListener('click', resetKitForm);
  document.getElementById('kit-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('kit-id').value;
    const payload = {
      ministry: document.getElementById('kit-ministry').value,
      title: document.getElementById('kit-title').value,
      tldr: document.getElementById('kit-tldr').value,
      bare_minimum_10m: document.getElementById('kit-10m').value,
      guru_lie: document.getElementById('kit-guru').value,
      steps: document.getElementById('kit-steps').value,
      script_template: document.getElementById('kit-script').value,
      is_published: document.getElementById('kit-published').checked
    };
    try {
      await api(id ? `/api/admin/survival-kits/${id}` : '/api/admin/survival-kits', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload)
      });
      showToast(id ? 'Survival kit updated!' : 'Survival kit added!');
      resetKitForm();
      await loadOverview();
    } catch (err) {
      showToast(err.message);
    }
  });

  // Action Pack form
  document.getElementById('pack-reset').addEventListener('click', resetPackForm);
  document.getElementById('pack-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('pack-id').value;
    const payload = {
      title: document.getElementById('pack-title').value,
      category: document.getElementById('pack-category').value,
      urgency: document.getElementById('pack-urgency').value,
      description: document.getElementById('pack-desc').value,
      checklist: document.getElementById('pack-checklist').value,
      template_text: document.getElementById('pack-template').value,
      is_published: document.getElementById('pack-published').checked
    };
    try {
      await api(id ? `/api/admin/action-packs/${id}` : '/api/admin/action-packs', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload)
      });
      showToast(id ? 'Action pack updated!' : 'Action pack created!');
      resetPackForm();
      await loadOverview();
    } catch (err) {
      showToast(err.message);
    }
  });

  // Vault form
  document.getElementById('vault-reset').addEventListener('click', resetVaultForm);
  document.getElementById('vault-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('vault-id').value;
    const payload = {
      title: document.getElementById('vault-title').value,
      category: document.getElementById('vault-category').value,
      cost_tag: document.getElementById('vault-cost').value,
      url: document.getElementById('vault-url').value,
      description: document.getElementById('vault-desc').value,
      is_published: document.getElementById('vault-published').checked
    };
    try {
      await api(id ? `/api/admin/vault/${id}` : '/api/admin/vault', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload)
      });
      showToast(id ? 'Vault item updated!' : 'Vault item added!');
      resetVaultForm();
      await loadOverview();
    } catch (err) {
      showToast(err.message);
    }
  });

  // Poll form
  document.getElementById('poll-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/polls', {
        method: 'POST',
        body: JSON.stringify({
          question: document.getElementById('poll-q').value,
          options: document.getElementById('poll-opts').value
        })
      });
      e.target.reset();
      await loadOverview();
      showToast('New live pulse poll published!');
    } catch (err) {
      showToast(err.message);
    }
  });

  // Settings form
  document.getElementById('settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const manifesto = JSON.parse(document.getElementById('set-manifesto').value);
      await api('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          site_name: document.getElementById('set-name').value,
          site_tagline: document.getElementById('set-tagline').value,
          alert_banner: document.getElementById('set-banner').value,
          alert_enabled: document.getElementById('set-banner-enabled').checked,
          manifesto
        })
      });
      await loadOverview();
      showToast('Site settings & manifesto updated!');
    } catch (err) {
      showToast(err.message);
    }
  });

  // Password form
  document.getElementById('password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/password', {
        method: 'PUT',
        body: JSON.stringify({
          current_password: document.getElementById('pw-current').value,
          new_password: document.getElementById('pw-next').value
        })
      });
      e.target.reset();
      showToast('Admin password updated!');
    } catch (err) {
      showToast(err.message);
    }
  });

  // Delegated edit / delete / moderation actions
  document.body.addEventListener('click', async (e) => {
    const t = e.target;
    try {
      if (t.dataset.editFc) {
        const item = state.overview.fact_checks.find((x) => x.id === Number(t.dataset.editFc));
        if (!item) return;
        document.getElementById('fc-id').value = item.id;
        document.getElementById('fc-form-title').textContent = `Edit Fact Check #${item.id}`;
        document.getElementById('fc-claim').value = item.claim;
        document.getElementById('fc-verdict').value = item.verdict;
        document.getElementById('fc-category').value = item.category;
        document.getElementById('fc-summary').value = item.summary;
        document.getElementById('fc-evidence').value = item.evidence;
        document.getElementById('fc-source').value = item.source_url || '';
        document.getElementById('fc-action').value = item.action_tip || '';
        document.getElementById('fc-featured').checked = Boolean(item.is_featured);
        document.getElementById('fc-published').checked = Boolean(item.is_published);
      } else if (t.dataset.delFc) {
        await api(`/api/admin/fact-checks/${t.dataset.delFc}`, { method: 'DELETE' });
        await loadOverview();
        showToast('Fact check deleted.');
      } else if (t.dataset.editPr) {
        const item = state.overview.promises.find((x) => x.id === Number(t.dataset.editPr));
        if (!item) return;
        document.getElementById('pr-id').value = item.id;
        document.getElementById('pr-form-title').textContent = `Edit Promise #${item.id}`;
        document.getElementById('pr-title').value = item.title;
        document.getElementById('pr-authority').value = item.authority;
        document.getElementById('pr-deadline').value = item.deadline || '';
        document.getElementById('pr-status').value = item.status;
        document.getElementById('pr-summary').value = item.summary;
        document.getElementById('pr-receipt').value = item.receipt_url || '';
        document.getElementById('pr-published').checked = Boolean(item.is_published);
      } else if (t.dataset.delPr) {
        await api(`/api/admin/promises/${t.dataset.delPr}`, { method: 'DELETE' });
        await loadOverview();
        showToast('Promise deleted.');
      } else if (t.dataset.audStatus && t.dataset.audId) {
        await api(`/api/admin/audits/${t.dataset.audId}`, {
          method: 'PUT',
          body: JSON.stringify({ status: t.dataset.audStatus })
        });
        await loadOverview();
        showToast(`Civic audit updated to ${t.dataset.audStatus}`);
      } else if (t.dataset.delAud) {
        await api(`/api/admin/audits/${t.dataset.delAud}`, { method: 'DELETE' });
        await loadOverview();
        showToast('Civic audit deleted.');
      } else if (t.dataset.editKit) {
        const item = state.overview.survival_kits.find((x) => x.id === Number(t.dataset.editKit));
        if (!item) return;
        document.getElementById('kit-id').value = item.id;
        document.getElementById('kit-form-title').textContent = `Edit Survival Kit #${item.id}`;
        document.getElementById('kit-ministry').value = item.ministry;
        document.getElementById('kit-title').value = item.title;
        document.getElementById('kit-tldr').value = item.tldr;
        document.getElementById('kit-10m').value = item.bare_minimum_10m;
        document.getElementById('kit-guru').value = item.guru_lie || '';
        document.getElementById('kit-steps').value = (item.steps || []).join('\n');
        document.getElementById('kit-script').value = item.script_template || '';
        document.getElementById('kit-published').checked = Boolean(item.is_published);
      } else if (t.dataset.delKit) {
        await api(`/api/admin/survival-kits/${t.dataset.delKit}`, { method: 'DELETE' });
        await loadOverview();
        showToast('Survival kit deleted.');
      } else if (t.dataset.editPack) {
        const item = state.overview.action_packs.find((x) => x.id === Number(t.dataset.editPack));
        if (!item) return;
        document.getElementById('pack-id').value = item.id;
        document.getElementById('pack-form-title').textContent = `Edit Action Pack #${item.id}`;
        document.getElementById('pack-title').value = item.title;
        document.getElementById('pack-category').value = item.category;
        document.getElementById('pack-urgency').value = item.urgency;
        document.getElementById('pack-desc').value = item.description;
        document.getElementById('pack-checklist').value = (item.checklist || []).join('\n');
        document.getElementById('pack-template').value = item.template_text;
        document.getElementById('pack-published').checked = Boolean(item.is_published);
      } else if (t.dataset.delPack) {
        await api(`/api/admin/action-packs/${t.dataset.delPack}`, { method: 'DELETE' });
        await loadOverview();
        showToast('Action pack deleted.');
      } else if (t.dataset.editVault) {
        const item = state.overview.vault_resources.find((x) => x.id === Number(t.dataset.editVault));
        if (!item) return;
        document.getElementById('vault-id').value = item.id;
        document.getElementById('vault-form-title').textContent = `Edit Vault Resource #${item.id}`;
        document.getElementById('vault-title').value = item.title;
        document.getElementById('vault-category').value = item.category;
        document.getElementById('vault-cost').value = item.cost_tag;
        document.getElementById('vault-url').value = item.url;
        document.getElementById('vault-desc').value = item.description;
        document.getElementById('vault-published').checked = Boolean(item.is_published);
      } else if (t.dataset.delVault) {
        await api(`/api/admin/vault/${t.dataset.delVault}`, { method: 'DELETE' });
        await loadOverview();
        showToast('Vault resource deleted.');
      } else if (t.dataset.subApprove) {
        await api(`/api/admin/submissions/${t.dataset.subApprove}`, {
          method: 'PUT',
          body: JSON.stringify({ status: 'APPROVED' })
        });
        await loadOverview();
        showToast('Approved & published to People’s Help Board!');
      } else if (t.dataset.subPromote) {
        await api(`/api/admin/submissions/${t.dataset.subPromote}`, {
          method: 'PUT',
          body: JSON.stringify({ status: 'APPROVED', promote_to_fact_check: true })
        });
        await loadOverview();
        showToast('Promoted to Fact-Check Draft! Edit it under Fact Checks tab.');
      } else if (t.dataset.subReject) {
        await api(`/api/admin/submissions/${t.dataset.subReject}`, {
          method: 'PUT',
          body: JSON.stringify({ status: 'REJECTED' })
        });
        await loadOverview();
        showToast('Submission marked rejected.');
      } else if (t.dataset.subDel) {
        await api(`/api/admin/submissions/${t.dataset.subDel}`, { method: 'DELETE' });
        await loadOverview();
        showToast('Submission deleted.');
      } else if (t.dataset.delMember) {
        await api(`/api/admin/members/${t.dataset.delMember}`, { method: 'DELETE' });
        await loadOverview();
        showToast('Member removed.');
      }
    } catch (err) {
      showToast(err.message);
    }
  });
}

async function init() {
  bindEvents();
  const me = await api('/api/admin/me');
  setAuthUi(me.authenticated);
  if (me.authenticated) {
    await loadOverview();
  }
}

init().catch((err) => {
  console.error(err);
  showToast('Failed to initialize admin panel.');
});
