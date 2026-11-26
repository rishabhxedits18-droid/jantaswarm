import { renderQrSvg, downloadCitizenCardPng } from '/qr.js';

const state = {
  settings: {},
  factChecks: [],
  kits: [],
  packs: [],
  board: [],
  members: [],
  stats: { total_members: 0, total_fact_checks: 0, total_kits: 0, total_packs: 0 },
  verdictFilter: 'ALL',
  ministryFilter: 'ALL',
  searchQuery: '',
  activeMember: null,
  timerSec: 600,
  timerInterval: null
};

const els = {
  alertBar: document.getElementById('alert-bar'),
  alertText: document.getElementById('alert-text'),
  navSiteName: document.getElementById('nav-site-name'),
  footerSiteName: document.getElementById('footer-site-name'),
  heroTagline: document.getElementById('hero-tagline'),
  statMembers: document.getElementById('stat-members'),
  statFacts: document.getElementById('stat-facts'),
  statKits: document.getElementById('stat-kits'),
  statPacks: document.getElementById('stat-packs'),
  globalSearch: document.getElementById('global-search'),
  clearSearchBtn: document.getElementById('clear-search-btn'),
  factChecksGrid: document.getElementById('fact-checks-grid'),
  ministryFilters: document.getElementById('ministry-filters'),
  kitsGrid: document.getElementById('kits-grid'),
  actionPacksList: document.getElementById('action-packs-list'),
  manifestoGrid: document.getElementById('manifesto-grid'),
  communityBoardGrid: document.getElementById('community-board-grid'),
  swarmRoster: document.getElementById('swarm-roster'),
  toast: document.getElementById('toast')
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => els.toast.classList.remove('show'), 2800);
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

function matchesSearch(text) {
  if (!state.searchQuery) return true;
  return String(text || '').toLowerCase().includes(state.searchQuery);
}

function renderSettingsAndStats() {
  const s = state.settings;
  if (s.site_name) {
    els.navSiteName.textContent = s.site_name;
    els.footerSiteName.textContent = s.site_name;
    document.title = `${s.site_name} — The People's Ministry`;
  }
  if (s.site_tagline) {
    els.heroTagline.textContent = s.site_tagline;
  }
  if (s.alert_enabled && s.alert_banner) {
    els.alertBar.style.display = 'flex';
    els.alertText.textContent = s.alert_banner;
  } else {
    els.alertBar.style.display = 'none';
  }

  els.statMembers.textContent = state.stats.total_members;
  els.statFacts.textContent = state.stats.total_fact_checks;
  els.statKits.textContent = state.stats.total_kits;
  els.statPacks.textContent = state.stats.total_packs;
}

function renderFactChecks() {
  const items = state.factChecks.filter((fc) => {
    const verdictOk = state.verdictFilter === 'ALL' || fc.verdict === state.verdictFilter;
    const textOk = matchesSearch(`${fc.claim} ${fc.category} ${fc.summary} ${fc.evidence} ${fc.action_tip}`);
    return verdictOk && textOk;
  });

  if (!items.length) {
    els.factChecksGrid.innerHTML = `<div class="card"><p>No fact checks match that filter yet. Try clearing search or submit a claim for review!</p></div>`;
    return;
  }

  els.factChecksGrid.innerHTML = items
    .map((fc) => {
      const verdictClass = `verdict-${fc.verdict.replace(/\s+/g, '-')}`;
      const sourceLink = fc.source_url
        ? `<a href="${esc(fc.source_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm" style="margin-top:0.5rem;">Primary Source ↗</a>`
        : '';
      return `
        <article class="card">
          <div class="card-top">
            <span class="verdict-badge ${verdictClass}">${esc(fc.verdict)}</span>
            <span class="meta-chip">${esc(fc.category)}</span>
          </div>
          <h3>${esc(fc.claim)}</h3>
          <p>${esc(fc.summary)}</p>
          ${
            fc.action_tip
              ? `<div class="highlight-box"><strong>What You Can Do</strong>${esc(fc.action_tip)}</div>`
              : ''
          }
          <details>
            <summary>Inspect Evidence &amp; Receipts</summary>
            <p style="margin-top: 0.45rem; font-size: 0.86rem; color: #374151;">${esc(fc.evidence)}</p>
            ${sourceLink}
          </details>
        </article>
      `;
    })
    .join('');
}

