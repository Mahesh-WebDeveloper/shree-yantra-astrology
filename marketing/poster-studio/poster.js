const q=new URLSearchParams(location.search),i=Number(q.get('i')),social=q.get('variant')==='social';
const data=[
['भविष्य को लेकर<br>उलझन में हैं?','काम, धन और रिश्तों के सवाल अपनी कुंडली से जोड़कर देखें।','व्यक्तिगत ज्योतिष'],
['आज क्या होगा<br>आपके साथ?','अपना दैनिक राशिफल पढ़ें या सुनें।','मेरा राशिफल'],
['जानें अपने<br>भाग्य के राज़','जन्म कुंडली में ग्रह, भाव और दशा को सरल भाषा में समझें।','जन्म कुंडली'],
['फ़ोटो से जानें<br>अपना भविष्य','अपनी हथेली की रेखाओं के पारंपरिक संकेत समझें।','हस्तरेखा अध्ययन'],
['हर काम करें<br>शुभ समय पर','अपने शहर का पंचांग और चौघड़िया एक नज़र में देखें।','पंचांग और चौघड़िया'],
['सफलता के लिए<br>सही मुहूर्त','विवाह, गृह प्रवेश और वाहन खरीद का शुभ समय खोजें।','शुभ मुहूर्त'],
['शिशु के लिए<br>सबसे शुभ नाम','नाम का अक्षर चुनें और सुंदर अर्थ वाले नाम खोजें।','शिशु नामकरण'],
['भक्ति का<br>पावन खज़ाना','गीता पढ़ें, चालीसा खोलें या अपनी पसंद की आरती सुनें।','भक्ति संग्रह']];
const header='<header><img src="assets/logo.png"><div><b>श्री यंत्र ज्योतिष</b><small>SHREE YANTRA ASTROLOGY</small></div></header>';
const sample='<span class="example">उदाहरण</span>';
const paths=['M3 11L12 3L21 11V21H15V14H9V21H3Z','M12 2a10 10 0 1 0 .1 0 M12 6v6l4 2','M2 2h20v20H2z M2 2l20 20M22 2L2 22','M2 4q5-2 10 2q5-4 10-2v15q-5-2-10 1q-5-3-10-1z M12 6v14','M12 3a4 4 0 1 0 .1 0 M3 21q0-12 9-11q9-1 9 11','M3 4h18v17H3z M3 9h18 M8 2v4 M16 2v4'];
const icon=n=>'<svg class="ic" viewBox="0 0 24 24"><path d="'+paths[n]+'" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
const nav='<div class="nav">'+['होम','चौघड़िया','कुंडली','भक्ति','प्रोफ़ाइल'].map((s,j)=>'<div>'+icon(j)+s+'</div>').join('')+'</div>';
const player=s=>'<span class="listen">▶　'+s+'　<span class="wave">╵╷│╵│╷╵</span></span>';
async function svg(name,cls){return (await (await fetch('assets/'+name+'.svg')).text()).replace('<svg ','<svg class="'+cls+'" ')}
const chart='<svg viewBox="0 0 300 220" class="drawing"><g fill="none" stroke="#946734" stroke-width="1.6"><path d="M35 1h230v218H35z M35 1L265 219 M265 1L35 219 M150 1L265 110L150 219L35 110Z"/></g><g text-anchor="middle" fill="#481c2a" font-size="17"><text x="150" y="65">लग्न</text><text x="93" y="115">चंद्र</text><text x="205" y="115">गुरु</text><text x="150" y="168">शुक्र</text></g></svg>';
async function scene(){
switch(i){
case 0:return '<div class="device home">'+sample+'<small>श्री यंत्र ज्योतिष</small><h2 class="uiTitle">नमस्ते, आरव</h2><div class="ui"><h3>आज का पंचांग</h3><small>जयपुर</small><div class="line"></div><div class="metrics"><div>तिथि<b>द्वितीया</b></div><div>नक्षत्र<b>रोहिणी</b></div></div></div><div class="ui purple"><h3>मेरा राशिफल</h3><small>जन्म राशि · सिंह</small><p>आज किसी पुराने सवाल पर नई बात समझ आ सकती है।</p><b>पूरा राशिफल पढ़ें　→</b></div>'+nav+'</div><div class="call one">'+icon(2)+'जन्म कुंडली</div><div class="call two">'+icon(5)+'दैनिक पंचांग</div>';
case 1:return '<div class="device">'+sample+'<h2 class="uiTitle">मेरा राशिफल</h2><small>दैनिक　 साप्ताहिक　 मासिक　 वार्षिक</small><div class="line"></div><b>जन्म राशि · सिंह</b><div class="ui"><div class="metrics"><div>शुभ रंग<b>केसरिया</b></div><div>शुभ अंक<b>7</b></div></div><p align="center">शुभ समय<br><b>5:41 AM – 6:29 AM</b></p></div><div class="ui purple"><h3>आज का राशिफल</h3><p>अधूरी बातचीत फिर शुरू हो सकती है। अपनी बात कहने से पहले सामने वाले को थोड़ा वक्त दें।</p>'+player('सुनें')+'</div><small>करियर　 धन ₹　 परिवार　 ऊर्जा</small></div>';
case 2:return '<section>'+sample+'<h2 class="uiTitle">मेरी जन्म कुंडली</h2><small>लग्न चार्ट</small>'+chart+'<div class="line"></div><span class="sub">जन्म तिथि　•　समय　•　स्थान</span></section>';
case 3:return '<section>'+sample+'<h2 class="uiTitle">मेरी हस्तरेखा</h2><small>बायाँ हाथ</small>'+await svg('palm','drawing')+'<div class="line"></div><b>स्वभाव · कामकाज · रिश्ते</b><p>आप फैसले तक पहुँचने से पहले बात के दोनों पहलू समझना पसंद करते हैं।</p></section>';
case 4:return '<section>'+sample+'<h2 class="uiTitle">आज का पंचांग</h2><div class="sub">जयपुर</div><div class="metrics"><div>तिथि<b>द्वितीया</b></div><div>नक्षत्र<b>रोहिणी</b></div><div>सूर्योदय<b>६:४८</b></div></div><div class="line"></div><h3>दिन का चौघड़िया</h3><div class="pair">लाभ　 ──　<span class="chip">अमृत</span>　──　 काल</div><small>अमृत काल • सुबह ८:१२ से ९:३६</small></section>';
case 5:return '<section>'+sample+'<h2 class="uiTitle">शुभ मुहूर्त</h2><span class="chip">⌂　गृह प्रवेश</span><div class="line"></div><div class="twoCol"><div><div class="date">१८</div><p>फ़रवरी</p></div><div><small>सुबह का मुहूर्त</small><h2>९:२० से<br>१०:४५</h2></div></div></section>';
case 6:return '<section>'+sample+'<h2 class="uiTitle">शिशु के शुभ नाम</h2><small>चुना अक्षर · वि</small><div class="line"></div><span class="heart">♡</span><div class="big">विहान</div><p>भोर (सुबह की पहली किरण)</p><div class="line"></div><div class="legend"><b>नाम राशि · वृषभ</b><b>नामांक · ७</b></div></section>';
case 7:return '<section>'+sample+'<h2 class="uiTitle">दिव्य भक्ति संग्रह</h2>'+await svg('book','drawing')+'<h3>श्रीमद्भगवद्गीता</h3><small>अध्याय २　·　सांख्य योग</small><div class="line"></div><div class="legend"><b>आरती · जय गणेश देवा</b>'+player('प्ले')+'</div></section>';
}}
const canvas=document.querySelector('main');
if(i===8){canvas.className='feature';canvas.innerHTML=header+'<div class="top"><h1>संपूर्ण वैदिक ज्योतिष</h1><p>कुंडली • राशिफल • हस्तरेखा • पंचांग</p></div>'+await svg('seal','emblem');}
else{if([1,4,6].includes(i))canvas.className='cream';const [title,sub,foot]=data[i];canvas.innerHTML=header+'<div class="top"><h1>'+title+'</h1><p>'+sub+'</p></div><div class="stage"><div class="orbit"></div>'+await scene()+'</div><footer class="footer"><span>'+foot+'</span>'+(social?'<img src="assets/google-play.png" alt="Get it on Google Play">':'<span class="folio">0'+(i+1)+' / 08</span>')+'</footer>';canvas.querySelector('section')?.classList.add('surface')}
document.documentElement.dataset.ready='1';
