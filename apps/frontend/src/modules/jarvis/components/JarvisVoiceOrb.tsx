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

function formatInlineMd(str: string) {
  return str
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.*?)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, '<code style="background:rgba(148,163,184,0.22);padding:2px 5px;border-radius:4px;font-size:11px;">$1</code>');
}

function formatMd(text: string, dark: boolean) {
  if (!text) return "";
  const lines = text.split("\n");
  let html = "";
  let inTable = false;
  const bCol = dark ? "rgba(255,255,255,0.16)" : "#e2e8f0";
  const hBg = dark ? "rgba(56,189,248,0.12)" : "#f8fafc";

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
        html += `<div style="overflow-x:auto;margin:8px 0;"><table style="width:100%;border-collapse:collapse;font-size:12px;border:1px solid ${bCol};text-align:left;"><thead style="background:${hBg};"><tr>`;
        cells.forEach((h) => {
          html += `<th style="padding:6px 8px;border:1px solid ${bCol};">${formatInlineMd(h)}</th>`;
        });
        html += `</tr></thead><tbody>`;
      } else {
        html += `<tr>`;
        cells.forEach((c) => {
          html += `<td style="padding:6px 8px;border:1px solid ${bCol};">${formatInlineMd(c)}</td>`;
        });
        html += `</tr>`;
      }
    } else {
      if (inTable) {
        inTable = false;
        html += `</tbody></table></div>`;
      }
      if (trimmed.startsWith("### ")) {
        html += `<h4 style="font-weight:700;margin:8px 0 4px;font-size:13.5px;">${formatInlineMd(trimmed.slice(4))}</h4>`;
      } else if (trimmed.startsWith("## ") || trimmed.startsWith("# ")) {
        html += `<h3 style="font-weight:700;margin:10px 0 5px;font-size:14.5px;">${formatInlineMd(trimmed.replace(/^#+\s*/, ""))}</h3>`;
      } else if (trimmed.startsWith("- ") || trimmed.startsWith("• ")) {
        html += `<li style="margin-left:16px;margin-bottom:3px;">${formatInlineMd(trimmed.slice(2))}</li>`;
      } else if (!trimmed) {
        html += `<div style="height:5px;"></div>`;
      } else {
        html += `<p style="margin:3px 0;line-height:1.5;">${formatInlineMd(trimmed)}</p>`;
      }
    }
  });
  if (inTable) html += `</tbody></table></div>`;
  return html;
}

const STARTER_COMMANDS = [
  "Assign a new delegation task",
  "How many users completed their tasks on time?",
  "Assign a daily checklist to an employee",
  "Show live costing status",
];

