// ============ Subtitle Generation ============

const SUBTITLE_STYLES = {
  xiaolin: {
    fontSize: 22,
    fontWeight: 700,
    color: '#FFFFFF',
    highlightColor: '#FFD600',
    secondaryColor: 'rgba(255,255,255,0.6)',
    secondarySize: 15,
    maxCharsPerLine: 14,
    background: 'rgba(0,0,0,0)',
    position: 'bottom'
  },
  clean: {
    fontSize: 20,
    fontWeight: 600,
    color: '#111111',
    highlightColor: '#FF4444',
    secondaryColor: 'rgba(0,0,0,0.5)',
    secondarySize: 14,
    maxCharsPerLine: 14,
    background: 'rgba(255,255,255,0.9)',
    position: 'bottom'
  }
};

// Keywords that should be highlighted
const HIGHLIGHT_KEYWORDS = [
  // Numbers & money patterns (regex-like matching)
  /\d+[\d,.]*[万亿千百%％]/,
  /\$\d+/,
  /澳元|美元|人民币/,
  // Emphasis words
  '核心', '关键', '重点', '最重要', '划重点',
  '绝对', '一定', '必须', '从来', '永远',
  // Punch line markers
  '说白了', '真相是', '其实', '没想到'
];

function generateSrtSubtitles(tokens, style = 'xiaolin') {
  const cfg = SUBTITLE_STYLES[style];
  const lines = chunkTokensToLines(tokens.filter(t => !t.isFiller || t.kept), cfg.maxCharsPerLine);

  let srtContent = '';
  let index = 1;

  lines.forEach(line => {
    if (!line.text.trim()) return;
    const start = formatSrtTime(line.start);
    const end = formatSrtTime(line.end);
    srtContent += `${index}\n${start} --> ${end}\n${line.text}\n\n`;
    index++;
  });

  return srtContent;
}

function chunkTokensToLines(tokens, maxChars) {
  const lines = [];
  let currentLine = { text: '', start: 0, end: 0, tokens: [] };

  tokens.forEach(token => {
    const word = token.word;
    if (currentLine.text.length + word.length > maxChars || isPunctuationBreak(word)) {
      if (currentLine.text.trim()) {
        lines.push({ ...currentLine });
      }
      currentLine = {
        text: word,
        start: token.start,
        end: token.end,
        tokens: [token]
      };
    } else {
      if (!currentLine.text) currentLine.start = token.start;
      currentLine.text += word;
      currentLine.end = token.end;
      currentLine.tokens.push(token);
    }
  });

  if (currentLine.text.trim()) lines.push(currentLine);
  return lines;
}

function isPunctuationBreak(word) {
  return /[。！？…]/.test(word);
}

function isHighlightWord(word, customColor) {
  // Numbers with units
  if (/\d+/.test(word) && /[万亿千百%％元]/.test(word)) return true;
  // Static keyword list
  const staticKeywords = ['核心', '关键', '重点', '划重点', '说白了', '真相是', '绝对', '一定'];
  return staticKeywords.some(k => word.includes(k));
}

function generateSfxAnnotationTxt(sfxEvents) {
  let txt = '口播视频音效打点方案\n';
  txt += '================================\n';
  txt += '（在剪映中按时间轴找到对应位置，手动添加音效）\n\n';

  sfxEvents.forEach(ev => {
    txt += `[${ev.time}] ${ev.typeName}音效\n`;
    txt += `  台词：「${ev.text}」\n`;
    txt += `  音效：${ev.sfxName}\n`;
    txt += `  说明：台词说完后延迟0.05s触发\n\n`;
  });

  txt += '================================\n';
  txt += '音效铁律提醒：\n';
  txt += '• Punch音（噔/霹雳）全片最多3次\n';
  txt += '• 同类音效间隔至少45秒\n';
  txt += '• 音效音量 = 背景音乐的2-3倍\n';
  txt += '• 所有音效在台词之后触发\n';

  return txt;
}

function formatSrtTime(seconds) {
  if (!seconds) return '00:00:00,000';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.round((seconds % 1) * 1000);
  return `${pad(h)}:${pad(m)}:${pad(s)},${ms.toString().padStart(3,'0')}`;
}

function pad(n) { return n.toString().padStart(2, '0'); }