function renderMinistryFilters() {
  const ministries = ['ALL', ...new Set(state.kits.map((k) => k.ministry))];
  els.ministryFilters.innerHTML = ministries
    .map(
      (m) =>
        `<button type="button" class="pill-btn ${state.ministryFilter === m ? 'active' : ''}" data-ministry="${esc(m)}">${
          m === 'ALL' ? 'All Ministries' : esc(m)
        }</button>`
    )
    .join('');
}

function renderKits() {
  const items = state.kits.filter((k) => {
    const minOk = state.ministryFilter === 'ALL' || k.ministry === state.ministryFilter;
    const textOk = matchesSearch(`${k.ministry} ${k.title} ${k.tldr} ${k.bare_minimum_10m} ${k.guru_lie}`);
    return minOk && textOk;
  });

  if (!items.length) {
    els.kitsGrid.innerHTML = `<div class="card"><p>No survival kits matched that filter.</p></div>`;
    return;
  }

  els.kitsGrid.innerHTML = items
    .map((k) => {
      const stepsHtml = (k.steps || []).map((st) => `<li>${esc(st)}</li>`).join('');
      const scriptHtml = k.script_template
        ? `<div style="margin-top:0.65rem;">
             <div style="display:flex;justify-content:space-between;align-items:center;">
               <strong style="font-size:0.78rem;font-family:var(--font-mono);">COPY-PASTE SCRIPT</strong>
               <button type="button" class="btn btn-sm copy-text-btn" data-copy="${esc(k.script_template)}">Copy</button>
             </div>
             <pre class="template-pre">${esc(k.script_template)}</pre>
           </div>`
        : '';

      return `
        <article class="card">
          <div class="card-top">
            <span class="meta-chip">${esc(k.ministry)}</span>
          </div>
          <h3>${esc(k.title)}</h3>
          <p><strong>30-Sec TL;DR:</strong> ${esc(k.tldr)}</p>
          <div class="highlight-box">
            <strong>10-Minute Bare Minimum Move</strong>
            ${esc(k.bare_minimum_10m)}
          </div>
          ${k.guru_lie ? `<div class="guru-box">Guru Lie: ${esc(k.guru_lie)}</div>` : ''}
          <details>
            <summary>Step-by-Step Playbook &amp; Script</summary>
            <ol class="steps-list">${stepsHtml}</ol>
            ${scriptHtml}
          </details>
        </article>
      `;
    })
    .join('');
}

function renderActionPacks() {
  const items = state.packs.filter((p) =>
    matchesSearch(`${p.title} ${p.category} ${p.description} ${p.template_text}`)
  );

  if (!items.length) {
    els.actionPacksList.innerHTML = `<div class="card"><p>No civic action packs match your search.</p></div>`;
    return;
  }

  els.actionPacksList.innerHTML = items
    .map((p) => {
      const checks = (p.checklist || [])
        .map(
          (item) =>
            `<label style="display:flex;gap:0.5rem;align-items:flex-start;margin-bottom:0.4rem;font-size:0.88rem;">
               <input type="checkbox" style="margin-top:0.25rem;" />
               <span>${esc(item)}</span>
             </label>`
        )
        .join('');
      return `
        <article class="card">
          <div class="card-top">
            <span class="meta-chip">${esc(p.category)}</span>
            <span class="verdict-badge verdict-NEEDS-CONTEXT">${esc(p.urgency || 'ESSENTIAL')}</span>
          </div>
          <h3>${esc(p.title)}</h3>
          <p>${esc(p.description)}</p>
          <div>${checks}</div>
          <details>
            <summary>View &amp; Copy Action Template</summary>
            <div style="margin-top:0.5rem;display:flex;justify-content:flex-end;">
              <button type="button" class="btn btn-sm btn-primary copy-text-btn" data-copy="${esc(p.template_text)}">Copy Template</button>
            </div>
            <pre class="template-pre">${esc(p.template_text)}</pre>
          </details>
        </article>
      `;
    })
    .join('');
}

