import {local as L,t,lang} from './lang.js'
import {labels} from './grow.js'

const ml=s=>Math.max(1,Math.round(364*s))+'mL'
const sec=s=>s<.1?Math.max(1,Math.round(s*1000))+'ms':s.toFixed(2).replace(/0$/,'')+L('秒','s','秒','초')
const part=z=>t(labels[z])
const place=z=>lang==='ja'?({L:'左耳',R:'右耳',mouth:'口',pot:'鉢',air:'机'}[z]||part(z)):part(z)

// The star rating, the two lines printed on the card and the detailed account
// come from the same single round. No player names, lotteries or network calls.
export function review(g,s){
 const {first,last,route,visits,turns,alternations,share,passes,pause,resumed,idle,zones,tapCount,hits,longest}=s
 const wet=g.wet, mouth=wet.mouth||0,eye=wet.eye||0
 const sip=Math.round(mouth*364)+'mL'
 const z=zones[0],home=place(z),a=place(first),b=place(last)
 const count=g.presses,n=g.seeds.length,k=g.seen.size
 const exact=zones.length===1
 const backToMouth=first==='mouth'&&last==='mouth'&&!exact
 const middle=route.find(x=>x!==first)
 const eyeVisits=visits.eye||0
 const arrived=hits.find(h=>h.z==='mouth')
 const returnTo=route.length>=3&&route[0]===last
 let stars=exact&&mouth?(mouth>4?4:5):share>.65?4:share>.2?3:2
 if(eye)stars=last==='mouth'&&share>=.3?3:eye>.3||eyeVisits>1||last==='eye'?1:2
 else if(!mouth&&g.sprout?.kind==='lily')stars=4
 else if(!mouth&&g.sprout?.kind==='deputy')stars=3
 else if(!mouth&&(g.sprout?.kind==='curse'||passes>=4||turns>=10))stars=1
 else if(!mouth&&g.hair===1&&!n)stars=3
 if(turns>=10||passes>=4)stars=Math.min(2,stars)
 if(count>=30)stars=Math.min(3,stars)
 const verdict=[
  L('次回は出禁','Banned','禁止再来','출입 금지'),
  L('次回は別の方で','Send someone else','下次换人','담당 교체'),
  L('次回は監督つき','Supervision needed','下次需监督','감독 필수'),
  L('またお願いするかも','Maybe again','可以再试','재고용 고려'),
  L('次回もご指名','Hired again','下次还找你','다음에도 지명')
 ][stars-1]
 const detail=[]
 const finish=(line,punch)=>{
  if(zones.length>1){
   const target=place(longest.z)
   const hold=sec(longest.end-longest.start)
   if(visits[z]>=3)detail.push(L(`お気に入りは${home}ですのね。${visits[z]}回も立ち寄って、合計${ml(wet[z])}。`,`${visits[z]} visits to ${home}, ${ml(wet[z])} in total. A favorite, I see.`,`${home}去了${visits[z]}次，一共浇了${ml(wet[z])}。你很喜欢那里嘛。`,`${home}에 ${visits[z]}번, 총 ${ml(wet[z])}. 거기가 그렇게 좋았어요?`))
   else if(longest.end-longest.start>.5)detail.push(L(`${longest.press}回目の給水で${target}に${hold}も居座りましたわね。`,`Pour #${longest.press} lingered on ${target} for ${hold}.`,`第${longest.press}次浇水，在${target}停留了${hold}。`,`${longest.press}번째에 ${target}에서 ${hold}이나 머물렀네요.`))
  }
  if(eye&&mouth&&eye>mouth)detail.push(L(`お口に${sip}、目には${ml(eye)}。配分、逆では？`,`Mouth: ${sip}. Eyes: ${ml(eye)}. Backwards, surely?`,`嘴里${sip}，眼睛${ml(eye)}。分反了吧？`,`입에 ${sip}, 눈에 ${ml(eye)}. 반대 아닌가요?`))
  if(turns&&![line,punch].some(x=>x.includes(turns+L('回転',' turn','圈','바퀴'))))
    detail.push(L(`鉢は計${turns}回転。お水より先に目が回りますわ。`,`${turns} full turns of the pot. My eyes are still spinning.`,`花盆转了整整${turns}圈。头还在转呢。`,`화분이 총 ${turns}바퀴. 아직도 눈이 돌아가요.`))
  if(pause>=1.2&&!line.includes(sec(pause)))detail.push(L(`${sec(pause)}の休憩明け、真っ先に${place(resumed)}へ。考えた末にそこ？`,`You took ${sec(pause)} off, then went straight for ${place(resumed)}. That was the plan?`,`停了${sec(pause)}，又对准了${place(resumed)}。想好了就浇这儿？`,`${sec(pause)} 쉬더니 바로 ${place(resumed)}. 고민 끝에 고른 게 거기예요?`))
  if(k>=2&&!line.includes(k+L('種類',' expressions','种','가지')))detail.push(L(`表情を${k}種類も引き出されましたわ。撮影会でしたの？`,`You got ${k} expressions out of me. Was this a photo shoot?`,`让我做了${k}种表情。这是拍写真吗？`,`표정을 ${k}가지나 끌어내셨네요. 촬영회였어요?`))
  if(idle>=2)detail.push(L(`最後の${sec(idle)}、じょうろはお休み。あの沈黙、何でしたの。`,`No water for the last ${sec(idle)}. What was that silence about?`,`最后${sec(idle)}停水了。那阵沉默是怎么回事？`,`마지막 ${sec(idle)}은 단수. 그 침묵은 뭐였죠?`))
  return {stars,verdict,line,punch,detail}
 }
  if(alternations>=2)return finish(
    L(`左右の目を交互に${alternations+1}回。`,`You switched eyes ${alternations} times.`,`左右眼换了${alternations}次。`,`양쪽 눈을 ${alternations}번이나 번갈아 노렸군요.`),
    L(`合計${ml(eye)}。点眼の単位は「滴」ですわ。`,`${ml(eye)}. Eye drops are measured in DROPS.`,`共${ml(eye)}。眼药水的单位是滴！`,`총 ${ml(eye)}. 안약은 방울로 세는 거예요.`))
  if(first==='mouth'&&last==='eye'&&route.length===2)return finish(
    L('最初のひと口で、満点をつけました。','I gave you five stars for that first sip.','第一口，我给了满分。','첫 모금에 별 다섯 개를 드렸죠.'),
    L(`最後に目へ${ml(eye)}。星、返して。`,`Then ${ml(eye)} in my eye. Stars revoked.`,`最后往眼里浇了${ml(eye)}。把星星还我。`,`마지막은 눈에 ${ml(eye)}. 별 돌려줘요.`))
  if(first==='eye'&&last==='mouth')return finish(
    L(`目から始めて、${sec(arrived.start)}後に口へ。`,`Eyes first. Mouth found ${sec(arrived.start)} later.`,`先浇眼睛，${sec(arrived.start)}后才找到嘴。`,`눈부터 시작해 ${sec(arrived.start)} 뒤에 입을 찾았군요.`),
    L('謝罪の一杯としていただきました。','I accept that sip as an apology.','这口水就当你赔罪了。','사과의 한 모금으로 받아들일게요.'))
  if(turns>=3)return finish(
    L(`鉢を合計${turns}回転。口には${sip}。`,`${turns} turns of the pot. ${sip} to drink.`,`花盆转了${turns}圈，喝到${sip}。`,`화분 ${turns}바퀴. 마신 물 ${sip}.`),
    L('あたしを脱水にかけてどうするの。','Why am I in the spin cycle?','你怎么把我放进脱水机了？','저를 왜 탈수기에 넣으세요?'))
  if(passes>=4)return finish(
    L(`水を止めずに左右を${passes}回横断。`,`${passes} passes in one continuous pour.`,`不停水来回横扫${passes}次。`,`물도 안 끄고 좌우로 ${passes}번 횡단.`),
    L('ワックスのほうは結構です。','No wax, thanks.','打蜡就免了。','왁스 칠은 사양할게요.'))
  if(count>=12)return finish(
    L(`給水${count}回。うち${tapCount}回は一瞬。`,`${count} pours. ${tapCount} were tiny taps.`,`浇了${count}次，其中${tapCount}次只点了一下。`,`${count}번 중 ${tapCount}번은 찰나였어요.`),
    L('じょうろでモールス信号を送るな。','Please stop sending Morse code.','别用花洒发摩斯电码。','물뿌리개로 모스 부호 보내지 마요.'))
  if(g.sprout?.kind==='curse'&&n)return finish(
    L(`双葉に${ml(wet.sprout)}。逃げた花、${n}人。`,`${ml(wet.sprout)} on the sprout. ${n} fled.`,`幼苗喝了${ml(wet.sprout)}，吓跑了${n}人。`,`떡잎에 ${ml(wet.sprout)}. 도망간 꽃 ${n}명.`),
    L('あたしだけ鉢に固定されてるの。','I am the only one bolted to the pot.','只有我被固定在花盆里。','화분에 고정된 건 저뿐이에요.'))
  if(s.earlyFlowers>=3)return finish(
    L(`発毛成功。直後の3秒で${s.earlyFlowers}人開花。`,`Full hair. ${s.earlyFlowers} blooms within 3 seconds.`,`头发长齐，3秒内又开了${s.earlyFlowers}朵。`,`발모 성공. 3초 안에 꽃 ${s.earlyFlowers}송이.`),
    L('頼んだのは毛先を揃えるだけ。','All I asked for was a trim.','我只说修一下发尾。','끝만 다듬어 달랬잖아요.'))
  if(Math.floor(g.hair*100)===99)return finish(
    L('発毛率99％で、きっちり閉栓。','You stopped at EXACTLY 99% hair.','生发率恰好99%就关水。','발모율 딱 99%에서 멈추셨네요.'),
    L('その精度でなぜ口を狙わない。','Use that precision on my mouth.','这么准，怎么不瞄准嘴？','그 정확도로 왜 입은 안 노리세요?'))
  if(backToMouth&&middle&&route.length===3)return finish(
    L(`口、${place(middle)}、そしてまた口。`,`Mouth, ${place(middle)}, back to the mouth.`,`嘴、${place(middle)}、又回到嘴。`,`입, ${place(middle)}, 다시 입.`),
    L('途中の寄り道、必要でした？','Was that detour necessary?','中途有必要绕路吗？','중간에 꼭 들러야 했어요?'))
  if(eyeVisits>=2)return finish(
    L(`目に戻ってきた回数、${eyeVisits-1}回。`,`You came back to the eyes ${eyeVisits-1} time(s).`,`又回到眼睛${eyeVisits-1}次。`,`눈으로 다시 돌아온 횟수 ${eyeVisits-1}회.`),
    L('一度目は事故だと思ってました。','I thought the first one was an accident.','第一次我还以为是意外。','처음엔 실수인 줄 알았어요.'))
  if(returnTo&&first==='back'&&route.includes('mouth'))return finish(
   L('後頭部から口へ。安心した瞬間、','Back of head. Then a sip. Finally safe.','后脑勺，然后是嘴。刚松了口气，','뒤통수에서 입으로. 안심한 순간,'),
   L(`また後頭部。合計${ml(wet.back)}ですわ。`,`Back to the back. ${ml(wet.back)} in all.`,`又回到后脑勺，共${ml(wet.back)}。`,`다시 뒤통수. 합계 ${ml(wet.back)}.`))
  if(returnTo)return finish(
    L(`${a}を離れて、最後はまた${a}。`,`Left ${a}. Came right back to ${a}.`,`离开了${a}，最后又回到${a}。`,`${a}에서 떠나 결국 다시 ${a}.`),
    L(`${place(middle)}は下見ですの？`,`Was ${place(middle)} a scouting trip?`,`去${place(middle)}只是踩个点？`,`${place(middle)} 쪽은 답사였나요?`))
  if(pause>2&&resumed==='back')return finish(
    L(`${sec(pause)}も迷って、再開は後頭部。`,`A ${sec(pause)} pause. Then the back of my head.`,`犹豫了${sec(pause)}，然后又浇后脑勺。`,`${sec(pause)} 고민 끝에 뒤통수부터.`),
    L('その間に顔、見えてましたよね？','You had time to find my face.','刚才看清我的脸了吧？','그새 제 얼굴 보셨잖아요?'))
  if(!exact&&mouth&&last!=='mouth'&&first!=='mouth')return finish(
    L(`${a}、途中で口、着地点は${b}。`,`${a}, a sip, then ${b}.`,`${a}、中途喂一口、最后是${b}。`,`${a}, 중간에 입, 마지막은 ${b}.`),
    L(`正解を${sec(mouth)}で通過しないで。`,`Why leave the right spot after ${sec(mouth)}?`,`对的地方才浇了${sec(mouth)}？`,`정답을 ${sec(mouth)} 만에 지나쳤어요.`))
  if(!exact&&k>=3)return finish(
    L(`${k}種類も顔を変えさせた挙げ句、`,`You put me through ${k} expressions.`,`让我做了${k}种表情，`,`표정을 ${k}가지나 짓게 해 놓고,`),
    L(`最後は${b}ですの？　監督？`,`Then ${b}? Are we making a film?`,`最后还浇${b}？拍戏呢？`,`마지막은 ${b}? 영화 찍어요?`))
  if(exact&&!mouth&&count>=3)return finish(
   L(`${count}回給水。${count}回とも${home}。`,`${count} pours. All ${count} on ${home}.`,`浇了${count}次，${count}次全在${home}。`,`${count}번 모두 ${home}에만 줬네요.`),
   L('そこに蛇口を付けましょうか。','Shall I put a faucet there?','干脆在那儿装个水龙头？','거기에 수도꼭지를 달까요?'))
  if(exact&&idle>6&&count===1&&!mouth)return finish(
   L(`${home}に${sec(g.active)}。そのあと${sec(idle)}、`,`${home} got ${sec(g.active)}. Then ${sec(idle)} of silence.`,`给${home}浇了${sec(g.active)}，之后${sec(idle)}，`,`${home}에 ${sec(g.active)}. 그 뒤 ${sec(idle)} 동안,`),
   L('あたしが自分で飲むのを待ってた？','Waiting for me to help myself?','在等我自己喝吗？','제가 직접 마시길 기다렸어요?'))
  if(exact&&mouth){
   if(count>=2&&tapCount===count)return finish(
    L(`全${count}回、小さなひと口で計${sip}。`,`${count} tiny sips. ${sip} in total.`,`小口喂了${count}次，共${sip}。`,`${count}번 홀짝여 총 ${sip}.`),
    L('あたし、ひな鳥に見えまして？','Do I look like a baby bird?','我看起来像雏鸟吗？','제가 아기 새처럼 보여요?'))
   if(count>=2)return finish(
    L(`${count}回に分けて、全部お口に。`,`All ${count} pours went straight to my mouth.`,`分${count}次，全喂到了嘴里。`,`${count}번 모두 정확하게 입으로.`),
    L('飲む間をくださる方、初めて。','Someone who lets me swallow. Finally.','终于有人等我咽下去了。','삼킬 틈을 주는 분은 처음이에요.'))
   if(mouth>=4)return finish(
    L(`口を外さず${sec(mouth)}。技術は満点。`,`${sec(mouth)} on target. Perfect aim.`,`连续${sec(mouth)}对准嘴，技术满分。`,`${sec(mouth)} 내내 명중. 기술은 만점.`),
    L(`${sip}を一気飲みさせる気？`,`You want me to chug ${sip}?`,`你想让我一口干了${sip}？`,`${sip}를 원샷하라고요?`))
   if(mouth<.21)return finish(
    L(`ひと口だけ、${sip}。髪も無事。`,`Just ${sip}. Not a hair out of place.`,`只喝了${sip}，头发也没事。`,`딱 ${sip}. 머리도 무사해요.`),
    L('本当に「一口」を守る人、いた。','Someone actually read “one sip.”','居然真有人听懂了“一口”。','딱 한 모금이라니, 정말 지켜 주셨네.'))
   return finish(
    L(`${sip}、一滴もこぼさずに。`,`${sip}. Not one drop wasted.`,`${sip}，一滴也没洒。`,`${sip}, 한 방울도 안 흘렸어요.`),
    L('……普通に優しいと調子が狂うわ。','You were so nice I forgot my complaints.','……这么温柔，我反而不习惯。','이렇게 다정하면 당황스럽잖아요.'))
  }
  if(first==='mouth'&&last==='eye')return finish(
    L(`口を出て${place(middle)}へ、最後は目。`,`Mouth, ${place(middle)}, then eyes.`,`嘴、${place(middle)}，最后是眼睛。`,`입에서 ${place(middle)}, 마지막은 눈.`),
    L('どうして正解から遠ざかるの。','Why walk away from the right answer?','怎么离正确答案越来越远？','왜 정답에서 멀어지세요?'))
  if(first==='mouth')return finish(
   L(`口に${sec(hits[0].end)}、次は${place(middle)}。`,`Mouth for ${sec(hits[0].end)}, then ${place(middle)}.`,`先喂嘴${sec(hits[0].end)}，再浇${place(middle)}。`,`입에 ${sec(hits[0].end)}, 다음은 ${place(middle)}.`),
   L('最初にできてたじゃない。','You had it right the first time.','明明一开始就做对了。','처음엔 잘했잖아요.'))
  if(last==='mouth')return finish(
   L(`${a}から出発。口まで${sec(arrived.start)}。`,`From ${a} to my mouth in ${sec(arrived.start)}.`,`从${a}出发，${sec(arrived.start)}后才到嘴。`,`${a} 출발. 입까지 ${sec(arrived.start)}.`),
   L('遠回りでしたけど、ちゃんと届いたわ。','Scenic route, but it got here.','绕了远路，还是喝到了。','돌아왔지만 잘 도착했어요.'))
  if(!exact&&zones.length>=3){
   const second=zones[1],other=place(second)
   if(wet.L&&wet.R)return finish(
    L(`左右の耳に、合わせて${ml(wet.L+wet.R)}。`,`Both ears got ${ml(wet.L+wet.R)} in total.`,`双耳一共收到了${ml(wet.L+wet.R)}。`,`두 귀에 합계 ${ml(wet.L+wet.R)}.`),
    L('ステレオで聞こえますわ。水の音が。','All I hear is water. In stereo.','水声是立体声呢。','물소리가 스테레오로 들려요.'))
   if(visits[z]>=2&&z!==last)return finish(
    L(`${home}に${visits[z]}回も通って、最後は${b}。`,`${visits[z]} visits to ${home}, then ${b}.`,`去了${home}${visits[z]}次，最后是${b}。`,`${home}에 ${visits[z]}번, 마지막은 ${b}.`),
    L('そこまで通ったのに浮気するの？','After all those visits, you switched sides?','这么多次了，最后却变心？','단골인 줄 알았더니 변심하셨어요?'))
   if(g.sprout&&last==='sprout')return finish(
    L(`${place(route.at(-2))}を経て、最後に双葉へ。`,`From ${place(route.at(-2))} to the little sprout.`,`浇过${place(route.at(-2))}，最后到了幼苗。`,`${place(route.at(-2))}에서 끝내 떡잎으로.`),
    L('この子が本命だったのね。','So THAT was your favorite.','原来你最喜欢的是它。','진짜 목적은 이 아이였네요.'))
   if(last==='eye')return finish(
    L(`${a}から始めて、締めに目へ${ml(eye)}。`,`Started at ${a}. Eyes got ${ml(eye)} in all.`,`从${a}开始，临了眼睛收了${ml(eye)}。`,`${a}부터 시작해 눈에 총 ${ml(eye)}.`),
    L('最後の一手で全部台無しですわ。','That last move cost you the job.','最后这一下全毁了。','마지막 한 수가 다 망쳤어요.'))
   if(first==='eye')return finish(
    L(`開幕、目。そこから${zones.length-1}か所へ。`,`Eyes first. Then ${zones.length-1} other stops.`,`开场就是眼睛，又去了${zones.length-1}处。`,`첫 타깃이 눈. 이어서 다른 ${zones.length-1}곳.`),
    L('最初の衝撃で続きが入ってこない。','I am still processing the first drop.','第一下的冲击让我忘了后面。','첫 방울의 충격이 아직도 남아 있어요.'))
   if(s.eyes&&wet.nose)return finish(
    L(`目に${ml(eye)}、鼻に${ml(wet.nose)}。`,`Eyes: ${ml(eye)}. Nose: ${ml(wet.nose)}.`,`眼睛${ml(eye)}，鼻子${ml(wet.nose)}。`,`눈에 ${ml(eye)}, 코에 ${ml(wet.nose)}.`),
    L('もう一段、下まで来てほしかった。','One more step down. So close.','再往下一点就好了。','한 칸만 더 내려오지 그랬어요.'))
   if(zones.length>5)return finish(
    L(`${a}発、${b}着。全${zones.length}か所の旅。`,`${a} to ${b}. ${zones.length} stops.`,`${a}出发，${b}到站。共${zones.length}站。`,`${a} 출발, ${b} 도착. 총 ${zones.length}곳.`),
    L('お口だけ通過する急行でしたわ。','An express service that skips the mouth.','这是不停嘴巴站的快车。','입만 건너뛰는 급행이네요.'))
   if(wet.back&&wet.top&&!wet.cheek&&!eye)return finish(
    L(`頭頂部と後頭部に計${ml(wet.top+wet.back)}。`,`Crown and back got ${ml(wet.top+wet.back)}.`,`头顶和后脑共${ml(wet.top+wet.back)}。`,`정수리와 뒤통수에 총 ${ml(wet.top+wet.back)}.`),
    L('かゆいところ、聞く前に流すんだ。','You skipped the scalp massage.','洗头之前都不问哪里痒吗？','어디 가려운지 묻지도 않고 헹구시네요.'))
   // Let the favorite target decide the punchline even for the same ending.
   const comeback={
    top:L('上から注げば口まで染みるとでも？','Did you think it would seep through?','从上面浇就能渗进嘴里吗？','위에서 부으면 입까지 스며들 줄 아셨어요?'),
    side:L('横から入れる給水口はありません。','I have no side inlet.','侧面没有进水口。','옆에는 급수구가 없어요.'),
    back:L('あたしの顔、そっちだと思ってた？','Is that where you think my face is?','你以为我的脸在后面吗？','제 얼굴이 거기 있는 줄 아셨어요?'),
    brow:L('おでこは貯水池ではありませんわ。','My forehead is not a reservoir.','额头不是水库哦。','이마는 저수지가 아니에요.'),
    nose:L('息を止めたぶん、星を引きました。','Lost a star for holding my breath.','憋了多久，就扣多少分。','숨 참은 만큼 별을 뺐어요.'),
    cheek:L('頬の保湿だけは満点です。','Full marks for moisturizing.','脸颊保湿这一项满分。','볼 보습만큼은 만점이네요.'),
    eye:L('まばたきの隙まで狙わないで。','Must you aim between blinks?','别趁我眨眼的空隙浇啊。','눈 깜빡할 틈을 노리지 마세요.'),
    air:L('机が先に育ちそうです。','The table will grow first.','桌子要先长大了。','탁자가 먼저 자라겠어요.'),
    pot:L('土が満足したそうです。土が。','The soil is very happy. The soil.','土说它很满意。土。','흙이 아주 만족한대요. 흙이.'),
    sprout:L('双葉の付き添いで来た気分ですわ。','I feel like the sprout’s chaperone.','我像是陪幼苗来的。','제가 떡잎 보호자로 온 것 같네요.')
   }
   return finish(
    L(`一番は${home}に${ml(wet[z])}。次点は${other}。`,`Top: ${home}, ${ml(wet[z])}. Next: ${other}.`,`第一名${home}${ml(wet[z])}，其次是${other}。`,`1위 ${home} ${ml(wet[z])}, 2위 ${other}.`),
    comeback[z]||L('耳元で水音の実演、ありがとう。','Live water sounds in my ear. Thanks.','感谢耳边的流水声现场演奏。','귓가에 생생한 물소리, 감사해요.'))
  }
  if(!exact&&eye)return finish(
   L(`${a}と${b}でお水を山分け。`,`${a} and ${b} split the water.`,`${a}和${b}分了水。`,`${a}, ${b} 두 곳에 물을 나눠 주셨네요.`),
   L(`目の取り分${ml(eye)}は多いと思う。`,`${ml(eye)} is too much for my eyes.`,`眼睛分到${ml(eye)}也太多了。`,`눈에 ${ml(eye)}는 너무 많아요.`))
  if(!exact&&wet[z]<.2)return finish(
   L(`${a}に一瞬、${b}にも一瞬。`,`A dash on ${a}. A dash on ${b}.`,`${a}一下，${b}一下。`,`${a}에 잠깐, ${b}에도 잠깐.`),
   L('試し撃ちだけで帰るんですの？','Leaving after the test shots?','试喷完就走了？','시험 삼아 뿌리고 끝인가요?'))
  if(!exact)return finish(
   L(`${a}から${b}へ。${home}には${ml(wet[z])}。`,`${a} to ${b}. ${home} got ${ml(wet[z])}.`,`从${a}到${b}，${home}喝了${ml(wet[z])}。`,`${a}에서 ${b}까지. ${home}에 ${ml(wet[z])}.`),
   L('その二択に口は入らないの？','Was my mouth not an option?','这两个选项里没有嘴吗？','그 두 선택지에 입은 없어요?'))
  if(eye&&eye<.2)return finish(
   L(`目に${ml(eye)}だけ。それでおしまい？`,`Just ${ml(eye)} in my eye. That’s it?`,`只往眼睛浇了${ml(eye)}。就完了？`,`눈에만 ${ml(eye)}. 그걸로 끝이에요?`),
   L('ピンポイントで用事を済ますな。','What a very specific errand.','就专程来干这个？','이거 하러 일부러 왔어요?'))
  if(eye)return finish(
   L(`目だけに${ml(eye)}。給水先を確認して。`,`${ml(eye)} in my eye. Check the address.`,`${ml(eye)}全进了眼睛。请核对地址。`,`눈에만 ${ml(eye)}. 주소를 확인하세요.`),
   L('涙でお返しいたします。','Your refund will arrive in tears.','全额退还，以泪水支付。','눈물로 환불해 드릴게요.'))
  if(g.sprout){
   const answer={
    lily:L('……綺麗。お水の件は少し待ちます。','Beautiful. My drink can wait.','真好看。我的水可以等。','예쁘네요. 제 물은 좀 기다릴게요.'),
    deputy:L('猫に引き継ぎ、済ませてから帰って。','Brief the cat before you leave.','走之前先跟猫交接一下。','고양이한테 인수인계는 하고 가요.'),
    curse:L('今すぐその子と目を合わせるのやめて。','Stop making eye contact with it. Now.','马上停止和它对视。','당장 그 애랑 눈 마주치지 마세요.')
   }
   return finish(L(`双葉に${ml(wet.sprout)}。あたしにはゼロ。`,`Sprout: ${ml(wet.sprout)}. Me: zero.`,`幼苗${ml(wet.sprout)}，我零滴。`,`떡잎에 ${ml(wet.sprout)}. 저는 0.`),answer[g.sprout.kind])
  }
  if(g.face){
   const punch={
    tickle:L('弱点をカルテに書かないで。','Keep my weak spot off the record.','别把我的弱点写进病历。','약점은 기록하지 마요.'),
    giggle:L('笑ってますけど、許してはいません。','I laughed. I did not forgive you.','我笑了，没说原谅你。','웃었다고 용서한 건 아니에요.'),
    shy:L('今の顔、保存する気でしょう。','You are saving that face, aren’t you?','你想保存刚才那张脸吧。','그 얼굴 저장할 생각이죠?'),
    tears:L('涙の分は水道代から引いて。','Deduct the tears from my water bill.','眼泪请从水费里扣掉。','눈물만큼 수도세 빼 줘요.'),
    chill:L('次は常温で。常温で！','Room temperature next time. Please.','下次给常温的。常温！','다음엔 미지근하게. 제발!'),
    suspicion:L('その狙い、偶然ではありませんわね。','That aim was no accident.','这个落点不是巧合吧。','그 조준, 우연이 아니죠?'),
    sneeze:L('くしゃみは給水完了の合図じゃない。','A sneeze is not a receipt.','打喷嚏不是签收。','재채기는 수령 확인이 아니에요.')
   }
   return finish(L(`${home}だけで${sec(wet[z])}。反応は${g.face.count}回。`,`${home}: ${sec(wet[z])}. Reactions: ${g.face.count}.`,`只浇${home}${sec(wet[z])}，反应了${g.face.count}次。`,`${home}에만 ${sec(wet[z])}. 반응 ${g.face.count}번.`),punch[g.face.kind])
  }
  if(g.hair&&!n)return finish(
   L(`${home}に${sec(wet[z])}。発毛率${Math.floor(g.hair*100)}％。`,`${home} for ${sec(wet[z])}. Hair ${Math.floor(g.hair*100)}%.`,`${home}浇了${sec(wet[z])}，生发率${Math.floor(g.hair*100)}%。`,`${home}에 ${sec(wet[z])}. 발모율 ${Math.floor(g.hair*100)}%.`),
   g.hair===1?L('美容師としてなら、また呼ぶわ。','I’ll book you as a stylist.','当发型师的话，还会找你。','미용사로는 또 부를게요.'):L('続きは別料金なんですの？','Does the rest cost extra?','剩下的要加钱吗？','나머지는 추가 요금인가요?'))
  return finish(L(`${home}だけに${ml(wet[z])}。${n}人咲いた。`,`${ml(wet[z])} on ${home}. Blooms: ${n}.`,`只浇了${home}${ml(wet[z])}，开了${n}朵。`,`${home}에만 ${ml(wet[z])}. 꽃 ${n}송이.`),
   z==='pot'||z==='air'?L('園芸としては正解。あたしは？','Good gardening. What about me?','园艺满分。那我呢？','원예는 만점. 저는요?'):L('あたしの頭で開業しないで。','Please close the nursery on my head.','别在我头上开花店。','제 머리에 꽃집 차리지 마요.'))
}
