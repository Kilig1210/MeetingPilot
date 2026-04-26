import type { ProcessMode, TranscriptSegment } from "@/types/session";
import type { AudioFrame } from "@/modules/audio/event-bus";

export type ASRResult = Omit<TranscriptSegment, "id">;

export interface ASRClient {
  transcribeFrame(frame: AudioFrame, sessionId: string): Promise<ASRResult[]>;
}

const fakeDecode = async (blob: Blob) => {
  const text = `[audio:${Math.max(1, Math.floor(blob.size / 1000))}kb]`;
  return text;
};

class CloudASRClient implements ASRClient {
  async transcribeFrame(frame: AudioFrame, sessionId: string): Promise<ASRResult[]> {
    const decoded = await fakeDecode(frame.chunk);
    return [
      {
        sessionId,
        source: frame.source,
        text: `Cloud interim ${decoded}`,
        timestamp: frame.timestamp,
        confidence: 0.65,
        isFinal: false
      },
      {
        sessionId,
        source: frame.source,
        text: `Cloud final ${decoded}`,
        timestamp: frame.timestamp,
        confidence: 0.91,
        isFinal: true
      }
    ];
  }
}

class LocalASRClient implements ASRClient {
  async transcribeFrame(frame: AudioFrame, sessionId: string): Promise<ASRResult[]> {
    const decoded = await fakeDecode(frame.chunk);
    return [
      {
        sessionId,
        source: frame.source,
        text: `Local interim ${decoded}`,
        timestamp: frame.timestamp,
        confidence: 0.62,
        isFinal: false
      },
      {
        sessionId,
        source: frame.source,
        text: `Local final ${decoded}`,
        timestamp: frame.timestamp,
        confidence: 0.88,
        isFinal: true
      }
    ];
  }
}

export function createASRClient(mode: ProcessMode): ASRClient {
  return mode === "local" ? new LocalASRClient() : new CloudASRClient();
}
