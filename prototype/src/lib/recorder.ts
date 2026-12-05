/*
  Records a short voice note in the browser. Low bit rate speech, so two minutes is about
  half a megabyte and fits in the offline queue.
*/
import { useEffect, useRef, useState } from "react";

export const MAX_SECONDS = 120;
const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export type Recording = { blob: Blob; url: string; seconds: number };

export function useRecorder() {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<Recording | null>(null);
  const [error, setError] = useState<"" | "blocked" | "missing">("");
  const recorder = useRef<MediaRecorder | null>(null);
  const started = useRef(0);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      const s = Math.floor((Date.now() - started.current) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS) recorder.current?.stop();
    }, 500);
    return () => window.clearInterval(timer);
  }, [recording]);

  // Let go of the microphone and the preview when the screen closes.
  useEffect(
    () => () => {
      if (recorder.current?.state === "recording") recorder.current.stop();
    },
    [],
  );
  useEffect(() => () => void (result && URL.revokeObjectURL(result.url)), [result]);

  async function start() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return setError("missing");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      return setError("blocked");
    }
    const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 24_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: rec.mimeType || mimeType || "audio/webm" });
      setResult({ blob, url: URL.createObjectURL(blob), seconds: Math.min(MAX_SECONDS, Math.round((Date.now() - started.current) / 1000)) });
      setRecording(false);
    };
    recorder.current = rec;
    started.current = Date.now();
    setSeconds(0);
    setResult(null);
    rec.start(1000);
    setRecording(true);
  }

  const stop = () => recorder.current?.state === "recording" && recorder.current.stop();
  const clear = () => {
    stop();
    setResult(null);
    setSeconds(0);
  };

  return { recording, seconds, result, error, start, stop, clear };
}

/** A recording as the API takes it: `{ mimeType, data }` with the data in base64. */
export async function asUpload(blob: Blob) {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("The recording could not be read."));
    reader.readAsDataURL(blob);
  });
  return { mimeType: blob.type.split(";")[0] || "audio/webm", data };
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
