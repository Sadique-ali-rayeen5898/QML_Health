import { useEffect, useRef, useState } from "react";
import { API_BASE, api, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Stethoscope, Send, Sparkles, MessageCircle, Trash2, Mic, Square, Volume2, VolumeX, Loader2 } from "lucide-react";
import { toast } from "sonner";

const SUGGESTIONS = [
  "Which patient has the highest cardio risk?",
  "What does a BMI of 34 mean?",
  "Explain how the 4-qubit model scores diabetes",
  "Summarise this report in 3 bullet points",
];

function fmt(text) {
  const withBreaks = text.replace(/\u2028/g, "\n");
  const parts = withBreaks.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((p, i) => {
    if (p.startsWith("**") && p.endsWith("**"))
      return <strong key={i} className="font-bold text-slate-900 dark:text-white">{p.slice(2, -2)}</strong>;
    if (p.startsWith("`") && p.endsWith("`"))
      return <code key={i} className="mono text-[0.85em] px-1 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800/80">{p.slice(1, -1)}</code>;
    return <span key={i} style={{ whiteSpace: "pre-wrap" }}>{p}</span>;
  });
}

export default function ChatBot({ report }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    { role: "assistant", content: "Hi, I'm **Dr. Pulse** — I can explain your prediction report, break down what each number means, and answer general health questions. Tap the mic to talk to me, or type below." },
  ]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [voiceReply, setVoiceReply] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const scrollRef = useRef(null);
  const abortRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const audioRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, streaming]);

  useEffect(() => {
    // Stop any playing audio on close
    if (!open && audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setSpeaking(false);
    }
  }, [open]);

  const playAudio = async (text) => {
    try {
      // Stop any prior playback
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setSpeaking(true);
      const res = await fetch(`${API_BASE}/voice/speak`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice: "coral" }),
      });
      if (!res.ok) throw new Error(`TTS ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => { setSpeaking(false); URL.revokeObjectURL(url); };
      audio.onerror = () => { setSpeaking(false); URL.revokeObjectURL(url); };
      await audio.play();
    } catch (e) {
      setSpeaking(false);
      toast.error("Could not play the reply");
    }
  };

  const stopSpeaking = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setSpeaking(false);
  };

  const send = async (textOverride) => {
    const text = (textOverride ?? input).trim();
    if (!text || streaming) return;
    const nextMsgs = [...messages, { role: "user", content: text }];
    setMessages([...nextMsgs, { role: "assistant", content: "" }]);
    setInput("");
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    let finalText = "";

    try {
      const res = await fetch(`${API_BASE}/chat/stream`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMsgs,
          session_id: "dashboard",
          report: report ? { filename: report.filename, summary: report.summary, rows: report.rows } : null,
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let acc = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split(/\n\n/);
        buffer = events.pop() || "";
        for (const evt of events) {
          const lines = evt.split("\n");
          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const chunk = line.slice(6);
              if (chunk === "[DONE]") continue;
              acc += chunk;
              setMessages((cur) => {
                const copy = [...cur];
                copy[copy.length - 1] = { role: "assistant", content: acc };
                return copy;
              });
            }
          }
        }
      }
      finalText = acc.replace(/\u2028/g, " ");
    } catch (e) {
      setMessages((cur) => {
        const copy = [...cur];
        copy[copy.length - 1] = {
          role: "assistant",
          content: (copy[copy.length - 1].content || "") + "\n\n_Connection interrupted. Please try again._",
        };
        return copy;
      });
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }

    if (voiceReply && finalText.trim()) {
      playAudio(finalText);
    }
  };

  const reset = () => {
    if (abortRef.current) abortRef.current.abort();
    stopSpeaking();
    setMessages([{ role: "assistant", content: "Fresh start! What would you like to know about your report?" }]);
  };

  // ---- Voice recording ----------------------------------------------------
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mime });
        chunksRef.current = [];
        if (blob.size < 800) {
          toast.error("Recording too short");
          return;
        }
        setTranscribing(true);
        try {
          const form = new FormData();
          form.append("file", blob, "voice.webm");
          const { data } = await api.post("/voice/transcribe", form, {
            headers: { "Content-Type": "multipart/form-data" },
          });
          const txt = (data.text || "").trim();
          if (!txt) {
            toast.error("Couldn't hear that — try again");
          } else {
            send(txt);
          }
        } catch (e) {
          toast.error(formatApiError(e));
        } finally {
          setTranscribing(false);
        }
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch (e) {
      toast.error("Microphone access denied");
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const toggleMic = () => (recording ? stopRecording() : startRecording());

  return (
    <>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button
            data-testid="chatbot-open-btn"
            className="fixed bottom-6 right-6 z-40 h-14 w-14 rounded-full shadow-2xl bg-gradient-to-br from-cyan-600 to-sky-600 hover:from-cyan-700 hover:to-sky-700 text-white p-0"
            aria-label="Ask Dr. Pulse"
          >
            <div className="relative">
              <Stethoscope className="w-6 h-6" />
              <span className="absolute -top-1.5 -right-1.5 w-2.5 h-2.5 rounded-full bg-emerald-400 qubit-pulse" />
            </div>
          </Button>
        </SheetTrigger>
        <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col" data-testid="chatbot-panel">
          <SheetHeader className="p-4 border-b border-slate-200 dark:border-slate-800 flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-500 to-sky-500 flex items-center justify-center">
                <Stethoscope className="w-5 h-5 text-white" />
              </div>
              <div>
                <SheetTitle className="text-base">Dr. Pulse</SheetTitle>
                <div className="text-[10px] uppercase tracking-widest font-semibold text-cyan-600 dark:text-cyan-400 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                  Online · Claude Sonnet 4.6
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-slate-100 dark:bg-slate-800/80" title="Read replies aloud">
                {voiceReply ? <Volume2 className="w-3.5 h-3.5 text-cyan-600" /> : <VolumeX className="w-3.5 h-3.5 text-slate-400" />}
                <Switch
                  data-testid="chat-voice-toggle"
                  checked={voiceReply}
                  onCheckedChange={(v) => { setVoiceReply(v); if (!v) stopSpeaking(); }}
                  className="scale-75"
                />
              </div>
              <Button data-testid="chatbot-reset-btn" size="icon" variant="ghost" onClick={reset} aria-label="Reset chat">
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </SheetHeader>

          <div ref={scrollRef} data-testid="chatbot-messages" className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed bubble-in ${
                    m.role === "user"
                      ? "bg-cyan-600 text-white rounded-br-sm"
                      : "bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 rounded-bl-sm"
                  }`}
                  data-testid={`chat-msg-${m.role}-${i}`}
                >
                  {fmt(m.content) || (streaming && i === messages.length - 1 ? <span className="opacity-60">Thinking…</span> : null)}
                  {streaming && i === messages.length - 1 && m.role === "assistant" && (
                    <span className="blink-caret ml-0.5">▍</span>
                  )}
                  {!streaming && m.role === "assistant" && m.content && (
                    <button
                      onClick={() => (speaking ? stopSpeaking() : playAudio(m.content))}
                      className="ml-2 inline-flex items-center gap-1 text-[10px] text-cyan-600 dark:text-cyan-400 hover:underline"
                      data-testid={`chat-play-${i}`}
                      aria-label="Read aloud"
                    >
                      {speaking ? <Square className="w-2.5 h-2.5" /> : <Volume2 className="w-2.5 h-2.5" />}
                      {speaking ? "Stop" : "Read aloud"}
                    </button>
                  )}
                </div>
              </div>
            ))}

            {messages.length <= 1 && (
              <div className="pt-2">
                <div className="text-[10px] uppercase tracking-widest font-semibold text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> Try asking
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTIONS.map((s, i) => (
                    <button
                      key={i}
                      data-testid={`chat-suggestion-${i}`}
                      onClick={() => send(s)}
                      className="text-xs px-3 py-1.5 rounded-full border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 bg-cyan-500/5 hover:bg-cyan-500/15 transition-colors"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="p-3 border-t border-slate-200 dark:border-slate-800">
            {transcribing && (
              <div className="text-xs text-cyan-600 dark:text-cyan-400 mb-2 flex items-center gap-1.5" data-testid="chat-transcribing">
                <Loader2 className="w-3 h-3 animate-spin" /> Transcribing your voice…
              </div>
            )}
            {recording && (
              <div className="text-xs text-rose-600 dark:text-rose-400 mb-2 flex items-center gap-1.5" data-testid="chat-recording">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping inline-block" />
                Recording — click the mic again to send
              </div>
            )}

            <form
              onSubmit={(e) => { e.preventDefault(); send(); }}
              className="flex gap-2 items-end"
            >
              <Button
                data-testid="chat-mic-btn"
                type="button"
                size="icon"
                onClick={toggleMic}
                disabled={streaming || transcribing}
                className={`h-9 w-9 ${recording ? "bg-rose-600 hover:bg-rose-700 text-white" : "bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-900 dark:text-white"}`}
                aria-label={recording ? "Stop recording" : "Record voice"}
              >
                {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </Button>
              <textarea
                data-testid="chat-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                rows={1}
                placeholder={recording ? "Listening…" : (report ? "Ask about the report or tap the mic…" : "Ask a health question or tap the mic…")}
                className="flex-1 resize-none rounded-lg border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 max-h-24"
              />
              <Button
                data-testid="chat-send-btn"
                type="submit"
                disabled={streaming || !input.trim()}
                size="icon"
                className="bg-cyan-600 hover:bg-cyan-700 text-white h-9 w-9"
              >
                <Send className="w-4 h-4" />
              </Button>
            </form>
            <div className="text-[10px] text-slate-400 mt-1.5 flex items-center gap-1">
              <MessageCircle className="w-2.5 h-2.5" />
              Educational only — not a medical diagnosis.
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
