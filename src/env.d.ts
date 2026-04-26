import type { SessionInfo } from "@/types/session";

declare global {
  interface Window {
    recorderApi: {
      session: {
        start: (mode: "local" | "cloud") => Promise<SessionInfo>;
        stop: () => Promise<SessionInfo>;
        get: () => Promise<SessionInfo>;
      };
      secure: {
        set: (key: string, value: string) => Promise<void>;
        get: (key: string) => Promise<string>;
      };
    };
  }
}

export {};
