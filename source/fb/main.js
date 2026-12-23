// 냥키 계정: Firebase 로그인 + Firestore 저장 + (켜져 있으면) Gemini. `npm run build` → ../src-pwa/cloud.js
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut, deleteUser } from 'firebase/auth';
import { initializeFirestore, connectFirestoreEmulator, collection, doc, setDoc, getDocs, deleteDoc, onSnapshot } from 'firebase/firestore';
import { getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';

export function start(cfg, onUser) {
  const app = initializeApp(cfg.firebase);
  if (cfg.recaptchaKey) initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(cfg.recaptchaKey), isTokenAutoRefreshEnabled: true });
  const auth = getAuth(app); auth.languageCode = 'ko';
  const db = initializeFirestore(app, {});
  if (cfg.emulator) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8085); }
  onAuthStateChanged(auth, u => onUser(u && { uid: u.uid, email: u.email || '' }));
  const col = uid => collection(db, 'users', uid, 'data');
  const wrap = d => ({ id: d.id, metadata: d.metadata, data: () => { try { return JSON.parse(d.data().j); } catch { return {}; } } });
  const fail = e => {
    const s = e?.customErrorData?.status, m = String(e?.message || '');
    throw { code: e?.name === 'AbortError' || /abort/i.test(m) ? 'cancelled' : s === 429 || /quota|\b429\b/i.test(m) ? 'rate_limited' : s === 401 || s === 403 || /config not found/i.test(m) ? 'cloud_ai_off' : /blocked|SAFETY|PROHIBITED/i.test(m) ? 'refused' : 'network', message: m };
  };
  const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(b); });
  async function sample(text, o = {}) {
    try {
      const m = getGenerativeModel(getAI(app, { backend: new GoogleAIBackend() }), { model: cfg.model });
      const parts = [{ text }]; for (const i of o.images || []) parts.push({ inlineData: { mimeType: i.type || 'image/jpeg', data: await b64(i) } });
      const r = await m.generateContentStream({ contents: [{ role: 'user', parts }] }, o.signal ? { signal: o.signal } : undefined);
      let all = '', end = '';
      for await (const c of r.stream) { if (o.signal?.aborted) throw { name: 'AbortError' }; all += c.text(); end = c.candidates?.[0]?.finishReason || end; o.onText?.({ text: all }); }
      return { text: all, truncated: end === 'MAX_TOKENS' };
    } catch (e) { fail(e); }
  }
  return {
    google: () => signInWithPopup(auth, new GoogleAuthProvider()),
    login: (e, p) => signInWithEmailAndPassword(auth, e, p), join: (e, p) => createUserWithEmailAndPassword(auth, e, p),
    reset: e => sendPasswordResetEmail(auth, e), logout: () => signOut(auth),
    fresh: () => Date.now() - Date.parse(auth.currentUser?.metadata.lastSignInTime || 0) < 24e4,
    async remove() { const u = auth.currentUser; for (const d of (await getDocs(col(u.uid))).docs) await deleteDoc(d.ref); await deleteUser(u); },
    collection: uid => ({
      doc: k => ({ set: v => setDoc(doc(col(uid), k), { j: JSON.stringify(v) }) }),
      onSnapshot: (f, no) => onSnapshot(col(uid), { includeMetadataChanges: true }, s => f({ metadata: s.metadata, docs: s.docs.map(wrap), docChanges: () => s.docChanges().map(c => ({ type: c.type, doc: wrap(c.doc) })) }), no),
    }),
    sample: cfg.model ? sample : null,
  };
}
