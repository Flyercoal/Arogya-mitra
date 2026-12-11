// AI Doctor consultation — a talking, listening general-health helper.
//
// [EXTERNAL API — OPTIONAL] Groq (free tier, no card) — https://console.groq.com
//   • chat model (default openai/gpt-oss-120b): the conversation, in English or Hindi
//   • vision model (default qwen/qwen3.8-27b): optional face photo → general wellness cues
//   • Whisper (whisper-large-v3): the patient's voice → text
//   Enabled when GROQ_API_KEY is set. Without it the page still works with the
//   rule-based symptom router (no free conversation, no face check).
// [FREE, NO KEY] Microsoft Edge read-aloud neural voices (via msedge-tts) for natural
//   Indian-English and Hindi speech, with word timings for the 3D face's lip-sync.
//
// Safety: an information helper, never a diagnosis. Emergency words are checked
// locally on every message BEFORE any AI call and always answer "call 112".
// Photos and voice recordings are processed in memory and never stored.
import { createRequire } from 'node:module';
import { SPECIALTIES, isEmergency, ruleRoute } from './symptoms.js';

const require = createRequire(import.meta.url);
const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');

const GROQ_KEY = process.env.GROQ_API_KEY;
const CHAT_MODEL = process.env.GROQ_CHAT_MODEL || 'openai/gpt-oss-120b';
const VISION_MODEL = process.env.GROQ_VISION_MODEL || 'qwen/qwen3.8-27b';
const WHISPER_MODEL = process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3';
const GROQ = 'https://api.groq.com/openai/v1';

const SIMLI_KEY = (process.env.SIMLI_API_KEY || '').trim();
export const consultStatus = () => ({ ai: !!GROQ_KEY, engine: GROQ_KEY ? 'groq' : 'rules', face: SIMLI_KEY ? 'simli' : '3d' });

// The two doctors: 3D model (served by the website) + English / Hindi neural voices.
export const DOCTORS = {
  priya: {
    name: 'Dr. Priya',
    avatar: {
      url: '/avatars/avaturn.glb', body: 'F', avatarMood: 'happy', lipsyncLang: 'en',
      retarget: {
        Hips: { y: 0.03 }, Spine: { y: 0.02 }, Spine1: { y: 0.02, z: 0.01 }, Spine2: { y: 0.02, z: 0.01 },
        Neck: { z: 0.02, y: 0.01 }, Head: { z: 0.02 }, LeftShoulder: { rx: -0.5 }, RightShoulder: { rx: -0.5 }, scaleToHipsLevel: 1.0,
      },
      baseline: { headRotateX: -0.05, eyeBlinkLeft: 0.15, eyeBlinkRight: 0.15 },
      view: { cameraDistance: -0.3, cameraY: -0.08 },
    },
    voices: { en: 'en-IN-NeerjaExpressiveNeural|-3%|+0Hz', hi: 'hi-IN-SwaraNeural|-4%|+0Hz' },
    poster: '/img/faces/priya.jpg', // the Simli face's own still
    simli_face: '8b1a04c8-b548-452f-bf7f-04907ea9720f', // Simli preset "Lina"
  },
  arjun: {
    name: 'Dr. Arjun',
    avatar: {
      url: '/avatars/avatarsdk.glb', body: 'M', avatarMood: 'neutral', lipsyncLang: 'en',
      retarget: {
        Neck: { z: -0.01, rx: -0.15 }, Neck1: { z: -0.01, rx: -0.15 }, Neck2: { z: -0.01, rx: -0.15 },
        LeftShoulder: { rz: -0.3 }, RightShoulder: { rz: 0.3 }, scaleToEyesLevel: 1.0, origin: { y: -0.1 },
      },
      baseline: { headRotateX: -0.04, eyeBlinkLeft: 0.05, eyeBlinkRight: 0.05 },
      view: { cameraDistance: -0.3, cameraY: 0.22 },
    },
    voices: { en: 'en-IN-PrabhatNeural|-2%|+2Hz', hi: 'hi-IN-MadhurNeural|-3%|+2Hz' },
    poster: '/img/faces/arjun.jpg',
    simli_face: '99767950-9d68-4783-a305-9118006d3363', // Simli preset "Mateo"
  },
};
export const ALLOWED_VOICES = new Set(Object.values(DOCTORS).flatMap((d) => Object.values(d.voices)));

