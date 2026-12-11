// 3D talking doctor: TalkingHead (MIT, three.js) lip-synced to free neural voices.
// Adapted from the AI Interview Coach project. The library is loaded at run time from
// /vendor/talkinghead (see the importmap in index.html), so it is not part of the bundle.
import { api } from '../api.js';

// ---------- Devanagari -> Latin, so the English lip-sync engine can shape Hindi words ----------
const CONS = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'f', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'v',
  श: 'sh', ष: 'sh', स: 's', ह: 'h', ळ: 'l', 'क़': 'q', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f',
};
const VOWELS = { अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऑ: 'o', ऍ: 'e' };
const MATRAS = { 'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e' };
const VIRAMA = '्';
const NUKTA = '़';

export function transliterate(word) {
  const chars = [...word.normalize('NFC')];
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    let c = chars[i];
    if (chars[i + 1] === NUKTA) { c += NUKTA; i++; }
    if (CONS[c] !== undefined) {
      out += CONS[c];
      const next = chars[i + 1];
      if (MATRAS[next] !== undefined) { out += MATRAS[next]; i++; }
      else if (next === VIRAMA) i++;
      else if (i + 1 < chars.length && /[ऀ-ॿ]/.test(next)) out += 'a';
    } else if (VOWELS[c] !== undefined) out += VOWELS[c];
    else if (c === 'ं' || c === 'ँ') out += 'n';
    else if (c === 'ः') out += 'h';
    else if (!/[ऀ-ॿ]/.test(c)) out += c;
  }
  return out;
}

/** Split into sentences (also the Hindi full stop "।") so speech can start with the first one. */
export const splitSentences = (text) => String(text).trim().split(/(?<=[.?!।])\s+(?=\S)/).filter(Boolean);

// One audio engine for the whole page. Browsers keep it muted until the user taps, so it is
// resumed on the Start click and again on any later tap (the 3D doctor may finish loading after
// the click, e.g. when the photo-real face could not connect).
let sharedCtx = null;
export function audioCtx() {
  if (!sharedCtx || sharedCtx.state === 'closed') sharedCtx = new AudioContext();
  return sharedCtx;
}
export function unlockAudio() {
  const c = audioCtx();
  if (c.state !== 'running') c.resume().catch(() => {});
  return c;
}
export const audioBlocked = () => !!sharedCtx && sharedCtx.state !== 'running';
if (typeof window !== 'undefined') {
  const wake = () => { if (sharedCtx && sharedCtx.state !== 'running') sharedCtx.resume().catch(() => {}); };
  ['pointerdown', 'keydown', 'touchend'].forEach((ev) => window.addEventListener(ev, wake, { capture: true, passive: true }));
}

const ttsPart = (text, voice) => api('/consult/tts', { method: 'POST', body: { text, voice } });

