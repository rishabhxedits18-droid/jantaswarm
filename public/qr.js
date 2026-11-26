/**
 * Deterministic graphic matrix SVG generator + high-resolution PNG exporters
 * for Citizen ID cards and 1080x1080 Fact-Check social posters.
 */

export const MASCOT_META = {
  shield: { glyph: '🛡️', label: 'Civic Shield' },
  roach: { glyph: '🪳', label: 'Unkillable Survivor' },
  owl: { glyph: '🦉', label: 'Night Fact-Watcher' },
  megaphone: { glyph: '📣', label: 'Truth Megaphone' },
  chai: { glyph: '☕', label: 'Chai & Receipts' },
  scales: { glyph: '⚖️', label: 'Citizen Justice' }
};

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildMatrix(text, size = 21) {
  const grid = Array.from({ length: size }, () => Array(size).fill(0));

  function drawFinder(ox, oy) {
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        const border = x === 0 || y === 0 || x === 6 || y === 6;
        const inner = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        grid[oy + y][ox + x] = border || inner ? 1 : 0;
      }
    }
  }

  drawFinder(0, 0);
  drawFinder(size - 7, 0);
  drawFinder(0, size - 7);

  let seed = hashString(text || 'JSW-2026');
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inTopLeft = x < 8 && y < 8;
      const inTopRight = x >= size - 8 && y < 8;
      const inBotLeft = x < 8 && y >= size - 8;
      if (inTopLeft || inTopRight || inBotLeft) continue;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      grid[y][x] = (seed >>> 31) & 1;
    }
  }
  return grid;
}

export function renderQrSvg(text, px = 88) {
  const size = 21;
  const grid = buildMatrix(text, size);
  const cell = px / size;
  let rects = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (grid[y][x]) {
        rects += `<rect x="${(x * cell).toFixed(2)}" y="${(y * cell).toFixed(2)}" width="${cell.toFixed(2)}" height="${cell.toFixed(2)}" fill="#111315"/>`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${px} ${px}" role="img" aria-label="Citizen Verification Matrix">${rects}</svg>`;
}

function wrapLines(ctx, text, maxWidth, maxLines = 5) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}