function renderManifestoAndBoard() {
  const planks = state.settings.manifesto || [];
  els.manifestoGrid.innerHTML = planks
    .map(
      (p) => `
      <div class="manifesto-plank">
        <div class="plank-num">${esc(p.num)}</div>
        <h3 style="margin:0.25rem 0 0.4rem;">${esc(p.title)}</h3>
        <p style="margin:0;font-size:0.92rem;color:#374151;">${esc(p.body)}</p>
      </div>
    `
    )
    .join('');

  if (!state.board.length) {
    els.communityBoardGrid.innerHTML = `<div class="card"><p>No community posts approved yet. Share the first tip!</p></div>`;
    return;
  }

  els.communityBoardGrid.innerHTML = state.board
    .map(
      (sub) => `
      <article class="card">
        <div class="card-top">
          <span class="meta-chip">${esc(sub.submission_type.replace(/_/g, ' '))}</span>
          <span class="meta-chip">${esc(sub.location || 'Swarm')}</span>
        </div>
        <h3>${esc(sub.title)}</h3>
        <p>${esc(sub.details)}</p>
        <div style="font-size:0.78rem;font-family:var(--font-mono);color:var(--muted);">
          Submitted by ${esc(sub.author_name)}
        </div>
      </article>
    `
    )
    .join('');
}

function renderActiveCard(member) {
  const m = member || getDraftMember();
  state.activeMember = m;
  document.getElementById('card-code').textContent = m.member_code || 'JSW-2026-DRAFT';
  document.getElementById('card-name').textContent = m.name || 'Your Name Here';
  document.getElementById('card-title').textContent = m.satirical_title || 'Minister of Naps & Deadlines';
  document.getElementById('card-ministry').textContent = m.ministry || 'Ministry of Democracy & Truth';
  document.getElementById('card-location').textContent = m.location || 'Earth / Online';
  document.getElementById('card-motto').textContent = `"${m.motto || 'Verify twice, forward once.'}"`;
  document.getElementById('card-qr').innerHTML = renderQrSvg(`${m.member_code}|${m.name}`, 84);
  const badges = Array.isArray(m.badges) ? m.badges : ['Swarm Citizen', 'Fact-Checker'];
  document.getElementById('card-badges').innerHTML = badges
    .map((b) => `<span class="id-badge-pill">★ ${esc(b)}</span>`)
    .join('');
}

function getDraftMember() {
  const selectVal = document.getElementById('m-title-select').value;
  const customTitle = document.getElementById('m-title-custom').value.trim();
  return {
    member_code: 'JSW-2026-PREVIEW',
    name: document.getElementById('m-name').value.trim() || 'Your Name Here',
    location: document.getElementById('m-location').value.trim() || 'Earth / Online',
    ministry: document.getElementById('m-ministry').value,
    satirical_title: selectVal === 'CUSTOM' ? customTitle || 'Custom Minister' : selectVal,
    motto: document.getElementById('m-motto').value.trim() || 'Verify twice, forward once.',
    badges: ['Swarm Citizen', 'Fact-Checker']
  };
}

function renderRoster() {
  els.swarmRoster.innerHTML = state.members
    .map(
      (m) => `
      <button type="button" class="mini-citizen" data-member-code="${esc(m.member_code)}">
        <div style="font-family:var(--font-mono);font-size:0.72rem;color:var(--accent-dark);font-weight:800;">
          ${esc(m.member_code)}
        </div>
        <div style="font-weight:900;font-size:1rem;margin:0.15rem 0;">${esc(m.name)}</div>
        <div style="font-size:0.8rem;font-weight:700;color:#374151;">${esc(m.satirical_title)}</div>
        <div style="font-size:0.75rem;color:var(--muted);margin-top:0.2rem;">${esc(m.location)}</div>
      </button>
    `
    )
    .join('');
}

// --- Interactive Tools ---
function updateRtiPreview() {
  const dept = document.getElementById('rti-dept').value.trim() || '[Department Name & City]';
  const subj = document.getElementById('rti-subject').value.trim() || '[Project / Exam / Public Record]';
  const rawQ = document.getElementById('rti-questions').value.trim();
  const questions = rawQ
    ? rawQ
        .split(/\r?\n/)
        .map((q, i) => (/^\d+\./.test(q.trim()) ? q.trim() : `${i + 1}. ${q.trim()}`))
        .join('\n')
    : '1. Certified copy of sanctioned budget and work order.\n2. Name & designation of inspecting officer.\n3. Copies of completion audit & grievance logs.';
  const name = document.getElementById('rti-name').value.trim() || '[Your Name]';

  document.getElementById('rti-preview').textContent = `Application under Right to Information Act, 2005
To: The Public Information Officer (PIO), ${dept}
Subject: Request for Information regarding ${subj}

Sir/Madam,
Please provide the following factual information/documents:
${questions}

I am a citizen of India and am enclosing/paying the prescribed RTI fee.

Applicant: ${name}
Date: ${new Date().toISOString().slice(0, 10)}`;
}

