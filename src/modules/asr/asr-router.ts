import { audioFrameBus, transcriptBus } from "@/modules/audio/event-bus";
import { createASRClient } from "./asr-client";
import type { ProcessMode } from "@/types/session";

export function attachASRPipeline(sessionId: string, mode: ProcessMode) {
  const client = createASRClient(mode);
  const unsubscribe = audioFrameBus.subscribe(async (frame) => {
    const results = await client.transcribeFrame(frame, sessionId);
    results.forEach((result) => {
      transcriptBus.emit({
        ...result,
        id: crypto.randomUUID()
      });
    });
  });
  return {
    stop: unsubscribe
  };
}
