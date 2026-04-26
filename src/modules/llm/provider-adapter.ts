import type { LLMProvider, LLMSettings, MeetingNote, TranscriptSegment } from "@/types/session";
import { buildMinutesPrompt } from "./templates";

type ProviderHandler = (settings: LLMSettings, prompt: string) => Promise<MeetingNote>;

const fallbackFromPrompt = (prompt: string, provider: LLMProvider): MeetingNote => ({
  summary: `[${provider}] 已处理转写内容，当前为本地占位结果。`,
  actionItems: ["补充真实 API 请求后生成行动项"],
  followUps: [`Prompt size: ${prompt.length}`],
  risks: ["尚未接入真实 LLM API，结果非最终质量"]
});

const mockHandler: ProviderHandler = async (settings, prompt) => {
  if (!settings.apiKey.trim()) throw new Error("请先配置 API Key");
  return fallbackFromPrompt(prompt, settings.provider);
};

const providerMap: Record<LLMProvider, ProviderHandler> = {
  openai: mockHandler,
  anthropic: mockHandler,
  deepseek: mockHandler
};

export async function summarizeTranscript(
  segments: TranscriptSegment[],
  settings: LLMSettings
): Promise<MeetingNote> {
  const prompt = buildMinutesPrompt(segments);
  const handler = providerMap[settings.provider];
  return handler(settings, prompt);
}
