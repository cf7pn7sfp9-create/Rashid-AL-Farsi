/* RASHID AI TRADING V9 — deterministic experimental multi-engine model. */
window.RashidEngine=(function(){
 const avg=a=>a.reduce((s,x)=>s+x,0)/a.length, ema=(a,n)=>a.reduce((s,x,i)=>i?s+(x-s)*2/(n+1):x,0), sign=(x,t=0)=>x>t?1:x< -t?-1:0;
 function rsi(a,n=14){let g=0,l=0;for(let i=1;i<a.length;i++){let d=a[i]-a[i-1];if(i<=n){g+=Math.max(d,0)/n;l+=Math.max(-d,0)/n}else{g=(g*(n-1)+Math.max(d,0))/n;l=(l*(n-1)+Math.max(-d,0))/n}}return l?100-100/(1+g/l):g?100:50}
 function range(a){return [Math.max(...a.map(x=>x[2])),Math.min(...a.map(x=>x[3]))]}
 function macd(a){let f=a[0],s=f,z=0;for(const x of a){f+=(x-f)*2/13;s+=(x-s)*2/27;z+=((f-s)-z)*2/10}return [f-s,z,f-s-z]}
 function volatility(a,n=14){let tr=0,p=0,m=0,adx=0,k=0;for(let i=1;i<a.length;i++){const b=a[i],c=a[i-1],t=Math.max(b[2]-b[3],Math.abs(b[2]-c[4]),Math.abs(b[3]-c[4])),u=b[2]-c[2],d=c[3]-b[3],pp=u>d&&u>0?u:0,mm=d>u&&d>0?d:0;if(i<=n){tr+=t/n;p+=pp/n;m+=mm/n}else{tr=(tr*(n-1)+t)/n;p=(p*(n-1)+pp)/n;m=(m*(n-1)+mm)/n}if(i>=n){const dx=p+m?100*Math.abs(p-m)/(p+m):0;k++;adx=k<=n?adx+dx/n:(adx*(n-1)+dx)/n}}return {atr:tr,adx:k>=n?adx:NaN,diPlus:tr?100*p/tr:0,diMinus:tr?100*m/tr:0}}
 function aggregate(a,tf,mult=tf===5?3:4){const step=tf*60,sz=step*mult,groups=new Map();for(const b of a){const k=Math.floor(b[0]/sz)*sz;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(b)}return [...groups].filter(([k,b])=>b.length===mult&&b.every((x,i)=>x[0]===k+i*step)).map(([k,b])=>[k,b[0][1],Math.max(...b.map(x=>x[2])),Math.min(...b.map(x=>x[3])),b.at(-1)[4]])}
 // Regular gold session break (New York 17:00–18:00, weekend Friday 17:00–Sunday 18:00).
 // Holidays or unexpected gaps are not exempted. See ScoreCM published 28 Oct 2026 hours.
 // ScoreCM XAUUSD regular session: https://www.scorecm.com/en/insights/news/forex/updated-trading-hours-due-to-us-daylight-saving-time
 // Calculate US DST in UTC rather than depending on mobile Intl formatting.
 function usSummer(t){const y=new Date(t*1000).getUTCFullYear();const sunday=(m,n)=>1+(7-new Date(Date.UTC(y,m,1)).getUTCDay())%7+7*(n-1);return t>=Date.UTC(y,2,sunday(2,2),7)/1000&&t<Date.UTC(y,10,sunday(10,1),6)/1000;}
 function closedSlot(t){const d=new Date(t*1000),day=d.getUTCDay(),h=d.getUTCHours(),close=usSummer(t)?21:22,open=close+1;return day===6||(day===5&&h>=close)||(day===0&&h<open)||(day>=1&&day<=4&&h===close);}
 function firstGap(a,step,allowSession=false){for(let i=1;i<a.length;i++){const d=a[i][0]-a[i-1][0];if(d===step)continue;if(!allowSession||d<=0||d%step||d>3*86400)return a[i-1][0]+step;for(let t=a[i-1][0]+step;t<a[i][0];t+=step)if(!closedSlot(t))return t;}return null;}
 function continuous(a,step,allowSession=false){return firstGap(a,step,allowSession)===null;}
 function higherCheck(bars,tf,cutoff,step=tf===5?900:3600,strict=false){
 if(!Array.isArray(bars))return {dir:null,why:'لم تصل شموع الفريم الأعلى'};
 const b=bars.filter(x=>x[0]+step<=cutoff);
 if(b.length<22)return {dir:null,why:'عدد الشموع المغلقة '+b.length+' / 22'};
 if(!b.every((x,i)=>x.slice(0,5).every(Number.isFinite)&&x.slice(1,5).every(v=>v>0)&&x[2]>=Math.max(x[1],x[3],x[4])&&x[3]<=Math.min(x[1],x[4])&&x[0]%step===0&&(!i||x[0]>b[i-1][0])))return {dir:null,why:'توقيت أو قيم شموع الفريم الأعلى غير صالحة'};
 if(cutoff-(b.at(-1)[0]+step)>=step)return {dir:null,why:'آخر شمعة للفريم الأعلى قديمة'};
 const gap=firstGap(b.slice(-22),step,!strict);if(gap!==null)return {dir:null,missingTime:gap,why:'شمعة مفقودة أثناء التداول '+new Date(gap*1000).toISOString().slice(0,16)+' UTC'};
 const c=(strict?b.slice(-22):b).map(x=>x[4]);return {dir:sign(ema(c,9)-ema(c,21)),why:'مؤكد'};
 }
 function higherGold(bars,tf,cutoff){return higherCheck(bars,tf,cutoff).dir;}
 function chooseHigher(bars,aggregated,tf,cutoff,halfHour){const direct=higherCheck(bars,tf,cutoff);if(direct.dir!==null)return {...direct,source:'مباشر'};const fallback=higherCheck(aggregated,tf,cutoff);if(fallback.dir!==null)return {...fallback,source:'تجميع شموع مغلقة',directReason:direct.why};if(tf===15&&direct.why.includes('شمعة مفقودة أثناء التداول')&&Array.isArray(halfHour)){const alt=higherCheck(halfHour,tf,cutoff,1800,true);if(alt.dir!==null)return {...alt,source:'30m بديل تجريبي من M15 — دون تأكيد H1',directReason:direct.why,missingTime:direct.missingTime};}return {dir:null,why:direct.why+'؛ البديل: '+fallback.why,source:'غير متاح',missingTime:direct.missingTime??fallback.missingTime};}
 // Experimental gold-only vetoes. Closed OHLC bars only; no claim of order-flow visibility.
 function goldGuard(a,dir,tf){
   const last=a.at(-1),prev=a.at(-2),hist=a.slice(-13),cl=hist.map(b=>b[4]);
   const path=cl.slice(1).reduce((s,c,i)=>s+Math.abs(c-cl[i]),0);
   const er=path?Math.abs(cl.at(-1)-cl[0])/path:0;
   const atr0=volatility(a.slice(0,-1)).atr;
   const tr=Math.max(last[2]-last[3],Math.abs(last[2]-prev[4]),Math.abs(last[3]-prev[4]));
   const shock=atr0>0?tr/atr0:Infinity;
   const [hi,lo]=range(a.slice(-21,-1));
   const sweepUp=last[2]>hi+0.1*atr0&&last[4]<hi;
   const sweepDown=last[3]<lo-0.1*atr0&&last[4]>lo;
   const reopening=last[0]-prev[0]!==tf*60;
   const extension=atr0>0?dir*(last[4]-ema(a.slice(0,-1).map(b=>b[4]),21))/atr0:Infinity;
   const reason=!(atr0>0)?'تذبذب مرجعي غير صالح':reopening?'أول شمعة بعد توقف السوق':shock>2.8?'قفزة سعرية استثنائية؛ انتظار شمعة تأكيد':dir===1&&sweepUp||dir===-1&&sweepDown?'اختراق محتمل كاذب ضد اتجاه الإشارة':er<0.22?'حركة متذبذبة منخفضة الكفاءة':dir&&extension>2.5?'السعر ممتد بعيداً عن المتوسط؛ انتظار فرصة أفضل':null;
   return {reason,er,shock,sweepUp,sweepDown,reopening,extension};
 }
 function goldGuardTest(){
   const make=(d)=>Array.from({length:80},(_,i)=>{const c=100+d*i*.03;return [1700000100+i*300,c,c+.35,c-.35,c]});
   const a=make(1),base=goldGuard(a,1,5);
   const shock=make(1);shock.at(-1)[2]+=4;
   const sweep=make(1);let b=sweep.at(-1);b[2]=sweep.at(-2)[2]+.2;b[4]=sweep.at(-2)[4]-.05;
   const down=make(-1),d=down.at(-1);d[3]=down.at(-2)[3]-.2;d[4]=down.at(-2)[4]+.05;
   const chop=make(0).map((x,i)=>[x[0],100,100.4,99.6,100+(i%2?.1:-.1)]);
   const gap=make(1);gap.at(-1)[0]+=300;
   const extended=make(1).map((x,i)=>{let c=100+i*.35;return [x[0],c,c+.18,c-.18,c]});
   return {trendPass:!base.reason,shockBlocked:goldGuard(shock,1,5).reason.includes('قفزة'),upSweepBlocked:goldGuard(sweep,1,5).reason.includes('اختراق'),downSweepBlocked:goldGuard(down,-1,5).reason.includes('اختراق'),chopBlocked:goldGuard(chop,1,5).reason.includes('الكفاءة'),reopenBlocked:goldGuard(gap,1,5).reopening,finite:Number.isFinite(base.er)&&Number.isFinite(base.shock),extensionBlocked:goldGuard(extended,1,5).reason==='السعر ممتد بعيداً عن المتوسط؛ انتظار فرصة أفضل'};
 }
 // Experimental early gold trend: ADX measures strength, not direction.
 function earlyGoldTrend(v,prev,older,score,alignment,momentum,structure){
   return [v.adx,v.diPlus,v.diMinus,prev,older,score].every(Number.isFinite)&&v.adx>=17&&v.adx<20&&v.adx>prev&&prev>older&&Math.abs(score)>=80&&alignment!==0&&momentum===alignment&&structure===alignment&&alignment*(v.diPlus-v.diMinus)>=5;
 }
 function earlyGoldTest(){
   const up={adx:19,diPlus:26,diMinus:18},down={adx:19,diPlus:18,diMinus:26};
   return {buy:earlyGoldTrend(up,18,17,100,1,1,1),sell:earlyGoldTrend(down,18,17,-100,-1,-1,-1),weakBlocked:!earlyGoldTrend({...up,adx:16},15,14,100,1,1,1),fallingBlocked:!earlyGoldTrend(up,19.5,18,100,1,1,1),oppositeBlocked:!earlyGoldTrend(down,18,17,100,1,1,1),disagreementBlocked:!earlyGoldTrend(up,18,17,100,1,1,0),missingBlocked:!earlyGoldTrend(up,NaN,17,100,1,1,1)};
 }
 function analyze(a,tf,asset,externalHigher){
 if(!Array.isArray(a)||a.length<60||!a.every((b,i)=>b.slice(0,5).every(Number.isFinite)&&b.slice(1,5).every(x=>x>0)&&b[2]>=Math.max(b[1],b[3],b[4])&&b[3]<=Math.min(b[1],b[4])&&(!i||b[0]>a[i-1][0])))return {dir:0,reason:'شموع غير كافية أو غير صالحة',groups:[],coverage:0};
 if(!continuous(a.slice(-30),tf*60,asset==='XAU'))return {dir:0,reason:'فجوات في آخر 30 شمعة',groups:[],coverage:0};
 const cl=a.map(b=>b[4]),p=cl.at(-1),e9=ema(cl,9),e21=ema(cl,21),e50=ema(cl,50),r=rsi(cl),v=volatility(a),atr=v.atr,mc=macd(cl),mid=n=>{const [h,l]=range(a.slice(-n));return (h+l)/2},tenkan=mid(9),kijun=mid(26),spanA=(tenkan+kijun)/2,spanB=mid(52);
 const [hi,lo]=range(a.slice(-21,-1)),[rh,rl]=range(a.slice(-6)),[ph,pl]=range(a.slice(-11,-6)),mean=avg(cl.slice(-20)),sd=Math.sqrt(avg(cl.slice(-20).map(x=>(x-mean)**2))),ht=aggregate(a,tf),hc=ht.map(b=>b[4]),hcCheck=asset==='XAU'?chooseHigher(externalHigher,ht,tf,a.at(-1)[0]+tf*60,tf===15?aggregate(a,tf,2):null):null,higher=asset==='XAU'?hcCheck.dir:hc.length>=22&&ht.slice(-22).every((b,i,x)=>!i||b[0]-x[i-1][0]===tf*60*(tf===5?3:4))?sign(ema(hc,9)-ema(hc,21)):null;
 const trend=sign(sign(e9-e21)+sign(e21-e50)+sign(tenkan-kijun)+sign(p-Math.max(spanA,spanB))*(p>Math.max(spanA,spanB)?1:0)+(p<Math.min(spanA,spanB)?-1:0),1);
 const momentum=sign((r>50&&r<75?1:r<50&&r>25?-1:0)+sign(mc[2]),0);
 const structure=sign((rh>ph&&rl>pl?1:rh<ph&&rl<pl?-1:0)+(p>hi?1:p<lo?-1:0));
 const groups=[{name:'الاتجاه وIchimoku (سحابة غير مزاحة)',vote:trend,w:35},{name:'الزخم RSI / MACD',vote:momentum,w:20},{name:'هيكل السعر / Donchian',vote:structure,w:25}];
 let vwap=null,rv=null;
 if(asset==='BTC'&&a.slice(-21).every(b=>Number.isFinite(b[6])&&b[6]>=0)){
 const day=Math.floor(a.at(-1)[0]/86400),session=a.filter(b=>Math.floor(b[0]/86400)===day&&Number.isFinite(b[6])&&b[6]>=0),total=session.reduce((s,b)=>s+b[6],0),base=avg(a.slice(-21,-1).map(b=>b[6]));
 if(total>0&&base>0){vwap=session.reduce((s,b)=>s+(b[2]+b[3]+b[4])/3*b[6],0)/total;rv=a.at(-1)[6]/base;let pressure=a.slice(-10).reduce((s,b,i,x)=>i?s+sign(b[4]-x[i-1][4])*b[6]:s,0);groups.push({name:'VWAP (البيانات المتاحة) / حجم Kraken',vote:sign(sign(p-vwap)+sign(pressure)),w:20})}
 }
 const coverage=groups.reduce((s,g)=>s+g.w,0),score=groups.reduce((s,g)=>s+g.vote*g.w,0)/coverage*100,alignment=sign(score),early=asset==='XAU'&&v.adx<20&&earlyGoldTrend(v,volatility(a.slice(0,-1)).adx,volatility(a.slice(0,-2)).adx,score,alignment,momentum,structure),reason=!(atr>0)?'ATR غير صالح':higher===null?(hcCheck?.why||'بيانات الفريم الأعلى غير كافية'):(!Number.isFinite(v.adx)||(v.adx<20&&!early))?'انتظار: ADX ضعيف؛ لا يوجد اتجاه مبكر مؤكد':Math.abs(score)<65?'اتفاق المحركات غير كافٍ':higher!==alignment?'الفريم الأعلى لا يؤكد الاتجاه':r>=75&&alignment===1||r<=25&&alignment===-1?'زخم متطرف':null;
 const guard=asset==='XAU'?goldGuard(a,alignment,tf):null,finalReason=reason||guard?.reason;
 if(hcCheck)groups.push({name:'الفريم الأعلى: '+hcCheck.source+(hcCheck.directReason?' ('+hcCheck.directReason+')':''),vote:hcCheck.dir||0,w:0});
 if(guard){groups.push({name:'كفاءة الحركة '+Math.round(guard.er*100)+'% (فلتر مستقل)',vote:0,w:0},{name:'نطاق الشمعة / ATR السابق '+guard.shock.toFixed(2)+'x',vote:0,w:0},{name:guard.sweepUp||guard.sweepDown?'اختراق محتمل كاذب — فحص السعر فقط':'لا اختراق فاشل ظاهر في آخر شمعة',vote:0,w:0});}
 return {dir:finalReason?0:alignment,reason:finalReason||(early?'اتجاه مبكر تجريبي: ADX صاعد وتوافق الاتجاه والزخم والهيكل':'اتفاق المحركات والفريم الأعلى'),early:!!early,guard,groups,score,coverage,higher,higherMissingTime:hcCheck?.missingTime??null,r,e9,e21,e50,atr,adx:v.adx,macd:mc[2],tenkan,kijun,spanA,spanB,hi,lo,bbUpper:mean+2*sd,bbLower:mean-2*sd,vwap,rv};
 }
 function selfTest(){let base=1700000100;const make=(d)=>Array.from({length:240},(_,i)=>{let c=100+d*i*.1+Math.sin(i*.65)*.4;return [base+i*300,c,c+.2,c-.2,c,0,10+i%3]});let up=analyze(make(1),5,'BTC'),down=analyze(make(-1),5,'BTC'),bad=make(1);bad[235][0]+=30;let gap=analyze(bad,5,'BTC'),gold=analyze(make(1),5,'XAU');return {up:up.score,down:down.score,upDirection:up.dir,downDirection:down.dir,gapBlocked:gap.dir===0&&gap.coverage===0,goldNoVolume:gold.coverage===80,btcVolume:up.coverage===100,finite:[up.atr,up.adx,up.score].every(Number.isFinite),insufficientBlocked:analyze([],5,'BTC').dir===0}}
 function sessionTest(){const start=Date.parse('2026-12-03T12:00:00Z')/1000,all=Array.from({length:96},(_,i)=>{let t=start+i*3600,c=100+i*.1;return [t,c,c+.2,c-.2,c]}).filter(b=>!closedSlot(b[0]));const cutoff=all.at(-1)[0]+3600,broken=all.filter((b,i)=>i!==all.length-3),future=all.concat([[cutoff,1000,1001,999,1000]]);return {weekendAllowed:higherGold(all,15,cutoff)===1,unexpectedGapBlocked:higherGold(broken,15,cutoff)===null,staleBlocked:higherGold(all,15,cutoff+3600)===null,futureExcluded:higherGold(future,15,cutoff)===higherGold(all,15,cutoff),missingBlocked:higherGold([],15,cutoff)===null};}
 function higherFallbackTest(){const start=Date.parse('2026-12-07T00:00:00Z')/1000,b=Array.from({length:26},(_,i)=>[start+i*900,100+i,101+i,99+i,100+i]),cutoff=start+26*900;const broken=b.filter((_,i)=>i!==20);return {directPreferred:chooseHigher(b,b,5,cutoff).source==='مباشر',fallbackAccepted:chooseHigher([],b,5,cutoff).dir===1,brokenBlocked:chooseHigher([],broken,5,cutoff).dir===null,staleBlocked:chooseHigher([],b,5,cutoff+900).dir===null,futureExcluded:chooseHigher([],b.concat([[cutoff,1,2,.5,1]]),5,cutoff).dir===1};}
 function calendarTest(){const sec=s=>Date.parse(s)/1000;const f=sec('2026-12-04T21:00:00Z'),s=sec('2026-12-06T23:00:00Z');const summerF=sec('2026-07-03T20:00:00Z'),summerS=sec('2026-07-05T22:00:00Z');return {winterWeekend:continuous([[f],[s]],3600,true),summerWeekend:continuous([[summerF],[summerS]],3600,true),missingBeforeClose:!continuous([[f-3600],[s]],3600,true),missingAfterOpen:!continuous([[f],[s+3600]],3600,true),dailyBreak:continuous([[sec('2026-12-07T21:00:00Z')],[sec('2026-12-07T23:00:00Z')]],3600,true),weekdayGap:!continuous([[s],[s+7200]],3600,true),quarterHourWeekend:continuous([[f+2700],[s]],900,true)};}
 function m15RecoveryTest(){const start=Date.parse('2026-12-06T23:00:00Z')/1000,cutoff=start+12*3600,make=(t,i)=>[t,100+i,101+i,99+i,100+i],m15=Array.from({length:48},(_,i)=>make(start+i*900,i)),old=Array.from({length:24},(_,i)=>make(Date.parse('2026-12-03T21:00:00Z')/1000+i*3600,i)),h1=old.concat(aggregate(m15,15)),half=aggregate(m15,15,2),gap=half.filter((_,i)=>i!==half.length-3),direct=Array.from({length:24},(_,i)=>make(cutoff-(24-i)*3600,i));return {screenshotGapRecovered:chooseHigher(h1,[],15,cutoff,half).source.startsWith('30m'),repairRemainsEligible:chooseHigher(h1,[],15,cutoff,half).missingTime===Date.parse('2026-12-04T21:00:00Z')/1000,recentGapBlocked:chooseHigher(h1,[],15,cutoff,gap).dir===null,tooFewBlocked:chooseHigher(h1,[],15,cutoff,half.slice(-21)).dir===null,staleBlocked:chooseHigher(h1,[],15,cutoff,half.slice(0,-1)).dir===null,primaryPreferred:chooseHigher(direct,[],15,cutoff,half).source==='مباشر',m5Unchanged:chooseHigher(h1,[],5,cutoff,half).dir===null};}
 return {analyze,selfTest,earlyGoldTest,sessionTest,goldGuardTest,higherFallbackTest,calendarTest,m15RecoveryTest};
})();