function updateBudget() {
  const income = Math.max(0, Number(document.getElementById('budget-income').value || 0));
  const mode = document.getElementById('budget-mode').value;
  const splits =
    mode === 'survival'
      ? { needs: 0.7, wants: 0.2, safety: 0.1, label: 'Emergency Buffer / Debt' }
      : mode === 'debt'
      ? { needs: 0.55, wants: 0.15, safety: 0.3, label: 'Debt Crush / Savings' }
      : { needs: 0.5, wants: 0.3, safety: 0.2, label: 'Savings & Skill Cushion' };

  const n = Math.round(income * splits.needs);
  const w = Math.round(income * splits.wants);
  const s = Math.round(income * splits.safety);
  document.getElementById('budget-output').innerHTML = `
    <strong>Monthly Survival Split</strong>
    <div>Essentials (Rent, Food, Bills): <b>${n.toLocaleString()}</b></div>
    <div>Flexible / Guilt-Free Living: <b>${w.toLocaleString()}</b></div>
    <div>${splits.label}: <b>${s.toLocaleString()}</b></div>
    <div style="margin-top:0.35rem;font-size:0.8rem;color:var(--muted);">
      Rule of thumb: Never buy any "course" or gadget that exceeds 20% of your monthly buffer without waiting 48 hours.
    </div>
  `;
}

function renderTimer() {
  const m = String(Math.floor(state.timerSec / 60)).padStart(2, '0');
  const s = String(state.timerSec % 60).padStart(2, '0');
  document.getElementById('timer-display').textContent = `${m}:${s}`;
}

