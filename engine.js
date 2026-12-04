/* Each scheduled pulse carries the same timestamp for sound and animation. */
(() => {
  const defaults = {bpm: 100, meter: '4/4', division: 1, volume: 70, sound: 'wood', mode: 'normal', from: 60, to: 120, step: 5, interval: 30, onBars: 2, offBars: 2, minutes: 0, exercise: ''};
  const choices = {meter: ['2/4','3/4','4/4','5/4','6/8','7/8'], sound: ['wood','click','metal'], mode: ['normal','speed','gap'], exercise: ['','single','double','para','reverse','triplet','accent']};
  const ranges = {bpm:[30,300], division:[1,4], volume:[0,100], from:[30,300], to:[30,300], step:[1,270], interval:[1,3600], onBars:[1,64], offBars:[1,64], minutes:[0,60]};
  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem('rock.' + key)) ?? fallback; } catch { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem('rock.' + key, JSON.stringify(value)); } catch { engine.message = 'Браузер запретил сохранение данных.'; }
  }
  function normalize(key, value) {
    if (choices[key]) return choices[key].includes(value) ? value : defaults[key];
    const [min,max] = ranges[key];
    return Number.isFinite(+value) ? Math.min(max,Math.max(min,Math.round(+value))) : defaults[key];
  }
  const settings = {...defaults};
  const loaded = read('settings', {});
  for (const key of Object.keys(defaults)) settings[key] = normalize(key, loaded[key] ?? defaults[key]);
  let ctx, bus, timer, frame, lock, pending = false, token = 0;
  let next, beat, sub, stroke, bar, startTime, endTime, speedTime, visual = [], taps = [];
  const signal = () => document.dispatchEvent(new CustomEvent('change',{detail:{engine:true}}));
  const engine = window.engine = {settings, running:false, remaining:settings.minutes*60, sessions:read('sessions',[]), records:read('records',{}), message:'', start,stop,set,tap,master};
  function set(key,value) {
    if (!Object.hasOwn(defaults,key)) return;
    settings[key] = normalize(key,value);
    if (key === 'from') settings.to = Math.max(settings.from,settings.to);
    if (key === 'to') settings.from = Math.min(settings.from,settings.to);
    if (key === 'exercise' && value === 'triplet') settings.division = 3;
    if (key === 'volume' && bus) bus.gain.setTargetAtTime(settings.volume/100,ctx.currentTime,.005);
    if (!engine.running && key === 'minutes') engine.remaining = settings.minutes*60;
    if (engine.running && ['meter','division','exercise','mode'].includes(key)) {
      // Finish the look-ahead window and begin a fresh bar at the next event.
      bar = beat = sub = stroke = 0;
      if (key === 'mode' && value === 'speed') settings.bpm = settings.from;
      speedTime = next + settings.interval;
    }
    save('settings',settings);
    signal();
  }
  function tap() {
    const now = performance.now();
    if (now - taps.at(-1) > 2100) taps = [];
    taps.push(now);
    taps = taps.slice(-8);
    if (taps.length > 1) set('bpm',60000*(taps.length-1)/(now-taps[0]));
  }
  function master() {
    if (!settings.exercise) return;
    engine.records = read('records',{});
    engine.records[settings.exercise] = Math.max(engine.records[settings.exercise] || 0,settings.bpm);
    save('records',engine.records);
    signal();
  }
  function click(time,accent,weak) {
    const voice = ctx.createOscillator(), env = ctx.createGain();
    const [wave,hz,decay] = {wood:['sine',800,.045],click:['square',1300,.018],metal:['triangle',2300,.065]}[settings.sound];
    voice.type = wave;
    voice.frequency.setValueAtTime(hz*(accent?1.55:1),time);
    voice.frequency.exponentialRampToValueAtTime(hz*.65,time+decay);
    env.gain.setValueAtTime(.0001,time);
    env.gain.exponentialRampToValueAtTime(accent?.65:weak?.2:.4,time+.001);
    env.gain.exponentialRampToValueAtTime(.0001,time+decay);
    voice.connect(env); env.connect(bus);
    voice.onended = () => { voice.disconnect(); env.disconnect(); };
    voice.start(time); voice.stop(time+decay);
  }
  function schedule() {
    if (!engine.running) return;
    const now = ctx.currentTime;
    if (next < now) next = now+.006;
    while (next < now+.10 && next < endTime-1e-8) {
      if (settings.mode === 'speed' && next >= speedTime-1e-8) {
        speedTime += settings.interval;
        set('bpm',Math.min(settings.to,settings.bpm+settings.step));
      }
      const silent = settings.mode === 'gap' && bar%(settings.onBars+settings.offBars)>=settings.onBars;
      if (!silent) click(next,(!beat && !sub)||(settings.exercise==='accent' && stroke%4===0),sub>0);
      visual.push({time:next,beat,sub,stroke,silent});
      next += 60/settings.bpm/settings.division;
      stroke++;
      if (++sub >= settings.division) {
        sub = 0;
        if (++beat >= parseInt(settings.meter,10)) { beat = 0; bar++; }
      }
    }
    if (now >= endTime) { stop(); return; }
    const left = Number.isFinite(endTime) ? Math.ceil(endTime-Math.max(now,startTime)) : 0;
    if (engine.remaining !== left) {engine.remaining=left; signal();}
    timer = setTimeout(schedule,25);
  }
  function draw() {
    if (!engine.running) return;
    const stamp = ctx.getOutputTimestamp?.();
    const now = stamp?.performanceTime ? Math.min(ctx.currentTime,stamp.contextTime+(performance.now()-stamp.performanceTime)/1000) : ctx.currentTime;
    while (visual.length && visual[0].time<=now) document.dispatchEvent(new CustomEvent('pulse',{detail:visual.shift()}));
    frame=requestAnimationFrame(draw);
  }
  async function start() {
    if (engine.running || pending) return;
    pending=true;
    const id=++token;
    engine.message='';
    try {
      ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      const resumed=ctx.resume();
      await resumed;
      if (id!==token || document.hidden) return;
      localStorageSafeClaim();
      bus=ctx.createGain(); bus.gain.value=settings.volume/100; bus.connect(ctx.destination);
      startTime=next=ctx.currentTime+.035;
      endTime=settings.minutes ? startTime+settings.minutes*60 : Infinity;
      speedTime=startTime+settings.interval;
      if(settings.mode==='speed') set('bpm',settings.from);
      stroke=sub=beat=bar=0;
      engine.running=true;
      ctx.onstatechange=()=>{if(engine.running && ctx.state!=='running') stop();};
      schedule(); draw(); signal();
      if(navigator.wakeLock) {
        const acquired=await navigator.wakeLock.request('screen').catch(()=>null);
        if(id===token) lock=acquired; else acquired?.release().catch(()=>{});
      }
    } catch { stop(); engine.message='Не удалось включить звук. Нажмите «Старт» ещё раз.'; signal(); }
    finally {if(id===token) pending=false;}
  }
  const owner=String(Math.random());
  function localStorageSafeClaim() {try {localStorage.setItem('rock.owner',owner);}catch{}}
  window.addEventListener('storage',e=>{
    if(e.key==='rock.owner' && e.newValue!==owner && readOwner()!==owner) stop();
  });
  function readOwner(){try{return localStorage.getItem('rock.owner');}catch{return '';}}
  function stop() {
    token++; pending=false;
    if(!engine.running) return;
    engine.running=false;
    clearTimeout(timer); cancelAnimationFrame(frame); visual=[];
    bus.disconnect(); bus=null;
    lock?.release().catch(()=>{}); lock=null;
    const seconds=Math.max(0,Math.min(endTime,ctx.currentTime)-startTime);
    if(seconds>0){
      engine.sessions=read('sessions',[]);
      const finish=Date.now();
      let cursor=finish-seconds*1000;
      while(cursor<finish){
        const day=new Date(cursor);
        const date=[day.getFullYear(),String(day.getMonth()+1).padStart(2,'0'),String(day.getDate()).padStart(2,'0')].join('-');
        day.setHours(24,0,0,0);
        const boundary=Math.min(day.getTime(),finish);
        const duration=(boundary-cursor)/1000;
        const entry=engine.sessions.find(s=>s.date===date);
        if(entry) entry.seconds+=duration; else engine.sessions.push({date,seconds:duration});
        cursor=boundary;
      }
      save('sessions',engine.sessions);
    }
    engine.remaining=ctx.currentTime>=endTime ? 0 : settings.minutes*60;
    signal();
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden) stop();});
  window.addEventListener('pagehide',stop);
})();

