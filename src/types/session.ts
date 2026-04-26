export type ProcessMode = "local" | "cloud";
export type AudioSource = "system" | "mic";

export type SessionInfo = {
  id: string;
  startedAt: number;
  mode: ProcessMode;
  active: boolean;
};

export type SessionStats = {
  sessionId: string;
  startedAt: number;
  mode: ProcessMode;
  segmentCount: number;
  finalCount: number;
  finalRate: number;
  lastUpdatedAt: number;
  hasNote: boolean;
  preview: string;
};

export type TranscriptSegment = {
  id: string;
  sessionId: string;
  source: AudioSource;
  text: string;
  timestamp: number;
  confidence: number;
  isFinal: boolean;
};

export type MeetingNote = {
  summary: string;
  actionItems: string[];
  followUps: string[];
  risks: string[];
};

export type LLMProvider = "openai" | "anthropic" | "deepseek";

export type LLMSettings = {
  provider: LLMProvider;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
};
