// Microphone recorder that stops by itself when the patient stops talking.
// Adapted from the AI Interview Coach project (MediaRecorder + level meter).
import { ApiError, getToken } from '../api.js';

const SPEECH_LEVEL = 10;   // 0-255 average level that counts as talking
const SILENCE_MS = 1600;   // stop after this much quiet once speech was heard
const MIN_SPEECH_MS = 600;
const MAX_MS = 45_000;

export class Recorder {
  constructor() { this.stream = null; this.rec = null; this.ctx = null; this.raf = 0; }

  /** Starts recording; resolves with an audio Blob (or null if nothing was said). */
  async record(onLevel) {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';
    this.rec = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined);
    const chunks = [];
    this.rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);

    this.ctx = new AudioContext();
    const analyser = this.ctx.createAnalyser();
    analyser.fftSize = 512;
    this.ctx.createMediaStreamSource(this.stream).connect(analyser);
    const buf = new Uint8Array(analyser.frequencyBinCount);

    let spoken = 0, quietSince = 0, last = performance.now();
    const started = last;
    const done = new Promise((resolve) => {
      this.rec.onstop = () => {
        this.cleanup();
        resolve(spoken >= MIN_SPEECH_MS && chunks.length ? new Blob(chunks, { type: this.rec.mimeType || 'audio/webm' }) : null);
      };
    });
    const tick = () => {
      if (!this.rec || this.rec.state !== 'recording') return;
      analyser.getByteFrequencyData(buf);
      const level = buf.reduce((a, b) => a + b, 0) / buf.length;
      const now = performance.now();
      onLevel?.(Math.min(1, level / 60));
      if (level > SPEECH_LEVEL) { spoken += now - last; quietSince = 0; }
      else if (!quietSince) quietSince = now;
      last = now;
      if ((spoken >= MIN_SPEECH_MS && quietSince && now - quietSince > SILENCE_MS) || now - started > MAX_MS) return this.stop();
      this.raf = requestAnimationFrame(tick);
    };
    this.rec.start(250);
    this.raf = requestAnimationFrame(tick);
    return done;
  }

  stop() { if (this.rec?.state === 'recording') this.rec.stop(); }

  cleanup() {
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close().catch(() => {});
    this.stream = null; this.ctx = null;
  }
}

/** Send the recording to the server's speech-to-text. */
export async function transcribeBlob(blob, lang) {
  const res = await fetch(`/api/consult/transcribe?lang=${lang}&consent=true`, {
    method: 'POST',
    headers: { 'Content-Type': blob.type.split(';')[0] || 'audio/webm', Authorization: `Bearer ${getToken()}` },
    body: blob,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || 'Could not hear that.', data);
  return data.text || '';
}