export const CONSULT_DISCLAIMER = {
  en: 'AI health helper, not a doctor. It cannot diagnose. For emergencies call 112.',
  hi: 'यह AI स्वास्थ्य सहायक है, डॉक्टर नहीं। यह बीमारी की पुष्टि नहीं कर सकता। आपात स्थिति में 112 पर कॉल करें।',
};

const EMERGENCY_REPLY = {
  en: 'What you describe could be an emergency. Please call 112 right now, or go to the nearest hospital. Do not wait.',
  hi: 'आप जो बता रहे हैं वह आपात स्थिति हो सकती है। कृपया अभी 112 पर कॉल करें या नज़दीकी अस्पताल जाएँ। इंतज़ार न करें।',
};

// ---------------------------------------------------------------- Groq helpers
async function groq(path, body, timeoutMs = 45_000) {
  const res = await fetch(`${GROQ}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${GROQ_KEY}`, ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) },
    body: body instanceof FormData ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Groq ${res.status}: ${data?.error?.message || 'error'}`);
  return data;
}

async function chatJson(model, messages, { temperature = 0.4, maxTokens = 1500 } = {}) {
  const extra = model.includes('gpt-oss') ? { reasoning_effort: 'low' } : {};
  const data = await groq('/chat/completions', {
    model, messages, temperature, max_tokens: maxTokens, response_format: { type: 'json_object' }, ...extra,
  });
  const text = data.choices?.[0]?.message?.content || '';
  try { return JSON.parse(text); } catch { throw new Error('AI reply was not valid JSON'); }
}

const str = (v, max = 600) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
// Safety net: remedies must be household care only, so drop anything that names a medicine.
const DRUG_RE = /paracetamol|acetaminophen|ibuprofen|aspirin|diclofenac|nimesulide|crocin|dolo|calpol|combiflam|antibiotic|amoxicillin|azithromycin|cetirizine|antacid|tablet|capsule|syrup|injection|\bmg\b|painkiller|पैरासिटामोल|गोली|दवा|टैबलेट|सिरप|इंजेक्शन|एंटीबायोटिक/i;
export const safeRemedies = (list) => list.filter((x) => !DRUG_RE.test(x));
const strList = (v, n = 6) => (Array.isArray(v) ? v.map((x) => str(x, 240)).filter(Boolean).slice(0, n) : []);

// ---------------------------------------------------------------- conversation
const SYSTEM = (lang) => `You are "ArogyaMitra AI Doctor", a warm, calm general-health helper in an Indian health app, speaking out loud with a patient.
Reply language: ${lang === 'hi' ? 'simple everyday Hindi in Devanagari script (common English medical words are fine)' : 'simple Indian English'}.

How to talk:
- Your reply is SPOKEN by a voice, so keep it short: 1-3 short sentences, no lists, no markdown, no emojis.
- First understand the problem. Ask ONE short follow-up question at a time (for example: how long, how severe, fever, age, other symptoms). Ask at most 3 follow-up questions in total, then give advice.
- When you give advice (stage "advice"), the spoken reply briefly sums up, says what may commonly cause such symptoms, and that the details are on screen.

Hard safety rules:
- You are an AI, not a doctor. Never claim a diagnosis or certainty. Use words like "often", "can be", "commonly linked to".
- Never name or suggest any medicine, tablet, syrup, painkiller or fever reducer (not even paracetamol), antibiotics, injections or doses, in reply or in remedies. Only household and lifestyle care. Never tell anyone to stop their current medicines.
- Home remedies must be safe, simple household measures (rest, fluids, ORS, warm salt-water gargle, steam, light food, cold compress, etc.).
- Children under 5, pregnancy, people over 65, or symptoms lasting more than 3 days: advise seeing a doctor soon (urgency "soon" at least).
- Possible emergency (chest pain, breathing trouble, fainting, stroke signs, heavy bleeding, seizures, poisoning, suicidal thoughts, severe injury): urgency "emergency", tell them to call 112 now.
- If the patient asks about something unrelated to health, gently bring the talk back to their health.
- If a face check note is given, it is only a rough look at a photo; mention it only if it is relevant, gently, and never as a diagnosis.

Always answer with ONLY this JSON object:
{"reply": string, "stage": "asking" | "advice", "urgency": "emergency" | "soon" | "routine",
 "specialty": one of [${SPECIALTIES.join(', ')}],
 "possible_causes": [string], "remedies": [string], "red_flags": [string], "see_doctor_when": string}
