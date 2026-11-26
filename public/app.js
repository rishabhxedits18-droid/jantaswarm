import {
  MASCOT_META,
  renderQrSvg,
  downloadCitizenCardPng,
  downloadFactCheckPosterPng
} from '/qr.js';

const ESCALATION_DATA = {
  bank: {
    title: 'Bank / UPI Failed Refund or Illegal Fee',
    steps: [
      'Level 1 (Day 0): File a written complaint on the bank’s official app/email and save the Ticket ID.',
      'Level 2 (Day 7): Email the bank’s Principal Nodal Officer / Grievance Redressal Officer quoting the Ticket ID.',
      'Level 3 (Day 30): Escalate free on RBI CMS (cms.rbi.org.in) — banks face daily penalty rules for delayed reversals.'
    ],
    draft:
      'Subject: Formal Escalation — Unauthorized Charge / Failed Reversal — Ticket #[TICKET_ID]\n\nDear Nodal Officer,\nTransaction #[REF] for [AMOUNT] on [DATE] remains unresolved despite Ticket #[TICKET_ID]. Under RBI turnaround timelines, please reverse/resolve within 7 working days before escalation to RBI CMS.'
  },
  landlord: {
    title: 'Landlord Refusing Security Deposit',
    steps: [
      'Level 1: Photograph every room, meter reading, and key handover with date stamps before leaving.',
      'Level 2: Send an itemized settlement email asking for exact bills/invoices for any claimed deduction.',
      'Level 3: Send a formal 7-day notice via email/registered post, then file on National Consumer Helpline or small-claims Lok Adalat.'
    ],
    draft:
      'Subject: Refund of Security Deposit — [Flat Address]\n\nDear [Landlord Name],\nI vacated [Address] on [Date] in clean condition (photos attached). Please refund the security deposit of [Amount] within 7 days, or provide GST/itemized repair invoices for any lawful deduction.'
  },
  job: {
    title: 'Fake Job Scam or Unpaid Salary',
    steps: [
      'Level 1: Stop all payments immediately—legitimate employers NEVER charge registration, laptop, or training fees.',
      'Level 2: Screenshot chat logs, UPI IDs, and offer PDFs; report cyber payment fraud on 1930 / cybercrime.gov.in immediately.',
      'Level 3: For genuine employers withholding earned pay, send a formal dues notice + approach the Labour Commissioner / Samadhan portal.'
    ],
    draft:
      'Subject: Demand for Pending Salary / Dues — [Your Name]\n\nDear HR / Management,\nMy earned salary for [Month(s)] totaling [Amount] remains unpaid past the scheduled payroll date. Please release full settlement within 7 working days with payslips.'
  },
  college: {
    title: 'College Withholding Original Marksheet / Fee Dispute',
    steps: [
      'Level 1: Under UGC guidelines, institutions cannot withhold original certificates to force disputed fees.',
      'Level 2: Submit a written application to the Principal/Registrar requesting an acknowledgement receipt.',
      'Level 3: File a grievance on the UGC e-Samadhaan portal and attach a copy to the University Registrar.'
    ],
    draft:
      'Subject: Request for Release of Original Academic Certificates\n\nTo The Registrar / Principal,\nPlease release my original marksheets/TC submitted at admission. As per UGC norms, original certificates cannot be retained against fee disputes. Kindly confirm collection date.'
  },
  civic: {
    title: 'Municipal Road / Water / Garbage Ignored',
    steps: [
      'Level 1: Log a complaint on your city municipal app/CPGRAMS with GPS photo and get a complaint number.',
      'Level 2: Share the complaint ID with the Ward Officer in writing.',
      'Level 3: File a 3-question RTI asking for the sanctioned contractor, work order, and inspection log for that street.'
    ],
    draft:
      'Subject: Unresolved Civic Complaint #[ID] — [Ward / Street Name]\n\nDear Ward Officer,\nComplaint #[ID] filed on [Date] regarding [Issue] remains unresolved. Please share the scheduled repair date and assigned engineer details.'
  }
};