export const JarvisVoiceOrb: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const firstName = (user?.fullName || "Sir").split(" ")[0];
  const isSystemAdmin = (user?.roles || []).some((r) => r.toLowerCase() === "system admin") || (user?.email || "").toLowerCase() === "admin@liinexus.com";

  const [isOpen, setIsOpen] = useState(false);
  const [jarvisState, setJarvisState] = useState<JarvisState>("idle");
  const [wakeWordEnabled, setWakeWordEnabled] = useState(false);
  const [wakeStatusText, setWakeStatusText] = useState<string>("");
  const [inputText, setInputText] = useState("");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [lastUserText, setLastUserText] = useState("");
  const [lastActionBadge, setLastActionBadge] = useState<JarvisActionResult | null>(null);
  const [showTextInput, setShowTextInput] = useState(false);
  const [speechLang, setSpeechLang] = useState<"en-IN" | "hi-IN">("en-IN");
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [config, setConfig] = useState<JarvisConfigStatus | null>(null);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [savingKey, setSavingKey] = useState(false);

  const wakeRecognitionRef = useRef<any>(null);
  const jarvisStateRef = useRef<JarvisState>("idle");
  useEffect(() => {
    jarvisStateRef.current = jarvisState;
  }, [jarvisState]);

  const [messages, setMessages] = useState<UiMessage[]>([
    {
      id: "jarvis-welcome",
      role: "assistant",
      content: `Hello ${firstName}! I'm **Kiki**, your LII Nexus AI Assistant. Tell me to assign a delegation, create a checklist, or check on-time task completion.`,
      spokenText: `Hello ${firstName}! I am Kiki, your LII Nexus AI assistant. How may I help you?`,
      timestamp: new Date(),
    },
  ]);

  const recognitionRef = useRef<any>(null);
  const silenceTimerRef = useRef<any>(null);
  const voiceTranscriptRef = useRef<string>("");
  const lastInputWasVoiceRef = useRef<boolean>(false);
  const isOpenRef = useRef<boolean>(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    warmupVoices();
  }, []);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      jarvisApi.getConfig().then(setConfig).catch(() => {});
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [isOpen, messages]);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setJarvisState((prev) => (prev === "speaking" ? "idle" : prev));
  }, []);

  const speak = useCallback(
    (text: string, autoListenAfter: boolean = false, onDone?: () => void) => {
      if (!voiceEnabled || !text || typeof window === "undefined" || !("speechSynthesis" in window)) {
        if (onDone) onDone();
        if (autoListenAfter && isOpenRef.current) {
          setTimeout(() => toggleVoiceRef.current(), 200);
        }
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text);
        applyFemaleVoice(utt, speechLang);
        utt.onstart = () => setJarvisState("speaking");
        utt.onend = () => {
          setJarvisState("idle");
          if (onDone) onDone();
          if (autoListenAfter && isOpenRef.current) {
            setTimeout(() => toggleVoiceRef.current(), 200);
          }
        };
        utt.onerror = () => {
          setJarvisState("idle");
          if (onDone) onDone();
        };
        window.speechSynthesis.speak(utt);
      } catch {
        setJarvisState("idle");
        if (onDone) onDone();
      }
    },
    [voiceEnabled, speechLang]
  );

  // Cmd+J / Ctrl+J shortcut to summon Jarvis from anywhere
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      } else if (e.key === "Escape" && isOpen) {
        stopSpeaking();
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, stopSpeaking]);

  const handleSend = async (overrideText?: string, fromVoice: boolean = false) => {
    const text = (overrideText ?? inputText).trim();
    if (!text || jarvisState === "thinking") return;

    // Instant voice/text shutdown: close Siri overlay & reveal the front page immediately
    if (isShutdownCommand(text)) {
      setInputText("");
      setLiveTranscript("");
      setLastUserText("");
      setLastActionBadge(null);
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      voiceTranscriptRef.current = "";
      try {
        recognitionRef.current?.stop();
      } catch {}
      recognitionRef.current = null;
      isOpenRef.current = false;
      setIsOpen(false);
      setJarvisState("idle");
      speak("Okay, shutting down. Call me anytime!", false);
      if (wakeActiveRef.current) {
        if (wakeRestartTimerRef.current) clearTimeout(wakeRestartTimerRef.current);
        wakeRestartTimerRef.current = setTimeout(() => launchWakeRecognition(), 2000);
      }
      return;
    }

    lastInputWasVoiceRef.current = fromVoice;
    stopSpeaking();
    setLastUserText(text);
    setLastActionBadge(null);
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
        .filter((m) => m.id !== "jarvis-welcome")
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
      if (res.actionsExecuted && res.actionsExecuted.length > 0) {
        setLastActionBadge(res.actionsExecuted[res.actionsExecuted.length - 1]);
      }
      if (res.requiresApiKey && isSystemAdmin) {
        setShowKeyModal(true);
      }
      if (res.navigateTo?.path) {
        navigate(res.navigateTo.path);
      }

      const isFarewell = /\b(bye|goodbye|shut\s*down|shutdown|stop\s*listening|band\s*karo)\b/i.test(text);
      const actions = res.actionsExecuted || [];
      const didCreateOrAssign = actions.some(
        (a) => a.success && (a.tool === "create_delegation" || a.tool === "assign_checklist")
      );
      const isAskingMissingTaskDetails =
        /\b(title|due\s*date|priority|planned\s*date|frequency|which\s+employee|kisko|kab\s*tak|kya\s+task)\b/i.test(
          res.reply
        ) && res.reply.includes("?");
      const didNavigateOnly = Boolean(res.navigateTo?.path) && !isAskingMissingTaskDetails;
      const hasCompletedTask = !res.requiresApiKey && (didCreateOrAssign || didNavigateOnly);

      if (hasCompletedTask) {
        // Task completed! Hide Kiki overlay & remove blur immediately so user can see the page clearly,
        // and keep Kiki listening in the background for the next "Hey Kiki" command.
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        try {
          recognitionRef.current?.stop();
        } catch {}
        recognitionRef.current = null;
        isOpenRef.current = false;
        setIsOpen(false);
        const resumeBackgroundListening = () => {
          wakeActiveRef.current = true;
          setWakeWordEnabled(true);
          if (wakeRestartTimerRef.current) clearTimeout(wakeRestartTimerRef.current);
          wakeRestartTimerRef.current = setTimeout(() => launchWakeRecognition(), 300);
        };
        if (res.spokenText) {
          speak(res.spokenText, false, resumeBackgroundListening);
        } else {
          resumeBackgroundListening();
        }
      } else {
        // Follow-up question or ongoing conversation: keep Siri bar open & keep listening for user's answer
        const shouldContinueVoice = fromVoice && !isFarewell && !res.requiresApiKey;
        if (res.spokenText) {
          speak(res.spokenText, shouldContinueVoice);
        } else if (shouldContinueVoice && isOpenRef.current) {
          setTimeout(() => toggleVoiceRef.current(), 250);
        }
      }
    } catch (err: any) {
      const errText = err?.response?.data?.error?.message || err?.message || "Failed to connect to Kiki.";
      const errMsg: UiMessage = {
        id: `e-${Date.now()}`,
        role: "assistant",
        content: `⚠️ ${errText}`,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errMsg]);
      setLastActionBadge({
        tool: "error",
        title: errText.slice(0, 90),
        details: "",
        success: false,
      });
      setJarvisState("idle");
      speak("Sorry, I hit a quick snag. Please say that again.", fromVoice);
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

    // If already listening, clicking the orb/stop immediately sends what was spoken so far
    if (jarvisState === "listening") {
      finishVoiceCapture();
      return;
    }

    // Ensure wake-word listener never competes for the microphone while Kiki is listening
    if (wakeRestartTimerRef.current) {
      clearTimeout(wakeRestartTimerRef.current);
      wakeRestartTimerRef.current = null;
    }
    try {
      wakeRecognitionRef.current?.abort?.();
      wakeRecognitionRef.current?.stop?.();
    } catch {}
    wakeRecognitionRef.current = null;

    stopSpeaking();
    try {
      const rec = new SpeechRec();
      recognitionRef.current = rec;
      // Continuous listening + 2s silence timer prevents mid-sentence cutoffs!
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.lang = speechLang;

      voiceTranscriptRef.current = "";
      let settled = false;
      const startedAt = Date.now();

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
        // Give user up to 8 seconds to start answering before timing out
        resetSilenceTimer(8000);
      };

      rec.onresult = (ev: any) => {
        let fullText = "";
        for (let i = 0; i < ev.results.length; i++) {
          fullText += ev.results[i][0].transcript;
        }
        const cleaned = fullText.trim();
        if (cleaned) {
          voiceTranscriptRef.current = cleaned;
          setLiveTranscript(cleaned);
          setInputText(cleaned);
          // Wait 2 seconds after the user finishes answering, then execute the task
          resetSilenceTimer(2000);
        }
      };

      rec.onerror = (ev: any) => {
        const code = ev?.error || "";
        if ((code === "no-speech" || code === "aborted") && !voiceTranscriptRef.current) {
          return;
        }
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        setJarvisState("idle");
      };

      rec.onend = () => {
        if (settled || !isOpenRef.current) return;
        // If we captured speech, send it cleanly
        if (voiceTranscriptRef.current.trim()) {
          settled = true;
          finishVoiceCapture();
          return;
        }
        // If Safari ended early within the 8s listening window with no speech yet, keep listening!
        if (Date.now() - startedAt < 7500) {
          try {
            rec.start();
            return;
          } catch {}
        }
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        setJarvisState("idle");
      };

      rec.start();
    } catch {
      setJarvisState("idle");
    }
  };

  const handleSendRef = useRef<(overrideText?: string, fromVoice?: boolean) => Promise<void>>(async () => {});
  const toggleVoiceRef = useRef<() => void>(() => {});
  handleSendRef.current = handleSend;
  toggleVoiceRef.current = toggleVoice;

  const wakeActiveRef = useRef<boolean>(false);
  const wakeRestartTimerRef = useRef<any>(null);
  const wakeCooldownRef = useRef<number>(0);

  const stopWakeListener = useCallback(() => {
    wakeActiveRef.current = false;
    if (wakeRestartTimerRef.current) {
      clearTimeout(wakeRestartTimerRef.current);
      wakeRestartTimerRef.current = null;
    }
    try {
      wakeRecognitionRef.current?.stop();
    } catch {}
    wakeRecognitionRef.current = null;
    setWakeWordEnabled(false);
    setWakeStatusText("");
  }, []);

  const launchWakeRecognition = useCallback(() => {
    if (!wakeActiveRef.current) return;
    // NEVER steal the microphone while Kiki overlay is open or busy!
    if (isOpenRef.current || jarvisStateRef.current !== "idle") {
      if (wakeRestartTimerRef.current) clearTimeout(wakeRestartTimerRef.current);
      wakeRestartTimerRef.current = setTimeout(() => launchWakeRecognition(), 1000);
      return;
    }

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      alert("Voice recognition is not supported in this browser. Please use Chrome, Edge, or Safari.");
      stopWakeListener();
      return;
    }

    const WAKE_REGEX = /(?:hey|hi|ok|okay|hello|हे|हाय|ओके)?\s*(?:kiki|ki\s+ki|keke|ke\s+ke|kicky|keekee|kiky|kikki|qiqi|किकी|कीकी|कि\s*की|केके)[\s,.:!?]*(.*)/i;

    try {
      try {
        wakeRecognitionRef.current?.stop();
      } catch {}

      const rec = new SpeechRec();
      wakeRecognitionRef.current = rec;
      // continuous=false + auto-restart is far more reliable in macOS Safari
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 3;
      rec.lang = speechLang;

      rec.onstart = () => {
        if (wakeActiveRef.current) {
          setWakeStatusText('Listening: "Hey Kiki"');
        }
      };

      rec.onresult = (ev: any) => {
        if (Date.now() < wakeCooldownRef.current) return;
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const resultObj = ev.results[i];
          for (let alt = 0; alt < resultObj.length; alt++) {
            const transcript = String(resultObj[alt]?.transcript || "").trim();
            if (!transcript) continue;
            if (alt === 0) {
              setWakeStatusText(`Heard: "${transcript.slice(-20)}"`);
            }
            const wakeMatch = transcript.match(WAKE_REGEX);
            if (wakeMatch) {
              const commandAfterWake = (wakeMatch[1] || "").trim();
              if (!commandAfterWake || resultObj.isFinal) {
                wakeCooldownRef.current = Date.now() + 2500;
                // Mark Kiki open synchronously BEFORE stopping wakeRec so wakeRec.onend never hijacks the mic!
                isOpenRef.current = true;
                setIsOpen(true);
                if (wakeRestartTimerRef.current) {
                  clearTimeout(wakeRestartTimerRef.current);
                  wakeRestartTimerRef.current = null;
                }
                try {
                  rec.abort?.();
                  rec.stop();
                } catch {}
                wakeRecognitionRef.current = null;
                setWakeStatusText("Kiki Activated!");
                if (commandAfterWake && commandAfterWake.length >= 3) {
                  handleSendRef.current(commandAfterWake, true);
                } else {
                  speak("Yes, I am listening.", true);
                }
                return;
              }
            }
          }
        }
      };

      rec.onerror = (ev: any) => {
        const errCode = ev?.error || "";
        if (errCode === "not-allowed" || errCode === "service-not-allowed") {
          setWakeStatusText("Mic blocked");
          stopWakeListener();
          alert("Microphone permission was blocked. Please allow Microphone access in Safari Settings → Websites → Microphone for localhost.");
        } else if (errCode && errCode !== "no-speech" && errCode !== "aborted") {
          setWakeStatusText(`Mic err: ${errCode}`);
        }
      };

      rec.onend = () => {
        // Only auto-restart wake listener when Kiki overlay is CLOSED
        if (wakeActiveRef.current && !isOpenRef.current) {
          wakeRestartTimerRef.current = setTimeout(() => launchWakeRecognition(), 400);
        }
      };

      rec.start();
    } catch (e: any) {
      setWakeStatusText(`Start err: ${e?.message || "retry"}`);
      if (wakeActiveRef.current) {
        wakeRestartTimerRef.current = setTimeout(() => launchWakeRecognition(), 1200);
      }
    }
  }, [speechLang, speak, stopWakeListener]);

  useEffect(() => {
    return () => {
      stopWakeListener();
    };
  }, [stopWakeListener]);

  const handleSaveApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKeyInput.trim()) return;
    setSavingKey(true);
    try {
      const st = await jarvisApi.saveConfig(apiKeyInput.trim());
      setConfig(st);
      setApiKeyInput("");
      setShowKeyModal(false);
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Failed to save API key");
    } finally {
      setSavingKey(false);
    }
  };

  const closeOverlay = useCallback(() => {
    stopSpeaking();
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    voiceTranscriptRef.current = "";
    try {
      recognitionRef.current?.stop();
    } catch {}
    recognitionRef.current = null;
    isOpenRef.current = false;
    setJarvisState("idle");
    setIsOpen(false);
    // Resume hands-free "Hey Kiki" listener after Kiki closes
    if (wakeActiveRef.current) {
      if (wakeRestartTimerRef.current) clearTimeout(wakeRestartTimerRef.current);
      wakeRestartTimerRef.current = setTimeout(() => launchWakeRecognition(), 500);
    }
  }, [stopSpeaking, launchWakeRecognition]);

  const activeUserDisplay =
    jarvisState === "listening"
      ? liveTranscript && liveTranscript !== "Listening... speak freely"
        ? liveTranscript
        : ""
      : lastUserText;

  return (
    <>
      <style>{`
        @keyframes jarvisSpin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        @keyframes siriAura {
          0%, 100% { transform: scale(1) rotate(0deg); opacity: 0.85; border-radius: 50%; }
          33% { transform: scale(1.16) rotate(120deg); opacity: 1; border-radius: 46% 54% 52% 48% / 50% 46% 54% 50%; }
          66% { transform: scale(1.08) rotate(240deg); opacity: 0.9; border-radius: 54% 46% 48% 52% / 48% 54% 46% 52%; }
        }
        @keyframes siriBar { 0%, 100% { height: 5px; opacity: 0.55; } 50% { height: 22px; opacity: 1; } }
        @keyframes siriDropIn {
          0% { opacity: 0; transform: translate(-50%, -18px) scale(0.95); }
          100% { opacity: 1; transform: translate(-50%, 0) scale(1); }
        }
        @keyframes siriFadeIn {
          0% { opacity: 0; }
          100% { opacity: 1; }
        }
        .jarvis-reactor {
          border-radius: 50%;
          background: conic-gradient(from 0deg, #06b6d4, #3b82f6, #a855f7, #ec4899, #06b6d4);
          animation: jarvisSpin 3.5s linear infinite;
          box-shadow: 0 0 18px rgba(6, 182, 212, 0.7), inset 0 0 10px rgba(255,255,255,0.75);
        }
        .siri-orb {
          border-radius: 50%;
          background: conic-gradient(from 0deg, #22d3ee, #3b82f6, #a855f7, #ec4899, #38bdf8, #22d3ee);
          animation: siriAura 4.2s ease-in-out infinite;
          box-shadow:
            0 0 24px rgba(56, 189, 248, 0.85),
            0 0 42px rgba(168, 85, 247, 0.65),
            0 0 64px rgba(236, 72, 153, 0.35),
            inset 0 0 14px rgba(255, 255, 255, 0.85);
        }
        .siri-orb.active {
          animation: siriAura 1.25s ease-in-out infinite;
          box-shadow:
            0 0 30px rgba(34, 211, 238, 1),
            0 0 56px rgba(168, 85, 247, 0.85),
            0 0 80px rgba(236, 72, 153, 0.55),
            inset 0 0 18px rgba(255, 255, 255, 0.95);
        }
        .siri-wave {
          width: 3px;
          border-radius: 99px;
          background: linear-gradient(180deg, #38bdf8, #c084fc, #f472b6);
          animation: siriBar 0.62s ease-in-out infinite;
        }
      `}</style>

      {/* Topbar Trigger Pill + "Hey Kiki" Wake-Word Toggle */}
      <div style={{ display: "inline-flex", alignItems: "center", gap: 6, marginRight: 10 }}>
        <button
          type="button"
          onClick={() => {
            if (!wakeWordEnabled) {
              wakeActiveRef.current = true;
              setWakeWordEnabled(true);
              setWakeStatusText("Starting mic...");
              launchWakeRecognition();
            } else {
              stopWakeListener();
            }
          }}
          title={wakeWordEnabled ? 'Hands-free active: Say "Hey Kiki" anytime' : 'Enable hands-free "Hey Kiki" voice wake-word'}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            padding: "6px 10px",
            borderRadius: 999,
            border: wakeWordEnabled ? "1px solid #22d3ee" : "1px solid #cbd5e1",
            background: wakeWordEnabled ? "rgba(6, 182, 212, 0.14)" : "#ffffff",
            color: wakeWordEnabled ? "#0e7490" : "#475569",
            cursor: "pointer",
            fontWeight: 700,
            fontSize: 11.5,
            maxWidth: 210,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          <span>{wakeWordEnabled ? "🎙️" : "👂"}</span>
          <span>{wakeWordEnabled ? (wakeStatusText || 'Listening: "Hey Kiki"') : '"Hey Kiki"'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (isOpen) {
              closeOverlay();
            } else {
              setIsOpen(true);
              // Start listening immediately inside user gesture like Siri!
              toggleVoice();
            }
          }}
          title="Activate Kiki AI (⌘J)"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "6px 13px 6px 8px",
            borderRadius: 999,
            border: "1px solid rgba(168, 85, 247, 0.45)",
            background: "linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)",
            color: "#f8fafc",
            cursor: "pointer",
            fontWeight: 700,
            fontSize: 12.5,
            boxShadow: "0 4px 14px rgba(139, 92, 246, 0.3)",
          }}
        >
          <span className="jarvis-reactor" style={{ width: 20, height: 20, display: "inline-block" }} />
          <span>Kiki AI</span>
          <span style={{ fontSize: 10, color: "#c4b5fd", opacity: 0.9 }}>⌘J</span>
        </button>
      </div>

      {/* Blurred Background + Siri-Style Floating Top Pill (shows ONLY user's text, no chat box!) */}
      {isOpen && (
        <>
          {/* Full-Screen Blurred Backdrop */}
          <div
            onClick={closeOverlay}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 99997,
              background: "rgba(6, 10, 24, 0.36)",
              backdropFilter: "blur(14px)",
              WebkitBackdropFilter: "blur(14px)",
              animation: "siriFadeIn 0.2s ease-out",
            }}
          />

          {/* Floating Siri-Style Top Bar */}
          <div
            style={{
              position: "fixed",
              top: 24,
              left: "50%",
              transform: "translateX(-50%)",
              width: "min(660px, calc(100vw - 32px))",
              zIndex: 99998,
              borderRadius: 34,
              padding: "14px 18px",
              background:
                "linear-gradient(135deg, rgba(12, 16, 36, 0.88) 0%, rgba(22, 18, 48, 0.88) 55%, rgba(12, 20, 40, 0.9) 100%)",
              border: "1px solid rgba(192, 132, 252, 0.42)",
              boxShadow:
                "0 24px 70px rgba(2, 6, 23, 0.65), 0 0 40px rgba(139, 92, 246, 0.28), 0 0 18px rgba(34, 211, 238, 0.2)",
              backdropFilter: "blur(24px)",
              WebkitBackdropFilter: "blur(24px)",
              color: "#f8fafc",
              fontFamily: "system-ui, -apple-system, sans-serif",
              animation: "siriDropIn 0.24s cubic-bezier(0.16, 1, 0.3, 1)",
            }}
          >
            {/* Main Siri Row */}
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              {/* Animated Siri Orb Button */}
              <button
                type="button"
                onClick={toggleVoice}
                title={jarvisState === "listening" ? "Tap to send now" : "Tap to speak to Kiki"}
                style={{
                  position: "relative",
                  width: 54,
                  height: 54,
                  flexShrink: 0,
                  borderRadius: "50%",
                  border: "none",
                  background: "transparent",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: 0,
                }}
              >
                <span
                  className={`siri-orb ${jarvisState !== "idle" ? "active" : ""}`}
                  style={{ width: 48, height: 48, display: "block" }}
                />
                <span
                  style={{
                    position: "absolute",
                    width: 22,
                    height: 22,
                    borderRadius: "50%",
                    background: "radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.1) 70%)",
                    pointerEvents: "none",
                  }}
                />
              </button>

              {/* Center: ONLY User's Spoken / Typed Text + Siri State */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 3 }}>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      letterSpacing: "0.7px",
                      textTransform: "uppercase",
                      color:
                        jarvisState === "listening"
                          ? "#67e8f9"
                          : jarvisState === "thinking"
                            ? "#c4b5fd"
                            : jarvisState === "speaking"
                              ? "#f9a8d4"
                              : "#94a3b8",
                    }}
                  >
                    {jarvisState === "listening"
                      ? "Kiki is listening…"
                      : jarvisState === "thinking"
                        ? "Kiki is working…"
                        : jarvisState === "speaking"
                          ? "Kiki is speaking…"
                          : config?.configured === false
                            ? "API Key Needed"
                            : "Tap orb to speak"}
                  </span>

                  {(jarvisState === "listening" || jarvisState === "speaking") && (
                    <div style={{ display: "inline-flex", alignItems: "center", gap: 3, height: 18 }}>
                      {[0, 0.1, 0.22, 0.34, 0.16].map((d, i) => (
                        <div key={i} className="siri-wave" style={{ animationDelay: `${d}s` }} />
                      ))}
                    </div>
                  )}
                </div>

                {/* User's Text Only */}
                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 500,
                    lineHeight: 1.4,
                    color: activeUserDisplay ? "#ffffff" : "rgba(226, 232, 240, 0.55)",
                    wordBreak: "break-word",
                  }}
                >
                  {activeUserDisplay ? `“${activeUserDisplay}”` : "Say something to Kiki…"}
                </div>

                {/* Compact Action Confirmation Pill (e.g. Delegation Assigned / Module Opened) */}
                {lastActionBadge && jarvisState !== "listening" && (
                  <div
                    style={{
                      marginTop: 6,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "3px 10px",
                      borderRadius: 999,
                      background: lastActionBadge.success ? "rgba(16, 185, 129, 0.2)" : "rgba(239, 68, 68, 0.2)",
                      border: lastActionBadge.success
                        ? "1px solid rgba(52, 211, 153, 0.45)"
                        : "1px solid rgba(248, 113, 113, 0.45)",
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: lastActionBadge.success ? "#6ee7b7" : "#fca5a5",
                    }}
                  >
                    <span>{lastActionBadge.success ? "✓" : "⚠"}</span>
                    <span>{lastActionBadge.title}</span>
                  </div>
                )}
              </div>

              {/* Compact Right Controls */}
              <div style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={() => setSpeechLang((l) => (l === "en-IN" ? "hi-IN" : "en-IN"))}
                  style={{
                    padding: "5px 8px",
                    borderRadius: 999,
                    border: "1px solid rgba(192,132,252,0.3)",
                    background: "rgba(255,255,255,0.08)",
                    color: "#f1f5f9",
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                  title="Switch Voice Language (English / Hindi)"
                >
                  {speechLang === "en-IN" ? "EN" : "हिन्दी"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (voiceEnabled) stopSpeaking();
                    setVoiceEnabled((v) => !v);
                  }}
                  style={{
                    padding: "5px 8px",
                    borderRadius: 999,
                    border: "1px solid rgba(192,132,252,0.3)",
                    background: "rgba(255,255,255,0.08)",
                    color: "#f1f5f9",
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                  title={voiceEnabled ? "Mute Kiki Voice" : "Unmute Kiki Voice"}
                >
                  {voiceEnabled ? "🔊" : "🔇"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowTextInput((v) => !v)}
                  style={{
                    padding: "5px 8px",
                    borderRadius: 999,
                    border: showTextInput ? "1px solid #38bdf8" : "1px solid rgba(192,132,252,0.3)",
                    background: showTextInput ? "rgba(56,189,248,0.22)" : "rgba(255,255,255,0.08)",
                    color: "#f1f5f9",
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                  title="Type to Kiki"
                >
                  ⌨️
                </button>
                {isSystemAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowKeyModal((v) => !v)}
                    style={{
                      padding: "5px 8px",
                      borderRadius: 999,
                      border: "1px solid rgba(251,191,36,0.4)",
                      background: "rgba(251,191,36,0.14)",
                      color: "#fde68a",
                      fontSize: 12,
                      cursor: "pointer",
                    }}
                    title="Configure Gemini API Key"
                  >
                    ⚙️
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    closeOverlay();
                    navigate("/admin/jarvis");
                  }}
                  style={{
                    padding: "5px 8px",
                    borderRadius: 999,
                    border: "1px solid rgba(56,189,248,0.3)",
                    background: "rgba(255,255,255,0.08)",
                    color: "#67e8f9",
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                  title="Open Full Kiki Console"
                >
                  ⤢
                </button>
                <button
                  type="button"
                  onClick={closeOverlay}
                  style={{
                    padding: "5px 9px",
                    borderRadius: 999,
                    border: "none",
                    background: "rgba(255,255,255,0.12)",
                    color: "#e2e8f0",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                  title="Close Kiki (Esc)"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Optional Minimal Inline Text Input (only shown when ⌨️ is toggled) */}
            {showTextInput && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                style={{
                  marginTop: 12,
                  paddingTop: 10,
                  borderTop: "1px solid rgba(255,255,255,0.1)",
                  display: "flex",
                  gap: 8,
                }}
              >
                <input
                  type="text"
                  autoFocus
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Type your command for Kiki…"
                  style={{
                    flex: 1,
                    padding: "8px 14px",
                    borderRadius: 999,
                    border: "1px solid rgba(192,132,252,0.35)",
                    background: "rgba(15,23,42,0.75)",
                    color: "#ffffff",
                    fontSize: 13,
                    outline: "none",
                  }}
                />
                <button
                  type="submit"
                  disabled={jarvisState === "thinking" || !inputText.trim()}
                  style={{
                    padding: "0 16px",
                    borderRadius: 999,
                    border: "none",
                    background: "linear-gradient(135deg, #22d3ee, #8b5cf6)",
                    color: "#ffffff",
                    fontWeight: 800,
                    fontSize: 13,
                    cursor: inputText.trim() ? "pointer" : "not-allowed",
                    opacity: inputText.trim() ? 1 : 0.45,
                  }}
                >
                  ➤
                </button>
              </form>
            )}

            {/* Inline Gemini API Key Drawer (only when ⚙️ clicked by System Admin) */}
            {showKeyModal && (
              <form
                onSubmit={handleSaveApiKey}
                style={{
                  marginTop: 12,
                  paddingTop: 10,
                  borderTop: "1px solid rgba(251,191,36,0.3)",
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                }}
              >
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="Paste Google Gemini API Key (AIza...)"
                  style={{
                    flex: 1,
                    padding: "7px 12px",
                    borderRadius: 999,
                    border: "1px solid rgba(148,163,184,0.35)",
                    background: "rgba(15,23,42,0.85)",
                    color: "#ffffff",
                    fontSize: 12,
                    outline: "none",
                  }}
                />
                <button
                  type="submit"
                  disabled={savingKey || !apiKeyInput.trim()}
                  style={{
                    padding: "7px 14px",
                    borderRadius: 999,
                    border: "none",
                    background: "#06b6d4",
                    color: "#0f172a",
                    fontWeight: 800,
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                >
                  {savingKey ? "..." : "Save"}
                </button>
              </form>
            )}
          </div>
        </>
      )}
    </>
  );
};

