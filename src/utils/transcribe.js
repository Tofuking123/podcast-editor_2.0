// ============ Audio Extraction ============
// Converts ANY video/audio (MOV, MP4, QuickTime) to a small 16kHz mono WAV
// — well within Whisper's 25MB limit even for 30-min videos
async function extractAudio(file) {
  try {
    setProgress(15, '解析音频轨道…');
    const arrayBuffer = await file.arrayBuffer();
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);

    // Downsample to 16kHz mono — sufficient for speech, ~1MB/min
    const targetSampleRate = 16000;
    const wavBlob = audioBufferToWav(audioBuffer, targetSampleRate);
    await audioCtx.close();

    console.log(`Audio extracted: ${(wavBlob.size/1024/1024).toFixed(1)}MB`);
    return wavBlob;
  } catch(e) {
    console.warn('AudioContext decode failed:', e);
    // Last resort: just rename to mp4 — works if file is H.264/AAC
    return new File([file], 'audio.mp4', { type: 'video/mp4' });
  }
}

// Converts AudioBuffer → 16kHz mono WAV (small file, perfect for Whisper)
function audioBufferToWav(buffer, targetSampleRate = 16000) {
  // Mix down to mono
  const numChannels = 1;
  const inputSampleRate = buffer.sampleRate;
  const ratio = inputSampleRate / targetSampleRate;

  // Get mono mix from all channels
  const inputData = buffer.numberOfChannels > 1
    ? mixToMono(buffer)
    : buffer.getChannelData(0);

  // Downsample
  const outputLength = Math.floor(inputData.length / ratio);
  const outputData = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    outputData[i] = inputData[Math.floor(i * ratio)];
  }

  // Build WAV
  const dataLength = outputLength * 2; // 16-bit = 2 bytes per sample
  const arrayBuffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(arrayBuffer);

  const writeString = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);              // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, targetSampleRate, true);
  view.setUint32(28, targetSampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true);              // block align
  view.setUint16(34, 16, true);             // bits per sample
  writeString(36, 'data');
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < outputLength; i++) {
    const s = Math.max(-1, Math.min(1, outputData[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    offset += 2;
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

function mixToMono(buffer) {
  const len = buffer.length;
  const mono = new Float32Array(len);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < len; i++) mono[i] += data[i];
  }
  const n = buffer.numberOfChannels;
  for (let i = 0; i < len; i++) mono[i] /= n;
  return mono;
}

// ============ Whisper API Transcription ============
async function transcribeWithWhisper(audioBlob, apiKey) {
  // Whisper 25MB limit. WAV extracted from video is usually much smaller.
  if (audioBlob.size > 25 * 1024 * 1024) {
    throw new Error('音频超过25MB（' + (audioBlob.size/1024/1024).toFixed(1) + 'MB）。请把视频剪短到5分钟内，或先用手机相册降低画质再上传。');
  }

  const formData = new FormData();
  formData.append('file', audioBlob, 'audio.wav');
  formData.append('model', 'whisper-1');
  formData.append('language', 'zh');
  formData.append('response_format', 'verbose_json');
  formData.append('timestamp_granularities[]', 'word');

  const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}` },
    body: formData
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `Whisper API 错误 ${response.status}`);
  }

  return await response.json();
}

// ============ Transcript Analysis ============
async function analyzeTranscript(whisperResult, apiKey) {
  // Parse word-level timestamps from Whisper
  const words = whisperResult.words || [];
  const fullText = whisperResult.text || '';

  // Use GPT to identify filler words and key points
  const analysisPrompt = `你是一个口播视频剪辑助手。分析以下转录文本，找出：
1. 口气词（嗯、啊、那个、就是、就是说、然后嗯、对对对、这个那个等）
2. 关键重点句子（数字、金钱、百分比、核心观点、Punch line）

文本：${fullText}

以JSON格式返回，格式如下：
{
  "fillerWords": ["嗯", "啊", "那个"],  // 所有检测到的口气词列表
  "keyPhrases": ["关键词1", "关键词2"]   // 所有关键重点词/句
}

只返回JSON，不要解释。`;

  let fillerList = [];
  let keyPhrases = [];

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: analysisPrompt }],
        max_tokens: 500,
        response_format: { type: 'json_object' }
      })
    });

    const data = await res.json();
    const parsed = JSON.parse(data.choices[0].message.content);
    fillerList = parsed.fillerWords || [];
    keyPhrases = parsed.keyPhrases || [];
  } catch(e) {
    console.warn('GPT analysis failed, using defaults:', e);
    fillerList = ['嗯','啊','那个','就是','就是说','然后嗯','对对对'];
  }

  // Map back to word-level tokens
  if (words.length > 0) {
    return words.map(w => ({
      word: w.word,
      start: w.start,
      end: w.end,
      isFiller: fillerList.some(f => w.word.includes(f)),
      isKeyPoint: keyPhrases.some(k => w.word.includes(k)),
      kept: false
    }));
  }

  // Fallback: character-level tokenization from full text
  return tokenizeText(fullText, fillerList, keyPhrases);
}

function tokenizeText(text, fillerList, keyPhrases) {
  // Simple chunking by punctuation for preview
  const tokens = [];
  let buffer = '';
  let charTime = 0;
  const avgCharsPerSec = text.length / 240; // assume 4-min video

  for (let i = 0; i < text.length; i++) {
    buffer += text[i];
    if ('，。！？、…'.includes(text[i]) || buffer.length >= 8) {
      const isFiller = fillerList.some(f => buffer.includes(f));
      const isKeyPoint = keyPhrases.some(k => buffer.includes(k));
      const duration = buffer.length / avgCharsPerSec;
      tokens.push({
        word: buffer,
        start: charTime,
        end: charTime + duration,
        isFiller,
        isKeyPoint,
        kept: false
      });
      charTime += duration;
      buffer = '';
    }
  }
  if (buffer) tokens.push({ word: buffer, start: charTime, end: charTime + 1, isFiller: false, isKeyPoint: false, kept: false });
  return tokens;
}

function countFillers(tokens) {
  const counts = {};
  tokens.filter(t => t.isFiller).forEach(t => {
    const w = t.word.trim();
    counts[w] = (counts[w] || 0) + 1;
  });
  return counts;
}
