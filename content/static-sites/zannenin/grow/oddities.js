import {local} from './lang.js'

const oddities={
 wash:[
  ['洗車場','Car wash','洗车场','세차장'],
  ['水を止めずに左右へ素早く2往復','Sweep across her twice each way in one fast pour.','不停水，快速左右来回两趟','물을 끊지 않고 빠르게 좌우 두 번 왕복하기']],
 spin:[
  ['遠心分離機','Spin cycle','离心机','원심 분리기'],
  ['プレイ中に鉢を合計10回転。水やり前もOK','Spin the pot 10 turns in one game. Before the first drop counts.','一局内累计转动花盆10圈，第一滴水前也算','한 판에 화분을 총 10바퀴 돌리기. 첫 물방울 전에도 가능해요']],
 drops:[
  ['点眼','Eye drops','滴眼药','점안'],
  ['左右の目に交互に3回。最初の目に戻ろう','Alternate eyes three times. Finish the pattern where you started.','左右眼交替浇三次，回到第一只眼睛','양쪽 눈에 번갈아 세 번. 처음 눈으로 돌아와요']],
 almost:[
  ['寸止め','So close','就差一点','아슬아슬'],
  ['発毛率を99％で止めて終了','Finish with exactly 99% hair growth.','生发率恰好99%时结束','발모율 99%에서 끝내기']],
 barber:[
  ['美容師免許剥奪','License revoked','吊销美发执照','미용사 면허 취소'],
  ['発毛率100％から3秒以内に頭に3人以上咲かせる','Grow at least 3 blooms on her head within 3 seconds of full hair.','生发率到100%后3秒内，在头上开出至少3朵花','발모율 100% 후 3초 안에 머리에 꽃 3송이 이상 피우기']],
 toggle:[
  ['優柔不断','Indecisive','犹豫不决','우유부단'],
  ['1回のお世話で水を30回以上出す','Start pouring 30 times in one round.','一局内开始浇水至少30次','한 판에 물을 30번 이상 틀기']],
 miss:[
  ['目的を見失った人','Missed the point','忘了来干嘛','목적을 잊은 자'],
  ['教祖に一滴も当てずに水やりを終える','Finish watering without a drop touching the guru.','一滴水都没碰到教主就结束浇水','교주님에게 한 방울도 닿지 않게 물 주기']],
 repeat:[
  ['反省の色なし','No regrets','毫无悔意','반성은 없다'],
  ['「教祖ご立腹」で3回連続終了','Finish with Angry guru three times in a row.','连续三局以“教主生气了”结束','화난 교주님 결말 3번 연속 보기']],
 faith:[
  ['信仰心','Devotion','信仰之心','신앙심'],
  ['お世話を100回終える','Finish 100 rounds.','完成100局','100판 완료하기']],
 leave:[
  ['もう帰って','Please go home','快回家吧','이제 그만 가요'],
  ['お世話を500回終える','Finish 500 rounds.','完成500局','500판 완료하기']]
}
export const oddKeys=Object.keys(oddities)
export const oddIcon={wash:'can',spin:'redo',drops:'drop',almost:'glass',barber:'leaf',toggle:'hand',miss:'bowl',repeat:'close',faith:'heart',leave:'book'}
export const oddName=key=>local(...oddities[key][0])
export const oddHint=key=>local(...oddities[key][1])
