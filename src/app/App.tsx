import { useEffect, useMemo, useRef, useState } from "react";
import { startDualAudioCapture } from "@/modules/audio/capture";
import { transcriptBus } from "@/modules/audio/event-bus";
import { attachASRPipeline } from "@/modules/asr/asr-router";
import { summarizeTranscript } from "@/modules/llm/provider-adapter";
import { buildMarkdownMinutes, downloadMarkdownFile } from "@/modules/export/markdown";
import {
  appendSegment,
  getNoteBySession,
  getSegmentsBySession,
  querySessions,
  saveNote,
  upsertSession
} from "@/modules/storage/db";
import type {
  AudioSource,
  LLMSettings,
  MeetingNote,
  ProcessMode,
  SessionInfo,
  TranscriptSegment
} from "@/types/session";

type RunningControllers = {
  stopCapture: () => void;
  stopAsr: () => void;
  unsubscribeTranscript: () => void;
};

const defaultLLM: LLMSettings = {
  provider: "openai",
  apiKey: "",
  model: "gpt-4o-mini",
  temperature: 0.2,
  maxTokens: 1000
};

type TabKey = "live" | "history" | "settings";
type TimeRange = "all" | "today" | "7d";

export function App() {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [mode, setMode] = useState<ProcessMode>("cloud");
  const [privacyLocalOnly, setPrivacyLocalOnly] = useState(false);
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [note, setNote] = useState<MeetingNote | null>(null);
  const [llmSettings, setLlmSettings] = useState<LLMSettings>(defaultLLM);
  const [error, setError] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("live");
  const [liveSourceFilter, setLiveSourceFilter] = useState<"all" | AudioSource>("all");
  const [historySourceFilter, setHistorySourceFilter] = useState<"all" | AudioSource>("all");
  const [historyKeyword, setHistoryKeyword] = useState("");
  const [historyRange, setHistoryRange] = useState<TimeRange>("all");
  const [selectedHistorySessionId, setSelectedHistorySessionId] = useState<string>("");
  const controllers = useRef<RunningControllers | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem("meeting-recorder-llm");
    if (raw) {
      try {
        setLlmSettings(JSON.parse(raw) as LLMSettings);
      } catch {
        // ignore invalid settings
      }
    }
    window.recorderApi.secure
      .get("llm-api-key")
      .then((apiKey) => {
        if (!apiKey) return;
        setLlmSettings((prev) => ({ ...prev, apiKey }));
      })
      .catch(() => {
        // Keep local state fallback.
      });
  }, []);

  useEffect(() => {
    localStorage.setItem("meeting-recorder-llm", JSON.stringify(llmSettings));
    if (llmSettings.apiKey) {
      window.recorderApi.secure
        .set("llm-api-key", llmSettings.apiKey)
        .catch(() => {
          // Fail open for development mode.
        });
    }
  }, [llmSettings]);

  const startSession = async () => {
    setError("");
    setBusy(true);
    try {
      const effectiveMode: ProcessMode = privacyLocalOnly ? "local" : mode;
      const nextSession = await window.recorderApi.session.start(effectiveMode);
      upsertSession(nextSession);
      setSession(nextSession);
      setSegments([]);
      setNote(null);

      const asrController = attachASRPipeline(nextSession.id, effectiveMode);
      const transcriptUnsub = transcriptBus.subscribe((segment) => {
        appendSegment(segment);
        setSegments((prev) => [...prev, segment]);
      });
      const captureController = await startDualAudioCapture();

      controllers.current = {
        stopCapture: captureController.stop,
        stopAsr: asrController.stop,
        unsubscribeTranscript: transcriptUnsub
      };
    } catch (e) {
      setError((e as Error).message || "启动录制失败");
    } finally {
      setBusy(false);
    }
  };

  const stopSession = async () => {
    controllers.current?.stopCapture();
    controllers.current?.stopAsr();
    controllers.current?.unsubscribeTranscript();
    controllers.current = null;
    const next = await window.recorderApi.session.stop();
    upsertSession(next);
    setSession(next);
  };

  const generateNote = async () => {
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      const latestSegments = getSegmentsBySession(session.id);
      const effectiveSettings = { ...llmSettings, provider: privacyLocalOnly ? "openai" : llmSettings.provider };
      const result = await summarizeTranscript(latestSegments, effectiveSettings);
      saveNote(session.id, result);
      setNote(result);
    } catch (e) {
      const fallbackNote: MeetingNote = {
        summary: "AI 纪要生成失败，已降级为本地结果。",
        actionItems: ["检查 API Key 与模型配置后重试"],
        followUps: ["保留原始转写以便后续再次生成"],
        risks: [(e as Error).message || "未知错误"]
      };
      saveNote(session.id, fallbackNote);
      setNote(fallbackNote);
      setError((e as Error).message || "生成纪要失败");
    } finally {
      setBusy(false);
    }
  };

  const exportMarkdown = () => {
    if (!session) return;
    const markdown = buildMarkdownMinutes(session.id, segments, note ?? undefined);
    downloadMarkdownFile(`meetingpilot-${session.id}.md`, markdown);
  };

  const exportBySession = (sessionId: string) => {
    const targetSegments = getSegmentsBySession(sessionId);
    const targetNote = getNoteBySession(sessionId);
    const markdown = buildMarkdownMinutes(sessionId, targetSegments, targetNote);
    downloadMarkdownFile(`meetingpilot-${sessionId}.md`, markdown);
  };

  const copySummary = async () => {
    if (!note?.summary) return;
    await navigator.clipboard.writeText(note.summary);
  };

  const finalCount = useMemo(() => segments.filter((x) => x.isFinal).length, [segments]);
  const liveSegments = useMemo(
    () => segments.filter((x) => liveSourceFilter === "all" || x.source === liveSourceFilter),
    [liveSourceFilter, segments]
  );
  const groupedTimeline = useMemo(() => {
    const groups = new Map<string, TranscriptSegment[]>();
    liveSegments.forEach((segment) => {
      const slot = Math.floor(segment.timestamp / (2 * 60 * 1000));
      const key = new Date(slot * 2 * 60 * 1000).toLocaleTimeString();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(segment);
    });
    return Array.from(groups.entries());
  }, [liveSegments]);
  const historySessions = useMemo(
    () => querySessions({ keyword: historyKeyword, source: historySourceFilter, range: historyRange }),
    [historyKeyword, historyRange, historySourceFilter]
  );
  const selectedHistorySession = historySessions.find((x) => x.sessionId === selectedHistorySessionId) ?? historySessions[0];
  const selectedHistorySegments = selectedHistorySession ? getSegmentsBySession(selectedHistorySession.sessionId) : [];
  const selectedHistoryNote = selectedHistorySession ? getNoteBySession(selectedHistorySession.sessionId) : undefined;

  return (
    <main className="container">
      <header className="header">
        <div>
          <h1>MeetingPilot</h1>
          <p className="subtle">中文会议记录与 AI 纪要工作台</p>
        </div>
        <div className="tabs">
          <button className={activeTab === "live" ? "active" : ""} onClick={() => setActiveTab("live")}>
            实时转写
          </button>
          <button className={activeTab === "history" ? "active" : ""} onClick={() => setActiveTab("history")}>
            历史会话
          </button>
          <button className={activeTab === "settings" ? "active" : ""} onClick={() => setActiveTab("settings")}>
            设置
          </button>
        </div>
      </header>

      {activeTab === "live" && (
        <>
          <section className="panel">
            <h2>会话控制</h2>
            <div className="row">
              <label>
                处理模式：
                <select value={mode} onChange={(e) => setMode(e.target.value as ProcessMode)}>
                  <option value="cloud">云端</option>
                  <option value="local">本地</option>
                </select>
              </label>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={privacyLocalOnly}
                  onChange={(e) => setPrivacyLocalOnly(e.target.checked)}
                />
                仅本地处理（隐私模式）
              </label>
              <label>
                来源筛选：
                <select
                  value={liveSourceFilter}
                  onChange={(e) => setLiveSourceFilter(e.target.value as "all" | AudioSource)}
                >
                  <option value="all">全部</option>
                  <option value="system">系统音频</option>
                  <option value="mic">麦克风</option>
                </select>
              </label>
            </div>
            <div className="row">
              <button disabled={busy || session?.active} onClick={startSession}>
                开始录制
              </button>
              <button disabled={!session?.active} onClick={stopSession}>
                停止录制
              </button>
              <button disabled={!segments.length} onClick={generateNote}>
                生成纪要
              </button>
              <button disabled={!segments.length} onClick={exportMarkdown}>
                导出当前会话
              </button>
              <button disabled={!note?.summary} onClick={copySummary}>
                复制摘要
              </button>
            </div>
            <p className="subtle">状态：{session?.active ? `录制中（${session.mode}）` : "空闲"}</p>
            <p className="subtle">
              转写统计：总计 {segments.length} 条，Final {finalCount} 条
            </p>
          </section>

          <section className="panel">
            <h2>实时转写时间线</h2>
            {groupedTimeline.map(([timeSlot, items]) => (
              <div key={timeSlot} className="timeline-group">
                <h3>{timeSlot}</h3>
                <div className="transcript">
                  {items.map((s) => (
                    <div key={s.id} className={s.isFinal ? "line final" : "line interim"}>
                      <span>[{new Date(s.timestamp).toLocaleTimeString()}]</span>
                      <span>[{s.source === "system" ? "系统" : "麦克风"}]</span>
                      <span>{s.text}</span>
                      <span>{Math.round(s.confidence * 100)}%</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {!groupedTimeline.length && <p className="subtle">暂无转写内容</p>}
          </section>

          {note && (
            <section className="panel note">
              <h2>AI 纪要</h2>
              <h3>摘要</h3>
              <p>{note.summary}</p>
              <h3>行动项</h3>
              <ul>{note.actionItems.map((x) => <li key={x}>{x}</li>)}</ul>
              <h3>待跟进</h3>
              <ul>{note.followUps.map((x) => <li key={x}>{x}</li>)}</ul>
              <h3>风险点</h3>
              <ul>{note.risks.map((x) => <li key={x}>{x}</li>)}</ul>
            </section>
          )}
        </>
      )}

      {activeTab === "history" && (
        <section className="panel">
          <h2>历史会话</h2>
          <div className="row">
            <label className="grow">
              关键词检索：
              <input value={historyKeyword} onChange={(e) => setHistoryKeyword(e.target.value)} placeholder="输入关键词" />
            </label>
            <label>
              来源：
              <select
                value={historySourceFilter}
                onChange={(e) => setHistorySourceFilter(e.target.value as "all" | AudioSource)}
              >
                <option value="all">全部</option>
                <option value="system">系统音频</option>
                <option value="mic">麦克风</option>
              </select>
            </label>
            <label>
              时间范围：
              <select value={historyRange} onChange={(e) => setHistoryRange(e.target.value as TimeRange)}>
                <option value="all">全部</option>
                <option value="today">最近 24 小时</option>
                <option value="7d">最近 7 天</option>
              </select>
            </label>
          </div>
          <div className="history-layout">
            <div className="history-list">
              {historySessions.map((item) => (
                <button
                  key={item.sessionId}
                  className={selectedHistorySession?.sessionId === item.sessionId ? "history-item active" : "history-item"}
                  onClick={() => setSelectedHistorySessionId(item.sessionId)}
                >
                  <strong>{new Date(item.startedAt).toLocaleString()}</strong>
                  <span>片段 {item.segmentCount} / Final率 {Math.round(item.finalRate * 100)}%</span>
                  <span className="subtle">{item.preview}</span>
                </button>
              ))}
              {!historySessions.length && <p className="subtle">没有匹配的历史会话</p>}
            </div>
            <div className="history-detail">
              {selectedHistorySession ? (
                <>
                  <h3>会话详情</h3>
                  <p>会话 ID：{selectedHistorySession.sessionId}</p>
                  <p>最后更新时间：{new Date(selectedHistorySession.lastUpdatedAt).toLocaleString()}</p>
                  <button onClick={() => exportBySession(selectedHistorySession.sessionId)}>导出该会话</button>
                  <div className="transcript">
                    {selectedHistorySegments.map((segment) => (
                      <div key={segment.id} className={segment.isFinal ? "line final" : "line interim"}>
                        <span>[{new Date(segment.timestamp).toLocaleTimeString()}]</span>
                        <span>[{segment.source === "system" ? "系统" : "麦克风"}]</span>
                        <span>{segment.text}</span>
                        <span>{Math.round(segment.confidence * 100)}%</span>
                      </div>
                    ))}
                  </div>
                  {selectedHistoryNote && (
                    <div className="note-box">
                      <h4>已生成纪要</h4>
                      <p>{selectedHistoryNote.summary}</p>
                    </div>
                  )}
                </>
              ) : (
                <p className="subtle">请选择一个历史会话查看详情</p>
              )}
            </div>
          </div>
        </section>
      )}

      {activeTab === "settings" && (
        <section className="panel">
          <h2>模型与隐私设置</h2>
          <div className="row">
            <label>
              模型提供商：
              <select
                value={llmSettings.provider}
                onChange={(e) =>
                  setLlmSettings((prev) => ({ ...prev, provider: e.target.value as LLMSettings["provider"] }))
                }
              >
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic</option>
                <option value="deepseek">DeepSeek</option>
              </select>
            </label>
            <label>
              模型名称：
              <input
                value={llmSettings.model}
                onChange={(e) => setLlmSettings((prev) => ({ ...prev, model: e.target.value }))}
              />
            </label>
          </div>
          <div className="row">
            <label className="grow">
              API Key：
              <input
                type="password"
                value={llmSettings.apiKey}
                onChange={(e) => setLlmSettings((prev) => ({ ...prev, apiKey: e.target.value }))}
              />
            </label>
          </div>
          <div className="row">
            <label>
              temperature：
              <input
                type="number"
                min={0}
                max={2}
                step={0.1}
                value={llmSettings.temperature}
                onChange={(e) =>
                  setLlmSettings((prev) => ({ ...prev, temperature: Number.parseFloat(e.target.value || "0") }))
                }
              />
            </label>
            <label>
              max tokens：
              <input
                type="number"
                min={100}
                step={100}
                value={llmSettings.maxTokens}
                onChange={(e) =>
                  setLlmSettings((prev) => ({ ...prev, maxTokens: Number.parseInt(e.target.value || "1000", 10) }))
                }
              />
            </label>
          </div>
          <p className="subtle">提示：开启“仅本地处理”后，会优先使用本地转写路径并减少云端调用。</p>
        </section>
      )}

      {error && <section className="error">{error}</section>}
    </main>
  );
}
