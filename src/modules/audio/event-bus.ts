import type { TranscriptSegment } from "@/types/session";

export type AudioFrame = {
  source: "system" | "mic";
  chunk: Blob;
  timestamp: number;
};

type Listener<T> = (payload: T) => void;

class EventBus<T> {
  private listeners = new Set<Listener<T>>();

  emit(payload: T) {
    this.listeners.forEach((cb) => cb(payload));
  }

  subscribe(cb: Listener<T>) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}

export const audioFrameBus = new EventBus<AudioFrame>();
export const transcriptBus = new EventBus<TranscriptSegment>();