function base64ToArrayBuffer(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

/** The 3D doctor. If WebGL / the model cannot load, speak() still plays the voice (no face). */
export class Avatar {
  constructor() {
    this.head = null;
    this.audioCtx = null;
    this.seq = 0;
    this.finishCurrent = null;
    this.current = null; // <audio> used when there is no 3D face
  }

  async mount(node, avatarConfig, onProgress) {
    const { TalkingHead } = await import(/* @vite-ignore */ '/vendor/talkinghead/talkinghead.mjs');
    this.head = new TalkingHead(node, {
      audioCtx: audioCtx(),
      lipsyncModules: ['en'],
      lipsyncLang: 'en',
      cameraView: 'upper',
      cameraRotateEnable: false,
      cameraZoomEnable: false,
      cameraPanEnable: false,
      modelFPS: 30,
      modelPixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
      avatarIdleEyeContact: 0.6,
      avatarSpeakingEyeContact: 0.85,
      lightAmbientIntensity: 2,
      lightDirectIntensity: 25,
    });
    this.audioCtx = this.head.audioCtx;
    this.onVisibility = () => (document.visibilityState === 'visible' ? this.head?.start() : this.head?.stop());
    document.addEventListener('visibilitychange', this.onVisibility);
    await this.head.showAvatar(avatarConfig, (ev) => {
      if (ev.lengthComputable && onProgress) onProgress(Math.round((ev.loaded / ev.total) * 100));
    });
    if (avatarConfig.view) this.head.setView('upper', avatarConfig.view);
  }

  /** Must run inside a click handler: browsers only allow sound after a user gesture. */
  unlockAudio() { this.audioCtx = unlockAudio(); }

  stop() {
    this.seq++;
    try { this.head?.stopSpeaking(); } catch { /* not speaking */ }
    window.speechSynthesis?.cancel();
    if (this.current) { this.current.pause(); this.current = null; }
    const done = this.finishCurrent;
    this.finishCurrent = null;
    done?.();
  }

  dispose() {
    this.stop();
    document.removeEventListener('visibilitychange', this.onVisibility);
    try { this.head?.stop(); } catch { /* ignore */ }
    this.head = null;
  }

  visemesFor(words, wtimes, wdurations) {
    const visemes = [], vtimes = [], vdurations = [];
    words.forEach((word, i) => {
      const latin = transliterate(word);
      if (!latin.trim()) return;
      const val = this.head.lipsyncWordsToVisemes(this.head.lipsyncPreProcessText(latin, 'en'), 'en');
      if (!val?.visemes?.length) return;
      const n = val.visemes.length;
      const total = val.times[n - 1] + val.durations[n - 1];
      const dur = Math.min(wdurations[i], n * 200);
      if (total <= 0) return;
      for (let j = 0; j < n; j++) {
        visemes.push(val.visemes[j]);
        vtimes.push(wtimes[i] + (val.times[j] / total) * dur);
        vdurations.push((val.durations[j] / total) * dur);
      }
    });
    return { visemes, vtimes, vdurations };
  }

  /** Speak text; resolves when finished or interrupted. onWord receives caption words. */
  async speak(text, voice, onWord) {
    this.stop();
    const mine = this.seq;
    const parts = splitSentences(text).map((p) => ttsPart(p, voice));
    parts.forEach((p) => p.catch(() => {}));
    if (!this.head) return this.speakAudioOnly(parts, mine, text, voice, onWord);
    if (this.audioCtx.state !== 'running') await Promise.race([this.audioCtx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 400))]);

    const hindi = voice.startsWith('hi-');
    let resolve;
    const done = new Promise((r) => { resolve = r; });
    let queued = 0;
    for (const part of parts) {
      let tts;
      try { tts = await part; } catch {
        if (mine !== this.seq) return;
        if (!queued) return this.browserSpeak(text, voice, onWord);
        break;
      }
      if (mine !== this.seq) return;
      const buffer = await this.audioCtx.decodeAudioData(base64ToArrayBuffer(tts.audio));
      if (mine !== this.seq) return;
      const clip = { audio: buffer, words: tts.words, wtimes: tts.wtimes, wdurations: tts.wdurations };
      if (hindi) Object.assign(clip, this.visemesFor(tts.words, tts.wtimes, tts.wdurations));
      if (!queued) this.finishCurrent = resolve;
      this.head.speakAudio(clip, { lipsyncLang: 'en' }, onWord);
      queued++;
    }
    if (!queued) return;
    this.head.speakMarker(() => {
      if (this.finishCurrent === resolve) { this.finishCurrent = null; resolve(); }
    });
    return done;
  }

  /** No 3D face: play the same neural voice through an <audio> element. */
  async speakAudioOnly(parts, mine, text, voice, onWord) {
    let said = 0;
    for (const part of parts) {
      let tts;
      try { tts = await part; } catch { if (!said) return this.browserSpeak(text, voice, onWord); break; }
      if (mine !== this.seq) return;
      onWord?.(tts.words.join(' ') + ' ');
      await new Promise((resolve) => {
        const a = new Audio(`data:audio/mpeg;base64,${tts.audio}`);
        this.current = a;
        this.finishCurrent = resolve;
        a.onended = a.onerror = () => { if (this.finishCurrent === resolve) this.finishCurrent = null; resolve(); };
        a.play().catch(() => resolve());
      });
      said++;
      if (mine !== this.seq) return;
    }
  }

  /** Last resort: the browser's own voice. */
  browserSpeak(text, voice, onWord) {
    return new Promise((resolve) => {
      const synth = window.speechSynthesis;
      if (!synth) return resolve();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = voice?.startsWith('hi-') ? 'hi-IN' : 'en-IN';
      // Some browsers never fire onend (no voice installed): give up after a reading-time guess.
      const guard = setTimeout(() => finish(), 3000 + text.split(/\s+/).length * 450);
      const finish = () => { clearTimeout(guard); if (this.finishCurrent === finish) this.finishCurrent = null; resolve(); };
      u.onend = u.onerror = finish;
      this.finishCurrent = finish;
      onWord?.(text);
      synth.speak(u);
    });
  }
}