const PANIC_GUIDES = {
  scam: {
    title: '10-Min Scam Damage Control',
    body: '1) Stop replying & pay ZERO more rupees. 2) If money left via UPI/card, call 1930 (India Cyber Helpline) or your bank fraud line right now to freeze the trail. 3) Screenshot chats + run our Offer/Rent Scanner before sharing anything else.',
    tool: 'scanner'
  },
  money: {
    title: '10-Min Cash Triage',
    body: '1) List ONLY this week’s essentials (food, rent, transport). 2) Pause every auto-renewing subscription today. 3) Use our Survival Budget Splitter (70/20/10 mode) and audit inbox offers for fake fee traps.',
    tool: 'budget'
  },
  legal: {
    title: '10-Min Written Leverage',
    body: 'Stop arguing on unrecorded calls. Open our Escalation Ladder, pick Bank / Landlord / Job / College, copy the formal notice, and send it by email so a legal timestamp starts today.',
    tool: 'escalation'
  },
  exam: {
    title: '10-Min Freeze Breaker',
    body: 'Close extra tabs. Pick ONLY ONE topic/past-paper question, set the 10-Min Timer, and finish a messy first pass. Momentum beats perfect schedules.',
    tool: 'timer'
  },
  burnout: {
    title: '10-Min Nervous System Reset',
    body: 'Put your phone in another room for 10 minutes, drink water, write down the 1 thing stressing you most, and do ONLY 10% of it with our sprint timer.',
    tool: 'timer'
  }
};

const state = {
  settings: {},
  factChecks: [],
  kits: [],
  packs: [],
  promises: [],
  audits: [],
  vault: [],
  poll: null,
  leaderboard: [],
  board: [],
  members: [],
  stats: { total_members: 0, total_fact_checks: 0, total_audits: 0, total_vault: 0 },
  verdictFilter: 'ALL',
  ministryFilter: 'ALL',
  vaultFilter: 'ALL',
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
  statAudits: document.getElementById('stat-audits'),
  statVault: document.getElementById('stat-vault'),
  globalSearch: document.getElementById('global-search'),
  clearSearchBtn: document.getElementById('clear-search-btn'),
  factChecksGrid: document.getElementById('fact-checks-grid'),
  promisesGrid: document.getElementById('promises-grid'),
  auditsGrid: document.getElementById('audits-grid'),
  ministryFilters: document.getElementById('ministry-filters'),
  kitsGrid: document.getElementById('kits-grid'),
  actionPacksList: document.getElementById('action-packs-list'),
  vaultFilters: document.getElementById('vault-filters'),
  vaultGrid: document.getElementById('vault-grid'),
  manifestoGrid: document.getElementById('manifesto-grid'),
  communityBoardGrid: document.getElementById('community-board-grid'),
  cityLeaderboard: document.getElementById('city-leaderboard'),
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

function switchToolTab(toolName) {
  document.querySelectorAll('.tool-tabs .pill-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tool === toolName);
  });
  document.querySelectorAll('.tool-pane').forEach((p) => (p.style.display = 'none'));
  const target = document.getElementById(`tool-${toolName}`);
  if (target) target.style.display = 'block';
}

function renderSettingsAndStats() {
  const s = state.settings;
  if (s.site_name) {
    els.navSiteName.textContent = s.site_name;
    els.footerSiteName.textContent = s.site_name;
    document.title = `${s.site_name} — The People's Ministry`;
  }
  if (s.site_tagline) els.heroTagline.textContent = s.site_tagline;
  if (s.alert_enabled && s.alert_banner) {
    els.alertBar.style.display = 'flex';
    els.alertText.textContent = s.alert_banner;
  } else {
    els.alertBar.style.display = 'none';
  }

  els.statMembers.textContent = state.stats.total_members;
  els.statFacts.textContent = state.stats.total_fact_checks;
  els.statAudits.textContent = state.stats.total_audits;
  els.statVault.textContent = state.stats.total_vault;
}

