# MeetingPilot MVP

MeetingPilot 是 macOS 桌面会议/视频记录工具（MVP）：

- 系统音频 + 麦克风双路采集
- 实时转写（interim/final 事件流）
- 用户自带 Key 的多模型摘要/纪要
- 本地会话存储与 Markdown 导出

## Tech Stack

- Electron + React + TypeScript
- Browser Media APIs (display/media capture)
- 本地存储（当前使用 localStorage 模拟，后续可迁移 SQLite）

## 运行

1. 安装 Node.js 20+
2. 进入项目目录并执行：

```bash
cd "/Users/starry/Desktop/MeetingPilot"
npm install
npm run dev
```

## 构建

```bash
npm run build
```

## 冒烟检查

```bash
npm run smoke:config
```

## Notes

- 在 macOS 上采集系统音频通常需要虚拟音频设备（例如 BlackHole）。
- 当前 LLM Provider Adapter 预留了统一接口，默认是 mock handler，接入真实 API 时仅需替换对应 provider handler。
- API Key 通过 Electron `safeStorage` 通道持久化，开发环境不可用时会降级到内存保存。
