# JantaSwarm — The People's Ministry

A full-stack civic truth, survival, and community movement web app inspired by viral civic-satire platforms—combining:

1. **The People's Fact-Check Desk & Democracy Watch** — Filterable fact checks with verdicts (`FALSE`, `MISLEADING`, `NEEDS CONTEXT`, `VERIFIED`), evidence receipts, source links, and citizen action tips.
2. **The 4 Ministries + Anti-Guru Survival Kits** — Plain-English guides with a 30-second TL;DR, a 10-minute Bare Minimum move, Guru Lie callouts, and copy-paste scripts.
3. **Civic Action Packs & Interactive Browser Tools** — Copyable RTI / accountability / civic checklists + a live RTI Letter Builder, 10-Minute Focus Sprint Timer, and Survival Budget Splitter.
4. **Citizen ID Card Studio & Swarm Roster** — Instant free membership minting (`JSW-2026-XXXX`), custom satirical cabinet titles, QR matrix, shareable profile links, and downloadable PNG cards.
5. **Password-Protected Admin Command Panel (`/admin`)** — Backed by SQLite (`data/jantaswarm.db`) where admins can log in with a password to add/edit/delete fact checks, survival kits, action packs, moderate community submissions, update the live alert banner & manifesto, and rotate the admin password.

## Quick Start

Requires **Node.js >= 22** (uses built-in `node:sqlite`, zero external dependencies).

```bash
cd C:\Users\WIN\.gemini\antigravity\scratch\jantaswarm
node src/server.js
```

Then open:
- Public site: `http://localhost:3000`
- Admin panel: `http://localhost:3000/admin`

## Admin Password

- Default dev password: `JantaAdmin#2026`
- To set a custom password at startup, copy `.env.example` to `.env` and edit `ADMIN_PASSWORD=...`, or change it directly inside `/admin` under **Members & Password** (stored as an scrypt hash in SQLite).

## Run Verification Tests

```bash
node tests/verify.js
```
