import type { TranscriptSegment } from "@/types/session";

export function buildMinutesPrompt(segments: TranscriptSegment[]) {
  const transcript = segments
    .filter((s) => s.isFinal)
    .map((s) => `[${new Date(s.timestamp).toLocaleTimeString()}][${s.source}] ${s.text}`)
    .join("\n");

  return [
    "你是会议纪要助手，请基于以下转写生成 JSON：",
    "{",
    '  "summary": "string",',
    '  "actionItems": ["string"],',
    '  "followUps": ["string"],',
    '  "risks": ["string"]',
    "}",
    "要求：内容精炼，行动项可执行。",
    "转写如下：",
    transcript || "（暂无内容）"
  ].join("\n");
}
