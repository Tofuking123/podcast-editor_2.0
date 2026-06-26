// ============ SFX Annotation (AI-powered) ============

async function generateSfxAnnotations(tokens, apiKey) {
  const text = tokens.filter(t => !t.isFiller || t.kept)
    .map(t => `[${t.start.toFixed(1)}s]${t.word}`).join('');

  const prompt = `你是一个口播视频剪辑助手，专门模仿「小Lin说」风格添加音效。

分析以下带时间戳的口播文字，找出需要添加音效的时间点。

规则：
- 出现数字/金额/百分比 → 音效：叮叮叮（强调类）
- 说完反常识结论/"然而"/"没想到"转折后 → 音效：综艺尴尬背景音（喜剧类）
- 最核心的Punch line落地时 → 音效：噔——重击声（punch类，全片最多3次）
- 段落换话题/转场时 → 音效：咻/DJ倒带（转场类）
- 说完天文数字/反常识后 → 音效：what?!惊讶男声（反应类）

文字内容：
${text.slice(0, 2000)}

以JSON格式返回，最多10个音效点：
{
  "events": [
    {"time": "0:08", "timeSec": 8.2, "type": "qiang", "typeName": "强调", "text": "触发的台词", "sfxName": "叮叮叮"}
  ]
}

type枚举：qiang/comedy/punch/trans/react
只返回JSON。`;

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 800,
        response_format: { type: 'json_object' }
      })
    });

    const data = await res.json();
    const parsed = JSON.parse(data.choices[0].message.content);
    return parsed.events || [];
  } catch(e) {
    console.warn('SFX generation failed:', e);
    return [];
  }
}

// ============ Cover Copy Generation ============

async function generateCoverCopy(videoContent, apiKey) {
  const prompt = `你是一个小红书爆款封面文案专家，风格参考「小Lin说」。

根据以下口播内容，生成一套小红书封面文案：
${videoContent.slice(0, 500)}

要求：
- 话题标签：2-4字，精准定位内容（如：澳洲买房、AI工具、美股投资）
- 主标题：8-16字，有钩子，让人忍不住点进来，可以用数字或反问
- 副标题：8-14字，悬念感或价值感

以JSON格式返回：
{"tag": "话题标签", "title": "主标题内容", "sub": "副标题内容"}

只返回JSON，不要解释。`;

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 200,
      response_format: { type: 'json_object' }
    })
  });

  const data = await res.json();
  return JSON.parse(data.choices[0].message.content);
}
