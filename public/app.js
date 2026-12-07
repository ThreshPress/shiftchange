const app = document.querySelector('#app');
const notice = document.querySelector('#notice');
const groupData = await (await fetch('/groups.json')).json();
const groups = Object.fromEntries(groupData.map(g => [g.id,g]));
const letters = ['A','B','C'];
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button = (action,label,cls='btn',extra='') => '<button type="button" class="'+cls+'" data-action="'+action+'" '+extra+'>'+label+'</button>';
const listen = () => 'speechSynthesis' in window ? button('listen','◖)) &nbsp;Listen','sub','aria-label="Listen to the clue and choices"') : '';
const back = () => button('home','← Home','sub back');
const urlRoom = new URLSearchParams(location.search).get('room') || '';
let session, state, pending = false, pollTimer, boost = false, practice, bank, screen, voiceText = '', revision = 0;
function message(t='') { notice.textContent=t; }
function stopVoice(){ window.speechSynthesis?.cancel(); }
function page(name,html) {
  screen=name; app.innerHTML=html;
}
function moveTop(){window.scrollTo(0,0);app.tabIndex=-1;app.focus({preventScroll:true});}
async function api(path,method='GET',data,token) {
  const response=await fetch(path,{method,headers:{...(data?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:data?JSON.stringify(data):undefined,cache:'no-store'});
  const body=await response.json();
  if(!response.ok) throw Object.assign(new Error(body.error || 'Try again.'),{status:response.status});
  return body;
}
function home() {
  clearTimeout(pollTimer); revision++; session=null; state=null; practice=null; boost=false; sessionStorage.removeItem('shift-pass');
  history.replaceState(null,'','/'); message(); stopVoice();
  page('home',`<section class="hero"><div class="hero-copy"><span class="eyebrow">The workplace challenge</span><h1>Clock in.<span>Game on.</span></h1><p>Read a workplace clue. Make your pick. Take your shot at the top spot.</p></div><div class="hero-photo"><img src="/photos/team.jpg" alt="${esc(groups.team.alt)}"><span class="photo-tag">On shift / Café crew</span></div></section>
  <section class="entry"><div class="card join"><span class="kicker">For players</span><h2>Join the crew</h2><p>Enter the code on the TV.</p><form id="joinform" class="inline"><label for="code" class="sr">Six-digit room code</label><input class="code" id="code" placeholder="Room code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="off"><button class="btn" type="submit">Join →</button></form></div>
  <div class="card"><span class="kicker">For teachers</span><h2>Host a shift</h2><p>Run the game on the class screen.</p>${button('setup','Set up a game →','sub')}</div>
  <div class="card"><span class="kicker">Solo practice</span><h2>Study lounge</h2><p>Pick a topic. Practice at your pace.</p>${button('study','Start studying →','sub')}</div></section>`);
}
function setup() {
  page('setup',`<div class="pane">${back()}<section class="panel"><span class="eyebrow">Teacher desk</span><h1>Host a shift</h1><p>Share this screen on the TV. Students play on their own devices.</p><label for="length"><b>Choose your shift</b></label><select id="length"><option value="6">Quick shift · 6 clues</option><option value="12">Double shift · 12 clues</option><option value="30">Full shift · all 30 terms</option></select>${button('create','Open the room →','btn orange')}<details><summary>Scoring and pacing</summary><p>Each correct pick earns 100 points. Players can use one Power Punch per game to double a correct pick. Reading time never affects points.</p><p>Reveal each answer when the class is ready. If at least half the crew gets it right, the class earns a stamp. Tied scores share a place.</p></details></section></div>`);
}
function savePass(s){session=s;sessionStorage.setItem('shift-pass',JSON.stringify(s));history.replaceState(null,'','/?room='+s.code);}
function roomPath(action=''){return '/api/rooms/'+session.code+(action?'/'+action:'');}
function startPoll(){clearTimeout(pollTimer);pollTimer=setTimeout(refresh,1000);}
async function refresh() {
  if(!session) return;
  const mine=revision;
  try{
    const incoming=await api(roomPath(),'GET',null,session.token);
    if(mine!==revision) return;
    if(notice.dataset.offline){message();delete notice.dataset.offline;}
    sync(incoming);
  }catch(e){
    if(mine!==revision) return;
    if(e.status===404||e.status===403){home();message(e.message);return;}
    notice.dataset.offline='1';message('Reconnecting to the room…');
  }finally{if(session && mine===revision) startPoll();}
}
function scene(q) {
  const g=groups[q.group];
  return `<div class="round-grid"><div class="scene"><img src="/photos/${g.id}.jpg" alt="${esc(g.alt)}"><span class="photo-tag">${esc(g.title)}</span></div><section class="ticket"><span class="kicker">${esc(q.label)}</span><blockquote>${esc(q.prop)}</blockquote><h1>${esc(q.prompt)}</h1></section></div>`;
}
function choices(q,pick,correct,active){
  return '<div class="choices">'+q.choices.map((v,i)=>{
    const cls='tile'+(pick===i?' picked':'')+(correct===i?' correct':'')+(pick===i && correct!=null && pick!==correct?' incorrect':'');
    const inside='<span class="letter">'+letters[i]+'</span><span>'+esc(v)+'</span>';
    return active?button('pick',inside,cls,'data-i="'+i+'"'):'<div class="'+cls+'">'+inside+'</div>';
  }).join('')+'</div>';
}
function speech(q,revealed=false){
  return q.label+'. '+q.prop+'. '+q.prompt+'. '+q.choices.map((c,i)=>letters[i]+'. '+c).join('. ')+(revealed?'. Answer. '+q.choices[q.correct]+'. '+q.why:'');
}
function progress(i,n){return '<div class="progress" aria-hidden="true"><i style="width:'+100*(i+1)/n+'%"></i></div>';}
function scoreList(rows) {
  return '<section class="ranking"><h2>Top of the shift</h2><ol>'+rows.map(r=>'<li><span class="place">#'+r.place+'</span><b>'+esc(r.name)+'</b><b>'+r.score+' pts</b></li>').join('')+'</ol></section>';
}
function review(rows){
  return rows.length?'<details><summary>Review '+rows.length+' '+(rows.length===1?'term':'terms')+'</summary>'+rows.map(q=>'<div class="reviewrow"><b>'+esc(q.term)+'</b>'+esc(q.why)+'</div>').join('')+'</details>':'';
}
function sync(s){
  const previous=state;
  if(previous && JSON.stringify(previous)===JSON.stringify(s)) return;
  state=s;
  const newRound=!previous||previous.index!==s.index||previous.phase!==s.phase;
  if(newRound){boost=false;stopVoice();}
  if(!newRound && s.phase==='question' && JSON.stringify(previous.me)===JSON.stringify(s.me)) {
    const el=document.querySelector('[data-count]'); if(el)el.textContent=s.answered+' / '+s.players+' locked in'; return;
  }
  if(s.phase==='lobby') lobby(s);
  else if(s.phase==='done') finish(s);
  else live(s);
  if(newRound) moveTop();
}
function punchCard(s){
  const dots=Array.from({length:s.total},(_,i)=>'<i aria-hidden="true" class="punch '+(i<s.stamps?'punched':'')+'">'+(i<s.stamps?'★':'')+'</i>').join('');
  return '<section class="timecard"><div><span class="kicker">Class timecard</span><b>'+s.stamps+' / '+s.total+' crew stamps</b></div><div class="punches">'+dots+'</div></section>';
}
function lobby(s){
  const host=s.role==='host';
  const roster='<div class="roster">'+s.roster.map(n=>'<span>'+esc(n)+'</span>').join('')+'</div>';
  page('lobby',`<div class="bar"><span class="eyebrow">Shift lobby</span><span class="tag">${s.total} clues</span></div><div class="roombox"><section class="panel dark"><span class="eyebrow">${host?'Join on your iPad':'Your crew name'}</span>${host?`<div class="scanjoin"><img src="/join-qr/${s.code}.svg?secure=${location.protocol==='https:'?'yes':'no'}" width="174" height="174" alt="Scan this code with your iPad camera to open the room"><span>Scan with your iPad camera, then tap <b>Join</b>.</span></div><p class="url">${esc(location.host)}</p><div class="roomcode">${s.code}</div>${button('copy','Copy join link','sub')}`:`<h1>${esc(s.me.name)}</h1><p>Watch for the first clue. Your teacher starts the shift.</p>`}</section><section class="panel"><span class="eyebrow">Crew roster</span><h2>${s.players} clocked in</h2>${roster}${host?button('advance','Start the shift →','btn orange',s.players?'':'disabled'):'<p class="quiet">One Power Punch can double a correct answer. Choose when to use it.</p>'}</section></div>${host?'<p class="quiet">100 points per correct pick. One Power Punch each. Take the time you need.</p>':''}`);
}
function live(s){
  const host=s.role==='host',q=s.q, revealed=s.phase==='reveal',a=s.me?.answer;
  voiceText=speech(q,revealed);
  const open=!host&&!revealed&&!a;
  const resultText=host?'Answer':!a?'Time to review':a.choice===q.correct?'Correct! +'+(a.boost?200:100)+' points':'Learn this one';
  const info=revealed?`<div class="feedback"><strong>${resultText} · ${esc(q.choices[q.correct])}</strong>${esc(q.why)}</div>`:'';
  let tools='';
  if(host){
    tools=button('advance',revealed?(s.index+1===s.total?'See final scores →':'Next clue →'):'Reveal answer','btn orange')+'<span class="status" data-count>'+s.answered+' / '+s.players+' locked in</span>';
  }else if(open){
    tools=s.me.boost?button('boost',boost?'★ Power Punch armed · 2×':'☆ Use Power Punch · 2×','boost'+(boost?' on':''),'aria-pressed="'+boost+'"'):'<b>Power Punch used</b>';
  }else if(!revealed){tools='<b role="status">Locked in · '+letters[a.choice]+(a.boost?' · Power Punch armed':'')+'</b>';}
  const stamp=revealed?'<span class="tag '+(s.stamped?'fill':'')+'">'+(s.stamped?'★ Crew stamp earned':'Crew stamps')+' · '+s.stamps+'</span>':'';
  page('live',`<div class="bar"><span class="eyebrow">${host?'Class screen':esc(s.me.name)+' · '+s.me.score+' pts'}</span><span class="tag">Clue ${s.index+1} / ${s.total}</span></div>${progress(s.index,s.total)}${scene(q)}${choices(q,a?.choice,revealed?q.correct:null,open)}${info}<div class="actions between"><div class="actions" style="margin:0">${tools}</div><div class="meta">${stamp}${listen()}</div></div>${revealed?punchCard(s):''}${revealed&&host?scoreList(s.leaders):''}`);
}
function finish(s){
  const host=s.role==='host';
  page('done',`<div class="pane"><div class="result"><span class="eyebrow">Shift complete</span><h1>${host?'Crew clocked out!':esc(s.me.name)}</h1>${host?'<p>'+s.players+' players finished the shift.</p>':'<p><b>'+s.me.score+' points · Place #'+s.me.place+'</b></p>'}</div>${punchCard(s)}${scoreList(s.leaders)}${host?'':review(s.me.review)}<div class="actions">${button('home','Back to the arcade','btn')}</div></div>`);
}
async function study(){
  if(!bank) bank=await api('/api/practice');
  practice=null;stopVoice();
  page('study',`${back()}<section class="top"><span class="eyebrow">Solo practice</span><h1>Study lounge</h1><p>Choose a topic. Hear each clue, pick an answer, and try missed terms again.</p></section>${button('practice','Mix all 30 terms →','btn','data-group="all"')}<div class="topics">${groupData.map(g=>`<button data-action="practice" data-group="${g.id}"><img src="/photos/${g.id}.jpg" alt=""><b>${esc(g.title)}</b><small>${bank.filter(q=>q.group===g.id).length} terms →</small></button>`).join('')}</div>`);moveTop();
}
function shuffle(items) {
  const out=[...items];for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;
}
function beginPractice(items){
  practice={items:shuffle(items).map(q=>{const term=q.choices[q.correct], c=shuffle(q.choices);return {...q,choices:c,correct:c.indexOf(term)};}),i:0,pick:null,missed:[]};
  practiceRound();moveTop();
}
function practiceRound(){
  const {items,i,pick}=practice,q=items[i],reveal=pick!==null;
  voiceText=speech(q,reveal);
  page('practice',`<div class="bar">${button('study','← Topics','sub')}<span class="tag">Solo · ${i+1} / ${items.length}</span></div>${progress(i,items.length)}${scene(q)}${choices(q,pick,reveal?q.correct:null,!reveal)}${reveal?`<div class="feedback" role="status"><strong>${pick===q.correct?'Correct!':'Answer'} · ${esc(q.choices[q.correct])}</strong>${esc(q.why)}</div>`:''}<div class="actions">${reveal?button('practice-next',i+1===items.length?'Finish practice →':'Next clue →','btn orange'):''}${listen()}</div>`);
}
function practiceNext(){
  stopVoice();
  if(++practice.i<practice.items.length){practice.pick=null;practiceRound();}
  else{
    const {items,missed}=practice;
    page('study-done',`<div class="pane"><div class="result"><span class="eyebrow">Study lounge</span><h1>Practice complete.</h1><p><b>${items.length-missed.length} of ${items.length} correct</b></p></div>${review(missed.map(q=>({term:q.choices[q.correct],why:q.why})))}<div class="actions">${missed.length?button('retry','Practice missed terms →','btn orange'):''}${button('study','Choose a topic','sub')}${button('home','Home','sub')}</div></div>`);
  }moveTop();
}
function confirmReveal(){
  return new Promise(resolve=>{
    const d=document.createElement('dialog');d.innerHTML='<h2>Reveal now?</h2><p>Some players are still choosing. Revealing closes this clue.</p><div class="actions">'+button('wait','Keep waiting','sub')+button('yes','Reveal now','btn')+'</div>';document.body.append(d);
    d.addEventListener('click',e=>{const a=e.target.closest('button')?.dataset.action;if(a)d.close(a);});
    d.addEventListener('close',()=>{const yes=d.returnValue==='yes';d.remove();resolve(yes);},{once:true});d.showModal();
  });
}
async function run(action,el) {
  message();
  if(action==='listen'){stopVoice();const u=new SpeechSynthesisUtterance(voiceText);u.lang='en-US';u.rate=.88;window.speechSynthesis.speak(u);return;}
  if(action==='home'){home();moveTop();return;}
  if(action==='setup'){setup();moveTop();return;}
  if(action==='study'){await study();return;}
  if(action==='practice'){beginPractice(bank.filter(q=>el.dataset.group==='all'||q.group===el.dataset.group));return;}
  if(action==='retry'){beginPractice(practice.missed);return;}
  if(action==='practice-next'){practiceNext();return;}
  if(action==='create'){
    const r=await api('/api/rooms','POST',{count:Number(document.querySelector('#length').value)});
    savePass(r);await refresh();return;
  }
  if(action==='join'){
    const code=document.querySelector('#code').value.trim();
    const joinKey='pending-join-'+code;
    const token=sessionStorage.getItem(joinKey) || (globalThis.crypto.randomUUID?.() || [...crypto.getRandomValues(new Uint8Array(18))].map(v=>v.toString(16).padStart(2,'0')).join(''));
    sessionStorage.setItem(joinKey,token);
    const incoming=await api('/api/rooms/'+code+'/join','POST',{},token);
    savePass({code,token});sessionStorage.removeItem(joinKey);sync(incoming);startPoll();return;
  }
  if(action==='copy'){
    const url=location.origin+'/?room='+session.code;
    try{await navigator.clipboard.writeText(url);message('Join link copied.');}catch{message('Join link: '+url);}return;
  }
  if(action==='boost'){boost=!boost;live(state);document.querySelector('[data-action="boost"]')?.focus();return;}
  if(action==='pick'&&screen==='practice'){
    const q=practice.items[practice.i];practice.pick=Number(el.dataset.i);if(practice.pick!==q.correct)practice.missed.push(q);stopVoice();practiceRound();document.querySelector('[data-action="practice-next"]')?.focus();return;
  }
  if(action==='advance'||action==='pick'){
    const index=state.index,phase=state.phase;
    if(action==='advance' && phase==='question' && state.answered<state.players && !await confirmReveal())return;
    revision++;clearTimeout(pollTimer);
    try{
      const next=action==='advance'?await api(roomPath('advance'),'POST',{phase,index},session.token):await api(roomPath('answer'),'POST',{index,choice:Number(el.dataset.i),boost},session.token);
      sync(next);
    }finally{startPoll();}
  }
}
async function dispatch(action,el){
  if(pending)return;pending=true;
  try{await run(action,el);}catch(e){message(e.status?e.message:'Could not connect. Check your connection and try again.');}
  finally{pending=false;}
}
app.addEventListener('click',e=>{const el=e.target.closest('button[data-action]');if(el)dispatch(el.dataset.action,el);});
app.addEventListener('submit',e=>{if(e.target.id==='joinform'){e.preventDefault();dispatch('join',e.target);}});
try {session=JSON.parse(sessionStorage.getItem('shift-pass'));}catch{}
if(session && (!urlRoom || urlRoom===session.code)){await refresh();}
else{home();if(/^\d{6}$/.test(urlRoom)){document.querySelector('#code').value=urlRoom;document.querySelector('#code').scrollIntoView({block:'center'});document.querySelector('#joinform button').focus({preventScroll:true});}}
