import type { MeetingNote, TranscriptSegment } from "@/types/session";

export function buildMarkdownMinutes(
  sessionId: string,
  segments: TranscriptSegment[],
  note?: MeetingNote
) {
  const transcript = segments
    .filter((s) => s.isFinal)
    .map((s) => `- ${new Date(s.timestamp).toLocaleTimeString()} [${s.source}] ${s.text}`)
    .join("\n");

  const actions = (note?.actionItems ?? []).map((x) => `- [ ] ${x}`).join("\n") || "- [ ] 待补充";
  const followUps = (note?.followUps ?? []).map((x) => `- ${x}`).join("\n") || "- 待补充";
  const risks = (note?.risks ?? []).map((x) => `- ${x}`).join("\n") || "- 无";

  return [
    `# MeetingPilot 会议纪要 - ${sessionId}`,
    "",
    "## 会话信息",
    `- 会话 ID: ${sessionId}`,
    `- 导出时间: ${new Date().toLocaleString()}`,
    `- 转写条数: ${segments.length}`,
    "",
    "## 摘要",
    note?.summary ?? "待生成",
    "",
    "## 行动项",
    actions,
    "",
    "## 待跟进",
    followUps,
    "",
    "## 风险点",
    risks,
    "",
    "## 转写全文",
    transcript || "- 暂无转写"
  ].join("\n");
}

export function downloadMarkdownFile(fileName: string, markdown: string) {
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