function bindEvents() {
  els.globalSearch.addEventListener('input', (e) => {
    state.searchQuery = e.target.value.trim().toLowerCase();
    renderFactChecks();
    renderKits();
    renderActionPacks();
  });

  els.clearSearchBtn.addEventListener('click', () => {
    els.globalSearch.value = '';
    state.searchQuery = '';
    renderFactChecks();
    renderKits();
    renderActionPacks();
  });

  document.getElementById('verdict-filters').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-verdict]');
    if (!btn) return;
    state.verdictFilter = btn.dataset.verdict;
    document.querySelectorAll('#verdict-filters .pill-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    renderFactChecks();
  });

  els.ministryFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-ministry]');
    if (!btn) return;
    state.ministryFilter = btn.dataset.ministry;
    renderMinistryFilters();
    renderKits();
  });

  document.body.addEventListener('click', async (e) => {
    const copyBtn = e.target.closest('.copy-text-btn');
    if (copyBtn) {
      await navigator.clipboard.writeText(copyBtn.dataset.copy || '');
      showToast('Copied template to clipboard!');
      return;
    }

    const rosterBtn = e.target.closest('[data-member-code]');
    if (rosterBtn) {
      const code = rosterBtn.dataset.memberCode;
      const found = state.members.find((x) => x.member_code === code);
      if (found) {
        renderActiveCard(found);
        window.location.hash = `member/${code}`;
        showToast(`Loaded Citizen Card ${code}`);
      }
    }
  });

  // Tool Tabs
  document.querySelector('.tool-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tool]');
    if (!btn) return;
    document.querySelectorAll('.tool-tabs .pill-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.tool-pane').forEach((p) => (p.style.display = 'none'));
    document.getElementById(`tool-${btn.dataset.tool}`).style.display = 'block';
  });

  ['rti-dept', 'rti-subject', 'rti-questions', 'rti-name'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateRtiPreview);
  });

  document.getElementById('copy-rti-btn').addEventListener('click', async () => {
    await navigator.clipboard.writeText(document.getElementById('rti-preview').textContent);
    showToast('RTI Draft copied!');
  });

  document.getElementById('download-rti-btn').addEventListener('click', () => {
    const blob = new Blob([document.getElementById('rti-preview').textContent], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'rti-draft.txt';
    a.click();
  });

  document.getElementById('budget-income').addEventListener('input', updateBudget);
  document.getElementById('budget-mode').addEventListener('change', updateBudget);

  // Timer controls
  document.getElementById('timer-start').addEventListener('click', () => {
    if (state.timerInterval) return;
    state.timerInterval = setInterval(() => {
      if (state.timerSec <= 0) {
        clearInterval(state.timerInterval);
        state.timerInterval = null;
        showToast('10-Minute Sprint complete! You survived.');
        return;
      }
      state.timerSec -= 1;
      renderTimer();
    }, 1000);
  });

  document.getElementById('timer-pause').addEventListener('click', () => {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  });

  document.getElementById('timer-reset').addEventListener('click', () => {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
    state.timerSec = 600;
    renderTimer();
  });

  // Member ID Form live preview + submit
  const titleSelect = document.getElementById('m-title-select');
  const titleCustom = document.getElementById('m-title-custom');
  titleSelect.addEventListener('change', () => {
    titleCustom.style.display = titleSelect.value === 'CUSTOM' ? 'block' : 'none';
    renderActiveCard(null);
  });
  ['m-name', 'm-location', 'm-ministry', 'm-title-custom', 'm-motto'].forEach((id) => {
    document.getElementById(id).addEventListener('input', () => renderActiveCard(null));
  });

  document.getElementById('member-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const draft = getDraftMember();
    try {
      const res = await api('/api/members', {
        method: 'POST',
        body: JSON.stringify({
          name: draft.name,
          location: draft.location,
          ministry: draft.ministry,
          satirical_title: draft.satirical_title,
          motto: draft.motto,
          badges: ['Swarm Citizen', 'Receipt Keeper']
        })
      });
      state.members.unshift(res.member);
      state.stats.total_members = res.total_members;
      renderSettingsAndStats();
      renderRoster();
      renderActiveCard(res.member);
      window.location.hash = `member/${res.member.member_code}`;
      showToast(`Citizen ID ${res.member.member_code} minted!`);
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('download-card-btn').addEventListener('click', () => {
    downloadCitizenCardPng(state.activeMember || getDraftMember());
    showToast('Downloaded Citizen ID PNG!');
  });

  document.getElementById('share-card-btn').addEventListener('click', async () => {
    const code = (state.activeMember && state.activeMember.member_code) || 'JSW-2026-0001';
    const shareUrl = `${window.location.origin}/#member/${code}`;
    await navigator.clipboard.writeText(shareUrl);
    showToast('Shareable Citizen ID link copied!');
  });

  // Submission Modal
  const modal = document.getElementById('submit-modal');
  const openModal = () => modal.classList.add('open');
  const closeModal = () => modal.classList.remove('open');

  ['open-submit-btn', 'hero-submit-btn', 'fc-submit-trigger', 'board-submit-btn'].forEach((id) => {
    document.getElementById(id).addEventListener('click', openModal);
  });
  document.getElementById('close-submit-modal').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  document.getElementById('submission-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/submissions', {
        method: 'POST',
        body: JSON.stringify({
          submission_type: document.getElementById('sub-type').value,
          author_name: document.getElementById('sub-author').value,
          location: document.getElementById('sub-location').value,
          title: document.getElementById('sub-title').value,
          details: document.getElementById('sub-details').value
        })
      });
      e.target.reset();
      closeModal();
      showToast('Submitted! An Admin will review and publish it.');
    } catch (err) {
      showToast(err.message);
    }
  });
}

async function loadInitialMemberFromHash() {
  const m = window.location.hash.match(/^#member\/([A-Za-z0-9-]+)$/);
  if (m) {
    try {
      const data = await api(`/api/members/${m[1]}`);
      renderActiveCard(data.member);
      document.getElementById('citizen-id').scrollIntoView({ behavior: 'smooth' });
      return;
    } catch {
      // fallback to first member
    }
  }
  if (state.members.length) {
    renderActiveCard(state.members[0]);
  } else {
    renderActiveCard(null);
  }
}

async function init() {
  bindEvents();
  updateRtiPreview();
  updateBudget();
  renderTimer();

  const data = await api('/api/bootstrap');
  state.settings = data.settings || {};
  state.factChecks = data.fact_checks || [];
  state.kits = data.survival_kits || [];
  state.packs = data.action_packs || [];
  state.board = data.community_board || [];
  state.members = data.members || [];
  state.stats = data.stats || state.stats;

  renderSettingsAndStats();
  renderFactChecks();
  renderMinistryFilters();
  renderKits();
  renderActionPacks();
  renderManifestoAndBoard();
  renderRoster();
  await loadInitialMemberFromHash();
}

init().catch((err) => {
  console.error(err);
  showToast('Failed to load site data.');
});