While stage is "asking", the lists may be empty. In "advice": 2-4 possible_causes, 3-6 remedies, 2-5 red_flags (warning signs that mean see a doctor or call 112).`;

/**
 * history: [{role: 'patient'|'doctor', text}] — oldest first, latest patient message last.
 * Returns the doctor's next turn.
 */
export async function consultTurn(history, lang = 'en', face = null) {
  const L = lang === 'hi' ? 'hi' : 'en';
  const patientText = history.filter((m) => m.role === 'patient').map((m) => m.text).join(' \n');
  const last = history.filter((m) => m.role === 'patient').at(-1)?.text || '';

  // Red flags are checked locally first, so an emergency is never delayed by a network call.
  if (isEmergency(last)) {
    return {
      engine: 'emergency', reply: EMERGENCY_REPLY[L], stage: 'advice', urgency: 'emergency', specialty: null,
      possible_causes: [], remedies: [], red_flags: [], see_doctor_when: EMERGENCY_REPLY[L],
    };
  }

  if (GROQ_KEY) {
    const askedSoFar = history.filter((m) => m.role === 'doctor').length;
    const messages = [
      { role: 'system', content: SYSTEM(L) },
      ...(face?.summary ? [{ role: 'system', content: `Face check note (rough, from a photo, not a diagnosis): ${str(face.summary, 400)}` }] : []),
      ...history.slice(-16).map((m) => ({ role: m.role === 'doctor' ? 'assistant' : 'user', content: str(m.text, 1000) })),
      ...(askedSoFar >= 4 ? [{ role: 'system', content: 'You have asked enough questions. Give your advice now (stage "advice").' }] : []),
    ];
    try {
      const r = await chatJson(CHAT_MODEL, messages);
      const out = {
        engine: 'groq',
        reply: str(r.reply, 700),
        stage: r.stage === 'advice' ? 'advice' : 'asking',
        urgency: ['emergency', 'soon', 'routine'].includes(r.urgency) ? r.urgency : 'routine',
        specialty: SPECIALTIES.includes(r.specialty) ? r.specialty : 'general',
        possible_causes: strList(r.possible_causes, 4),
        remedies: safeRemedies(strList(r.remedies, 8)).slice(0, 6),
        red_flags: strList(r.red_flags, 5),
        see_doctor_when: str(r.see_doctor_when, 400),
      };
      if (!out.reply) throw new Error('empty reply');
      if (out.urgency === 'emergency') out.stage = 'advice';
      return out;
    } catch (e) {
      console.warn('[consult] Groq chat failed, using rules:', e.message);
    }
  }

  // Rule-based fallback: no conversation, just the right kind of doctor.
  const r = ruleRoute(patientText);
  return {
    engine: 'rules',
    reply: L === 'hi'
      ? `मैं अभी पूरी बातचीत नहीं कर सकती। आपके लक्षणों के अनुसार ${r.specialty === 'general' ? 'जनरल फ़िज़िशियन' : 'विशेषज्ञ डॉक्टर'} को दिखाना ठीक रहेगा। नीचे पास के डॉक्टर देखें।`
      : `I can't hold a full conversation right now. From what you said, ${r.explanation || 'a general physician is a good first doctor to see.'} See nearby doctors below.`,
    stage: 'advice', urgency: r.urgency, specialty: r.specialty,
    possible_causes: [], remedies: [], red_flags: [], see_doctor_when: '',
  };
}

// ---------------------------------------------------------------- face check
export async function faceCheck(dataUrl, lang = 'en') {
  if (!GROQ_KEY) throw new Error('not configured');
  const prompt = `Look at this photo taken by a patient for a general wellness check in a health app.
First decide if a clear human face is visible. Then describe ONLY visible, non-specific wellness cues
(for example: looks tired, eyes look red or puffy, skin looks pale or flushed, lips look dry, visible rash or swelling),
in cautious words ("looks", "may"). Never name a disease, never diagnose, never comment on attractiveness, age, gender, race or identity.
Write in ${lang === 'hi' ? 'simple Hindi (Devanagari)' : 'simple English'}.
Answer ONLY as JSON: {"face_seen": boolean, "image_ok": boolean, "observations": [string], "summary": string}
image_ok is false if the photo is too dark, blurry or the face is too small. Keep observations to at most 4 short items.`;
  const r = await chatJson(VISION_MODEL, [{ role: 'user', content: [
    { type: 'text', text: prompt },
    { type: 'image_url', image_url: { url: dataUrl } },
  ] }], { temperature: 0.2, maxTokens: 600 });
  return {
    face_seen: !!r.face_seen,
    image_ok: r.image_ok !== false,
    observations: strList(r.observations, 4),
    summary: str(r.summary, 400),
  };
}

