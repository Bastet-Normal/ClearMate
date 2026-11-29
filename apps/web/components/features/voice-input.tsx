"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";

interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechBrowser = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

function getRecognition() {
  const browser = window as SpeechBrowser;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

export function VoiceInput({ disabled, onListeningChange, onTranscript }: { disabled: boolean; onListeningChange: (active: boolean) => void; onTranscript: (text: string) => void }) {
  const [available, setAvailable] = useState(false);
  const [listening, setListening] = useState(false);
  const recognition = useRef<Recognition>();
  const consent = useConfirm();
  const { toast } = useToast();

  useEffect(() => {
    setAvailable(Boolean(getRecognition()));
    return () => {
      if (recognition.current) {
        recognition.current.onend = recognition.current.onerror = recognition.current.onresult = null;
        recognition.current.abort();
      }
    };
  }, []);

  if (!available) return null;

  return (
    <button type="button" className="care-method care-method-voice" disabled={disabled} aria-pressed={listening}
      onClick={async () => {
        if (listening) { recognition.current?.stop(); return; }
        const Speech = getRecognition();
        if (!Speech || !await consent({
          title: "使用语音输入？",
          message: <>
            <p>语音由浏览器提供的识别服务处理。</p>
            <p>识别后的文字会放入输入框，可先核对再整理。</p>
          </>,
          confirmText: "开始语音输入",
        })) return;
        const session = new Speech();
        recognition.current = session;
        session.lang = "zh-CN";
        session.interimResults = false;
        session.onresult = (event) => {
          const transcript = Array.from(event.results, (item) => item[0]?.transcript ?? "").join("").trim();
          if (transcript) onTranscript(transcript);
        };
        const finish = () => { setListening(false); onListeningChange(false); };
        session.onend = finish;
        session.onerror = () => { finish(); toast.error("语音输入未完成，可继续手动输入。"); };
        try { session.start(); setListening(true); onListeningChange(true); }
        catch { toast.error("暂时无法打开语音输入"); }
      }}>
      {listening ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
      {listening ? "说完了" : "直接说一说"}
    </button>
  );
}
