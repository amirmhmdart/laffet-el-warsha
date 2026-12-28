// Who is playing. Google sign-in and one private record per player, both on Firebase. Without CFG there are no accounts and the game opens as before.
import * as SV from './save.js';
const CFG = null, V = 'https://www.gstatic.com/firebasejs/12.7.0/', LOCAL = location.hostname === '127.0.0.1' && /\bfake\b/.test(location.hash);
export const PREVIEW = /^#start\b/.test(location.hash), on = !!CFG || LOCAL, GATE = !SV.OPEN && (!!CFG || PREVIEW);
export let me = null; try { me = on ? JSON.parse(localStorage.getItem('me')) : null; } catch { }
// Google refuses to sign anybody in inside these apps' own little browsers
export const inApp = /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Snapchat|Line\//i.test(navigator.userAgent);
const real = async () => {
  const [{ initializeApp }, A, D] = await Promise.all(['app', 'auth', 'firestore-lite'].map(n => import(`${V}firebase-${n}.js`))), app = initializeApp(CFG), auth = A.getAuth(app), db = D.getFirestore(app), ref = u => D.doc(db, 'players', u);
  return { login: () => A.signInWithPopup(auth, new A.GoogleAuthProvider()).then(r => r.user), logout: () => A.signOut(auth), watch: f => A.onAuthStateChanged(auth, f), get: async u => (await D.getDoc(ref(u))).data(), put: (u, d) => D.setDoc(ref(u), d) };
};
const fake = async () => ({ login: async () => { localStorage.setItem('fake-in', 1); return { uid: 'u1', displayName: 'لاعب تجربة' }; }, logout: async () => localStorage.removeItem('fake-in'), watch: f => f(localStorage.getItem('fake-in') ? { uid: 'u1', displayName: 'لاعب تجربة' } : null), get: async () => JSON.parse(localStorage.getItem('fake-cloud') || 'null') || undefined, put: async (u, d) => localStorage.setItem('fake-cloud', JSON.stringify(d)) });
let api = null, T = 0; const open = () => api ||= (LOCAL ? fake() : real()).catch(e => { api = null; throw e; });
const note = u => { me = u ? { uid: u.uid, name: (u.displayName || '').replace(/[<>&"']/g, '').split(' ')[0].slice(0, 14), pic: u.photoURL || '' } : null; try { me ? localStorage.setItem('me', JSON.stringify(me)) : localStorage.removeItem('me'); } catch { } };
const push = async () => { clearTimeout(T); T = 0; if (me && SV.S.uid === me.uid) await (await open()).put(me.uid, { save: JSON.stringify(SV.S), at: SV.S.at || 0 }); };
const later = () => { if (!me) return; clearTimeout(T); T = setTimeout(() => push().catch(() => { }), 3000); };
// the record online and the one on this device become one. A first visit brings along what was won here
async function join() {
  const d = await (await open()).get(me.uid), c = d ? JSON.parse(d.save) : null, mine = SV.S.uid === me.uid;
  if (c && (!mine || (c.at || 0) > (SV.S.at || 0))) SV.adopt(c, SV.S.uid ? 0 : SV.S.gift || 0); else if (!mine && SV.S.uid) SV.adopt(null);
  SV.S.uid = me.uid; SV.S.gift = 0; SV.keep(); await push();
}
export async function login() { if (!on) throw new Error('off'); note(await (await open()).login()); try { await join(); } catch (e) { note(null); throw e; } }
export async function logout() { await push().catch(() => { }); await (await open()).logout(); note(null); SV.adopt(null); SV.S.tried = 1; SV.keep(); }
// quietly at the start of a visit: is the player still signed in, and is there something newer from another device
export async function check(changed) { if (!on) return; try { const a = await open(); a.watch(async u => { if (!u) { if (me) { note(null); changed(); } return; } if (me?.uid !== u.uid) return; const was = SV.S.at; await join().catch(() => { }); if (SV.S.at !== was) changed(); }); } catch { } }
SV.hook.keep = later; if (on) document.addEventListener('visibilitychange', () => document.hidden && T && push().catch(() => { }));