export function downloadCitizenCardPng(member) {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 960, 560);
  grad.addColorStop(0, '#121519');
  grad.addColorStop(1, '#232a34');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 560);

  ctx.fillStyle = '#ff551a';
  ctx.fillRect(0, 0, 960, 14);
  ctx.fillRect(0, 546, 960, 14);

  ctx.strokeStyle = '#ff551a';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 28, 912, 504);

  ctx.fillStyle = '#ff7c4d';
  ctx.font = 'bold 24px monospace';
  ctx.fillText("JANTASWARM // THE PEOPLE'S MINISTRY", 54, 82);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px monospace';
  ctx.fillText(member.member_code || 'JSW-2026-0001', 690, 82);

  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(54, 108);
  ctx.lineTo(906, 108);
  ctx.stroke();
  ctx.setLineDash([]);

  // Mascot emblem
  const mascot = MASCOT_META[member.avatar_icon] || MASCOT_META.shield;
  ctx.fillStyle = 'rgba(255, 85, 26, 0.22)';
  ctx.fillRect(54, 134, 72, 72);
  ctx.strokeStyle = '#ff7c4d';
  ctx.lineWidth = 2;
  ctx.strokeRect(54, 134, 72, 72);
  ctx.font = '38px sans-serif';
  ctx.fillText(mascot.glyph, 68, 184);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText((member.name || 'Citizen').slice(0, 22), 144, 182);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 24px monospace';
  ctx.fillText((member.satirical_title || 'Swarm Citizen').slice(0, 36), 54, 245);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '22px sans-serif';
  ctx.fillText(`Department: ${member.ministry || 'Democracy & Truth'}`, 54, 294);
  ctx.fillText(`Jurisdiction: ${member.location || 'Everywhere'}`, 54, 330);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'italic 21px sans-serif';
  ctx.fillText(`"${(member.motto || 'Verify twice, forward once.').slice(0, 56)}"`, 54, 392);

  const badges = Array.isArray(member.badges) ? member.badges : [];
  let bx = 54;
  ctx.font = 'bold 16px monospace';
  for (const b of badges.slice(0, 3)) {
    const label = `★ ${b}`;
    const w = ctx.measureText(label).width + 26;
    ctx.fillStyle = 'rgba(255, 85, 26, 0.25)';
    ctx.fillRect(bx, 434, w, 36);
    ctx.strokeStyle = '#ff7c4d';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, 434, w, 36);
    ctx.fillStyle = '#ffd7c9';
    ctx.fillText(label, bx + 13, 458);
    bx += w + 12;
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(710, 155, 185, 185);
  const grid = buildMatrix(`${member.member_code}|${member.name}`, 21);
  const cell = 165 / 21;
  ctx.fillStyle = '#111315';
  for (let y = 0; y < 21; y++) {
    for (let x = 0; x < 21; x++) {
      if (grid[y][x]) {
        ctx.fillRect(720 + x * cell, 165 + y * cell, cell, cell);
      }
    }
  }

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('OFFICIAL DIGITAL SWARM PASS', 688, 368);

  const link = document.createElement('a');
  link.download = `${(member.member_code || 'jantaswarm-id').toLowerCase()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function downloadFactCheckPosterPng(fc) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');

  // Newsprint background
  ctx.fillStyle = '#f6f2e9';
  ctx.fillRect(0, 0, 1080, 1080);

  // Outer ink border
  ctx.strokeStyle = '#111315';
  ctx.lineWidth = 12;
  ctx.strokeRect(36, 36, 1008, 1008);

  // Top Header Bar
  ctx.fillStyle = '#111315';
  ctx.fillRect(36, 36, 1008, 98);
  ctx.fillStyle = '#ff551a';
  ctx.font = 'bold 34px monospace';
  ctx.fillText("JANTASWARM // PEOPLE'S FACT-CHECK", 72, 98);

  // Verdict Banner
  const verdictColors = {
    FALSE: '#dc2626',
    MISLEADING: '#d97706',
    'NEEDS CONTEXT': '#2563eb',
    VERIFIED: '#15803d'
  };
  const vColor = verdictColors[fc.verdict] || '#d97706';
  ctx.fillStyle = vColor;
  ctx.fillRect(72, 174, 430, 74);
  ctx.strokeStyle = '#111315';
  ctx.lineWidth = 4;
  ctx.strokeRect(72, 174, 430, 74);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 36px monospace';
  ctx.fillText(`VERDICT: ${fc.verdict}`, 96, 224);

  // Category tag
  ctx.fillStyle = '#525860';
  ctx.font = 'bold 24px monospace';
  ctx.fillText((fc.category || 'PUBLIC TRUTH').toUpperCase(), 530, 222);

  // Claim section
  ctx.fillStyle = '#ff551a';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('THE VIRAL CLAIM:', 72, 310);

  ctx.fillStyle = '#111315';
  ctx.font = 'bold 38px sans-serif';
  const claimLines = wrapLines(ctx, fc.claim, 930, 4);
  let y = 362;
  for (const l of claimLines) {
    ctx.fillText(l, 72, y);
    y += 48;
  }

  // Reality Box
  y += 22;
  ctx.fillStyle = '#fffdf8';
  ctx.fillRect(72, y, 936, 280);
  ctx.strokeStyle = '#111315';
  ctx.lineWidth = 4;
  ctx.strokeRect(72, y, 936, 280);

  ctx.fillStyle = '#0f766e';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('THE VERIFIED REALITY:', 100, y + 48);

  ctx.fillStyle = '#1f2937';
  ctx.font = '30px sans-serif';
  const sumLines = wrapLines(ctx, fc.summary, 880, 5);
  let sy = y + 96;
  for (const l of sumLines) {
    ctx.fillText(l, 100, sy);
    sy += 40;
  }

  // Footer callout
  ctx.fillStyle = '#111315';
  ctx.fillRect(36, 944, 1008, 100);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('VERIFY BEFORE YOU FORWARD  •  JANTASWARM', 72, 1004);

  const link = document.createElement('a');
  link.download = `jantaswarm-factcheck-${fc.id || 'poster'}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
