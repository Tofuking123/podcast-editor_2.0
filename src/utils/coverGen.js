// ============ Cover Image Generation (Canvas) ============

async function generateCoverImage(coverData, style) {
  const canvas = document.createElement('canvas');
  // 3:4 ratio, 1080x1440
  canvas.width = 1080;
  canvas.height = 1440;
  const ctx = canvas.getContext('2d');

  const { tag, title, sub } = coverData;

  if (style === 'dark') {
    // Dark premium gradient
    const grad = ctx.createLinearGradient(0, 0, 1080, 1440);
    grad.addColorStop(0, '#1a1a2e');
    grad.addColorStop(0.5, '#16213e');
    grad.addColorStop(1, '#0f3460');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1440);

    // Bottom dark overlay
    const overlay = ctx.createLinearGradient(0, 700, 0, 1440);
    overlay.addColorStop(0, 'rgba(0,0,0,0)');
    overlay.addColorStop(1, 'rgba(0,0,0,0.85)');
    ctx.fillStyle = overlay;
    ctx.fillRect(0, 700, 1080, 740);

    drawCoverText(ctx, tag, title, sub, {
      tagBg: '#FFD600', tagColor: '#000',
      titleColor: '#FFFFFF',
      subColor: 'rgba(255,255,255,0.6)',
      x: 80, y: 1080
    });

  } else if (style === 'light') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 1080, 1440);

    // Top accent bar
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 0, 1080, 8);

    drawCoverText(ctx, tag, title, sub, {
      tagBg: '#111111', tagColor: '#FFD600',
      titleColor: '#111111',
      subColor: '#666666',
      x: 80, y: 900
    });

  } else if (style === 'gradient') {
    const grad = ctx.createLinearGradient(0, 0, 1080, 1440);
    grad.addColorStop(0, '#667eea');
    grad.addColorStop(1, '#764ba2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1440);

    drawCoverText(ctx, tag, title, sub, {
      tagBg: 'rgba(255,255,255,0.2)', tagColor: '#FFFFFF',
      titleColor: '#FFFFFF',
      subColor: 'rgba(255,255,255,0.75)',
      x: 80, y: 1000
    });
  }

  return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
}

function drawCoverText(ctx, tag, title, sub, opts) {
  const { tagBg, tagColor, titleColor, subColor, x, y } = opts;

  // Tag pill
  ctx.font = '500 36px -apple-system, PingFang SC, sans-serif';
  const tagWidth = ctx.measureText(tag).width + 48;
  const tagHeight = 56;
  roundRect(ctx, x, y, tagWidth, tagHeight, 8, tagBg);
  ctx.fillStyle = tagColor;
  ctx.textBaseline = 'middle';
  ctx.fillText(tag, x + 24, y + tagHeight / 2);

  // Title (wrap at ~16 chars)
  ctx.fillStyle = titleColor;
  ctx.font = '700 72px -apple-system, PingFang SC, sans-serif';
  ctx.textBaseline = 'top';
  const titleLines = wrapText(ctx, title, 920, 72);
  titleLines.forEach((line, i) => {
    ctx.fillText(line, x, y + tagHeight + 36 + i * 90);
  });

  // Sub
  ctx.fillStyle = subColor;
  ctx.font = '400 44px -apple-system, PingFang SC, sans-serif';
  ctx.fillText(sub, x, y + tagHeight + 36 + titleLines.length * 90 + 30);
}

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const char of text) {
    const test = line + char;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = char;
    } else {
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx, x, y, w, h, r, fill) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
