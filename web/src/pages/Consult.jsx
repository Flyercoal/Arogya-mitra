// AI Doctor: a photo-real (Simli) or 3D talking doctor that listens to symptoms (voice or text), can look at one
// camera photo, suggests safe home care, and points to verified clinics nearby.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { ClinicCard } from '../ui.jsx';
import { Avatar, audioBlocked, unlockAudio } from '../consult/avatar.js';
import { SimliFace } from '../consult/simli.js';
import { Recorder, transcribeBlob } from '../consult/recorder.js';

const GREETING = {
  priya: {
    en: "Hello, I'm Doctor Priya, your AI health assistant. Please tell me, what problem are you facing today?",
    hi: 'नमस्ते, मैं डॉक्टर प्रिया हूँ, आपकी AI स्वास्थ्य सहायक। बताइए, आज आपको क्या परेशानी है?',
  },
  arjun: {
    en: "Hello, I'm Doctor Arjun, your AI health assistant. Please tell me, what problem are you facing today?",
    hi: 'नमस्ते, मैं डॉक्टर अर्जुन हूँ, आपका AI स्वास्थ्य सहायक। बताइए, आज आपको क्या परेशानी है?',
  },
};

export default function Consult() {
  const { t, lang, user, location, locate, toast, refreshUser } = useApp();
  const [cfg, setCfg] = useState(null);
  const [doc, setDoc] = useState('priya');
  const [clang, setClang] = useState(lang === 'hi' ? 'hi' : 'en');
  const [agreed, setAgreed] = useState(!!user?.ai_consent);
  const [started, setStarted] = useState(false);
  const [avatarState, setAvatarState] = useState('loading'); // loading | ready | failed
  const [progress, setProgress] = useState(0);
  const [msgs, setMsgs] = useState([]);
  const [caption, setCaption] = useState('');
  const [phase, setPhase] = useState('idle'); // idle | speaking | listening | thinking
  const [level, setLevel] = useState(0);
  const [handsFree, setHandsFree] = useState(true);
  const [input, setInput] = useState('');
  const [advice, setAdvice] = useState(null);
  const [face, setFace] = useState(null);
  const [camOn, setCamOn] = useState(false);
  const [faceBusy, setFaceBusy] = useState(false);
  const [realFailed, setRealFailed] = useState(false); // Simli unavailable → 3D doctor
  const [realOn, setRealOn] = useState(false);         // Simli video is streaming

  const stageRef = useRef(null);
  const avatarRef = useRef(null);
  const simliRef = useRef(null);
  const spareVoice = useRef(null); // voice-only speaker while the 3D doctor is not loaded yet
  const simVideo = useRef(null);
  const simAudio = useRef(null);
  const recRef = useRef(null);
  const videoRef = useRef(null);
  const camStream = useRef(null);
  const msgsRef = useRef([]);
  // Id of the running consultation (0 = none). Async steps from an older start see a different id and stop,
  // so two greetings can never play over each other.
  const live = useRef(0);
  const sessions = useRef(0);
  const [soundOff, setSoundOff] = useState(false);
  const handsFreeRef = useRef(true);
  const endRef = useRef(null);
  const faceRef = useRef(null);
  const locRef = useRef(location);
  useEffect(() => { faceRef.current = face; }, [face]);
  useEffect(() => { locRef.current = location; }, [location]);

  useEffect(() => { api('/consult/config').then(setCfg).catch(() => setCfg({ ai: false, doctors: {} })); }, []);
  useEffect(() => { handsFreeRef.current = handsFree; }, [handsFree]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [msgs, phase]);

  // Photo-real face when the server has a Simli key; the 3D doctor is the fallback.
  const realMode = cfg?.face === 'simli' && !realFailed;

  // Load the 3D doctor whenever the chosen doctor changes (before Start, so audio can unlock on the click).
  useEffect(() => {
    const d = cfg?.doctors?.[doc];
    const node = stageRef.current;
    if (!d || !node) return;
    if (realMode) { setAvatarState('ready'); return; }
    let gone = false;
    const av = new Avatar();
    avatarRef.current = av;
    setAvatarState('loading');
    setProgress(0);
    av.mount(node, d.avatar, (p) => !gone && setProgress(p))
      .then(() => !gone && setAvatarState('ready'))
      .catch((e) => {
        console.warn('Avatar failed', e);
        try { av.head?.stop(); } catch { /* ignore */ }
        av.head = null; // voice still plays without the 3D face
        if (!gone) setAvatarState('failed');
      });
    return () => {
      gone = true;
      av.dispose();
      node.innerHTML = '';
      if (avatarRef.current === av) avatarRef.current = null;
    };
  }, [cfg, doc, realMode]);

  const stopCamera = useCallback(() => {
    camStream.current?.getTracks().forEach((tr) => tr.stop());
    camStream.current = null;
    setCamOn(false);
  }, []);

  useEffect(() => () => {
    live.current = 0; recRef.current?.stop(); stopCamera();
    simliRef.current?.dispose(); simliRef.current = null; // free Simli minutes when leaving the page
  }, [stopCamera]);

  const voice = cfg?.doctors?.[doc]?.voices?.[clang];

  const pushMsg = (m) => { msgsRef.current = [...msgsRef.current, m]; setMsgs(msgsRef.current); };

  const stopVoice = () => { simliRef.current?.stop(); avatarRef.current?.stop(); spareVoice.current?.stop(); };
  const fallbackVoice = () => avatarRef.current || (spareVoice.current ||= new Avatar());

  const say = async (text) => {
    const sess = live.current;
    setCaption('');
    setPhase('speaking');
    const onWord = (w) => setCaption((c) => c + w);
    try {
      const sim = simliRef.current;
      if (sim?.connected) {
        try { await sim.speak(text, voice, onWord); } catch (e) {
          console.warn('Simli speak failed, using 3D voice', e);
          await fallbackVoice().speak(text, voice, onWord);
        }
      } else {
        // The live face session ended (idle limit / free minutes): switch to the 3D doctor.
        if (sim && live.current === sess) { simliRef.current = null; sim.dispose(); setRealOn(false); setRealFailed(true); }
        const av = fallbackVoice();
        setTimeout(() => setSoundOff(audioBlocked()), 800); // browser still muting? show a "tap for sound" button
        await av.speak(text, voice, onWord);
      }
    } catch (e) { console.warn('speak failed', e); }
    if (live.current === sess) setPhase('idle');
  };

  const listen = async () => {
    const sess = live.current;
    if (!sess || phase === 'listening') return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast(t('consult_no_mic'), 'err'); setHandsFree(false); return; }
    stopVoice();
    const rec = new Recorder();
    recRef.current = rec;
    setPhase('listening');
    let blob;
    try { blob = await rec.record(setLevel); } catch {
      toast(t('consult_no_mic'), 'err'); setHandsFree(false); setPhase('idle'); return;
    } finally { setLevel(0); recRef.current = null; }
    if (live.current !== sess) return;
    if (!blob) { setPhase('idle'); return; }
    setPhase('thinking');
    try {
      const text = (await transcribeBlob(blob, clang)).trim();
      if (!text) { setPhase('idle'); toast(t('consult_not_heard'), 'err'); return; }
      await send(text);
    } catch (e) { toast(e.message, 'err'); setPhase('idle'); }
  };

  const send = async (text) => {
    const sess = live.current;
    if (!text.trim() || !sess) return;
    pushMsg({ role: 'patient', text: text.trim() });
    setInput('');
    setPhase('thinking');
    const loc = locRef.current;
    try {
      const r = await api('/consult/chat', {
        method: 'POST',
        body: { history: msgsRef.current, lang: clang, face: faceRef.current?.summary ? { summary: faceRef.current.summary } : null, lat: loc?.lat, lng: loc?.lng, consent: true },
      });
      if (live.current !== sess) return;
      pushMsg({ role: 'doctor', text: r.reply });
      if (r.stage === 'advice') setAdvice(r);
      await say(r.reply);
      if (live.current === sess && r.stage !== 'advice' && handsFreeRef.current) listen();
    } catch (e) {
      if (live.current !== sess) return;
      if (e.data?.need_consent) setAgreed(false);
      toast(e.message, 'err');
      setPhase('idle');
    }
  };

  /** Connect the photo-real face. On any failure switch to the 3D doctor (voice keeps working). */
  const connectReal = async () => {
    const sess = live.current;
    setPhase('connecting');
    try {
      await simliRef.current.connect(doc);
      if (live.current !== sess) return;
      simliRef.current.unlockAudio();
      setRealOn(true);
    } catch (e) {
      console.warn('Simli unavailable: ' + (e?.message || e));
      if (live.current !== sess) return;
      toast(`${t('consult_real_failed')} (${String(e?.message || e).slice(0, 80)})`, 'err');
      simliRef.current?.dispose(); simliRef.current = null;
      setRealOn(false); setRealFailed(true);
    }
  };

  const start = async () => {
    if (phase === 'connecting') return; // already starting
    // Must happen inside the click: browsers only allow sound after a user gesture.
    unlockAudio();
    avatarRef.current?.unlockAudio();
    if (realMode && !simliRef.current) simliRef.current = new SimliFace(simVideo.current, simAudio.current);
    simliRef.current?.unlockAudio();
    const sess = ++sessions.current;
    live.current = sess;
    msgsRef.current = [];
    setMsgs([]); setAdvice(null); setFace(null); setStarted(true);
    if (!user.ai_consent) refreshUser();
    if (!location) locate().catch(() => {});
    if (simliRef.current && !simliRef.current.connected) await connectReal();
    if (live.current !== sess) return;
    const hello = GREETING[doc][clang];
    pushMsg({ role: 'doctor', text: hello });
    await say(hello);
    if (live.current === sess && handsFreeRef.current) listen();
  };

  const end = (keepFace = false) => {
    live.current = 0;
    recRef.current?.stop();
    stopVoice();
    stopCamera();
    if (!keepFace) { simliRef.current?.disconnect(); setRealOn(false); }
    setStarted(false); setPhase('idle'); setCaption('');
  };

  const newConsult = () => { if (phase === 'connecting') return; end(true); setTimeout(start, 0); };

  const openCamera = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 } } });
      camStream.current = s;
      setCamOn(true);
      setTimeout(() => { if (videoRef.current) { videoRef.current.srcObject = s; videoRef.current.play().catch(() => {}); } }, 0);
    } catch { toast(t('consult_no_camera'), 'err'); }
  };

  const takePhoto = async () => {
    const v = videoRef.current;
    if (!v?.videoWidth) return;
    const w = Math.min(480, v.videoWidth);
    const h = Math.round((v.videoHeight / v.videoWidth) * w);
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    c.getContext('2d').drawImage(v, 0, 0, w, h);
    const image = c.toDataURL('image/jpeg', 0.8);
    stopCamera();
    setFaceBusy(true);
    try {
      const r = await api('/consult/face', { method: 'POST', body: { image, lang: clang, consent: true } });
      setFace(r);
      if (r.summary && live.current) {
        pushMsg({ role: 'doctor', text: r.summary });
        await say(r.summary);
      }
    } catch (e) { toast(e.message, 'err'); } finally { setFaceBusy(false); }
  };

  if (!user) {
    return (
      <div className="empty">
        <h2>{t('consult_title')}</h2>
        <p className="muted">{t('consult_login')}</p>
        <Link className="btn terra" to="/login?next=/consult">{t('nav_login')}</Link>
      </div>
    );
  }

  const doctors = cfg?.doctors || {};
  const busy = phase === 'thinking' || phase === 'speaking';

  return (
    <div className="consult">
      <div className="eyebrow">{t('nav_consult')} · {cfg?.ai ? t('consult_live_ai') : t('consult_basic')}</div>
      <h1 style={{ fontSize: '2.2rem', marginBottom: '.3rem' }}>{t('consult_title')}</h1>
      <p className="muted" style={{ marginTop: 0 }}>{t('consult_sub')}</p>

      <div className="consult-grid">
        <div className="consult-stage-wrap">
          <div className={`consult-stage ${phase}`}>
            <div ref={stageRef} className="consult-head" aria-label={doctors[doc]?.name} />
            {/* Photo-real doctor (Simli): still photo until the live video starts */}
            {realMode && !realOn && doctors[doc]?.poster && <img className="consult-real" src={doctors[doc].poster} alt={doctors[doc]?.name} />}
            <video ref={simVideo} className="consult-real" autoPlay playsInline muted hidden={!realOn} aria-label={doctors[doc]?.name} />
            <audio ref={simAudio} autoPlay hidden />
            {realOn && <div className="consult-badge">● LIVE</div>}
            {avatarState === 'loading' && <div className="consult-overlay"><span className="spinner" /> {t('consult_loading')} {progress ? `${progress}%` : ''}</div>}
            {avatarState === 'failed' && <div className="consult-overlay big">🩺<div className="small">{doctors[doc]?.name}</div></div>}
            {started && caption && <div className="consult-caption">{caption}</div>}
            {started && (
              <div className="consult-status">
                {phase === 'listening' && <><span className="mic-dot" style={{ transform: `scale(${1 + level})` }} /> {t('consult_listening')}</>}
                {phase === 'thinking' && <><span className="spinner" /> {t('consult_thinking')}</>}
                {phase === 'connecting' && <><span className="spinner" /> {t('consult_connecting')}</>}
                {phase === 'speaking' && <>🔊 {doctors[doc]?.name}</>}
              </div>
            )}
          </div>

          {started && (
            <div className="consult-controls">
              {phase === 'listening'
                ? <button className="btn terra mic" onClick={() => recRef.current?.stop()}>⏹ {t('consult_stop')}</button>
                : <button className="btn terra mic" onClick={listen} disabled={phase === 'thinking' || phase === 'connecting'}>🎙 {t('consult_speak')}</button>}
              {phase === 'speaking' && <button className="btn ghost" onClick={stopVoice}>{t('consult_skip')}</button>}
              {soundOff && <button className="btn" onClick={() => { unlockAudio(); avatarRef.current?.unlockAudio(); setSoundOff(false); }}>🔊 {t('consult_sound_on')}</button>}
              <label className="check small"><input type="checkbox" checked={handsFree} onChange={(e) => setHandsFree(e.target.checked)} /> {t('consult_handsfree')}</label>
            </div>
          )}
        </div>

        <div className="consult-side">
          {!started ? (
            <div className="card stack">
              <h3 style={{ margin: 0 }}>{t('consult_choose')}</h3>
              <div className="row" style={{ gap: '.5rem' }}>
                {Object.entries(doctors).map(([id, d]) => (
                  <button key={id} className={`chip-btn ${doc === id ? 'on' : ''}`} onClick={() => setDoc(id)}>
                    {id === 'priya' ? '👩‍⚕️' : '👨‍⚕️'} {d.name}
                  </button>
                ))}
              </div>
              <h3 style={{ margin: '.4rem 0 0' }}>{t('consult_lang')}</h3>
              <div className="row" style={{ gap: '.5rem' }}>
                <button className={`chip-btn ${clang === 'en' ? 'on' : ''}`} onClick={() => setClang('en')}>English</button>
                <button className={`chip-btn ${clang === 'hi' ? 'on' : ''}`} onClick={() => setClang('hi')}>हिन्दी</button>
              </div>
              <ul className="muted small" style={{ margin: 0, paddingLeft: '1.1rem' }}>
                <li>{t('consult_point1')}</li>
                <li>{t('consult_point2')}</li>
                <li>{t('consult_point3')}</li>
              </ul>
              {!user.ai_consent && (
                <label className="check small"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /> {t('consult_consent')}</label>
              )}
              <button className="btn terra" disabled={!cfg || !voice || (!agreed && !user.ai_consent) || avatarState === 'loading'} onClick={start}>
                {avatarState === 'loading' ? <><span className="spinner" /> {t('consult_loading')}</> : `▶ ${t('consult_start')}`}
              </button>
              <p className="small muted" style={{ margin: 0 }}>⚠️ {cfg?.disclaimer?.[clang]}</p>
            </div>
          ) : (
            <>
              <div className="card consult-chat">
                {msgs.map((m, i) => (
                  <div key={i} className={`bubble ${m.role}`}>
                    <div className="who">{m.role === 'doctor' ? doctors[doc]?.name : t('consult_you')}</div>
                    {m.text}
                  </div>
                ))}
                {phase === 'thinking' && <div className="bubble doctor"><span className="spinner" /></div>}
                <div ref={endRef} />
              </div>
              <form className="row consult-input" onSubmit={(e) => { e.preventDefault(); send(input); }}>
                <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={t('consult_type')} maxLength={1000} aria-label={t('consult_type')} disabled={phase === 'listening' || phase === 'connecting'} />
                <button className="btn" disabled={busy || !input.trim()} style={{ flex: 'initial' }}>{t('consult_send')}</button>
              </form>

              <div className="card">
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <b>📷 {t('consult_face')}</b>
                  {!camOn && <button className="btn ghost small-btn" onClick={openCamera} disabled={faceBusy || !cfg?.ai}>{faceBusy ? <span className="spinner" /> : t('consult_face_open')}</button>}
                </div>
                <p className="small muted" style={{ margin: '.3rem 0 0' }}>{t('consult_face_note')}</p>
                {camOn && (
                  <div className="stack" style={{ marginTop: '.6rem' }}>
                    <video ref={videoRef} className="consult-cam" playsInline muted />
                    <div className="row">
                      <button className="btn terra" onClick={takePhoto}>{t('consult_face_take')}</button>
                      <button className="btn ghost" onClick={stopCamera}>{t('cancel')}</button>
                    </div>
                  </div>
                )}
                {face && (
                  <div style={{ marginTop: '.6rem' }}>
                    {!face.image_ok && <p className="small" style={{ color: 'var(--terra)' }}>{t('consult_face_retry')}</p>}
                    {face.observations?.length > 0 && <ul className="small" style={{ margin: 0, paddingLeft: '1.1rem' }}>{face.observations.map((o, i) => <li key={i}>{o}</li>)}</ul>}
                  </div>
                )}
              </div>
              <div className="row">
                <button className="btn ghost" onClick={newConsult}>↻ {t('consult_new')}</button>
                <button className="btn ghost" onClick={() => end()}>✕ {t('consult_end')}</button>
              </div>
            </>
          )}
        </div>
      </div>

      {advice && advice.urgency === 'emergency' && (
        <div className="card terra section" role="alert">
          <h2>🚨 {t('ai_emergency')}</h2>
          <a className="btn" style={{ background: '#fff', color: 'var(--terra)', fontSize: '1.2rem' }} href="tel:112">📞 {t('call_112')}</a>
          <p className="small" style={{ marginBottom: 0 }}>{advice.disclaimer}</p>
        </div>
      )}

      {advice && advice.urgency !== 'emergency' && (
        <div className="section stack">
          <div className="card green">
            <div className="eyebrow" style={{ color: 'var(--mustard)' }}>{t('consult_advice')}</div>
            <p style={{ fontSize: '1.1rem' }}>{advice.reply}</p>
            <p className="small" style={{ opacity: 0.85 }}>{advice.urgency === 'soon' ? '⏱ ' + t('urgency_soon') : t('urgency_routine')}</p>
          </div>
          <div className="consult-advice-grid">
            {advice.possible_causes?.length > 0 && <AdviceList title={t('consult_causes')} items={advice.possible_causes} />}
            {advice.remedies?.length > 0 && <AdviceList title={'🏠 ' + t('consult_remedies')} items={advice.remedies} />}
            {advice.red_flags?.length > 0 && <AdviceList title={'⚠️ ' + t('consult_red_flags')} items={advice.red_flags} warn />}
            {advice.see_doctor_when && <div className="card"><h3>{t('consult_see_doctor')}</h3><p style={{ margin: 0 }}>{advice.see_doctor_when}</p></div>}
          </div>
          {advice.clinics?.length > 0 && (
            <>
              <h2 style={{ marginBottom: 0 }}>{t('consult_nearby')}</h2>
              {!location && <button className="btn ghost" onClick={() => locate().then(() => toast(t('consult_loc_ok'))).catch(() => toast(t('consult_loc_fail'), 'err'))}>📍 {t('consult_share_loc')}</button>}
              {advice.clinics.map((c) => <ClinicCard key={c.id} c={c} compact />)}
              {advice.specialty && <Link className="btn ghost" to={`/find?specialty=${advice.specialty}`}>{t('see_clinics')} →</Link>}
            </>
          )}
          <div className="notice"><b>⚠️ {advice.disclaimer}</b> {t('emergency_banner')}</div>
        </div>
      )}
    </div>
  );
}

function AdviceList({ title, items, warn }) {
  return (
    <div className={`card ${warn ? 'warn-card' : ''}`}>
      <h3>{title}</h3>
      <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </div>
  );
}
