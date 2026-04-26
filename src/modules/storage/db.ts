import type { AudioSource, MeetingNote, SessionInfo, SessionStats, TranscriptSegment } from "@/types/session";

type PersistedSession = {
  session: SessionInfo;
  segments: TranscriptSegment[];
  note?: MeetingNote;
};

const DB_KEY = "meeting-recorder-db-v1";

type DBShape = {
  sessions: Record<string, PersistedSession>;
};

function loadDb(): DBShape {
  const raw = localStorage.getItem(DB_KEY);
  if (!raw) return { sessions: {} };
  try {
    return JSON.parse(raw) as DBShape;
  } catch {
    return { sessions: {} };
  }
}

function saveDb(db: DBShape) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

export function upsertSession(session: SessionInfo) {
  const db = loadDb();
  const current = db.sessions[session.id];
  db.sessions[session.id] = {
    session,
    segments: current?.segments ?? [],
    note: current?.note
  };
  saveDb(db);
}

export function appendSegment(segment: TranscriptSegment) {
  const db = loadDb();
  if (!db.sessions[segment.sessionId]) {
    db.sessions[segment.sessionId] = {
      session: {
        id: segment.sessionId,
        startedAt: segment.timestamp,
        mode: "cloud",
        active: true
      },
      segments: []
    };
  }
  db.sessions[segment.sessionId].segments.push(segment);
  saveDb(db);
}

export function saveNote(sessionId: string, note: MeetingNote) {
  const db = loadDb();
  const current = db.sessions[sessionId];
  if (!current) return;
  current.note = note;
  saveDb(db);
}

export function getSegmentsBySession(sessionId: string) {
  const db = loadDb();
  return db.sessions[sessionId]?.segments ?? [];
}

export function getAllSessions() {
  const db = loadDb();
  return Object.values(db.sessions).map((entry) => entry.session);
}

export function getNoteBySession(sessionId: string) {
  const db = loadDb();
  return db.sessions[sessionId]?.note;
}

export function getSessionStats(): SessionStats[] {
  const db = loadDb();
  return Object.values(db.sessions)
    .map((entry) => {
      const segmentCount = entry.segments.length;
      const finalCount = entry.segments.filter((segment) => segment.isFinal).length;
      const lastUpdatedAt = entry.segments[entry.segments.length - 1]?.timestamp ?? entry.session.startedAt;
      const preview = entry.segments.find((segment) => segment.isFinal)?.text ?? "暂无转写内容";
      return {
        sessionId: entry.session.id,
        startedAt: entry.session.startedAt,
        mode: entry.session.mode,
        segmentCount,
        finalCount,
        finalRate: segmentCount === 0 ? 0 : finalCount / segmentCount,
        lastUpdatedAt,
        hasNote: Boolean(entry.note),
        preview
      };
    })
    .sort((a, b) => b.startedAt - a.startedAt);
}

type SessionQuery = {
  keyword?: string;
  source?: "all" | AudioSource;
  range?: "all" | "today" | "7d";
};

export function querySessions(query: SessionQuery): SessionStats[] {
  const keyword = query.keyword?.trim().toLowerCase() ?? "";
  const now = Date.now();
  return getSessionStats().filter((stats) => {
    const byRange =
      query.range === "today"
        ? stats.startedAt >= now - 24 * 60 * 60 * 1000
        : query.range === "7d"
          ? stats.startedAt >= now - 7 * 24 * 60 * 60 * 1000
          : true;
    if (!byRange) return false;

    const segments = getSegmentsBySession(stats.sessionId);
    const bySource =
      query.source && query.source !== "all"
        ? segments.some((segment) => segment.source === query.source)
        : true;
    if (!bySource) return false;

    if (!keyword) return true;
    return segments.some((segment) => segment.text.toLowerCase().includes(keyword));
  });
}
