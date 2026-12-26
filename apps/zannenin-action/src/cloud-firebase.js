// 雲の口の、本物の側（Firebase）。cloud.js だけが、要るときに動的 import で読む。ゲームのほかの所からは読まない。
//
// ここに書くのは、Firebase の呼び方だけ。いつ上げるか・どちらを使うかは cloud.js が決める。
// 点検では、同じ形の偽物（tools/cloud-fake.js）に差し替える。
//
// 決まり：
//   ・user.email・displayName・photoURL を読まない。使うのは uid だけ（画面にも Firestore にも出さない）
//   ・SDK は公式の CDN の ES Modules 版。版は、下の1か所で固定する（https://firebase.google.com/docs/web/alt-setup）
//   ・Firestore は軽い版（lite）。読む・書く・消すだけなので、これで足りる（44KB。ふつうの版は 187KB）
//   ・ログインは小窓（signInWithPopup）。公開先が Firebase の外（GitHub Pages）なので、ページごと移る形（signInWithRedirect）は、
//     ほかのサイトの保存を止めるブラウザで動かない（https://firebase.google.com/docs/auth/web/redirect-best-practices）
export const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
export const COLLECTION = 'saves'; // firebase/firestore.rules と合わせる
export const WRITE_GAP = 5000;     // 書きかえの間の下限（ミリ秒）。これより早いと、ルールが断る。firebase/firestore.rules と合わせる
const FRESH_MS = 4 * 60 * 1000;    // アカウントを消せる「ログインしたばかり」のめやす。これより古ければ、先にログインし直してもらう

export async function connect(config) {
  const [A, U, S] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore-lite.js'].map((f) => import(SDK + f)));
  const app = A.initializeApp(config), auth = U.getAuth(app), db = S.getFirestore(app);
  auth.useDeviceLanguage();
  const provider = () => { const p = new U.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return p; };
  const ref = (uid) => S.doc(db, COLLECTION, uid);
  const plain = (d) => ({ data: d.data, rev: d.rev, v: d.v, at: d.at && d.at.toMillis ? d.at.toMillis() : 0 });
  return {
    gap: WRITE_GAP,
    // 前のログインが残っているかを確かめ終わるまで待つ
    ready: () => auth.authStateReady(),
    uid: () => (auth.currentUser ? auth.currentUser.uid : ''),
    // 小窓を開く。人が押した直後に呼ぶ
    login: async () => (await U.signInWithPopup(auth, provider())).user.uid,
    logout: () => U.signOut(auth),
    // 記録を読む。無ければ null
    read: async (uid) => { const s = await S.getDoc(ref(uid)); return s.exists() ? plain(s.data()) : null; },
    // 記録を書く。base：この記録のもとになった番号（はじめては 0）。クラウドの番号が違えば、書かずに、いまの中身を返す
    //   返り値：{ rev }（書いた）／{ doc }（食い違い）／{ gone: true }（あったはずの記録が、消されている）
    write: (uid, body, base) => S.runTransaction(db, async (t) => {
      const s = await t.get(ref(uid));
      if (!s.exists() && base > 0) return { gone: true };
      if (s.exists() && s.data().rev !== base) return { doc: plain(s.data()) };
      t.set(ref(uid), { ...body, rev: base + 1, at: S.serverTimestamp() });
      return { rev: base + 1 };
    }),
    erase: (uid) => S.deleteDoc(ref(uid)),
    // アカウントを消すには、ログインしたばかりでないといけない（Firebase の決まり）
    fresh: async () => { const r = await U.getIdTokenResult(auth.currentUser); return Date.now() - Date.parse(r.authTime) < FRESH_MS; },
    reauth: async () => { await U.reauthenticateWithPopup(auth.currentUser, provider()); await auth.currentUser.getIdToken(true); },
    removeUser: () => U.deleteUser(auth.currentUser),
  };
}
