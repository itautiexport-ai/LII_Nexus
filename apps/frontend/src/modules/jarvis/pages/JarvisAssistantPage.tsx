import React, { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { jarvisApi, JarvisActionResult, JarvisChatMessage, JarvisConfigStatus } from "../api/jarvisApi";
import { useAuthStore } from "../../auth/hooks/useAuthStore";
import { applyFemaleVoice, isShutdownCommand, warmupVoices } from "../utils/voiceUtils";

interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  spokenText?: string;
  actions?: JarvisActionResult[];
  navigateTo?: { path: string; label: string } | null;
  timestamp: Date;
}

type JarvisState = "idle" | "listening" | "thinking" | "speaking";

function formatInline(str: string) {
  return str
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.*?)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, '<code style="background:rgba(148,163,184,0.22);padding:2px 5px;border-radius:4px;font-size:12px;">$1</code>');
}

function formatMarkdown(text: string) {
  if (!text) return "";
  const lines = text.split("\n");
  let html = "";
  let inTable = false;

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      const cells = trimmed
        .split("|")
        .filter((_, idx, arr) => idx > 0 && idx < arr.length - 1)
        .map((c) => c.trim());
      if (cells.every((c) => /^[:-]+$/.test(c))) return;
      if (!inTable) {
        inTable = true;
        html += `<div style="overflow-x:auto;margin:10px 0;"><table style="width:100%;border-collapse:collapse;font-size:12.5px;border:1px solid rgba(255,255,255,0.16);text-align:left;"><thead style="background:rgba(56,189,248,0.14);"><tr>`;
        cells.forEach((h) => {
          html += `<th style="padding:7px 10px;border:1px solid rgba(255,255,255,0.16);">${formatInline(h)}</th>`;
        });
        html += `</tr></thead><tbody>`;
      } else {
        html += `<tr>`;
        cells.forEach((c) => {
          html += `<td style="padding:7px 10px;border:1px solid rgba(255,255,255,0.16);">${formatInline(c)}</td>`;
        });
        html += `</tr>`;
      }
    } else {
      if (inTable) {
        inTable = false;
        html += `</tbody></table></div>`;
      }
      if (trimmed.startsWith("### ")) {
        html += `<h4 style="font-weight:700;margin:10px 0 5px;font-size:14.5px;color:#67e8f9;">${formatInline(trimmed.slice(4))}</h4>`;
      } else if (trimmed.startsWith("## ") || trimmed.startsWith("# ")) {
        html += `<h3 style="font-weight:800;margin:12px 0 6px;font-size:15.5px;color:#e0f2fe;">${formatInline(trimmed.replace(/^#+\s*/, ""))}</h3>`;
      } else if (trimmed.startsWith("- ") || trimmed.startsWith("• ")) {
        html += `<li style="margin-left:18px;margin-bottom:4px;">${formatInline(trimmed.slice(2))}</li>`;
      } else if (!trimmed) {
        html += `<div style="height:6px;"></div>`;
      } else {
        html += `<p style="margin:4px 0;line-height:1.55;">${formatInline(trimmed)}</p>`;
      }
    }
  });
  if (inTable) html += `</tbody></table></div>`;
  return html;
}

const CAPABILITIES = [
  { icon: "📌", title: "Assign Delegations", prompt: "Add a new delegation task for an employee" },
  { icon: "☑️", title: "Assign Checklists", prompt: "Assign a new daily checklist to an employee" },
  { icon: "📊", title: "On-Time Task Analytics", prompt: "How many users completed their tasks on time?" },
  { icon: "💰", title: "Live Costing Pipeline", prompt: "Give me the live costing summary" },
];

