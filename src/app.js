// ============ Global State ============
const STATE = {
  apiKey: localStorage.getItem('openai_api_key') || '',
  file: null,
  transcript: [],        // [{word, start, end, isFiller, isKeyPoint}]
  fillerWords: {},       // {word: count}
  selectedFillers: {},   // {word: true/false (true=remove)}
  subtitleStyle: 'xiaolin',
  highlightColor: '#FFD600',
  sfxEvents: [],         // [{time, type, name, text}]
  musicTrack: 0,
  musicVolume: 18,
  coverData: { tag:'', title:'', sub:'' },
  coverStyle: 'dark',
  outputBlobs: {}
};

// ============ Init ============
document.addEventListener('DOMContentLoaded', () => {
  if (STATE.apiKey) {
    document.getElementById('apiBanner').classList.add('hidden');
  }
  setupDragDrop();
  setupStepNav();
  loadCoverDefaults();
});

// ============ API Key ============
function saveApiKey() {
  const key = document.getElementById('apiKeyInput').value.trim();
  if (!key.startsWith('sk-')) {
    alert('请输入有效的 OpenAI API Key（以 sk- 开头）');
    return;
  }
  STATE.apiKey = key;
  localStorage.setItem('openai_api_key', key);
  document.getElementById('apiBanner').classList.add('hidden');
}

// ============ Step Navigation ============
function setupStepNav() {
  document.querySelectorAll('.step-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const step = parseInt(btn.dataset.step);
      // Only allow going back or to already-completed steps freely
      goToStep(step);
    });
  });
}

function goToStep(n) {
  document.querySelectorAll('.step-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.step-panel').forEach(p => p.classList.remove('active'));
  const btn = document.querySelector(`.step-btn[data-step="${n}"]`);
  if (btn) btn.classList.add('active');
  const panel = document.getElementById(`panel${n}`);
  if (panel) panel.classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Populate step-specific UI
  if (n === 2) populateFillerStep();
  if (n === 3) populateSfxTimeline();
  if (n === 5) loadCoverDefaults();
}

// ============ Drag & Drop ============
function setupDragDrop() {
  const zone = document.getElementById('uploadZone');
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.style.borderColor = 'var(--accent)'; });
  zone.addEventListener('dragleave', () => { zone.style.borderColor = ''; });
  zone.addEventListener('drop', e => {
    e.preventDefault();
    zone.style.borderColor = '';
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  });
}

// ============ File Handling ============
function handleFileSelect(event) {
  const file = event.target.files[0];
  if (file) processFile(file);
}

function processFile(file) {
  STATE.file = file;
  document.getElementById('uploadZone').style.display = 'none';
  const card = document.getElementById('fileInfoCard');
  card.style.display = 'block';
  document.getElementById('fileName').textContent = file.name;
  document.getElementById('fileSize').textContent = formatFileSize(file.size) + ' · ' + file.type.split('/')[1].toUpperCase();

  // Show transcribe button
  document.getElementById('transcribeBtn').style.display = 'flex';
}

// ============ Transcription ============
async function startTranscription() {
  if (!STATE.apiKey) {
    document.getElementById('apiBanner').classList.remove('hidden');
    document.getElementById('apiBanner').scrollIntoView({ behavior: 'smooth' });
    return;
  }

  const btn = document.getElementById('transcribeBtn');
  btn.disabled = true;
  btn.textContent = '转录中…';

  const progressWrap = document.getElementById('progressWrap');
  progressWrap.style.display = 'block';

  try {
    setProgress(10, '提取音频…');
    const audioBlob = await extractAudio(STATE.file);

    setProgress(30, '上传至 Whisper API…');
    const result = await transcribeWithWhisper(audioBlob, STATE.apiKey);

    setProgress(70, 'AI 分析口气词与重点…');
    STATE.transcript = await analyzeTranscript(result, STATE.apiKey);
    STATE.fillerWords = countFillers(STATE.transcript);
    STATE.selectedFillers = Object.fromEntries(Object.keys(STATE.fillerWords).map(w => [w, true]));

    setProgress(90, '生成字幕预览…');
    renderTranscriptPreview();
    updateStats();

    setProgress(100, '完成！');

    document.getElementById('statsRow').style.display = 'grid';
    document.getElementById('transcriptWrap').style.display = 'block';
    btn.style.display = 'none';
    document.getElementById('nextBtn1').style.display = 'flex';

  } catch (err) {
    console.error(err);
    setProgress(0, '');
    progressWrap.style.display = 'none';
    btn.disabled = false;
    btn.textContent = '开始转录 →';
    alert('转录失败：' + err.message);
  }
}

