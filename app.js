'use strict';
const $ = id => document.getElementById(id);
const s = engine.settings;
const drills = {
 single:['Одиночные удары','RLRL','Чередуйте руки. Держите палочки свободно и добивайтесь одинаковой высоты отскока.'],
 double:['Двойные удары','RRLL','Сыграйте два ровных удара одной рукой, затем другой. Контролируйте отскок пальцами, чтобы второй удар звучал так же ясно.'],
 para:['Парадидл','RLRRLRLL','Соедините два одиночных удара с двойкой. Каждую следующую четвёрку начинайте другой рукой.'],
 reverse:['Обратный парадидл','RRLRLLRL','Начинайте каждую четвёрку с двойки. После двух ударов одной рукой сыграйте два чередующихся удара.'],
 triplet:['Триоли','RLRLRL','Разделите долю на три равные части и чередуйте руки. Начало следующей тройки приходится на другую руку.'],
 accent:['Акцентированные удары','RLRLRLRL','Выделяйте первый удар каждой четвёрки (знак >). Поднимайте ведущую палочку выше, а остальные удары играйте тихо, близко к пэду.']
};
const fmt = value => String(Math.max(0,Math.floor(value))).padStart(2,'0');
const time = seconds => fmt(seconds/60)+':'+fmt(seconds%60);
function button(parent, title, action, value){
 const el=document.createElement('button'); el.textContent=title; el.onclick=action;
 if(value!==undefined) el.dataset.value=value;
 parent.append(el);return el;
}
function group(id,key,options){
 for(const [value,title] of options) button($(id),title,()=>engine.set(key,value),value);
}
group('meters','meter',['2/4','3/4','4/4','5/4','6/8','7/8'].map(v=>[v,v]));
group('divisions','division',[[1,'Четверти'],[2,'Восьмые'],[3,'Триоли'],[4,'16-е']]);
group('modes','mode',[['normal','Обычный'],['speed','Скорость'],['gap','Чувство ритма']]);
for(const n of [-10,-5,-1,1,5,10]) button(document.querySelector('.steps'),n>0?'+'+n:String(n),()=>engine.set('bpm',s.bpm+n));
for(const n of [0,5,10,15,20,30,60]) $('minutes').add(new Option(n?n+' мин':'Без таймера',n));
for(const [id,[name]] of Object.entries(drills)) $('exercise').add(new Option(name,id));
function selectPage(id){
 for(const el of document.querySelectorAll('main>section')) el.hidden=el.id!==id;
 for(const el of document.querySelectorAll('nav button')) el.classList.toggle('selected',el.dataset.page===id);
 if(id==='training'&&!s.exercise)engine.set('exercise','single');
 if(id==='metro')drawWave();
 if(id==='history')historyView();
}
document.querySelectorAll('nav button').forEach(el=>el.onclick=()=>selectPage(el.dataset.page));
for(const id of ['play','exPlay']) $(id).onclick=()=>engine.running?engine.stop():engine.start();
$('master').onclick=()=>{engine.master();render()};
$('tempo').oninput=e=>engine.set('bpm',Number(e.target.value));
$('volume').oninput=e=>engine.set('volume',Number(e.target.value));
$('tap').onclick=()=>engine.tap();
for(const id of ['minutes','sound','exercise']) $(id).onchange=e=>engine.set(id,id==='minutes'?Number(e.target.value):e.target.value);
let lastMode,lastExercise;
function modeForm(){
 const box=$('params');box.replaceChildren();
 const fields=s.mode==='speed'?[['from','Старт, BPM',30,300],['to','Цель, BPM',30,300],['step','Шаг, BPM',1,270],['interval','Интервал, с',1,3600]]:s.mode==='gap'?[['onBars','Со звуком, тактов',1,64],['offBars','В тишине, тактов',1,64]]:[];
 for(const [key,text,min,max] of fields){
  const label=document.createElement('label'),input=document.createElement('input');label.textContent=text;input.type='number';input.min=min;input.max=max;input.value=s[key];input.dataset.key=key;
  input.onchange=()=>{engine.set(key,Number(input.value));input.value=s[key]};label.append(input);box.append(label);
 }
}
function drawWave(phase=0){
 const canvas=$('wave'),w=canvas.clientWidth;if(!w)return;
 const scale=devicePixelRatio||1;canvas.width=w*scale;canvas.height=53*scale;const ctx=canvas.getContext('2d');ctx.scale(scale,scale);ctx.strokeStyle='#5e3827';ctx.lineWidth=1.2;ctx.beginPath();
 for(let x=0;x<=w;x++){const t=(x/w*4+phase)%1;const y=29+Math.sin(t*53)*Math.exp(-t*9)*30+Math.sin(x*.31)*1.3; x?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.stroke();
}
window.addEventListener('resize',()=>drawWave());
function render(){
 $('bpm').textContent=s.bpm;$('tempo').value=s.bpm;$('volume').value=s.volume;$('vol').textContent=s.volume+'%';$('minutes').value=s.minutes;$('sound').value=s.sound;
 $('clock').textContent=(engine.running || s.minutes ? time(engine.remaining || 0) : '—:—');
 $('play').textContent=engine.running?'■　Стоп':'▶　Старт';$('exPlay').textContent=$('play').textContent+' · '+s.bpm+' BPM';
 $('state').textContent=engine.running?'● ИГРАЕТ':'● ОСТАНОВЛЕН';
 for(const [id,key] of [['meters','meter'],['divisions','division'],['modes','mode']])for(const el of $(id).children){const active=el.dataset.value===String(s[key]);el.classList.toggle('active',active);el.setAttribute('aria-pressed',active)}
 const eighth=s.meter.endsWith('/8');[...$('divisions').children].forEach((el,i)=>el.textContent=(eighth?['Восьмые','16-е','Триоли','32-е']:['Четверти','Восьмые','Триоли','16-е'])[i]);
 const count=parseInt(s.meter);if($('lights').children.length!==count){$('lights').replaceChildren();for(let i=0;i<count;i++)$('lights').append(document.createElement('i'))}
 if(lastMode!==s.mode){modeForm();lastMode=s.mode}
 for(const input of $('params').querySelectorAll('input'))if(input!==document.activeElement)input.value=s[input.dataset.key];
 if(lastExercise!==s.exercise&&drills[s.exercise]){
 const [title,pattern,tech]=drills[s.exercise];$('exercise').value=s.exercise;$('exTitle').textContent=title;$('tech').textContent=tech;$('hands').replaceChildren();
 [...pattern].forEach((hand,i)=>{const el=document.createElement('b');el.className=hand==='L'?'left':'';el.textContent=(s.exercise==='accent'&&i%4===0?'›':'')+hand;$('hands').append(el)});lastExercise=s.exercise}
 $('exStat').textContent='Освоенный темп: '+(engine.records[s.exercise]?engine.records[s.exercise]+' BPM':'ещё не записан');
 $('notice').textContent=engine.message||'';
 if(!engine.running){document.querySelectorAll('.lit').forEach(el=>el.classList.remove('lit'));$('lights').firstChild?.classList.add('lit')}
 if(!$('history').hidden)historyView();
}
document.addEventListener('pulse',({detail:p})=>{
 [...$('lights').children].forEach((el,i)=>el.classList.toggle('lit',i===p.beat));
 const hands=$('hands').children;[...hands].forEach((el,i)=>el.classList.toggle('lit',i===p.stroke%hands.length));
 if(!p.sub){drawWave(p.beat*.11);if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('bpm').animate([{opacity:.7},{opacity:1}],{duration:130});$('state').textContent=p.silent?'○ ТИХИЙ ТАКТ':'● ИГРАЕТ'}
});
let month=new Date();month.setDate(1);let picked='';
const localDate=d=>[d.getFullYear(),fmt(d.getMonth()+1),fmt(d.getDate())].join('-');
function historyView(){
 const sums={};let total=0;for(const row of engine.sessions){sums[row.date]=(sums[row.date]||0)+row.seconds;total+=row.seconds}
 $('total').textContent=time(total);$('month').textContent=month.toLocaleDateString('ru',{month:'long',year:'numeric'});const box=$('calendar');box.replaceChildren();
 for(const d of ['Пн','Вт','Ср','Чт','Пт','Сб','Вс']){const el=document.createElement('small');el.textContent=d;box.append(el)}
 for(let i=0;i<(month.getDay()+6)%7;i++)box.append(document.createElement('span'));
 const d=new Date(month);while(d.getMonth()===month.getMonth()){const key=localDate(d);const el=button(box,d.getDate(),()=>{picked=key;historyView()});el.classList.toggle('trained',!!sums[key]);el.classList.toggle('picked',key===(picked||localDate(new Date())));d.setDate(d.getDate()+1)}
 const date=picked||localDate(new Date());$('day').textContent=date.split('-').reverse().join('.')+' · '+time(sums[date]||0)+' занятий';$('records').replaceChildren();
 for(const [key,[name]] of Object.entries(drills)){const el=document.createElement('div'),b=document.createElement('b');el.textContent=name;b.textContent=engine.records[key]?engine.records[key]+' BPM':'—';el.append(b);$('records').append(el)}
}
for(const [id,n] of [['prev',-1],['next',1]])$(id).onclick=()=>{month.setMonth(month.getMonth()+n);picked=localDate(month);historyView()};
document.addEventListener('change',e=>{if(e.detail?.engine)render()});
render();drawWave();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{$('offline').textContent='Готов к офлайну'}).catch(()=>{$('offline').textContent='Кеш недоступен'});

