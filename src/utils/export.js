// ============ Export Pipeline — 剪映指令包 ============
// 输出：字幕.srt + 剪辑报告.txt + 音效方案.txt + 封面图.jpg
// 全部打包成一个 zip 下载，导入剪映执行

async function runExportPipeline() {
  const steps = ['pStep1','pStep2','pStep3','pStep4','pStep5'];

  function setStep(i, status) {
    const active = [
      '🔄 生成字幕文件…',
      '🔄 生成剪辑报告…',
      '🔄 生成音效方案…',
      '🔄 生成封面图…',
      '🔄 打包 ZIP…'
    ];
    const done = [
      '✅ 字幕文件已生成',
      '✅ 剪辑报告已生成',
      '✅ 音效方案已生成',
      '✅ 封面图已生成',
      '✅ 打包完成'
    ];
    const el = document.getElementById(steps[i]);
    if (!el) return;
    if (status === 'active') { el.textContent = active[i]; el.className = 'progress-step active'; }
    if (status === 'done')   { el.textContent = done[i];   el.className = 'progress-step done'; }
  }

  function setExportProgress(pct, label) {
    document.getElementById('exportFill').style.width = pct + '%';
    if (label) document.getElementById('exportLabel').textContent = label;
  }

  const baseName = STATE.file ? STATE.file.name.replace(/\.[^.]+$/, '') : 'podcast';

  // ── Step 1: 字幕 SRT ──
  setStep(0, 'active');
  setExportProgress(10, '生成字幕文件…');
  const srtContent = generateSrtSubtitles(STATE.transcript, STATE.subtitleStyle);
  STATE.outputBlobs.srt = new Blob(['\uFEFF' + srtContent], { type: 'text/plain;charset=utf-8' });
  setStep(0, 'done');
  setExportProgress(25);
  await sleep(200);

  // ── Step 2: 剪辑报告 ──
  setStep(1, 'active');
  setExportProgress(35, '生成剪辑报告…');
  const reportTxt = generateEditReport(STATE.transcript, STATE.selectedFillers, baseName);
  STATE.outputBlobs.report = new Blob([reportTxt], { type: 'text/plain;charset=utf-8' });
  setStep(1, 'done');
  setExportProgress(50);
  await sleep(200);

  // ── Step 3: 音效方案 ──
  setStep(2, 'active');
  setExportProgress(60, '生成音效方案…');
  const sfxTxt = generateSfxAnnotationTxt(STATE.sfxEvents);
  STATE.outputBlobs.sfxPlan = new Blob([sfxTxt], { type: 'text/plain;charset=utf-8' });
  setStep(2, 'done');
  setExportProgress(70);
  await sleep(200);

  // ── Step 4: 封面图 ──
  setStep(3, 'active');
  setExportProgress(80, '生成封面图…');
  const coverBlob = await generateCoverImage(STATE.coverData, STATE.coverStyle);
  STATE.outputBlobs.cover = coverBlob;
  setStep(3, 'done');
  setExportProgress(88);
  await sleep(200);

  // ── Step 5: 打包 ZIP ──
  setStep(4, 'active');
  setExportProgress(92, '打包所有文件…');

  const zipBlob = await buildZip({
    [`${baseName}_字幕.srt`]:       STATE.outputBlobs.srt,
    [`${baseName}_剪辑报告.txt`]:   STATE.outputBlobs.report,
    [`${baseName}_音效方案.txt`]:   STATE.outputBlobs.sfxPlan,
    [`${baseName}_封面.jpg`]:        STATE.outputBlobs.cover,
  });

  setStep(4, 'done');
  setExportProgress(100, '完成！');

  // Wire download buttons
  wireDownload('dlZip',     zipBlob,                    `${baseName}_剪映指令包.zip`);
  wireDownload('dlSrt',     STATE.outputBlobs.srt,      `${baseName}_字幕.srt`);
  wireDownload('dlReport',  STATE.outputBlobs.report,   `${baseName}_剪辑报告.txt`);
  wireDownload('dlCover',   STATE.outputBlobs.cover,    `${baseName}_封面.jpg`);
}

// ============ 剪辑报告生成 ============
function generateEditReport(tokens, selectedFillers, baseName) {
  const fillerTokens = tokens.filter(t => t.isFiller && !t.kept);
  const totalFillerTime = fillerTokens.reduce((s, t) => s + (t.end - t.start), 0);
  const totalDur = tokens.length > 0 ? tokens[tokens.length - 1].end : 0;
  const estimatedDur = Math.max(0, totalDur - totalFillerTime);

  let txt = `剪映剪辑报告 — ${baseName}\n`;
  txt += `生成时间：${new Date().toLocaleString('zh-CN')}\n`;
  txt += `${'='.repeat(48)}\n\n`;

  txt += `【视频信息】\n`;
  txt += `原始时长：${formatTime(totalDur)}\n`;
  txt += `需删片段：${fillerTokens.length} 处，共 ${totalFillerTime.toFixed(1)} 秒\n`;
  txt += `剪后预估：${formatTime(estimatedDur)}\n\n`;

  txt += `${'='.repeat(48)}\n`;
  txt += `【口气词删除清单】\n`;
  txt += `（在剪映时间轴上找到以下时间点，选中片段删除）\n\n`;

  fillerTokens.forEach((t, i) => {
    const start = formatTime(t.start);
    const end   = formatTime(t.end);
    const dur   = (t.end - t.start).toFixed(2);
    txt += `${String(i+1).padStart(3, ' ')}. [${start} → ${end}]  时长${dur}s  「${t.word.trim()}」\n`;
  });

  txt += `\n${'='.repeat(48)}\n`;
  txt += `【剪映操作步骤】\n\n`;
  txt += `1. 打开剪映，新建项目，导入你的口播视频\n`;
  txt += `2. 套用你的风格模板（我的模板 → 选模板 → 替换素材）\n`;
  txt += `3. 按上方清单逐一找到时间点，框选片段，删除\n`;
  txt += `   技巧：剪映时间轴点击数字可精确跳转\n`;
  txt += `4. 导入字幕：文字 → 识别字幕 → 导入本地字幕 → 选 .srt 文件\n`;
  txt += `5. 按音效方案.txt 在对应时间点添加音效\n`;
  txt += `6. 封面图直接用封面.jpg 上传到小红书封面\n\n`;

  txt += `${'='.repeat(48)}\n`;
  txt += `【完整转录文本】\n\n`;
  txt += tokens.map(t => t.word).join('') + '\n\n';

  txt += `【重点句子（建议字幕高亮）】\n\n`;
  tokens.filter(t => t.isKeyPoint).forEach(t => {
    txt += `[${formatTime(t.start)}] ${t.word}\n`;
  });

  return txt;
}