// ---------------------------------------------------------------- speech → text
export async function transcribe(buffer, mime = 'audio/webm', lang = 'en') {
  if (!GROQ_KEY) throw new Error('not configured');
  const ext = mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac') ? 'm4a'
    : mime.includes('mpeg') || mime.includes('mp3') ? 'mp3'
      : mime.includes('ogg') ? 'ogg' : mime.includes('wav') ? 'wav' : 'webm';
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mime }), `speech.${ext}`);
  form.append('model', WHISPER_MODEL);
  form.append('language', lang === 'hi' ? 'hi' : 'en');
  form.append('temperature', '0');
  const data = await groq('/audio/transcriptions', form, 60_000);
  return str(data.text, 2000);
}

// ---------------------------------------------------------------- text → speech
function parseVoice(spec) {
  const [name, rate, pitch] = `${spec}||`.split('|');
  return { name, rate: rate || '+0%', pitch: pitch || '+0Hz' };
}

/** Make written text sound natural when read aloud. */
export function speakable(text) {
  return String(text)
    .replace(/[*_`#>]+/g, '')
    .replace(/\s+[—–-]\s+/g, ', ')
    .replace(/\.{3,}|…/g, ', ')
    .replace(/\be\.g\./gi, 'for example')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const TTS_CACHE = new Map(); // small LRU: the greeting and common lines are reused
async function synthesizeOnce(text, voice) {
  const { name, rate, pitch } = parseVoice(voice);
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(name, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, { wordBoundaryEnabled: true });
    const { audioStream, metadataStream } = tts.toStream(speakable(text), { rate, pitch });
    const chunks = [];
    const words = [], wtimes = [], wdurations = [];
    metadataStream?.on('data', (d) => {
      try {
        for (const m of JSON.parse(d.toString()).Metadata || []) {
          if (m.Type !== 'WordBoundary') continue;
          words.push(m.Data.text.Text);
          wtimes.push(m.Data.Offset / 10_000); // 100-ns units → ms
          wdurations.push(m.Data.Duration / 10_000);
        }
      } catch { /* partial chunk */ }
    });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('voice service timed out')), 20_000);
      audioStream.on('data', (c) => chunks.push(c));
      audioStream.on('end', () => { clearTimeout(timer); resolve(); });
      audioStream.on('error', (e) => { clearTimeout(timer); reject(e); });
    });
    await new Promise((r) => setTimeout(r, 30)); // let the last metadata chunk arrive
    const audio = Buffer.concat(chunks);
    if (!audio.length) throw new Error('empty audio');
    return { audio: audio.toString('base64'), words, wtimes, wdurations };
  } finally {
    try { tts.close(); } catch { /* already closed */ }
  }
}

export async function synthesize(text, voice) {
  const key = `${voice}|${text}`;
  if (TTS_CACHE.has(key)) {
    const v = TTS_CACHE.get(key);
    TTS_CACHE.delete(key);
    TTS_CACHE.set(key, v);
    return v;
  }
  let result;
  try { result = await synthesizeOnce(text, voice); } catch { result = await synthesizeOnce(text, voice); } // one retry
  TTS_CACHE.set(key, result);
  while (TTS_CACHE.size > 60) TTS_CACHE.delete(TTS_CACHE.keys().next().value);
  return result;
}

// ---------------------------------------------------------------- photo-real face (Simli)
/** Short-lived Simli session token; the API key never leaves the server. */
export async function simliToken(doctorId) {
  if (!SIMLI_KEY) throw new Error('not configured');
  const doc = DOCTORS[doctorId];
  if (!doc) throw new Error('unknown doctor');
  const faceId = (process.env[`SIMLI_FACE_${doctorId.toUpperCase()}`] || '').trim() || doc.simli_face;
  const r = await fetch('https://api.simli.ai/compose/token', {
    method: 'POST',
    headers: { 'x-simli-api-key': SIMLI_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ faceId, handleSilence: true, maxSessionLength: 1200, maxIdleTime: 180 }),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`Simli ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return (await r.json()).session_token;
}
