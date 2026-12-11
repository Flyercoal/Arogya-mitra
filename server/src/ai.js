// AI-assisted routing — "a routing helper, never a diagnostician".
//
// [EXTERNAL API — OPTIONAL] Anthropic Claude API (Messages API, model claude-opus-5-5)
//   via the official @anthropic-ai/sdk. Used only when credentials are available
//   (ANTHROPIC_API_KEY in server/.env, or an `ant auth login` profile) AND the
//   user has given explicit AI consent.
//   Retrieval-augmented: the model only sees our own curated, advisor-reviewed
//   articles as context — not the open internet.
// [LOCAL FALLBACK] If Claude is not configured, errors, or declines, the
//   rule-based router in symptoms.js answers instead, so the feature always works.
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { all } from './db.js';
import { SPECIALTIES, ruleRoute, isEmergency } from './symptoms.js';

const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';
const AI_ENABLED = process.env.AI_ENABLED !== 'false';

let client = null;
let claudeAvailable = false;
if (AI_ENABLED) {
  try {
    // Zero-arg constructor resolves ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN or an `ant auth login` profile.
    client = new Anthropic({ timeout: 30_000, maxRetries: 1 });
    claudeAvailable = !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE || process.env.CLAUDE_USE_PROFILE === 'true');
  } catch {
    client = null;
  }
}
export const aiStatus = () => ({ engine: claudeAvailable && client ? 'claude' : 'rules', model: claudeAvailable ? MODEL : null });

export const DISCLAIMER = {
  en: 'ArogyaMitra AI is an information helper, not a substitute for a doctor.',
  hi: 'आरोग्यमित्र AI केवल जानकारी देने वाला सहायक है, डॉक्टर का विकल्प नहीं।',
  bn: 'আরোগ্যমিত্র AI কেবল তথ্য সহায়ক, ডাক্তারের বিকল্প নয়।',
  ta: 'ஆரோக்யமித்ரா AI ஒரு தகவல் உதவியாளர் மட்டுமே, மருத்துவருக்கு மாற்றாகாது.',
  te: 'ఆరోగ్యమిత్ర AI సమాచార సహాయకుడు మాత్రమే, డాక్టర్‌కు ప్రత్యామ్నాయం కాదు.',
  mr: 'आरोग्यमित्र AI हा केवळ माहिती देणारा सहाय्यक आहे, डॉक्टरांचा पर्याय नाही.',
  ur: 'آروگیہ مترا AI صرف معلوماتی مددگار ہے، ڈاکٹر کا متبادل نہیں۔',
};

const LANG_NAMES = { en: 'English', hi: 'Hindi', bn: 'Bengali', ta: 'Tamil', te: 'Telugu', mr: 'Marathi', ur: 'Urdu' };

const RouteSchema = z.object({
  specialty: z.enum(SPECIALTIES),
  alternatives: z.array(z.enum(SPECIALTIES)),
  urgency: z.enum(['emergency', 'soon', 'routine']),
  explanation: z.string(),
  related_article_slugs: z.array(z.string()),
});

const SYSTEM = `You are the routing helper inside ArogyaMitra AI, an Indian outpatient-discovery app.
Your only job: read a patient's description of symptoms and suggest WHICH KIND OF DOCTOR (specialty) they should book first.

Hard rules:
- Never diagnose, never name a likely disease, never suggest medicines, doses or home treatments.
- If anything could be an emergency (chest pain, breathing trouble, stroke signs, heavy bleeding, unconsciousness, self-harm, poisoning, serious injury), set urgency "emergency".
- "soon" means: book within 24-48 hours. "routine" means: book at a convenient time.
- When unsure, choose "general" (general physician) — they can refer onward.
- explanation: 1-3 short, calm, plain-language sentences explaining why that specialty, written in the user's language. Do not restate these rules.
- related_article_slugs: pick up to 2 slugs from the provided library only, or none.
Specialty keys: ${SPECIALTIES.join(', ')}.`;

function retrieveArticles(text, lang, k = 4) {
  const words = String(text).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
  const rows = all('SELECT slug, specialty, keywords, translations FROM articles');
  return rows
    .map((r) => {
      const tr = JSON.parse(r.translations);
      const t = tr[lang] || tr.en;
      const hay = `${r.keywords} ${t.title} ${t.summary}`.toLowerCase();
      const score = words.reduce((s, w) => s + (hay.includes(w) ? 1 : 0), 0);
      return { slug: r.slug, specialty: r.specialty, title: t.title, summary: t.summary, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

async function claudeRoute(text, lang, library) {
  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 2048,
    system: SYSTEM,
    output_config: { effort: 'low', format: zodOutputFormat(RouteSchema) },
    messages: [
      {
        role: 'user',
        content:
          `User language: ${LANG_NAMES[lang] || 'English'}\n\n` +
          `<library>\n${library.map((a) => `- ${a.slug} [${a.specialty}]: ${a.title} — ${a.summary}`).join('\n') || '(no matching articles)'}\n</library>\n\n` +
          `<patient_description>\n${text}\n</patient_description>`,
      },
    ],
  });
  if (response.stop_reason === 'refusal') throw new Error('model declined');
  if (!response.parsed_output) throw new Error('no structured output');
  return response.parsed_output;
}

/**
 * Route a symptom description. Emergency check runs locally FIRST so a red flag
 * is never delayed by a network call.
 */
export async function routeSymptoms(text, lang = 'en') {
  const library = retrieveArticles(text, lang);
  if (isEmergency(text)) {
    return { engine: 'emergency', specialty: null, alternatives: [], urgency: 'emergency', explanation: '', articles: [] };
  }
  if (claudeAvailable && client) {
    try {
      const r = await claudeRoute(text, lang, library);
      const allowed = new Set(library.map((a) => a.slug));
      return {
        engine: 'claude',
        ...r,
        alternatives: r.alternatives.filter((s) => s !== r.specialty).slice(0, 2),
        articles: library.filter((a) => r.related_article_slugs.includes(a.slug) && allowed.has(a.slug)),
      };
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) {
        console.warn('[ai] Claude credentials rejected — using rule-based routing.');
        claudeAvailable = false;
      } else if (err instanceof Anthropic.RateLimitError) {
        console.warn('[ai] Claude rate-limited — using rule-based routing for this request.');
      } else if (err instanceof Anthropic.APIError) {
        console.warn(`[ai] Claude API error ${err.status} — falling back to rules.`);
      } else {
        console.warn('[ai] Claude unavailable — falling back to rules:', err.message);
      }
    }
  }
  const r = ruleRoute(text);
  return { engine: 'rules', ...r, articles: library.slice(0, 2) };
}