export default function JarvisAssistantPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const firstName = (user?.fullName || "Sir").split(" ")[0];
  const isSystemAdmin = (user?.roles || []).some((r) => r.toLowerCase() === "system admin") || (user?.email || "").toLowerCase() === "admin@liinexus.com";

  const [jarvisState, setJarvisState] = useState<JarvisState>("idle");
  const [inputText, setInputText] = useState("");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [speechLang, setSpeechLang] = useState<"en-IN" | "hi-IN">("en-IN");
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [config, setConfig] = useState<JarvisConfigStatus | null>(null);
  const [showKeyForm, setShowKeyForm] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [savingKey, setSavingKey] = useState(false);

  const [messages, setMessages] = useState<UiMessage[]>([
    {
      id: "jarvis-page-welcome",
      role: "assistant",
      content: `Welcome back, **${firstName}**! I am **Kiki**, powered by Google Gemini and directly connected to **LII Performance Nexus**.\n\n- Say **"Assign a delegation to [Name]"** — I'll ask for the due date & priority and create it automatically.\n- Say **"Assign a checklist"** — I'll schedule it for your team member.\n- Say **"How many users completed their tasks on time?"** — I'll pull live completion analytics from your database.`,
      spokenText: `Welcome back ${firstName}. Kiki is online and ready to assist you.`,
      timestamp: new Date(),
    },
  ]);

  const recognitionRef = useRef<any>(null);
  const silenceTimerRef = useRef<any>(null);
  const voiceTranscriptRef = useRef<string>("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const handleSendRef = useRef<(overrideText?: string, fromVoice?: boolean) => Promise<void>>(async () => {});
  const toggleVoiceRef = useRef<() => void>(() => {});

  useEffect(() => {
    warmupVoices();
    jarvisApi.getConfig().then(setConfig).catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, jarvisState]);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setJarvisState((p) => (p === "speaking" ? "idle" : p));
  }, []);

  const speak = useCallback(
    (text: string, autoListenAfter: boolean = false) => {
      if (!voiceEnabled || !text || typeof window === "undefined" || !("speechSynthesis" in window)) {
        if (autoListenAfter) setTimeout(() => toggleVoiceRef.current(), 200);
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text);
        applyFemaleVoice(utt, speechLang);
        utt.onstart = () => setJarvisState("speaking");
        utt.onend = () => {
          setJarvisState("idle");
          if (autoListenAfter) {
            setTimeout(() => toggleVoiceRef.current(), 200);
          }
        };
        utt.onerror = () => setJarvisState("idle");
        window.speechSynthesis.speak(utt);
      } catch {
        setJarvisState("idle");
      }
    },
    [voiceEnabled, speechLang]
  );

  const handleSend = async (overrideText?: string, fromVoice: boolean = false) => {
    const text = (overrideText ?? inputText).trim();
    if (!text || jarvisState === "thinking") return;

    // Shutdown command on full Kiki page: exit back to the main dashboard
    if (isShutdownCommand(text)) {
      setInputText("");
      setLiveTranscript("");
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      voiceTranscriptRef.current = "";
      try {
        recognitionRef.current?.stop();
      } catch {}
      recognitionRef.current = null;
      setJarvisState("idle");
      speak("Okay, shutting down. Call me anytime!", false);
      navigate("/admin");
      return;
    }

    stopSpeaking();
    const userMsg: UiMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
      timestamp: new Date(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInputText("");
    setLiveTranscript("");
    setJarvisState("thinking");

    try {
      const apiHistory: JarvisChatMessage[] = nextHistory
        .filter((m) => m.id !== "jarvis-page-welcome")
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await jarvisApi.chat(apiHistory);
      const aiMsg: UiMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: res.reply,
        spokenText: res.spokenText,
        actions: res.actionsExecuted,
        navigateTo: res.navigateTo,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, aiMsg]);
      setJarvisState("idle");

      if (res.requiresApiKey && isSystemAdmin) {
        setShowKeyForm(true);
      }
      if (res.navigateTo?.path) {
        navigate(res.navigateTo.path);
      }
      const isFarewell = /\b(bye|goodbye|shut\s*down|shutdown|stop\s*listening|band\s*karo)\b/i.test(text);
      const shouldContinueVoice = fromVoice && !isFarewell && !res.requiresApiKey;
      if (res.spokenText) {
        speak(res.spokenText, shouldContinueVoice);
      } else if (shouldContinueVoice) {
        setTimeout(() => toggleVoiceRef.current(), 250);
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `⚠️ ${err?.response?.data?.error?.message || err?.message || "Failed to reach Kiki backend."}`,
          timestamp: new Date(),
        },
      ]);
      setJarvisState("idle");
    }
  };

  const finishVoiceCapture = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    const finalSpoken = voiceTranscriptRef.current.trim();
    voiceTranscriptRef.current = "";
    try {
      recognitionRef.current?.stop();
    } catch {}
    recognitionRef.current = null;
    setJarvisState("idle");
    if (finalSpoken) {
      handleSendRef.current(finalSpoken, true);
    }
  }, []);

  const toggleVoice = () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      alert("Voice recognition is not supported in this browser. Please use Chrome, Edge, or Safari.");
      return;
    }
    if (jarvisState === "listening") {
      finishVoiceCapture();
      return;
    }
    stopSpeaking();
    try {
      const rec = new SpeechRec();
      recognitionRef.current = rec;
      // Continuous listening + 2.5s silence timer prevents mid-sentence cutoffs!
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.lang = speechLang;

      voiceTranscriptRef.current = "";
      let settled = false;

      const resetSilenceTimer = (delayMs: number) => {
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = setTimeout(() => {
          if (!settled) {
            settled = true;
            finishVoiceCapture();
          }
        }, delayMs);
      };

      rec.onstart = () => {
        setJarvisState("listening");
        setLiveTranscript("Listening... speak freely");
        resetSilenceTimer(6000);
      };
      rec.onresult = (ev: any) => {
        let fullText = "";
        for (let i = 0; i < ev.results.length; i++) fullText += ev.results[i][0].transcript;
        const cleaned = fullText.trim();
        if (cleaned) {
          voiceTranscriptRef.current = cleaned;
          setLiveTranscript(cleaned);
          setInputText(cleaned);
          // Wait 2.5 full seconds of silence after the last word before sending
          resetSilenceTimer(2000);
        }
      };
      rec.onerror = (ev: any) => {
        const code = ev?.error || "";
        if (code === "no-speech" && !voiceTranscriptRef.current) return;
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        setJarvisState("idle");
      };
      rec.onend = () => {
        if (settled) return;
        if (voiceTranscriptRef.current.trim()) {
          settled = true;
          finishVoiceCapture();
        } else {
          if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
          setJarvisState("idle");
        }
      };
      rec.start();
    } catch {
      setJarvisState("idle");
    }
  };

  handleSendRef.current = handleSend;
  toggleVoiceRef.current = toggleVoice;

  const handleSaveApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKeyInput.trim()) return;
    setSavingKey(true);
    try {
      const st = await jarvisApi.saveConfig(apiKeyInput.trim());
      setConfig(st);
      setApiKeyInput("");
      setShowKeyForm(false);
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Failed to save Gemini API key");
    } finally {
      setSavingKey(false);
    }
  };

  return (
    <div style={{ padding: "20px 28px", maxWidth: 1280, margin: "0 auto", height: "calc(100vh - 90px)", display: "flex", flexDirection: "column" }}>
      <style>{`
        @keyframes jPageSpin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        @keyframes jPagePulse { 0%, 100% { transform: scale(1); opacity: 0.7; } 50% { transform: scale(1.16); opacity: 0.25; } }
        @keyframes jPageWave { 0%, 100% { height: 8px; } 50% { height: 30px; } }
      `}</style>

      {/* Main Dark Futuristic JARVIS Console */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          borderRadius: 18,
          overflow: "hidden",
          background: "linear-gradient(155deg, #070d1f 0%, #0f172a 55%, #111827 100%)",
          border: "1px solid rgba(56, 189, 248, 0.28)",
          boxShadow: "0 20px 50px rgba(2, 6, 23, 0.35)",
          color: "#f8fafc",
        }}
      >
        {/* Top Bar */}
        <div style={{ padding: "14px 22px", borderBottom: "1px solid rgba(56,189,248,0.18)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: "50%",
                background: "conic-gradient(from 0deg, #06b6d4, #3b82f6, #8b5cf6, #06b6d4)",
                animation: `jPageSpin ${jarvisState !== "idle" ? "1s" : "4s"} linear infinite`,
                boxShadow: "0 0 20px rgba(6,182,212,0.7)",
              }}
            />
            <div>
              <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: "0.8px", color: "#e0f2fe" }}>
                KIKI AI ASSISTANT
              </h1>
              <div style={{ fontSize: 11.5, color: config?.configured ? "#67e8f9" : "#fbbf24", fontWeight: 600 }}>
                {config?.configured
                  ? `🟢 Connected (${config.model}) • Voice & Live Nexus Actions`
                  : "🟡 Gemini API Key Not Configured Yet"}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setSpeechLang((l) => (l === "en-IN" ? "hi-IN" : "en-IN"))}
              style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid rgba(56,189,248,0.3)", background: "rgba(56,189,248,0.12)", color: "#e0f2fe", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
            >
              🌐 {speechLang === "en-IN" ? "English" : "हिन्दी / Hinglish"}
            </button>
            <button
              type="button"
              onClick={() => {
                if (voiceEnabled) stopSpeaking();
                setVoiceEnabled((v) => !v);
              }}
              style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid rgba(56,189,248,0.3)", background: "rgba(56,189,248,0.12)", color: "#e0f2fe", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
            >
              {voiceEnabled ? "🔊 Voice On" : "🔇 Muted"}
            </button>
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                setMessages([messages[0]]);
              }}
              style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid rgba(148,163,184,0.3)", background: "rgba(255,255,255,0.06)", color: "#cbd5e1", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
            >
              ↺ New Session
            </button>
            {isSystemAdmin && (
              <button
                type="button"
                onClick={() => setShowKeyForm((v) => !v)}
                style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid rgba(251,191,36,0.45)", background: "rgba(251,191,36,0.15)", color: "#fde68a", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
              >
                ⚙️ {config?.configured ? "Update API Key" : "Configure Gemini Key"}
              </button>
            )}
          </div>
        </div>

        {/* System Admin API Key Config Panel */}
        {showKeyForm && isSystemAdmin && (
          <form onSubmit={handleSaveApiKey} style={{ padding: "12px 22px", background: "rgba(30, 41, 59, 0.95)", borderBottom: "1px solid rgba(251,191,36,0.35)", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: "#fde68a" }}>🔑 Google Gemini API Key:</span>
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="Paste your Gemini API key (AIza...)"
              style={{ flex: "1 1 280px", padding: "8px 12px", borderRadius: 8, border: "1px solid rgba(148,163,184,0.35)", background: "#0f172a", color: "#ffffff", fontSize: 13, outline: "none" }}
            />
            <button
              type="submit"
              disabled={savingKey || !apiKeyInput.trim()}
              style={{ padding: "8px 18px", borderRadius: 8, border: "none", background: "#06b6d4", color: "#0f172a", fontWeight: 800, fontSize: 13, cursor: "pointer" }}
            >
              {savingKey ? "Saving..." : "Save Key"}
            </button>
          </form>
        )}

        {/* Body: Left Voice Orb Panel + Right Live Conversation */}
        <div style={{ flex: 1, display: "grid", gridTemplateColumns: "310px 1fr", minHeight: 0 }}>
          {/* Left Voice Control & Quick Capabilities */}
          <div style={{ borderRight: "1px solid rgba(56,189,248,0.16)", padding: "24px 20px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between", background: "rgba(2, 6, 23, 0.35)" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              {/* Giant Interactive JARVIS Orb */}
              <div
                onClick={toggleVoice}
                style={{ position: "relative", width: 150, height: 150, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
                title="Click to Speak to Kiki"
              >
                <div
                  style={{
                    position: "absolute",
                    inset: -14,
                    borderRadius: "50%",
                    background:
                      jarvisState === "listening"
                        ? "radial-gradient(circle, rgba(34,211,238,0.45), transparent 70%)"
                        : "radial-gradient(circle, rgba(59,130,246,0.3), transparent 70%)",
                    animation: "jPagePulse 2s ease-in-out infinite",
                  }}
                />
                <div
                  style={{
                    width: 122,
                    height: 122,
                    borderRadius: "50%",
                    background: "conic-gradient(from 0deg, #06b6d4, #3b82f6, #8b5cf6, #22d3ee, #06b6d4)",
                    animation: `jPageSpin ${jarvisState !== "idle" ? "1s" : "4.5s"} linear infinite`,
                    boxShadow: "0 0 36px rgba(6, 182, 212, 0.65), inset 0 0 18px rgba(255,255,255,0.7)",
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    width: 68,
                    height: 68,
                    borderRadius: "50%",
                    background: "rgba(7, 13, 31, 0.72)",
                    backdropFilter: "blur(8px)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 28,
                    border: "1px solid rgba(103, 232, 249, 0.45)",
                  }}
                >
                  {jarvisState === "listening" ? "🎙️" : jarvisState === "speaking" ? "🔊" : jarvisState === "thinking" ? "✨" : "🎙️"}
                </div>
              </div>

              {/* Waveform / Status */}
              <div style={{ marginTop: 14, textAlign: "center", minHeight: 42 }}>
                {jarvisState === "listening" || jarvisState === "speaking" ? (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 5, height: 34 }}>
                    {[0, 0.1, 0.2, 0.3, 0.15, 0.08, 0.25].map((d, i) => (
                      <div
                        key={i}
                        style={{
                          width: 4,
                          borderRadius: 99,
                          background: "linear-gradient(180deg, #22d3ee, #818cf8)",
                          animation: `jPageWave 0.65s ease-in-out ${d}s infinite`,
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#bae6fd" }}>
                    {jarvisState === "thinking" ? "Analyzing & executing..." : "Tap Orb to Speak"}
                  </div>
                )}
                {liveTranscript && (
                  <div style={{ fontSize: 12, color: "#67e8f9", fontStyle: "italic", marginTop: 4 }}>
                    “{liveTranscript}”
                  </div>
                )}
                {jarvisState === "speaking" && (
                  <button
                    type="button"
                    onClick={stopSpeaking}
                    style={{ marginTop: 6, padding: "4px 12px", borderRadius: 99, border: "1px solid rgba(239,68,68,0.5)", background: "rgba(239,68,68,0.2)", color: "#fca5a5", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                  >
                    ⏹ Stop Speaking
                  </button>
                )}
              </div>
            </div>

            {/* Capability Quick Buttons */}
            <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.6px" }}>
                Quick Commands
              </div>
              {CAPABILITIES.map((cap) => (
                <button
                  key={cap.title}
                  type="button"
                  onClick={() => handleSend(cap.prompt)}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "10px 12px",
                    borderRadius: 10,
                    border: "1px solid rgba(56,189,248,0.22)",
                    background: "rgba(56,189,248,0.07)",
                    color: "#e0f2fe",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    fontSize: 12.5,
                    fontWeight: 600,
                  }}
                >
                  <span style={{ fontSize: 16 }}>{cap.icon}</span>
                  <span>{cap.title}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Right Conversation Stream + Input */}
          <div style={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
            <div style={{ flex: 1, overflowY: "auto", padding: "18px 22px", display: "flex", flexDirection: "column", gap: 14 }}>
              {messages.map((m) => (
                <div key={m.id} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: "82%" }}>
                  <div
                    style={{
                      padding: "12px 16px",
                      borderRadius: m.role === "user" ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
                      background: m.role === "user" ? "linear-gradient(135deg, #0284c7, #4f46e5)" : "rgba(255,255,255,0.07)",
                      border: m.role === "user" ? "none" : "1px solid rgba(56,189,248,0.18)",
                      fontSize: 13.5,
                      color: "#f8fafc",
                    }}
                  >
                    <div dangerouslySetInnerHTML={{ __html: formatMarkdown(m.content) }} />

                    {m.actions && m.actions.length > 0 && (
                      <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                        {m.actions.map((act, idx) => (
                          <div
                            key={idx}
                            style={{
                              padding: "8px 12px",
                              borderRadius: 8,
                              background: act.success ? "rgba(16, 185, 129, 0.16)" : "rgba(239, 68, 68, 0.16)",
                              border: act.success ? "1px solid rgba(52, 211, 153, 0.45)" : "1px solid rgba(248, 113, 113, 0.45)",
                              fontSize: 12,
                            }}
                          >
                            <div style={{ fontWeight: 700, color: act.success ? "#6ee7b7" : "#fca5a5" }}>
                              {act.success ? "✅" : "⚠️"} {act.title}
                            </div>
                            <div style={{ color: "#e2e8f0", marginTop: 2 }}>{act.details}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {m.role === "assistant" && m.spokenText && (
                    <button
                      type="button"
                      onClick={() => speak(m.spokenText!)}
                      style={{ marginTop: 4, background: "none", border: "none", color: "#67e8f9", fontSize: 11, fontWeight: 600, cursor: "pointer", padding: 0 }}
                    >
                      🔊 Speak reply
                    </button>
                  )}
                </div>
              ))}

              {jarvisState === "thinking" && (
                <div style={{ alignSelf: "flex-start", padding: "10px 14px", borderRadius: 12, background: "rgba(6,182,212,0.12)", border: "1px solid rgba(6,182,212,0.3)", color: "#67e8f9", fontSize: 13 }}>
                  ✨ Kiki is processing your request...
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Bottom Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              style={{ padding: "14px 20px", borderTop: "1px solid rgba(56,189,248,0.18)", display: "flex", gap: 10, background: "rgba(2, 6, 23, 0.45)" }}
            >
              <button
                type="button"
                onClick={toggleVoice}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: "50%",
                  border: "1px solid rgba(56,189,248,0.4)",
                  background: jarvisState === "listening" ? "#ef4444" : "rgba(56,189,248,0.15)",
                  color: "#ffffff",
                  fontSize: 18,
                  cursor: "pointer",
                  flexShrink: 0,
                }}
                title="Voice Command"
              >
                🎙️
              </button>
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Tell Kiki: 'Assign delegation to Rahul...' or 'How many users completed tasks on time?'"
                style={{
                  flex: 1,
                  padding: "11px 16px",
                  borderRadius: 999,
                  border: "1px solid rgba(56,189,248,0.3)",
                  background: "rgba(15, 23, 42, 0.85)",
                  color: "#ffffff",
                  fontSize: 13.5,
                  outline: "none",
                }}
              />
              <button
                type="submit"
                disabled={jarvisState === "thinking" || !inputText.trim()}
                style={{
                  padding: "0 22px",
                  borderRadius: 999,
                  border: "none",
                  background: "linear-gradient(135deg, #06b6d4, #3b82f6)",
                  color: "#ffffff",
                  fontWeight: 800,
                  fontSize: 14,
                  cursor: inputText.trim() ? "pointer" : "not-allowed",
                  opacity: inputText.trim() ? 1 : 0.45,
                }}
              >
                Send ➤
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

