import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { ErrorBox, Loading, useApi } from '../ui.jsx';
import { TTS_LOCALE, UI_LANGS } from '../i18n.js';

export default function Health() {
  const { t, lang } = useApp();
  const [params, setParams] = useSearchParams();
  const cat = params.get('category') || '';
  const [q, setQ] = useState('');
  const { data, error, loading } = useApi(`/articles?lang=${lang}${cat ? `&category=${cat}` : ''}`, [lang, cat]);
  const list = (data?.articles || []).filter((a) => !q || `${a.title} ${a.summary}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div className="eyebrow">{t('nav_health')}</div>
      <h1 style={{ fontSize: '2.2rem' }}>{t('health_info')}</h1>
      <p className="muted">{t('not_advice')}</p>
      <div className="row" style={{ margin: '1rem 0' }}>
        <input placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 320 }} />
        <div className="row tight" style={{ gap: '.3rem', flex: 3 }}>
          <button className={`chip`} style={{ border: 0, cursor: 'pointer', background: !cat ? 'var(--green)' : '', color: !cat ? '#fff' : '' }} onClick={() => setParams({})}>{t('all_topics')}</button>
          {data?.categories.map((c) => (
            <button key={c} className="chip" style={{ border: 0, cursor: 'pointer', background: cat === c ? 'var(--green)' : '', color: cat === c ? '#fff' : '' }} onClick={() => setParams({ category: c })}>{c.replace(/-/g, ' ')}</button>
          ))}
        </div>
      </div>
      <ErrorBox error={error} />
      {loading ? <Loading /> : (
        <div className="grid g3">
          {list.map((a) => (
            <Link key={a.slug} to={`/health/${a.slug}`} className={`card ${a.category === 'emergency' ? 'terra' : ''}`} style={{ textDecoration: 'none' }}>
              <div className="eyebrow" style={a.category === 'emergency' ? { color: '#fff' } : null}>{a.category.replace(/-/g, ' ')} · {a.read_minutes} {t('min_read')}</div>
              <h3>{a.title}</h3>
              <p className="small" style={{ margin: 0, opacity: 0.85 }}>{a.summary}</p>
              {a.lang !== lang && <div className="small muted" style={{ marginTop: '.4rem' }}>(English — translation coming)</div>}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

export function Article() {
  const { slug } = useParams();
  const { t, lang: uiLang } = useApp();
  const [lang, setLang] = useState(uiLang);
  const [big, setBig] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => { setLang(uiLang); }, [uiLang]);
  const { data, error, loading } = useApi(`/articles/${slug}?lang=${lang}`, [lang]);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  // Audio-only mode: Web Speech API (speech synthesis runs in the browser/OS, no external service).
  const speak = () => {
    const synth = window.speechSynthesis;
    if (!synth) return alert('Text-to-speech is not supported in this browser.');
    if (speaking) { synth.cancel(); setSpeaking(false); return; }
    const a = data.article;
    const u = new SpeechSynthesisUtterance(`${a.title}. ${a.body}`);
    u.lang = TTS_LOCALE[a.lang] || 'en-IN';
    const voice = synth.getVoices().find((v) => v.lang === u.lang) || synth.getVoices().find((v) => v.lang.startsWith(a.lang));
    if (voice) u.voice = voice;
    u.rate = 0.95;
    u.onend = () => setSpeaking(false);
    synth.speak(u);
    setSpeaking(true);
  };

  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const a = data.article;
  return (
    <article className={big ? 'prose-lg' : ''} style={{ maxWidth: 780, margin: '0 auto' }}>
      <Link to="/health" className="small">← {t('health_info')}</Link>
      <div className="eyebrow" style={{ marginTop: '1rem' }}>{a.category.replace(/-/g, ' ')} · {a.read_minutes} {t('min_read')}</div>
      <h1 style={{ fontSize: big ? '3rem' : '2.4rem' }}>{a.title}</h1>
      <p className="muted" style={{ fontSize: '1.15rem' }}><i>{a.summary}</i></p>
      <div className="row tight" style={{ gap: '.5rem', margin: '1rem 0 1.5rem' }}>
        <button className="btn terra sm" onClick={speak}>{speaking ? '⏹ ' + t('stop') : '🔊 ' + t('listen')}</button>
        <button className="btn ghost sm" onClick={() => setBig(!big)} aria-pressed={big}>{t('text_size')} {big ? 'A−' : 'A+'}</button>
        <select value={a.lang} onChange={(e) => { window.speechSynthesis?.cancel(); setSpeaking(false); setLang(e.target.value); }} style={{ width: 'auto' }} aria-label={t('language')}>
          {UI_LANGS.filter((l) => a.available_langs.includes(l.code)).map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
        </select>
      </div>
      <div className="article-body">{a.body.split('\n\n').map((p, i) => <p key={i}>{p}</p>)}</div>
      <div className="notice" style={{ marginTop: '2rem' }}>
        <b>{t('reviewed_by')}:</b> {a.reviewed_by}<br />{t('not_advice')} {t('emergency_banner')}
      </div>
      <div className="row tight" style={{ marginTop: '1rem', gap: '.5rem' }}>
        {a.specialty && <Link className="btn" to={`/find?specialty=${a.specialty}`}>{t('nav_find')} →</Link>}
        <Link className="btn ghost" to="/ai">{t('nav_ai')}</Link>
      </div>
    </article>
  );
}