function setProgress(pct, label) {
  document.getElementById('progressFill').style.width = pct + '%';
  document.getElementById('progressLabel').textContent = label;
}

function renderTranscriptPreview() {
  const box = document.getElementById('transcriptBox');
  box.innerHTML = '';
  STATE.transcript.forEach((token, i) => {
    if (token.isFiller) {
      const span = document.createElement('span');
      span.className = 'filler-word';
      span.textContent = token.word;
      span.dataset.index = i;
      span.onclick = () => {
        span.classList.toggle('kept');
        STATE.transcript[i].kept = span.classList.contains('kept');
      };
      box.appendChild(span);
    } else if (token.isKeyPoint) {
      const span = document.createElement('span');
      span.className = 'key-point';
      span.textContent = token.word;
      box.appendChild(span);
    } else {
      box.appendChild(document.createTextNode(token.word));
    }
  });
}

function updateStats() {
  const totalDur = STATE.transcript.length > 0
    ? STATE.transcript[STATE.transcript.length - 1].end : 0;
  const fillerDur = STATE.transcript
    .filter(t => t.isFiller && !t.kept)
    .reduce((s, t) => s + (t.end - t.start), 0);
  const pauseSavings = Math.round(totalDur * 0.07);
  const estimated = Math.max(0, totalDur - fillerDur - pauseSavings);

  document.getElementById('statDuration').textContent = formatTime(totalDur);
  document.getElementById('statFillers').textContent = Object.values(STATE.fillerWords).reduce((a,b)=>a+b,0);
  document.getElementById('statEstimate').textContent = '~' + formatTime(estimated);
}

// ============ Step 2: Filler Words ============
function populateFillerStep() {
  const container = document.getElementById('fillerTags');
  container.innerHTML = '';
  Object.entries(STATE.fillerWords).forEach(([word, count]) => {
    const tag = document.createElement('div');
    tag.className = 'filler-tag';
    tag.textContent = `${word} ×${count}`;
    tag.onclick = () => {
      tag.classList.toggle('inactive');
      STATE.selectedFillers[word] = !tag.classList.contains('inactive');
    };
    container.appendChild(tag);
  });

  // If no real transcript yet, show demo data
  if (Object.keys(STATE.fillerWords).length === 0) {
    const demoFillers = [['嗯',9],['啊',7],['那个',6],['就是说',5],['就是那个',4],['嗯嗯',3],['对对对',2]];
    demoFillers.forEach(([word, count]) => {
      STATE.fillerWords[word] = count;
      STATE.selectedFillers[word] = true;
      const tag = document.createElement('div');
      tag.className = 'filler-tag';
      tag.textContent = `${word} ×${count}`;
      tag.onclick = () => {
        tag.classList.toggle('inactive');
        STATE.selectedFillers[word] = !tag.classList.contains('inactive');
      };
      container.appendChild(tag);
    });
  }

  updateFillerStats();
}

function updateFillerStats() {
  document.getElementById('fillerSavings').textContent = '~31s';
  document.getElementById('pauseSavings').textContent = '~18s';
  document.getElementById('finalDuration').textContent = '~3:23';
}

// ============ Step 3: SFX Timeline ============
function populateSfxTimeline() {
  const container = document.getElementById('sfxTimeline');

  // Use AI-generated events from STATE or demo data
  const events = STATE.sfxEvents.length > 0 ? STATE.sfxEvents : getDemoSfxEvents();
  STATE.sfxEvents = events;

  container.innerHTML = '';
  events.forEach(ev => {
    const row = document.createElement('div');
    row.className = 'sfx-event';
    row.innerHTML = `
      <span class="sfx-time">${ev.time}</span>
      <span class="sfx-badge ${ev.type}">${ev.typeName}</span>
      <span class="sfx-text">「${ev.text}」→ <strong>${ev.sfxName}</strong></span>
    `;
    container.appendChild(row);
  });
}

