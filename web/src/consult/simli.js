// Photo-real doctor streamed by Simli (optional: needs SIMLI_API_KEY on the server).
// Adapted from the AI Interview Coach project. We send Simli the same neural-voice audio the
// 3D doctor uses; Simli lip-syncs a real human face to it and plays it in <video>/<audio>.
// It is audio-driven, so Hindi works too. Same speak()/stop() interface as Avatar.
import { api } from '../api.js';
import { splitSentences } from './avatar.js';

const SDK_URL = 'https://esm.sh/simli-client@3.2.0';
const CHUNK = 6000;      // bytes per sendAudioData call (whole PCM16 samples)
const LATENCY_MS = 350;  // rough delay between sending audio and the face speaking it

function base64ToArrayBuffer(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

/** Resample decoded speech to 16 kHz mono PCM16 (little-endian), the format Simli lip-syncs from. */
async function toPCM16(buffer, rate = 16000) {
  const offline = new OfflineAudioContext(1, Math.ceil(buffer.duration * rate), rate);
  const src = offline.createBufferSource();
  src.buffer = buffer;
  src.connect(offline.destination);
  src.start();
  const data = (await offline.startRendering()).getChannelData(0);
  const pcm = new Int16Array(data.length);
  for (let i = 0; i < data.length; i++) {
    const v = Math.max(-1, Math.min(1, data[i]));
    pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  return new Uint8Array(pcm.buffer);
}

export class SimliFace {
  constructor(video, audio) {
    this.video = video;
    this.audio = audio;
    this.client = null;
    this.ctx = new AudioContext();
    this.timers = [];
    this.finishCurrent = null;
    this.seq = 0;
  }

  get connected() { return !!this.client; }

  async connect(doctor) {
    await this.disconnect();
    const { SimliClient, LogLevel } = await import(/* @vite-ignore */ SDK_URL);
    const { session_token: token } = await api('/consult/simli-token', { method: 'POST', body: { doctor } });
    const client = new SimliClient(token, this.video, this.audio, null, LogLevel?.ERROR ?? 2, 'livekit');
    client.on?.('error', (detail) => console.warn('Simli error', detail));
    client.on?.('stop', () => { if (this.client === client) this.client = null; });
    await Promise.race([
      client.start().catch((e) => { throw e instanceof Error ? e : new Error(String(e)); }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Simli took too long to connect')), 45000)),
    ]);
    this.client = client;
  }

  async disconnect() {
    this.stop();
    const c = this.client;
    this.client = null;
    try { await c?.stop?.(); } catch { /* already closed */ }
    try { c?.close?.(); } catch { /* older SDKs */ }
  }

  /** Call inside a click: browsers only allow sound after a user gesture. */
  unlockAudio() {
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    this.audio.play?.().catch(() => {});
    this.video.play?.().catch(() => {});
  }

  stop() {
    this.seq++;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    try { this.client?.ClearBuffer?.(); } catch { /* nothing queued */ }
    const done = this.finishCurrent;
    this.finishCurrent = null;
    done?.();
  }

  dispose() { this.disconnect(); this.ctx.close().catch(() => {}); }

  /** Speak sentence by sentence: talking starts with the first sentence. Throws if the voice fails
   *  before anything was said (the caller then falls back). */
  async speak(text, voice, onWord) {
    this.stop();
    const mine = this.seq;
    const parts = splitSentences(text).map((p) => api('/consult/tts', { method: 'POST', body: { text: p, voice } }));
    parts.forEach((p) => p.catch(() => {}));
    let resolve;
    const done = new Promise((r) => { resolve = r; });
    this.finishCurrent = resolve;
    let playhead = 0; // when the audio sent so far will have finished playing (performance.now() ms)
    for (const [index, part] of parts.entries()) {
      let tts;
      try { tts = await part; } catch (error) {
        if (index === 0) { this.finishCurrent = null; throw error; }
        break;
      }
      if (mine !== this.seq || !this.client) return done;
      const buffer = await this.ctx.decodeAudioData(base64ToArrayBuffer(tts.audio));
      const pcm = await toPCM16(buffer);
      if (mine !== this.seq || !this.client) return done;
      for (let i = 0; i < pcm.length; i += CHUNK) this.client.sendAudioData(pcm.subarray(i, i + CHUNK));
      const now = performance.now();
      const start = Math.max(now + LATENCY_MS, playhead);
      playhead = start + buffer.duration * 1000;
      tts.words.forEach((w, i) => this.timers.push(setTimeout(() => onWord?.(`${w} `), start - now + tts.wtimes[i])));
    }
    this.timers.push(setTimeout(() => {
      if (this.finishCurrent === resolve) { this.finishCurrent = null; resolve(); }
    }, Math.max(0, playhead - performance.now()) + 250));
    return done;
  }
}
