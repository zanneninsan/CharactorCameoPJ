// クラウド保存（アカウント）の設定。README「アカウントとクラウド保存」。
//
// Firebase のコンソール（プロジェクトの設定 → マイアプリ → SDK の設定と構成 → 構成）に出る値を、ここへ写す。
// 空のあいだは、アカウントの行を画面に出さず、通信も一切しない（ゲームは、ログインの仕組みが無いときと同じ）。
// この4つは、公開ページに入れてよい値（どのプロジェクトかを示すだけで、守りは Firestore のルールと、承認済みドメインがする）。
// サービスアカウントの鍵や、ほかの秘密の値は、ここにも、リポジトリのどこにも置かない。
export const FIREBASE = {
  apiKey: 'AIzaSyBTsE2FBg1Su6f5icpVvq_V6aOOjh0jgms',
  authDomain: 'zannenin-action.firebaseapp.com',
  projectId: 'zannenin-action',
  appId: '1:878747870009:web:1ac2b254cad1a0cc1ffee8',
};
// 4つともそろっているときだけ使う（1つでも空なら、無いのと同じ）
export const configured = (c) => ['apiKey', 'authDomain', 'projectId', 'appId'].every((k) => typeof c[k] === 'string' && c[k].trim() !== '');
