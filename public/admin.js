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
}

async function loadOverview() {
  const data = await api('/api/admin/overview');
  state.overview = data;

  document.getElementById('adm-stat-fc').textContent = data.fact_checks.length;
  document.getElementById('adm-stat-kits').textContent = data.survival_kits.length;
  document.getElementById('adm-stat-packs').textContent = data.action_packs.length;
  document.getElementById('adm-stat-pending').textContent = data.submissions.filter(
    (s) => s.status === 'PENDING'
  ).length;
  document.getElementById('adm-stat-members').textContent = data.members.length;

  renderFactChecks();
  renderKits();
  renderPacks();
  renderQueue();
  renderSettings();
  renderMembers();
}

function renderFactChecks() {
  const list = document.getElementById('fc-list');
  list.innerHTML = state.overview.fact_checks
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

function renderKits() {
  const list = document.getElementById('kit-list');
  list.innerHTML = state.overview.survival_kits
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
  const list = document.getElementById('pack-list');
  list.innerHTML = state.overview.action_packs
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

function renderSettings() {
  const s = state.overview.settings;
  document.getElementById('set-name').value = s.site_name || '';
  document.getElementById('set-tagline').value = s.site_tagline || '';
  document.getElementById('set-banner').value = s.alert_banner || '';
  document.getElementById('set-banner-enabled').checked = Boolean(s.alert_enabled);
  document.getElementById('set-manifesto').value = JSON.stringify(s.manifesto || [], null, 2);
}

function renderMembers() {
  const list = document.getElementById('members-list');
  list.innerHTML = state.overview.members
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
      if (id) {
        await api(`/api/admin/fact-checks/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Fact check updated!');
      } else {
        await api('/api/admin/fact-checks', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Fact check published!');
      }
      resetFcForm();
      await loadOverview();
    } catch (err) {
      showToast(err.message);
    }
  });

  // Survival Kit form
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
      if (id) {
        await api(`/api/admin/survival-kits/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Survival kit updated!');
      } else {
        await api('/api/admin/survival-kits', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Survival kit added!');
      }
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
      if (id) {
        await api(`/api/admin/action-packs/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Action pack updated!');
      } else {
        await api('/api/admin/action-packs', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Action pack created!');
      }
      resetPackForm();
      await loadOverview();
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

  // Delegated edit / delete / queue actions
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
