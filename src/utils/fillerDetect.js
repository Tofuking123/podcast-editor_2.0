// ============ Filler Word Detection ============

const FILLER_PATTERNS = [
  '嗯', '啊', '哦', '呃', '额',
  '那个', '这个', '就是', '就是说', '就是那个',
  '然后嗯', '然后啊', '对对对', '嗯嗯', '啊啊',
  '反正', '其实就是', '怎么说呢', '这个那个'
];

function detectFillerWords(tokens) {
  return tokens.map(token => ({
    ...token,
    isFiller: FILLER_PATTERNS.some(pattern =>
      token.word.trim() === pattern || token.word.trim().startsWith(pattern)
    )
  }));
}

function getFillerRemovedSegments(tokens, selectedFillers) {
  // Returns segments to keep (start/end times to cut)
  const toRemove = tokens.filter(t =>
    t.isFiller && !t.kept && selectedFillers[t.word.trim()]
  );
  return toRemove.map(t => ({ start: t.start, end: t.end }));
}

function calculateFillerSavings(tokens, selectedFillers) {
  const removed = tokens.filter(t =>
    t.isFiller && !t.kept && selectedFillers[t.word?.trim()]
  );
  return removed.reduce((sum, t) => sum + (t.end - t.start), 0);
}
