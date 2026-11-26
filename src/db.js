import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@libsql/client';

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS admin_sessions (
    token TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS fact_checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    claim TEXT NOT NULL,
    verdict TEXT NOT NULL CHECK (verdict IN ('FALSE', 'MISLEADING', 'NEEDS CONTEXT', 'VERIFIED')),
    category TEXT NOT NULL,
    summary TEXT NOT NULL,
    evidence TEXT NOT NULL,
    source_url TEXT DEFAULT '',
    action_tip TEXT DEFAULT '',
    is_featured INTEGER DEFAULT 0,
    is_published INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS survival_kits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ministry TEXT NOT NULL,
    title TEXT NOT NULL,
    tldr TEXT NOT NULL,
    bare_minimum_10m TEXT NOT NULL,
    guru_lie TEXT DEFAULT '',
    steps_json TEXT NOT NULL,
    script_template TEXT DEFAULT '',
    is_published INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS action_packs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    urgency TEXT DEFAULT 'STANDARD',
    description TEXT NOT NULL,
    checklist_json TEXT NOT NULL,
    template_text TEXT NOT NULL,
    is_published INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    member_code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    location TEXT NOT NULL,
    ministry TEXT NOT NULL,
    satirical_title TEXT NOT NULL,
    motto TEXT DEFAULT '',
    badges_json TEXT DEFAULT '["First-Responder", "Fact-Checker"]',
    avatar_icon TEXT DEFAULT 'shield',
    is_verified INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS community_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    submission_type TEXT NOT NULL CHECK (submission_type IN ('FACT_CHECK_REQUEST', 'HELP_TIP', 'CIVIC_ISSUE')),
    author_name TEXT NOT NULL,
    location TEXT DEFAULT '',
    title TEXT NOT NULL,
    details TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    admin_note TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS promises (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    authority TEXT NOT NULL,
    deadline TEXT DEFAULT '',
    status TEXT NOT NULL CHECK (status IN ('KEPT', 'DELAYED', 'BROKEN', 'STILL WAITING')),
    summary TEXT NOT NULL,
    receipt_url TEXT DEFAULT '',
    is_published INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS civic_audits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    city TEXT NOT NULL,
    details TEXT NOT NULL,
    evidence_url TEXT DEFAULT '',
    author_name TEXT DEFAULT 'Citizen Auditor',
    cosign_count INTEGER DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'VERIFIED', 'RESOLVED', 'HIDDEN')),
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS vault_resources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    url TEXT NOT NULL,
    cost_tag TEXT DEFAULT '100% FREE',
    is_published INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS polls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question TEXT NOT NULL,
    options_json TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS search_logs (
    term TEXT PRIMARY KEY,
    hits INTEGER DEFAULT 1,
    last_searched_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT DEFAULT '',
    summary TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );
