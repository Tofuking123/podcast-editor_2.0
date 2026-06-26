# 口播剪辑工作台

小Lin说风格口播视频一键处理工具。

## 功能
- 上传 MP4/MOV 口播视频
- Whisper AI 自动转录
- 智能检测并去除口气词（嗯/啊/那个/就是说…）
- 小Lin说风格字幕生成（三层结构 + 高亮词）
- AI 自动标注音效打点位置（剪映名称）
- 封面图生成（3:4 小红书规格）
- 一键导出：剪辑版视频 + 字幕.srt + 封面图 + 音效方案

## 部署到 Vercel（3步）

### 第一步：上传到 GitHub
1. 在 GitHub 创建新仓库（例如 `podcast-editor`）
2. 上传本项目所有文件

### 第二步：在 Vercel 部署
1. 打开 [vercel.com](https://vercel.com)，登录
2. 点击 "Add New Project"
3. 选择你刚创建的 GitHub 仓库
4. Framework Preset 选 **Other**（不是 Next.js）
5. 点击 Deploy

### 第三步：使用
1. 打开 Vercel 给的网址
2. 输入你的 OpenAI API Key（只存在你浏览器本地，不会上传）
3. 上传口播视频，开始处理

## 注意事项
- OpenAI API Key 需要有 Whisper 和 GPT-4o-mini 权限
- Whisper 转录费用约 $0.006/分钟（4分钟视频约 $0.024）
- 视频处理在浏览器本地完成，不上传到服务器（除音频转录）
- 首次使用 ffmpeg.wasm 加载可能需要30秒

## 文件结构
```
podcast-editor/
├── index.html
├── vercel.json
└── src/
    ├── styles/main.css
    ├── app.js
    └── utils/
        ├── transcribe.js    # Whisper API + GPT分析
        ├── fillerDetect.js  # 口气词检测
        ├── subtitleGen.js   # 字幕生成
        ├── sfxAnnotate.js   # 音效打点
        ├── coverGen.js      # 封面图生成
        └── export.js        # 导出流程
```