function renderPoll() {
  const box = document.getElementById('live-poll-box');
  const p = state.poll;
  if (!p || !Array.isArray(p.options) || !p.options.length) {
    box.style.display = 'none';
    return;
  }
  box.style.display = 'block';
  document.getElementById('poll-question').textContent = p.question;
  const totalVotes = p.options.reduce((acc, o) => acc + Number(o.votes || 0), 0);
  document.getElementById('poll-total').textContent = `${totalVotes} total citizen votes`;
  document.getElementById('poll-options').innerHTML = p.options
    .map((o) => {
      const pct = totalVotes ? Math.round((Number(o.votes || 0) / totalVotes) * 100) : 0;
      return `
        <button type="button" class="poll-option" data-poll-opt="${esc(o.id)}">
          <span class="poll-fill" style="width:${pct}%"></span>
          <span class="poll-label-txt">${esc(o.label)}</span>
          <span class="poll-label-txt" style="font-family:var(--font-mono);">${pct}%</span>
        </button>
      `;
    })
    .join('');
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
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm btn-dark poster-btn" data-fc-id="${fc.id}">Download Poster PNG</button>
            <button type="button" class="btn btn-sm myth-load-btn" data-fc-id="${fc.id}">WhatsApp Reply</button>
          </div>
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

function renderPromisesAndAudits() {
  const promises = state.promises.filter((p) =>
    matchesSearch(`${p.title} ${p.authority} ${p.status} ${p.summary}`)
  );
  els.promisesGrid.innerHTML = promises.length
    ? promises
        .map((p) => {
          const stClass = `status-${p.status.replace(/\s+/g, '-')}`;
          return `
            <article class="card">
              <div class="card-top">
                <span class="verdict-badge ${stClass}">${esc(p.status)}</span>
                <span class="meta-chip">${esc(p.deadline || 'Ongoing')}</span>
              </div>
              <h3>${esc(p.title)}</h3>
              <div style="font-size:0.78rem;font-family:var(--font-mono);color:var(--muted);">${esc(p.authority)}</div>
              <p>${esc(p.summary)}</p>
              ${
                p.receipt_url
                  ? `<a href="${esc(p.receipt_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm">View Receipt ↗</a>`
                  : ''
              }
            </article>
          `;
        })
        .join('')
    : `<div class="card"><p>No tracked promises match that search.</p></div>`;

  const audits = state.audits.filter((a) =>
    matchesSearch(`${a.title} ${a.category} ${a.city} ${a.details}`)
  );
  const cosigned = JSON.parse(localStorage.getItem('jsw_cosigned') || '[]');
  els.auditsGrid.innerHTML = audits.length
    ? audits
        .map((a) => {
          const already = cosigned.includes(a.id);
          return `
            <article class="card">
              <div class="card-top">
                <span class="meta-chip">${esc(a.category)}</span>
                <span class="meta-chip">${esc(a.city)}</span>
                <span class="verdict-badge status-${esc(a.status)}">${esc(a.status)}</span>
              </div>
              <h3>${esc(a.title)}</h3>
              <p>${esc(a.details)}</p>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-top:auto;">
                <span style="font-size:0.76rem;font-family:var(--font-mono);color:var(--muted);">By ${esc(a.author_name)}</span>
                <button type="button" class="btn btn-sm ${already ? '' : 'btn-primary'} cosign-btn" data-audit-id="${a.id}" ${already ? 'disabled' : ''}>
                  ${already ? '✓ Co-Signed' : '+1 Happened To Me'} (${Number(a.cosign_count || 1)})
                </button>
              </div>
            </article>
          `;
        })
        .join('')
    : `<div class="card"><p>No civic audits match that search.</p></div>`;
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

function renderVault() {
  const cats = ['ALL', ...new Set(state.vault.map((v) => v.category))];
  els.vaultFilters.innerHTML = cats
    .map(
      (c) =>
        `<button type="button" class="pill-btn ${state.vaultFilter === c ? 'active' : ''}" data-vault-cat="${esc(c)}">${
          c === 'ALL' ? 'All Free Links' : esc(c)
        }</button>`
    )
    .join('');

  const items = state.vault.filter((v) => {
    const catOk = state.vaultFilter === 'ALL' || v.category === state.vaultFilter;
    const textOk = matchesSearch(`${v.title} ${v.category} ${v.description} ${v.cost_tag}`);
    return catOk && textOk;
  });

  els.vaultGrid.innerHTML = items.length
    ? items
        .map(
          (v) => `
          <article class="card">
            <div class="card-top">
              <span class="meta-chip">${esc(v.category)}</span>
              <span class="verdict-badge verdict-VERIFIED">${esc(v.cost_tag || '100% FREE')}</span>
            </div>
            <h3>${esc(v.title)}</h3>
            <p>${esc(v.description)}</p>
            <a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-dark" style="margin-top:auto;">Open Official Resource ↗</a>
          </article>
        `
        )
        .join('')
    : `<div class="card"><p>No vault resources match that filter.</p></div>`;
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
  const mascot = MASCOT_META[m.avatar_icon] || MASCOT_META.shield;
  document.getElementById('card-avatar').textContent = mascot.glyph;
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
    avatar_icon: document.getElementById('m-avatar').value,
    satirical_title: selectVal === 'CUSTOM' ? customTitle || 'Custom Minister' : selectVal,
    motto: document.getElementById('m-motto').value.trim() || 'Verify twice, forward once.',
    badges: ['Swarm Citizen', 'Fact-Checker']
  };
}

function renderRosterAndLeaderboard() {
  els.cityLeaderboard.innerHTML = (state.leaderboard || [])
    .map(
      (c, i) =>
        `<span class="meta-chip">#${i + 1} ${esc(c.location)}: <b>${c.count}</b></span>`
    )
    .join('');

  els.swarmRoster.innerHTML = state.members
    .map((m) => {
      const mascot = MASCOT_META[m.avatar_icon] || MASCOT_META.shield;
      return `
      <button type="button" class="mini-citizen" data-member-code="${esc(m.member_code)}">
        <div style="font-family:var(--font-mono);font-size:0.72rem;color:var(--accent-dark);font-weight:800;">
          ${mascot.glyph} ${esc(m.member_code)}
        </div>
        <div style="font-weight:900;font-size:1rem;margin:0.15rem 0;">${esc(m.name)}</div>
        <div style="font-size:0.8rem;font-weight:700;color:#374151;">${esc(m.satirical_title)}</div>
        <div style="font-size:0.75rem;color:var(--muted);margin-top:0.2rem;">${esc(m.location)}</div>
      </button>
    `;
    })
    .join('');
}

// --- Tools ---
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

function runRedFlagScan() {
  const text = document.getElementById('scan-text').value.trim();
  const out = document.getElementById('scan-results');
  if (!text) {
    out.innerHTML = `<div class="flag-box flag-warn">Paste an offer email or rental clause above to check for traps.</div>`;
    return;
  }

  const rules = [
    {
      re: /(registration|training|security|laptop|id\s*card|verification)\s*(fee|deposit|charge)/i,
      sev: 'danger',
      msg: 'HIGH RED FLAG: Legitimate employers never ask candidates to pay a registration, training, or laptop deposit fee.'
    },
    {
      re: /(telegram|whatsapp\s*only|@gmail\.com|@yahoo\.com)/i,
      sev: 'warn',
      msg: 'WARNING: Official corporate offers should come from a verifiable company domain, not personal Gmail/Telegram.'
    },
    {
      re: /(bond|liquidated\s*damages|forfeit|non-refundable|penalty\s*of)/i,
      sev: 'danger',
      msg: 'CONTRACT TRAP: One-sided employment bonds or "automatic full deposit forfeiture" clauses often violate fair contract norms—negotiate in writing.'
    },
    {
      re: /(original\s*(certificate|marksheet|passport|aadhaar)|submit\s*original)/i,
      sev: 'danger',
      msg: 'DOCUMENT TRAP: Never hand over original government IDs or academic marksheets to employers or landlords; give self-attested copies.'
    },
    {
      re: /(unpaid|stipend\s*after|commission\s*only)/i,
      sev: 'warn',
      msg: 'PAY CHECK: Clarify minimum base pay, exact payout date, and work hours in writing before starting.'
    }
  ];

  const hits = rules.filter((r) => r.re.test(text));
  if (!hits.length) {
    out.innerHTML = `<div class="flag-box flag-ok"><b>No obvious keyword traps spotted</b>—still verify the company/landlord registration and get payout/notice terms in writing.</div>`;
    return;
  }
  out.innerHTML = hits
    .map((h) => `<div class="flag-box flag-${h.sev}">${esc(h.msg)}</div>`)
    .join('');
}

function renderEscalation() {
  const key = document.getElementById('esc-problem').value;
  const data = ESCALATION_DATA[key];
  const stepsHtml = data.steps.map((s) => `<li>${esc(s)}</li>`).join('');
  document.getElementById('esc-output').innerHTML = `
    <div class="highlight-box">
      <strong>${esc(data.title)}</strong>
      <ol class="steps-list" style="margin-top:0.35rem;">${stepsHtml}</ol>
    </div>
    <div style="margin-top:0.65rem;display:flex;justify-content:space-between;align-items:center;">
      <strong style="font-size:0.78rem;font-family:var(--font-mono);">ESCALATION EMAIL DRAFT</strong>
      <button type="button" class="btn btn-sm btn-primary copy-text-btn" data-copy="${esc(data.draft)}">Copy Draft</button>
    </div>
    <pre class="template-pre">${esc(data.draft)}</pre>
  `;
}

function renderMythBuster() {
  const claim = document.getElementById('mb-claim').value.trim() || 'the viral message going around';
  const truth = document.getElementById('mb-truth').value.trim() || 'the official primary record shows a different picture';

  const polite = `Hey everyone! Sharing a quick check on "${claim}" before it spreads further — ${truth}. Thought it helps so none of us get misled by cropped forwards.`;
  const sharp = `Fact-check on "${claim}": ${truth}. Always check primary records before forwarding.`;
  const formal = `Clarification Note: Regarding "${claim}", verifiable records indicate: ${truth}. Please rely on primary notifications rather than unverified social forwards.`;

  document.getElementById('mb-output').innerHTML = [
    { label: '1. Polite Family / WhatsApp Group Reply', text: polite },
    { label: '2. Short X / Instagram Story Reply', text: sharp },
    { label: '3. Formal / College / Workplace Notice', text: formal }
  ]
    .map(
      (item) => `
      <div class="highlight-box" style="margin:0;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
          <strong>${esc(item.label)}</strong>
          <button type="button" class="btn btn-sm copy-text-btn" data-copy="${esc(item.text)}">Copy</button>
        </div>
        <div style="margin-top:0.25rem;">${esc(item.text)}</div>
      </div>
    `
    )
    .join('');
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
  `;
}

function renderTimer() {
  const m = String(Math.floor(state.timerSec / 60)).padStart(2, '0');
  const s = String(state.timerSec % 60).padStart(2, '0');
  document.getElementById('timer-display').textContent = `${m}:${s}`;
}

function bindEvents() {
  let searchTimer = null;
  els.globalSearch.addEventListener('input', (e) => {
    state.searchQuery = e.target.value.trim().toLowerCase();
    renderFactChecks();
    renderPromisesAndAudits();
    renderKits();
    renderActionPacks();
    renderVault();

    clearTimeout(searchTimer);
    if (state.searchQuery.length >= 2) {
      searchTimer = setTimeout(() => {
        api('/api/telemetry/search', {
          method: 'POST',
          body: JSON.stringify({ term: state.searchQuery })
        }).catch(() => {});
      }, 650);
    }
  });

  els.clearSearchBtn.addEventListener('click', () => {
    els.globalSearch.value = '';
    state.searchQuery = '';
    renderFactChecks();
    renderPromisesAndAudits();
    renderKits();
    renderActionPacks();
    renderVault();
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

  els.vaultFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-vault-cat]');
    if (!btn) return;
    state.vaultFilter = btn.dataset.vaultCat;
    renderVault();
  });

  document.body.addEventListener('click', async (e) => {
    const copyBtn = e.target.closest('.copy-text-btn');
    if (copyBtn) {
      await navigator.clipboard.writeText(copyBtn.dataset.copy || '');
      showToast('Copied to clipboard!');
      return;
    }

    const posterBtn = e.target.closest('.poster-btn');
    if (posterBtn) {
      const fc = state.factChecks.find((x) => x.id === Number(posterBtn.dataset.fcId));
      if (fc) {
        downloadFactCheckPosterPng(fc);
        showToast('Downloaded Fact-Check Poster PNG!');
      }
      return;
    }

    const mythBtn = e.target.closest('.myth-load-btn');
    if (mythBtn) {
      const fc = state.factChecks.find((x) => x.id === Number(mythBtn.dataset.fcId));
      if (fc) {
        document.getElementById('mb-claim').value = fc.claim;
        document.getElementById('mb-truth').value = `${fc.summary}${fc.source_url ? ` (${fc.source_url})` : ''}`;
        renderMythBuster();
        switchToolTab('mythbuster');
        document.getElementById('civic-tools').scrollIntoView({ behavior: 'smooth' });
        showToast('Loaded into WhatsApp Myth Buster!');
      }
      return;
    }

    const cosignBtn = e.target.closest('.cosign-btn');
    if (cosignBtn) {
      const id = Number(cosignBtn.dataset.auditId);
      const list = JSON.parse(localStorage.getItem('jsw_cosigned') || '[]');
      if (list.includes(id)) return;
      try {
        const res = await api(`/api/audits/${id}/cosign`, { method: 'POST' });
        list.push(id);
        localStorage.setItem('jsw_cosigned', JSON.stringify(list));
        const idx = state.audits.findIndex((a) => a.id === id);
        if (idx !== -1) state.audits[idx] = res.audit;
        renderPromisesAndAudits();
        showToast('Co-signed! Issue pushed higher.');
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    const pollOpt = e.target.closest('[data-poll-opt]');
    if (pollOpt && state.poll) {
      try {
        const res = await api(`/api/polls/${state.poll.id}/vote`, {
          method: 'POST',
          body: JSON.stringify({ option_id: pollOpt.dataset.pollOpt })
        });
        state.poll = res.poll;
        renderPoll();
        showToast('Vote recorded!');
      } catch (err) {
        showToast(err.message);
      }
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
    if (btn) switchToolTab(btn.dataset.tool);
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

  document.getElementById('run-scan-btn').addEventListener('click', runRedFlagScan);
  document.getElementById('sample-scan-btn').addEventListener('click', () => {
    document.getElementById('scan-text').value =
      'Congratulations! Contact HR on Telegram only. Pay ₹1,500 refundable registration fee today and sign our 24-month employment bond with original marksheet submission.';
    runRedFlagScan();
  });

  document.getElementById('esc-problem').addEventListener('change', renderEscalation);
  document.getElementById('mb-claim').addEventListener('input', renderMythBuster);
  document.getElementById('mb-truth').addEventListener('input', renderMythBuster);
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

  // Member ID Form
  const titleSelect = document.getElementById('m-title-select');
  const titleCustom = document.getElementById('m-title-custom');
  titleSelect.addEventListener('change', () => {
    titleCustom.style.display = titleSelect.value === 'CUSTOM' ? 'block' : 'none';
    renderActiveCard(null);
  });
  ['m-name', 'm-location', 'm-ministry', 'm-avatar', 'm-title-custom', 'm-motto'].forEach((id) => {
    const el = document.getElementById(id);
    el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => renderActiveCard(null));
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
          avatar_icon: draft.avatar_icon,
          satirical_title: draft.satirical_title,
          motto: draft.motto,
          badges: ['Swarm Citizen', 'Receipt Keeper']
        })
      });
      state.members.unshift(res.member);
      state.stats.total_members = res.total_members;
      renderSettingsAndStats();
      renderRosterAndLeaderboard();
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
    await navigator.clipboard.writeText(`${window.location.origin}/#member/${code}`);
    showToast('Shareable Citizen ID link copied!');
  });

  // Modals
  const submitModal = document.getElementById('submit-modal');
  const openSubmit = () => submitModal.classList.add('open');
  const closeSubmit = () => submitModal.classList.remove('open');
  ['open-submit-btn', 'fc-submit-trigger', 'board-submit-btn'].forEach((id) => {
    document.getElementById(id).addEventListener('click', openSubmit);
  });
  document.getElementById('close-submit-modal').addEventListener('click', closeSubmit);
  submitModal.addEventListener('click', (e) => {
    if (e.target === submitModal) closeSubmit();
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
      closeSubmit();
      showToast('Submitted to Admin Review Queue!');
    } catch (err) {
      showToast(err.message);
    }
  });

  const auditModal = document.getElementById('audit-modal');
  document.getElementById('open-audit-modal-btn').addEventListener('click', () => auditModal.classList.add('open'));
  document.getElementById('close-audit-modal').addEventListener('click', () => auditModal.classList.remove('open'));
  auditModal.addEventListener('click', (e) => {
    if (e.target === auditModal) auditModal.classList.remove('open');
  });

  document.getElementById('audit-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/audits', {
        method: 'POST',
        body: JSON.stringify({
          title: document.getElementById('aud-title').value,
          category: document.getElementById('aud-category').value,
          city: document.getElementById('aud-city').value,
          author_name: document.getElementById('aud-author').value,
          details: document.getElementById('aud-details').value,
          evidence_url: document.getElementById('aud-url').value
        })
      });
      state.audits.unshift(res.audit);
      state.stats.total_audits = state.audits.length;
      renderSettingsAndStats();
      renderPromisesAndAudits();
      e.target.reset();
      auditModal.classList.remove('open');
      showToast('Civic Audit published! Citizens can now co-sign it.');
    } catch (err) {
      showToast(err.message);
    }
  });

  const panicModal = document.getElementById('panic-modal');
  ['hero-panic-btn', 'floating-panic-btn'].forEach((id) => {
    document.getElementById(id).addEventListener('click', () => panicModal.classList.add('open'));
  });
  document.getElementById('close-panic-modal').addEventListener('click', () => panicModal.classList.remove('open'));
  panicModal.addEventListener('click', (e) => {
    if (e.target === panicModal) panicModal.classList.remove('open');
  });
  document.getElementById('panic-choices').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-panic]');
    if (!btn) return;
    const g = PANIC_GUIDES[btn.dataset.panic];
    if (!g) return;
    document.getElementById('panic-answer').innerHTML = `
      <strong>${esc(g.title)}</strong>
      <div style="margin-bottom:0.6rem;">${esc(g.body)}</div>
      <button type="button" class="btn btn-sm btn-primary" id="panic-jump-tool" data-jump-tool="${esc(g.tool)}">Open Recommended Tool →</button>
    `;
    document.getElementById('panic-jump-tool').addEventListener('click', () => {
      panicModal.classList.remove('open');
      switchToolTab(g.tool);
      document.getElementById('civic-tools').scrollIntoView({ behavior: 'smooth' });
    });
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
      // fallback
    }
  }
  renderActiveCard(state.members[0] || null);
}

async function init() {
  bindEvents();
  updateRtiPreview();
  renderEscalation();
  renderMythBuster();
  updateBudget();
  renderTimer();

  const data = await api('/api/bootstrap');
  state.settings = data.settings || {};
  state.factChecks = data.fact_checks || [];
  state.kits = data.survival_kits || [];
  state.packs = data.action_packs || [];
  state.promises = data.promises || [];
  state.audits = data.civic_audits || [];
  state.vault = data.vault_resources || [];
  state.poll = data.active_poll || null;
  state.leaderboard = data.city_leaderboard || [];
  state.board = data.community_board || [];
  state.members = data.members || [];
  state.stats = data.stats || state.stats;

  renderSettingsAndStats();
  renderPoll();
  renderFactChecks();
  renderPromisesAndAudits();
  renderMinistryFilters();
  renderKits();
  renderActionPacks();
  renderVault();
  renderManifestoAndBoard();
  renderRosterAndLeaderboard();
  await loadInitialMemberFromHash();
}

init().catch((err) => {
  console.error(err);
  showToast('Failed to load site data.');
});
