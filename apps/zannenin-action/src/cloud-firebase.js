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
export const STAGES = 'stages';    // 自作ステージ。1人に1つの文書（同上）
export const MEMBERS = 'members';  // アカウントID。登録した順の番号（同上）。最後に配った番号は counters/members
export const RANKS = 'ranks';      // ランキング。文書の名前は、アカウントID（番号の文字）。uid は、名前にも中身にも出さない
export const WRITE_GAP = 5000;     // 書きかえの間の下限（ミリ秒）。これより早いと、ルールが断る。firebase/firestore.rules と合わせる
const FRESH_MS = 4 * 60 * 1000;    // アカウントを消せる「ログインしたばかり」のめやす。これより古ければ、先にログインし直してもらう

export async function connect(config) {
  const [A, U, S] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore-lite.js'].map((f) => import(SDK + f)));
  const app = A.initializeApp(config), auth = U.getAuth(app), db = S.getFirestore(app);
  auth.useDeviceLanguage();
  const provider = () => { const p = new U.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return p; };
  const plain = (d) => ({ ...d, at: d.at && d.at.toMillis ? d.at.toMillis() : 0 });
  // 読む・書く。記録もステージも、同じやり方（場所だけが違う）
  const read = (where) => async (uid) => { const s = await S.getDoc(S.doc(db, where, uid)); return s.exists() ? plain(s.data()) : null; };
  // base：この中身のもとになった番号（はじめては 0）。クラウドの番号が違えば、書かずに、いまの中身を返す
  //   返り値：{ rev }（書いた）／{ doc }（食い違い）／{ gone: true }（あったはずの物が、消されている）
  const write = (where) => (uid, body, base) => S.runTransaction(db, async (t) => {
    const ref = S.doc(db, where, uid), s = await t.get(ref);
    if (!s.exists() && base > 0) return { gone: true };
    if (s.exists() && s.data().rev !== base) return { doc: plain(s.data()) };
    t.set(ref, { ...body, rev: base + 1, at: S.serverTimestamp() });
    return { rev: base + 1 };
  });
  return {
    gap: WRITE_GAP,
    // 前のログインが残っているかを確かめ終わるまで待つ
    ready: () => auth.authStateReady(),
    uid: () => (auth.currentUser ? auth.currentUser.uid : ''),
    // 小窓を開く。人が押した直後に呼ぶ。made：この小窓で、はじめてできたアカウントか（やめたときに、作りかけの分を消すため）。getAdditionalUserInfo には名前なども入っているが、isNewUser だけを読む
    login: async () => { const c = await U.signInWithPopup(auth, provider()), more = U.getAdditionalUserInfo(c); return { uid: c.user.uid, made: !!more && more.isNewUser === true }; },
    logout: () => U.signOut(auth),
    read: read(COLLECTION), write: write(COLLECTION),
    readStages: read(STAGES), writeStages: write(STAGES),
    // 自分の番号。まだ無ければ、つぎの番号をもらう。同時に登録した人がいたら、トランザクションがやり直して、つぎの番号になる
    member: (uid) => S.runTransaction(db, async (t) => {
      const me = S.doc(db, MEMBERS, uid), last = S.doc(db, 'counters', MEMBERS), had = await t.get(me);
      if (had.exists()) return had.data().no;
      const c = await t.get(last), no = (c.exists() ? c.data().n : 0) + 1;
      t.set(last, { n: no });
      t.set(me, { no, at: S.serverTimestamp() });
      return no;
    }),
    // ランキング：書く（丸ごと置きかえる）・消す・上位を読む・自分より上の人を数える。一度に読める・数えられるのは、ルールの上限（COUNT_MAX）まで
    writeRank: (no, body) => S.setDoc(S.doc(db, RANKS, String(no)), { ...body, at: S.serverTimestamp() }),
    eraseRank: (no) => S.deleteDoc(S.doc(db, RANKS, String(no))),
    ranks: async (field, n) => (await S.getDocs(S.query(S.collection(db, RANKS), S.orderBy(field, 'desc'), S.limit(n)))).docs.map((d) => ({ ...plain(d.data()), no: Number(d.id) })),
    rankAbove: async (field, score, max) => (await S.getCount(S.query(S.collection(db, RANKS), S.where(field, '>', score), S.limit(max)))).data().count,
    // 記録・ステージ・番号・ランキングを、一度に消す（どれかだけ残らないように。ランキングを残して番号だけ消すことは、ルールが断る）
    erase: async (uid) => {
      const me = await S.getDoc(S.doc(db, MEMBERS, uid)), b = S.writeBatch(db);
      for (const where of [COLLECTION, STAGES, MEMBERS]) b.delete(S.doc(db, where, uid));
      if (me.exists()) b.delete(S.doc(db, RANKS, String(me.data().no)));
      return b.commit();
    },
    // アカウントを消すには、ログインしたばかりでないといけない（Firebase の決まり）
    fresh: async () => { const r = await U.getIdTokenResult(auth.currentUser); return Date.now() - Date.parse(r.authTime) < FRESH_MS; },
    reauth: async () => { await U.reauthenticateWithPopup(auth.currentUser, provider()); await auth.currentUser.getIdToken(true); },
    removeUser: () => U.deleteUser(auth.currentUser),
  };
}