`;

function createLocalAdapter(dbPath) {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const raw = new DatabaseSync(dbPath);
  raw.exec('PRAGMA journal_mode = WAL;');
  raw.exec('PRAGMA foreign_keys = ON;');

  return {
    mode: 'local-sqlite',
    async exec(sql) {
      raw.exec(sql);
    },
    async get(sql, args = []) {
      const row = raw.prepare(sql).get(...args);
      return row ? { ...row } : null;
    },
    async all(sql, args = []) {
      return raw.prepare(sql).all(...args).map((r) => ({ ...r }));
    },
    async run(sql, args = []) {
      const info = raw.prepare(sql).run(...args);
      return {
        lastInsertRowid: info.lastInsertRowid !== undefined ? Number(info.lastInsertRowid) : 0,
        changes: info.changes ?? 0
      };
    },
    async close() {
      raw.close();
    }
  };
}

function createTursoAdapter(url, authToken) {
  const client = createClient({
    url,
    authToken: authToken || undefined
  });

  return {
    mode: 'turso',
    async exec(sql) {
      await client.executeMultiple(sql);
    },
    async get(sql, args = []) {
      const res = await client.execute({ sql, args });
      if (!res.rows.length) return null;
      return { ...res.rows[0] };
    },
    async all(sql, args = []) {
      const res = await client.execute({ sql, args });
      return res.rows.map((r) => ({ ...r }));
    },
    async run(sql, args = []) {
      const res = await client.execute({ sql, args });
      return {
        lastInsertRowid: res.lastInsertRowid !== undefined ? Number(res.lastInsertRowid) : 0,
        changes: res.rowsAffected ?? 0
      };
    },
    async close() {
      client.close();
    }
  };
}

async function runMigrations(db) {
  // Safely add new columns to existing Turso/local tables without breaking older schemas.
  const memberCols = await db.all('PRAGMA table_info(members)');
  const hasAvatarIcon = memberCols.some((c) => c.name === 'avatar_icon');
  if (!hasAvatarIcon) {
    await db.exec("ALTER TABLE members ADD COLUMN avatar_icon TEXT DEFAULT 'shield'");
  }
}

/**
 * Initialize either Turso (when TURSO_DATABASE_URL is configured) or local SQLite,
 * ensure schema + migrations exist, and seed starter data if empty.
 */
export async function initDb(dbPath) {
  const tursoUrl = (process.env.TURSO_DATABASE_URL || '').trim();
  const tursoToken = (process.env.TURSO_AUTH_TOKEN || '').trim();

  const db = tursoUrl ? createTursoAdapter(tursoUrl, tursoToken) : createLocalAdapter(dbPath);
  await db.exec(SCHEMA_SQL);
  await runMigrations(db);
  await seedInitialData(db);
  return db;
}

async function seedInitialData(db) {
  const settingsCount = (await db.get('SELECT COUNT(*) AS c FROM site_settings')).c;
  if (Number(settingsCount) === 0) {
    const defaults = [
      ['site_name', 'JantaSwarm'],
      ['site_tagline', "The People's Ministry — By the Overworked. For the Overwhelmed."],
      [
        'alert_banner',
        'DEMOCRACY WATCH: Verify before you forward. Export Fact-Check Posters, track broken promises, or file an RTI in 2 minutes.'
      ],
      ['alert_enabled', '1'],
      [
        'manifesto_json',
        JSON.stringify([
          {
            num: '01',
            title: 'No Guru Tax. Ever.',
            body: 'Nobody should have to pay ₹4,999 for a webinar to learn how taxes, resumes, consumer rights, or critical thinking work. Public knowledge belongs to the public.'
          },
          {
            num: '02',
            title: 'Facts Over Propaganda.',
            body: 'Democracy survives when citizens can check receipts. Every viral claim, budget boast, or official excuse gets checked against primary data, RTI replies, and verifiable sources.'
          },
          {
            num: '03',
            title: '10-Minute Bare Minimums.',
            body: 'Real people are exhausted. Instead of 40-minute lectures, every guide gives you the exact 10-minute step you can do today without spiraling.'
          },
          {
            num: '04',
            title: 'Receipts & Templates, Not Just Rants.',
            body: 'Anger without tools burns you out. We pair sharp humor with ready-to-send RTI drafts, consumer escalation emails, and civic audit checklists.'
          }
        ])
      ]
    ];
    for (const [k, v] of defaults) {
      await db.run('INSERT INTO site_settings (key, value) VALUES (?, ?)', [k, v]);
    }
  }

  const fcCount = (await db.get('SELECT COUNT(*) AS c FROM fact_checks')).c;
  if (Number(fcCount) === 0) {
    const fcSql = `
      INSERT INTO fact_checks (claim, verdict, category, summary, evidence, source_url, action_tip, is_featured, is_published)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `;

    await db.run(fcSql, [
      'Viral message claims citizens cannot file an RTI online without visiting a government office in person.',
      'FALSE',
      'Democracy & Civic Rights',
      'Indian citizens can file Right to Information (RTI) applications online for central ministries and many state departments directly via official RTI portals for a nominal ₹10 fee.',
      'Under the RTI Act, 2005 and the Central Government RTI Online portal (rtionline.gov.in), applications and first appeals can be filed digitally with online fee payment and tracking.',
      'https://rtionline.gov.in',
      'Use our RTI Draft Builder in the Civic Action Hub to generate a crisp, query-focused RTI in under 2 minutes.',
      1
    ]);

    await db.run(fcSql, [
      'Forwarded graphic claims "Zero youth unemployment" based on a single selective registration metric.',
      'MISLEADING',
      'Economy & Jobs',
      'Portal registrations or gross EPFO additions do not measure total unemployment or underemployment, because informal gig work, dropouts, and discouraged job seekers are excluded.',
      'Compare headline claims against Periodic Labour Force Survey (PLFS) youth unemployment rates (ages 15–29) and labour force participation ratios rather than raw portal sign-ups.',
      'https://mospi.gov.in',
      'Always check whether a chart shows net new formal jobs, gross registrations, or survey-based unemployment rate.',
      1
    ]);

    await db.run(fcSql, [
      'Social media post claims a major national entrance exam was silently cancelled overnight.',
      'FALSE',
      'Exams & Education',
      'No official cancellation notification was issued by the conducting authority; the screenshot circulating online is an edited template from an older notice.',
      'Check the official exam body press-release archive and verify the notice number, font alignment, and digital signature date before sharing panic alerts.',
      '',
      'Save the official notice archive bookmark and cross-check any "breaking exam" PDF against the official domain before forwarding.',
      0
    ]);

    await db.run(fcSql, [
      'Local municipal budget summary states 100% of allocated road-repair funds were "utilized", even on unpaved wards.',
      'NEEDS CONTEXT',
      'Public Accountability',
      '"Fund utilization" in municipal ledgers often reflects funds transferred to contractors or administrative heads, not completed physical inspection on the ground.',
      'Utilization certificates track accounting disbursement. Physical verification requires work-order numbers, contractor milestones, and ward-level social audit records.',
      '',
      'File a 3-question ward work-order RTI asking for contractor name, sanctioned amount, completion date, and inspection photo log.',
      1
    ]);
  }

  const kitCount = (await db.get('SELECT COUNT(*) AS c FROM survival_kits')).c;
  if (Number(kitCount) === 0) {
    const kitSql = `
      INSERT INTO survival_kits (ministry, title, tldr, bare_minimum_10m, guru_lie, steps_json, script_template, is_published)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `;

    await db.run(kitSql, [
      'Ministry of Democracy & Truth',
      'Spot Fake News & Manipulated Charts in 60 Seconds',
      'Before any viral claim makes you angry or hopeful, run this 4-point sanity check so nobody hijacks your attention.',
      'Take one viral post in your family WhatsApp group today, check its original primary source or date, and drop a calm 2-line correction.',
      '"If 10,000 people shared it with breaking-news sirens, it must be true."',
      JSON.stringify([
        'Check the exact URL/domain — look for lookalike misspellings or cropped screenshots without dates.',
        'Search the core quote in quotes ("...") to see if any credible primary document or official notice exists.',
        'Check the Y-axis on charts: truncated axes make 1% changes look like 500% explosions.',
        'Ask: Who benefits if I panic or share this without reading past the headline?'
      ]),
      'Hey! Quick check before we forward this — I looked up the original notice/data and the claim is outdated/missing context: [INSERT LINK/FACT]. Sharing so we do not get tricked by cropped screenshots.'
    ]);

    await db.run(kitSql, [
      'Ministry of Being Broke',
      'Spot Fake Job Scams & Unpaid "Training Fee" Traps',
      'Real employers pay you; they never ask for registration fees, laptop deposits, or WhatsApp-only "task payments".',
      'Audit every open job message in your inbox: delete any recruiter asking for money, Telegram deposits, or personal OTPs.',
      '"Pay ₹1,500 security deposit now and earn ₹40,000/week from home!"',
      JSON.stringify([
        'Never pay a fee for interviews, ID badges, background checks, or "training kits".',
        'Verify the sender email domain matches the real company website (not @gmail.com).',
        'Look up the company CIN/GST or LinkedIn employee list before sending documents.',
        'Never share Aadhaar/PAN/bank passbook photos before verifying a real offer letter.'
      ]),
      'Subject: Verification Request\n\nHi [Name], before I share personal documents, please send the official offer details from your company domain email along with the HR office landline and company registration number. Thanks!'
    ]);

    await db.run(kitSql, [
      'Ministry of Confusing Paperwork',
      'How to Beat Illegal Bank Charges, Hidden Fees & Ghosting Support',
      'Polite phone calls get ignored. Written escalation with ticket numbers + regulator deadlines gets refunds.',
      'Write down the date, transaction ID, and send one formal email to the company grievance officer so a 30-day clock starts.',
      '"Customer care said nothing can be done, so just accept the loss."',
      JSON.stringify([
        'Stop calling unrecorded helplines—switch to email or official portal so you have timestamps.',
        'Address Level-1 Support first, save the ticket ID, then escalate to the Nodal / Grievance Officer.',
        'Quote the exact timeline (usually 30 days) before escalating to the sector Ombudsman (e.g. RBI CMS / Consumer Helpline).',
        'Keep every message under 8 sentences with bulleted dates and amounts.'
      ]),
      'Subject: Formal Escalation — Ticket #[TICKET_ID] — Unauthorized Charge / Unresolved Issue\n\nDear Grievance Officer,\nOn [DATE], an amount of [AMOUNT] was deducted/unresolved under Reference #[REF]. Despite raising Ticket #[TICKET_ID] on [DATE], this remains unresolved.\n\nPlease resolve and confirm reversal within 7 working days, failing which I will escalate this record to the statutory Ombudsman.\n\nRegards,\n[YOUR NAME]'
    ]);

    await db.run(kitSql, [
      'Ministry of Burnt-Out Brains',
      'Break Out of Doomscrolling & Exam/Job Paralysis',
      'You do not need a 5AM ice-bath routine. You need one tiny visible win that breaks the freeze state.',
      'Close 12 tabs, set a 10-minute timer in our Tools section, and finish ONLY the ugliest 10% of one task.',
      '"Winners wake up at 4:30 AM and hustle 16 hours a day with zero breaks."',
      JSON.stringify([
        'Pick one single task small enough to finish in 10 minutes (e.g., open doc + write 3 messy bullet points).',
        'Put your phone in another room for just that 10-minute sprint.',
        'After 10 minutes, stop guilt-free or keep going if momentum kicked in.',
        'Separate "planning" from "doing" so you stop reorganizing to-do apps all night.'
      ]),
      ''
    ]);
  }

  const actionCount = (await db.get('SELECT COUNT(*) AS c FROM action_packs')).c;
  if (Number(actionCount) === 0) {
    const packSql = `
      INSERT INTO action_packs (title, category, urgency, description, checklist_json, template_text, is_published)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `;

    await db.run(packSql, [
      'File a Bulletproof RTI for Public Works & Budget Transparency',
      'Saving Democracy & RTI',
      'HIGH IMPACT',
      'Ask specific, numbered factual questions (never "why" or opinions) so public authorities cannot reject your RTI as vague.',
      JSON.stringify([
        'Identify the exact Public Authority (Municipality, University, Ministry, or State Dept).',
        'Keep questions numbered (1, 2, 3) asking for copies of documents, dates, amounts, and inspection logs.',
        'Avoid asking "Why did you fail?" — instead ask "Please provide copies of file notings and work-order approvals for X."',
        'Save your registration number and mark Day 30 on your calendar for a First Appeal if unanswered.'
      ]),
      'Application under Right to Information Act, 2005\nTo: The Public Information Officer (PIO), [Department Name & City]\nSubject: Information regarding [Project / Exam / Road / Scheme Name]\n\nPlease provide the following information:\n1. Certified copy of the sanctioned budget and work order issued for [Subject] between [Start Date] and [End Date].\n2. Name and designation of the inspecting officer(s) who verified completion.\n3. Copies of any quality audit reports or grievance logs received regarding this work.\n\nI am a citizen of India and enclose/pay the prescribed RTI fee.\nName: [Your Name]\nAddress/Email: [Your Contact]'
    ]);

    await db.run(packSql, [
      'Election & Civic Integrity Checklist for First-Time & Young Voters',
      'Saving Democracy & RTI',
      'ESSENTIAL',
      'Practical steps to protect your vote, verify booth rolls before polling day, and document civic issues lawfully.',
      JSON.stringify([
        'Verify your name and polling booth status on the official voter portal at least 3 weeks before polling.',
        'Keep an accepted photo ID ready (do not rely solely on a digital slip).',
        'Before trusting viral election-day rumors, check the official Election Commission press bulletin.',
        'Document local civic infrastructure issues with date-stamped photos and ward numbers for public follow-up.'
      ]),
      'Civic Booth Check Note:\n- Voter Roll Verified: [Yes/No]\n- Constituency & Booth #: [Number]\n- Local Ward Representative Contact Saved: [Yes/No]\n- Top 3 Local Issues To Question Candidates On: 1) ____ 2) ____ 3) ____'
    ]);

    await db.run(packSql, [
      'Exam Paper-Leak & Institutional Fee Accountability Demand',
      'Education & Youth Rights',
      'URGENT',
      'Template for students and collectives demanding transparent answer keys, fee waivers on verified errors, and audit logs.',
      JSON.stringify([
        'Collect time-stamped screenshots, admit card/question ID references, and batch details.',
        'Send a unified written representation to the Examination Controller and Grievance Cell.',
        'File a parallel RTI seeking the normalization formula and error-review committee minutes.',
        'Keep all public posts factual, verifiable, and free of unverified personal accusations.'
      ]),
      'To: The Controller of Examinations / Grievance Redressal Cell, [Institution Name]\nSubject: Request for Transparent Audit & Rechecking Fee Waiver for [Exam Name & Date]\n\nWe respectfully submit documented discrepancies in Question IDs [IDs] / exam conduct at [Center Code]. We request:\n1. Public release of final verified answer keys with expert justification.\n2. Refund/waiver of objection fees for challenges upheld as valid.\n3. Time-bound grievance resolution update published on the official notice board.'
    ]);
  }

  const memberCount = (await db.get('SELECT COUNT(*) AS c FROM members')).c;
  if (Number(memberCount) === 0) {
    const memSql = `
      INSERT INTO members (member_code, name, location, ministry, satirical_title, motto, badges_json, avatar_icon, is_verified)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `;
    await db.run(memSql, [
      'JSW-2026-0001',
      'Aarav Mehta',
      'Pune, MH',
      'Ministry of Democracy & Truth',
      'Chief Receipt Collector',
      'Verify twice, forward once.',
      JSON.stringify(['Founding Swarm', 'Fact-Checker', 'RTI Rookie']),
      'megaphone'
    ]);
    await db.run(memSql, [
      'JSW-2026-0002',
      'Zoya Khan',
      'Lucknow, UP',
      'Ministry of Burnt-Out Brains',
      'Minister of Naps & Deadlines',
      'Surviving on chai and 10-minute timers.',
      JSON.stringify(['10-Min Survivor', 'Anti-Guru']),
      'chai'
    ]);
    await db.run(memSql, [
      'JSW-2026-0003',
      'Rohan Das',
      'Kolkata, WB',
      'Ministry of Confusing Paperwork',
      'Inspector of Hidden Fees',
      'Show me the terms & conditions.',
      JSON.stringify(['Ombudsman Slayer', 'Swarm Helper']),
      'scales'
    ]);
    await db.run(memSql, [
      'JSW-2026-0004',
      'Meera Nair',
      'Kochi, KL',
      'Ministry of Being Broke',
      'Secretary of Zero-BS Budgets',
      'No ₹9999 courses, just math.',
      JSON.stringify(['Scam Spotter', 'Anti-Guru']),
      'roach'
    ]);
  }

  const subCount = (await db.get('SELECT COUNT(*) AS c FROM community_submissions')).c;
  if (Number(subCount) === 0) {
    const subSql = `
      INSERT INTO community_submissions (submission_type, author_name, location, title, details, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    await db.run(subSql, [
      'HELP_TIP',
      'Kabir S.',
      'Jaipur',
      'Always record screen video when submitting scholarship or exam portals',
      'Saved me twice when a portal timed out right after payment—having the timestamped screen recording got my fee reconciled in 4 days.',
      'APPROVED'
    ]);
    await db.run(subSql, [
      'FACT_CHECK_REQUEST',
      'Ananya R.',
      'Bengaluru',
      'Viral video claiming new traffic fine rules double automatically overnight',
      'Seeing a lot of WhatsApp forwards about automatic double fines without notice—can the Admin Desk verify the actual official gazette rule?',
      'PENDING'
    ]);
  }

  const promiseCount = (await db.get('SELECT COUNT(*) AS c FROM promises')).c;
  if (Number(promiseCount) === 0) {
    const pSql = `
      INSERT INTO promises (title, authority, deadline, status, summary, receipt_url, is_published)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `;
    await db.run(pSql, [
      'Publish Monthly Youth Employment & Vacancy Audit Dashboard',
      'Public Recruitment & Labour Desk',
      'Q4 2026',
      'DELAYED',
      'Open department-wise vacancy vs. filled-post tracker promised to prevent multi-year exam delays; partial PDFs released without unified API/dashboard.',
      'https://mospi.gov.in'
    ]);
    await db.run(pSql, [
      'Zero-Fee Re-Evaluation on Proven Answer-Key Errors',
      'National Exam Conducting Bodies',
      '2026 Cycle',
      'STILL WAITING',
      'Students continue paying per-question challenge fees even when official final keys confirm errors in published options.',
      ''
    ]);
    await db.run(pSql, [
      'Mandatory 24-Hour Digital Payment Failed-Transaction Auto-Reversal',
      'Banking & Payments Ombudsman Framework',
      'Active Policy',
      'KEPT',
      'Regulated payment rails require T+1 / T+5 automatic reversal for failed UPI/card debits, with per-day penalty compensation on delays.',
      ''
    ]);
  }

  const auditCount = (await db.get('SELECT COUNT(*) AS c FROM civic_audits')).c;
  if (Number(auditCount) === 0) {
    const aSql = `
      INSERT INTO civic_audits (title, category, city, details, evidence_url, author_name, cosign_count, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;
    await db.run(aSql, [
      'Recruiters demanding ₹1,200 "ID & laptop security fee" on Telegram',
      'Job & Internship Scam',
      'Bengaluru, KA',
      'Multiple fresh graduates received identical fake offer PDFs using misspelled domain emails and asking for UPI deposits before onboarding.',
      '',
      'Nikhil V.',
      19,
      'VERIFIED'
    ]);
    await db.run(aSql, [
      'Exam center biometric failure delayed start by 95 mins without extra time',
      'Exam & Education Audit',
      'Patna, BR',
      'Lab B terminals froze during check-in; candidates lost writing minutes while invigilators lacked backup offline verification sheets.',
      '',
      'Sneha K.',
      14,
      'OPEN'
    ]);
    await db.run(aSql, [
      'Newly tarred ward road washed out in first week of rain',
      'Local Infrastructure',
      'Pune, MH',
      'No contractor board or work-order number displayed on site; preparing a 3-question municipal RTI for inspection logs.',
      '',
      'Aarav M.',
      9,
      'OPEN'
    ]);
  }

  const vaultCount = (await db.get('SELECT COUNT(*) AS c FROM vault_resources')).c;
  if (Number(vaultCount) === 0) {
    const vSql = `
      INSERT INTO vault_resources (title, category, description, url, cost_tag, is_published)
      VALUES (?, ?, ?, ?, ?, 1)
    `;
    await db.run(vSql, [
      'RTI Online (Central Government Portal)',
      'Civic & Legal Rights',
      'Official portal to file Right to Information applications and first appeals to central ministries online.',
      'https://rtionline.gov.in',
      '₹10 STATUTORY FEE'
    ]);
    await db.run(vSql, [
      'RBI Complaint Management System (CMS)',
      'Consumer & Banking',
      'Escalate unresolved bank, UPI, credit card, or NBFC complaints directly to the Banking Ombudsman after 30 days.',
      'https://cms.rbi.org.in',
      '100% FREE'
    ]);
    await db.run(vSql, [
      'National Consumer Helpline (NCH)',
      'Consumer & Banking',
      'Official portal to log e-commerce, telecom, landlord, or hidden-fee consumer disputes with ticket tracking.',
      'https://consumerhelpline.gov.in',
      '100% FREE'
    ]);
    await db.run(vSql, [
      'freeCodeCamp & CS50 Open Learning',
      'Skills (Zero Guru Tax)',
      'World-class programming, web dev, and data certifications completely free—never pay influencers for beginner basics.',
      'https://www.freecodecamp.org',
      '100% FREE'
    ]);
    await db.run(vSql, [
      'NALSA Free Legal Aid Services',
      'Civic & Legal Rights',
      'National Legal Services Authority offering free legal representation and advice to eligible citizens.',
      'https://nalsa.gov.in',
      '100% FREE'
    ]);
  }

  const pollCount = (await db.get('SELECT COUNT(*) AS c FROM polls')).c;
  if (Number(pollCount) === 0) {
    await db.run('INSERT INTO polls (question, options_json, is_active) VALUES (?, ?, 1)', [
      'Biggest broken-system headache hitting people right now?',
      JSON.stringify([
        { id: 'jobs', label: 'Fake job scams & unpaid internships', votes: 24 },
        { id: 'exams', label: 'Exam leaks, delays & rechecking fees', votes: 31 },
        { id: 'misinfo', label: 'WhatsApp fake news & doctored stats', votes: 18 },
        { id: 'fees', label: 'Hidden bank / rent / consumer traps', votes: 15 }
      ])
    ]);
  }
}