function getDemoSfxEvents() {
  return [
    { time: '0:08', type: 'qiang', typeName: '强调', text: '40%', sfxName: '叮叮叮' },
    { time: '0:23', type: 'comedy', typeName: '喜剧', text: '他们还在等更好的时机', sfxName: '综艺尴尬背景音' },
    { time: '0:47', type: 'punch', typeName: 'Punch', text: '你买得起，还是买不起', sfxName: '噔——重击声' },
    { time: '1:12', type: 'trans', typeName: '转场', text: '接下来我说第二点', sfxName: '咻 / DJ倒带' },
    { time: '1:38', type: 'qiang', typeName: '强调', text: '利率升了4次', sfxName: '叮叮叮' },
    { time: '2:05', type: 'comedy', typeName: '喜剧', text: '银行说你不够格', sfxName: '滑稽弹簧音' },
    { time: '2:51', type: 'punch', typeName: 'Punch', text: '市场永远有机会，问题是你', sfxName: '晴天霹雳' },
    { time: '3:20', type: 'trans', typeName: '转场', text: '最后我想说', sfxName: 'DJ倒带效果音' },
  ];
}

// ============ Style Selection ============
function selectStyle(el) {
  document.querySelectorAll('.style-card').forEach(c => c.classList.remove('selected'));
  el.classList.add('selected');
  STATE.subtitleStyle = el.dataset.style;
}

function selectColor(el) {
  document.querySelectorAll('.color-opt').forEach(c => c.classList.remove('selected'));
  el.classList.add('selected');
  STATE.highlightColor = el.dataset.color;
}

function selectMusic(el) {
  document.querySelectorAll('.music-row').forEach(r => r.classList.remove('selected'));
  el.classList.add('selected');
}

// ============ Cover ============
function loadCoverDefaults() {
  const title = STATE.transcript.length > 0
    ? extractTitle() : '等了3年房价涨了40%，他们还在等';
  document.getElementById('coverTitleInput').value = title;
  updateCover();
}

function updateCover() {
  const tag = document.getElementById('coverTagInput').value;
  const title = document.getElementById('coverTitleInput').value;
  const sub = document.getElementById('coverSubInput').value;
  document.getElementById('coverTag').textContent = tag;
  document.getElementById('coverTitle').innerHTML = title.replace(/，/g, '<br>');
  document.getElementById('coverSub').textContent = sub;
  STATE.coverData = { tag, title, sub };
}

function selectCoverStyle(el, style) {
  document.querySelectorAll('.cover-style-btn').forEach(b => b.classList.remove('selected'));
  el.classList.add('selected');
  STATE.coverStyle = style;
  const canvas = document.getElementById('coverCanvas');
  canvas.className = 'cover-canvas ' + (style !== 'dark' ? style : '');
}

async function generateCoverWithAI() {
  if (!STATE.apiKey) { alert('请先输入 API Key'); return; }
  const btn = event.target;
  btn.textContent = '✨ AI 生成中…';
  btn.disabled = true;
  try {
    const content = STATE.transcript.map(t => t.word).join('') || '澳洲买房，等了三年房价涨了40%';
    const result = await generateCoverCopy(content, STATE.apiKey);
    document.getElementById('coverTagInput').value = result.tag;
    document.getElementById('coverTitleInput').value = result.title;
    document.getElementById('coverSubInput').value = result.sub;
    updateCover();
  } catch(e) {
    alert('生成失败：' + e.message);
  } finally {
    btn.textContent = '✨ AI 根据内容自动生成封面文案';
    btn.disabled = false;
  }
}

// ============ Export ============
async function startExport() {
  const btn = document.getElementById('exportBtn');
  btn.disabled = true;
  btn.textContent = '处理中…';
  document.getElementById('exportProgress').style.display = 'block';

  try {
    await runExportPipeline();
    document.getElementById('downloadArea').style.display = 'block';
    btn.style.display = 'none';
  } catch(e) {
    alert('导出失败：' + e.message);
    btn.disabled = false;
    btn.textContent = '🚀 开始处理并导出';
  }
}

// ============ Helpers ============
function formatFileSize(bytes) {
  if (bytes > 1024*1024*1024) return (bytes/1024/1024/1024).toFixed(1) + ' GB';
  if (bytes > 1024*1024) return (bytes/1024/1024).toFixed(1) + ' MB';
  return (bytes/1024).toFixed(0) + ' KB';
}

function formatTime(sec) {
  if (!sec || isNaN(sec)) return '—';
  const m = Math.floor(sec/60);
  const s = Math.floor(sec%60);
  return `${m}:${s.toString().padStart(2,'0')}`;
}

function extractTitle() {
  const keyPoints = STATE.transcript.filter(t => t.isKeyPoint).map(t => t.word).join('');
  return keyPoints.slice(0,20) || '我的口播视频';
}
