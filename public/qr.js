/**
 * Deterministic graphic matrix SVG generator + high-resolution PNG Citizen ID exporter.
 */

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

export function downloadCitizenCardPng(member) {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');

  // Background
  const grad = ctx.createLinearGradient(0, 0, 960, 560);
  grad.addColorStop(0, '#121519');
  grad.addColorStop(1, '#232a34');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 560);

  // Accent stripe
  ctx.fillStyle = '#ff551a';
  ctx.fillRect(0, 0, 960, 14);
  ctx.fillRect(0, 546, 960, 14);

  // Border
  ctx.strokeStyle = '#ff551a';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 28, 912, 504);

  // Header
  ctx.fillStyle = '#ff7c4d';
  ctx.font = 'bold 24px monospace';
  ctx.fillText("JANTASWARM // THE PEOPLE'S MINISTRY", 54, 82);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px monospace';
  ctx.fillText(member.member_code || 'JSW-2026-0001', 690, 82);

  // Divider
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(54, 108);
  ctx.lineTo(906, 108);
  ctx.stroke();
  ctx.setLineDash([]);

  // Name & Title
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px sans-serif';
  ctx.fillText((member.name || 'Citizen').slice(0, 26), 54, 185);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 26px monospace';
  ctx.fillText((member.satirical_title || 'Swarm Citizen').slice(0, 38), 54, 232);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '22px sans-serif';
  ctx.fillText(`Department: ${member.ministry || 'Democracy & Truth'}`, 54, 285);
  ctx.fillText(`Jurisdiction: ${member.location || 'Everywhere'}`, 54, 322);

  // Motto
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'italic 21px sans-serif';
  ctx.fillText(`"${(member.motto || 'Verify twice, forward once.').slice(0, 58)}"`, 54, 388);

  // Badges
  const badges = Array.isArray(member.badges) ? member.badges : [];
  let bx = 54;
  ctx.font = 'bold 16px monospace';
  for (const b of badges.slice(0, 3)) {
    const label = `★ ${b}`;
    const w = ctx.measureText(label).width + 26;
    ctx.fillStyle = 'rgba(255, 85, 26, 0.25)';
    ctx.fillRect(bx, 430, w, 36);
    ctx.strokeStyle = '#ff7c4d';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, 430, w, 36);
    ctx.fillStyle = '#ffd7c9';
    ctx.fillText(label, bx + 13, 454);
    bx += w + 12;
  }

  // QR Box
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
