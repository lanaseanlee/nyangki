// 냥키 계정: Firebase 로그인 + Firestore 저장 + (켜져 있으면) Gemini. `npm run build` → ../src-pwa/cloud.js
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut, deleteUser } from 'firebase/auth';
import { initializeFirestore, connectFirestoreEmulator, collection, doc, setDoc, getDoc, getDocs, deleteDoc, onSnapshot, query, where, documentId } from 'firebase/firestore';
import { getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';

export function start(cfg, onUser) {
  const app = initializeApp(cfg.firebase);
  const auth = getAuth(app); auth.languageCode = 'ko';
  const db = initializeFirestore(app, {});
  if (cfg.emulator) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8085); }
  onAuthStateChanged(auth, u => onUser(u && { uid: u.uid, email: u.email || '' }));
  const col = uid => collection(db, 'users', uid, 'data');
  const wrap = d => ({ id: d.id, metadata: d.metadata, data: () => { try { return JSON.parse(d.data().j); } catch { return {}; } } });
  const why = e => {
    const s = e?.customErrorData?.status, m = String(e?.message || '');
    return e?.code === 'slow' ? 'slow' : e?.name === 'AbortError' || /abort/i.test(m) ? 'cancelled' : s === 429 || /quota|\b429\b/i.test(m) ? 'rate_limited' : /app ?check/i.test(m) ? 'app_check' : s === 401 || s === 403 || /config not found/i.test(m) ? 'cloud_ai_off' : /blocked|SAFETY|PROHIBITED/i.test(m) ? 'refused' : 'network';
  };
  const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(b); });
  // 무료 한도에 걸리거나 대답이 늦으면 다음 모델로 넘어간다. 안된 모델은 5분 쉬게 한다
  const rest = {}; let ai = null;
  const FIRST = cfg.firstWait || 5e4;
  async function once(name, parts, o, last) {
    const ctl = new AbortController(), stop = () => ctl.abort(); let slow = false, all = '', end = '';
    if (o.signal?.aborted) throw { name: 'AbortError' }; o.signal?.addEventListener('abort', stop);
    const t = last ? 0 : setTimeout(() => { slow = true; stop(); }, FIRST);
    try {
      const r = await getGenerativeModel(ai, { model: name }).generateContentStream({ contents: [{ role: 'user', parts }] }, { signal: ctl.signal });
      r.response.catch(() => {});
      for await (const c of r.stream) { if (o.signal?.aborted) throw { name: 'AbortError' }; const x = c.text(); if (x) clearTimeout(t); all += x; end = c.candidates?.[0]?.finishReason || end; o.onText?.({ text: all }); }
      return { text: all, truncated: end === 'MAX_TOKENS' };
    } catch (e) { throw { code: slow && !o.signal?.aborted ? 'slow' : why(e), message: String(e?.message || ''), some: !!all }; }
    finally { clearTimeout(t); o.signal?.removeEventListener('abort', stop); }
  }
  async function sample(text, o = {}) {
    if (!ai) {                         // 앱 확인은 AI를 처음 쓸 때만 켠다(오프라인과 로그인에는 필요 없다)
      if (cfg.recaptchaKey) initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(cfg.recaptchaKey), isTokenAutoRefreshEnabled: false });
      ai = getAI(app, { backend: new GoogleAIBackend() });
    }
    const parts = [{ text }]; for (const i of o.images || []) parts.push({ inlineData: { mimeType: i.type || 'image/jpeg', data: await b64(i) } });
    const list = o.modelTier === 'complex' ? cfg.deep : cfg.fast, now = Date.now(), ready = list.filter(m => !(rest[m] > now)), go = ready.length ? ready : list; let err;
    for (let i = 0; i < go.length; i++) {
      try { return await once(go[i], parts, o, i === go.length - 1); }
      catch (e) { err = e; if (e.some || !/^(slow|rate_limited|network)$/.test(e.code)) break; rest[go[i]] = Date.now() + 3e5; }
    }
    throw { ...err, code: err.code === 'slow' ? 'network' : err.code };
  }
  return {
    google: () => signInWithPopup(auth, new GoogleAuthProvider()),
    login: (e, p) => signInWithEmailAndPassword(auth, e, p), join: (e, p) => createUserWithEmailAndPassword(auth, e, p),
    reset: e => sendPasswordResetEmail(auth, e), logout: () => signOut(auth),
    fresh: () => Date.now() - Date.parse(auth.currentUser?.metadata.lastSignInTime || 0) < 24e4,
    async remove() { const u = auth.currentUser; for (const d of (await getDocs(col(u.uid))).docs) await deleteDoc(d.ref); await deleteUser(u); },
    collection: uid => ({
      get: async k => { const d = await getDoc(doc(col(uid), k)); return d.exists() ? JSON.parse(d.data().j) : null; }, del: k => deleteDoc(doc(col(uid), k)),
      doc: k => ({ set: v => setDoc(doc(col(uid), k), { j: JSON.stringify(v) }) }),
      onSnapshot: (f, no) => onSnapshot(query(col(uid), where(documentId(), '<', 'zimg')), { includeMetadataChanges: true }, s => f({ metadata: s.metadata, docs: s.docs.map(wrap), docChanges: () => s.docChanges().map(c => ({ type: c.type, doc: wrap(c.doc) })) }), no),
    }),
    sample: cfg.fast?.length ? sample : null,
  };
}