// ============ ZIP 打包（纯 JS，无需库）============
async function buildZip(files) {
  // Minimal ZIP builder — no external library needed
  const entries = [];

  for (const [name, blob] of Object.entries(files)) {
    if (!blob) continue;
    const data = new Uint8Array(await blob.arrayBuffer());
    const nameBytes = new TextEncoder().encode(name);
    const crc = crc32(data);
    const now = dosDateTime();

    // Local file header
    const localHeader = new DataView(new ArrayBuffer(30 + nameBytes.length));
    localHeader.setUint32(0, 0x04034b50, true);   // signature
    localHeader.setUint16(4, 20, true);             // version needed
    localHeader.setUint16(6, 0, true);              // flags
    localHeader.setUint16(8, 0, true);              // compression (store)
    localHeader.setUint16(10, now.time, true);
    localHeader.setUint16(12, now.date, true);
    localHeader.setUint32(14, crc, true);
    localHeader.setUint32(18, data.length, true);   // compressed size
    localHeader.setUint32(22, data.length, true);   // uncompressed size
    localHeader.setUint16(26, nameBytes.length, true);
    localHeader.setUint16(28, 0, true);             // extra field length
    new Uint8Array(localHeader.buffer).set(nameBytes, 30);

    entries.push({ name, nameBytes, data, crc, localHeader: new Uint8Array(localHeader.buffer), offset: 0 });
  }

  // Calculate offsets
  let offset = 0;
  for (const e of entries) {
    e.offset = offset;
    offset += e.localHeader.length + e.data.length;
  }

  // Central directory
  const centralDirs = [];
  for (const e of entries) {
    const now = dosDateTime();
    const cd = new DataView(new ArrayBuffer(46 + e.nameBytes.length));
    cd.setUint32(0, 0x02014b50, true);  // signature
    cd.setUint16(4, 20, true);           // version made by
    cd.setUint16(6, 20, true);           // version needed
    cd.setUint16(8, 0, true);
    cd.setUint16(10, 0, true);           // compression
    cd.setUint16(12, now.time, true);
    cd.setUint16(14, now.date, true);
    cd.setUint32(16, e.crc, true);
    cd.setUint32(20, e.data.length, true);
    cd.setUint32(24, e.data.length, true);
    cd.setUint16(28, e.nameBytes.length, true);
    cd.setUint16(30, 0, true);
    cd.setUint16(32, 0, true);
    cd.setUint16(34, 0, true);
    cd.setUint16(36, 0, true);
    cd.setUint32(38, 0, true);
    cd.setUint32(42, e.offset, true);
    new Uint8Array(cd.buffer).set(e.nameBytes, 46);
    centralDirs.push(new Uint8Array(cd.buffer));
  }

  const cdSize = centralDirs.reduce((s, d) => s + d.length, 0);
  const eocd = new DataView(new ArrayBuffer(22));
  eocd.setUint32(0, 0x06054b50, true);
  eocd.setUint16(4, 0, true);
  eocd.setUint16(6, 0, true);
  eocd.setUint16(8, entries.length, true);
  eocd.setUint16(10, entries.length, true);
  eocd.setUint32(12, cdSize, true);
  eocd.setUint32(16, offset, true);
  eocd.setUint16(20, 0, true);

  const parts = [];
  for (const e of entries) { parts.push(e.localHeader); parts.push(e.data); }
  for (const cd of centralDirs) parts.push(cd);
  parts.push(new Uint8Array(eocd.buffer));

  return new Blob(parts, { type: 'application/zip' });
}

function crc32(data) {
  let crc = 0xFFFFFFFF;
  const table = crc32.table || (crc32.table = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let j = 0; j < 8; j++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c;
    }
    return t;
  })());
  for (let i = 0; i < data.length; i++) crc = table[(crc ^ data[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function dosDateTime() {
  const d = new Date();
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  };
}

function wireDownload(btnId, blob, filename) {
  const btn = document.getElementById(btnId);
  if (!btn || !blob) return;
  const url = URL.createObjectURL(blob);
  btn.onclick = () => {
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
  };
}

function formatTime(sec) {
  if (!sec || isNaN(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
