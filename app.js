const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const list=x=>Array.isArray(x)?x.filter(Boolean):Object.values(x||{});
const CATS={mr:'Mr. Career Guidance',ms:'Ms. Career Guidance'};
const DEFJ=[0,0,1,2,3]; // default criterion -> judge index (Judge 1 takes two)
let S={cfg:null,scores:{},sub:{},show:true,ready:false},D={},tab='mr',msg='',JS={sel:null,fin:null},FL=new Set(),LAST=null;
let activeBoardCat='mr',boardSwapDirection='right',rankHistory={mr:{},ms:{}};
let CD=null,CDNEXT=0; // admin criteria draft

const FIREBASE_CONFIG_OK=!!(window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey && !/PASTE|YOUR_/.test(window.FIREBASE_CONFIG.apiKey) && window.FIREBASE_CONFIG.authDomain && window.FIREBASE_CONFIG.databaseURL && window.FIREBASE_CONFIG.projectId && window.FIREBASE_CONFIG.appId && !/PASTE|YOUR_/.test(window.FIREBASE_CONFIG.appId));
let db=null,auth=null,AUTH_USER=null,USER_ROLE=null,USER_JUDGE_INDEX=null;
if(FIREBASE_CONFIG_OK){
  try{
    firebase.initializeApp(window.FIREBASE_CONFIG);
    db=firebase.database();
    auth=firebase.auth();
    auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(e=>console.warn('Could not set persistent sign-in:',e));
    db.ref('.info/connected').on('value',s=>{const o=!!s.val();$('#conn').textContent=o?'Live':'Offline, reconnecting';$('#conn').className=o?'on':''});
    const loaded={cfg:false,scores:false,sub:false,show:false};
    const updatePart=(key,val)=>{const was=S.ready,old=S.sub;S[key]=val;loaded[key]=true;S.ready=Object.values(loaded).every(Boolean);if(S.ready){if(was&&S.cfg&&key==='sub')flashNew(old);render();}};
    ['cfg','scores','sub','show'].forEach(key=>db.ref(key).on('value',s=>updatePart(key,key==='show'?s.val()!==false:(s.val()|| (key==='cfg'?null:{}))),e=>{$('#app').innerHTML='<div class="wrap"><h1 class="gold">Database connection error</h1><p class="err">Cannot read '+esc(key)+': '+esc(e.message)+'. Check the published Realtime Database rules.</p></div>'}));
    auth.onAuthStateChanged(async user=>{
      AUTH_USER=user;USER_ROLE=null;USER_JUDGE_INDEX=null;
      if(user){
        try{
          const snap=await db.ref('roles/'+user.uid).once('value');
          const role=snap.val();
          if(role){USER_ROLE=role.role||null;USER_JUDGE_INDEX=role.role==='judge'?Number(role.judgeIndex):null;}
        }catch(e){msg='Could not load account permissions: '+e.message;}
      }
      JS={sel:null,fin:null};if(!msg)msg='';render(true);
    });
  }catch(e){
    console.error('Firebase initialization failed:',e);
    $('#conn').textContent='Connection error';
    $('#app').innerHTML='<div class="wrap"><h1 class="gold">Firebase connection error</h1><p class="err">Firebase could not start. Check firebase-config.js and make sure the Firebase Authentication, Realtime Database, and SDK settings are correct.</p></div>';
  }
}else{
  $('#conn').textContent='Setup required';
  $('#app').innerHTML='<div class="wrap"><h1 class="gold">Firebase setup required</h1><p class="err">This is the live version; demo data is disabled. Complete firebase-config.js with your Firebase Web App configuration, then reload this page.</p></div>';
}
addEventListener('hashchange',()=>{msg='';render(true)});
setInterval(()=>{
  activeBoardCat=activeBoardCat==='mr'?'ms':'mr';
  boardSwapDirection=boardSwapDirection==='right'?'left':'right';
  const route=(location.hash||'#/').replace('#/','')||'';
  if(route==='' && S.ready)render(true);
},30000);

/* ---------- Data helpers ---------- */
const judges=()=>list(S.cfg.judges);
/* Each criterion: name, max points, assigned judge index, stable key k (scores are stored under k). Old {name,w} configs still load. */
const crit=()=>list(S.cfg.criteria).map((x,i)=>({name:x.name,max:+(x.max??x.w)||0,judge:(x.judge!=null&&Number.isInteger(+x.judge))?+x.judge:(DEFJ[i]??0),k:x.k!=null?+x.k:i}));
const judgeCrits=j=>crit().filter(x=>x.judge===j);
const activeJudges=()=>[...new Set(crit().map(x=>x.judge))].filter(j=>judges()[j]);
const maxTotal=()=>crit().reduce((a,x)=>a+x.max,0);
const fmt=n=>(+n).toFixed(2).replace(/\.00$/,'');
const byNo=c=>list(S.cfg[c]).filter(p=>!p.disqualified).sort((a,b)=>a.no-b.no);
const allByNo=c=>list(S.cfg[c]).sort((a,b)=>a.no-b.no);
const keyOf=(c,id)=>Object.keys(S.cfg[c]||{}).find(k=>S.cfg[c][k]&&S.cfg[c][k].id===id);
const isSub=(c,id,j)=>!!(S.sub[c]&&S.sub[c][id]&&S.sub[c][id][j]);
const slot=(c,id,j)=>(S.scores[c]&&S.scores[c][id]&&S.scores[c][id][j])||null;
function jt(c,id,j){const s=slot(c,id,j);return s?judgeCrits(j).reduce((a,x)=>a+(+s[x.k]||0),0):0}
function rows(c){return byNo(c).map(p=>{let pts=0,n=0;activeJudges().forEach(j=>{if(isSub(c,p.id,j)){pts+=jt(c,p.id,j);n++}});return{...p,n,pts}})}
function ranked(c){const r=rows(c),s=r.filter(x=>x.n).sort((a,b)=>b.pts-a.pts||a.no-b.no);s.forEach((x,i)=>{x.rank=i&&x.pts.toFixed(2)===s[i-1].pts.toFixed(2)?s[i-1].rank:i+1});return s.concat(r.filter(x=>!x.n).sort((a,b)=>a.no-b.no))}
const initials=p=>esc(p.name.split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase());
const av=(p,cl='')=>`<span class="av ${cl}">${initials(p)}${p.photo?`<img src="${esc(p.photo)}" alt="" onerror="this.remove()">`:''}</span>`;
function flashNew(old){
  ['mr','ms'].forEach(c=>list(S.cfg[c]).forEach(p=>judges().forEach((jj,j)=>{
    if(isSub(c,p.id,j)&&!(old[c]&&old[c][p.id]&&old[c][p.id][j])){FL.add(c+'|'+p.id);LAST=`${jj.name} just scored No. ${p.no} ${p.name}`}})));
  if(LAST)setTimeout(()=>{FL.clear();LAST=null;const t=$('#toast');if(t)t.remove()},6000);
}

/* ---------- Photo upload (image or PDF -> small JPEG stored with the contestant) ---------- */
function loadScript(src){return new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(Error('Could not load PDF reader.'));document.head.appendChild(s)})}
function cropToJpeg(src,w,h){
  const W=360,H=450,cv=document.createElement('canvas');cv.width=W;cv.height=H;
  const ctx=cv.getContext('2d'),ar=W/H;let cw=w,ch=h;
  if(w/h>ar)cw=h*ar;else ch=w/ar;
  const sx=(w-cw)/2,sy=(h-ch)*0.12; // bias toward the top so faces stay in frame
  ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.drawImage(src,sx,sy,cw,ch,0,0,W,H);
  return cv.toDataURL('image/jpeg',.82);
}
async function fileToPhoto(file){
  if(!file)return null;
  if(file.size>15*1024*1024)throw Error('File is too large (max 15 MB).');
  if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){
    if(!window.pdfjsLib){await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'}
    const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise,page=await pdf.getPage(1),vp=page.getViewport({scale:2}),cv=document.createElement('canvas');
    cv.width=vp.width;cv.height=vp.height;await page.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;
    return cropToJpeg(cv,cv.width,cv.height);
  }
  const url=URL.createObjectURL(file);
  try{
    const img=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(Error('This file type cannot be read by the browser. Use PNG, JPG, WebP, GIF or PDF.'));i.src=url});
    return cropToJpeg(img,img.naturalWidth,img.naturalHeight);
  }finally{URL.revokeObjectURL(url)}
}

/* ---------- Render ---------- */
function render(force){
  const a=document.activeElement,r=(location.hash||'#/').replace('#/','')||'';
  if(!force&&a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName))return;
  if(!force&&r==='judge'&&JS.sel&&!JS.fin)return;
  document.body.classList.toggle('board-dark',r==='');
  ['n0','n1','n2'].forEach((id,i)=>$('#'+id).className=((r===''&&i===0)||(r==='judge'&&i===1)||(r==='admin'&&i===2))?'on':'');
  if(!S.ready)return;
  $('#app').innerHTML=r==='judge'?judgeV():r==='admin'?adminV():boardV();
}

/* ---------- Public leaderboard ---------- */
function boardV(){
  if(!S.cfg)return '<h1 class="gold">Leaderboard</h1><p class="muted">Setup is not finished. Open the Admin page to set it up.</p>';
  const AJ=activeJudges(),J=AJ.length,MAX=maxTotal();let got=0,tot=0;
  ['mr','ms'].forEach(c=>byNo(c).forEach(p=>AJ.forEach(j=>{tot++;if(isSub(c,p.id,j))got++})));
  const move=(old,x)=>S.show&&old&&x.rank&&old!==x.rank?(x.rank<old?' rank-up':' rank-down'):'';
  const meter=x=>S.show&&x.n&&MAX?`<span class="score-meter" role="img" aria-label="${fmt(x.pts)} of ${fmt(MAX)} points"><span class="score-fill" style="width:${Math.max(0,Math.min(100,x.pts/MAX*100))}%"></span></span>`:'';
  const pod=(x,pos,c,old)=>`<div class="pod pod${pos}${FL.has(c+'|'+x.id)?' flash':''}${move(old[x.id],x)}">
      <span class="pnum" aria-hidden="true">${pos}</span>
      <div class="pphoto"><span class="pinit">${initials(x)}</span>${x.photo?`<img src="${esc(x.photo)}" alt="" onerror="this.remove()">`:''}</div>
      <div class="pbar"><b>${esc(x.name)}</b><span><i>No. ${x.no}</i><em>${fmt(x.pts)} pts</em></span></div></div>`;
  const row=(x,c,old)=>`<li class="row${FL.has(c+'|'+x.id)?' flash':''}${move(old[x.id],x)}"><span class="rk">${S.show?(x.n?x.rank:'-'):x.no}</span>${av(x)}<span class="nm">${esc(x.name)}<small>No. ${x.no}, ${x.n} of ${J} judges scored</small>${meter(x)}</span><span class="sc">${S.show?(x.n?fmt(x.pts):'-'):(x.n===J?'Done':'')}${S.show&&x.n?`<small>/ ${fmt(MAX)}</small>`:''}</span></li>`;
  const cols=['mr','ms'].map(c=>{
    const r=S.show?ranked(c):rows(c).sort((a,b)=>a.no-b.no),old=rankHistory[c];
    const top=S.show?r.filter(x=>x.n).slice(0,3):[];
    const podium=top.length?`<div class="podium n${top.length}">${[1,0,2].filter(i=>top[i]).map(i=>pod(top[i],i+1,c,old)).join('')}</div>`:'';
    const rest=r.slice(top.length);
    const dq=allByNo(c).filter(p=>p.disqualified);
    const html=`<section class="cat ${c}${activeBoardCat===c?' active':''} swap-${boardSwapDirection}">
      <div class="stage-top"><span class="stage-live">Live standings</span><h2 class="stage-title">${CATS[c]}</h2></div>
      ${podium}
      ${rest.length?`<ol class="tbl">${rest.map(x=>row(x,c,old)).join('')}</ol>`:(top.length?'':'<p class="muted">No active contestants yet.</p>')}
      ${dq.length?`<div class="dq-block"><div class="muted dq-head">Disqualified</div>${dq.map(p=>`<div class="row disqualified" style="grid-template-columns:42px minmax(0,1fr)">${av(p)}<span class="nm">${esc(p.name)}<small>No. ${p.no}</small><span class="dq-label">DISQUALIFIED</span></span></div>`).join('')}</div>`:''}</section>`;
    rankHistory[c]=Object.fromEntries(r.filter(x=>x.n&&x.rank).map(x=>[x.id,x.rank]));
    return html;
  }).join('');
  return `<div class="hero"><h1 class="gold">Mr. and Ms. Career Guidance Search</h1><p>Live standings. A contestant's points appear here the moment a judge submits them.</p>
    <div class="stat"><b>${got} of ${tot}</b> judge scores in${S.show?'':' (scores hidden for now)'}</div></div>
    <div class="cols rotating-board">${cols}</div>${LAST?`<div class="toast" id="toast" role="status">${esc(LAST)}</div>`:''}`;
}

/* ---------- Judge ---------- */
function judgeV(){
  if(!AUTH_USER)return `<div class="wrap"><h1 class="gold">Judge sign in</h1><div class="card"><label for="login-email">Email address</label><input id="login-email" type="email" autocomplete="username"><label for="login-password">Password</label><input id="login-password" type="password" autocomplete="current-password"><button onclick="signIn('judge')">Sign in</button><div class="err">${esc(msg)}</div></div></div>`;
  if(USER_ROLE!=='judge'||!Number.isInteger(USER_JUDGE_INDEX)||!judges()[USER_JUDGE_INDEX])return `<div class="wrap"><h1 class="gold">Judge access</h1><p class="err">This account is not assigned to a judge. Contact the administrator.</p><button class="ghost" onclick="signOut()">Sign out</button></div>`;
  if(!S.cfg)return '<h1 class="gold">Judge</h1><p class="muted">The administrator has not finished setup.</p>';
  const j=USER_JUDGE_INDEX,mine=judgeCrits(j),head=`<div class="jh"><div><div class="muted">Signed in as</div><h1 class="gold">${esc(judges()[j].name)}</h1><div class="muted">${mine.length?'You score: '+mine.map(x=>esc(x.name)+' (max '+fmt(x.max)+')').join(', '):''}</div></div><button class="ghost" onclick="jOut()" style="margin:0">Sign out</button></div>`;
  if(!mine.length)return head+'<p class="err">The administrator has not assigned any criterion to you yet.</p>';
  return head+(JS.fin?finV(j):JS.sel?scoreV(j):listV(j));
}
function listV(j){
  const ps=byNo(tab);
  return `<div class="tabs">${['mr','ms'].map(c=>`<button class="${tab===c?'on':''} ${c}" style="--a:var(--${c})" onclick="tab='${c}';render(true)">${CATS[c]} (${byNo(c).filter(p=>isSub(c,p.id,j)).length}/${byNo(c).length} scored)</button>`).join('')}</div>
  <p class="muted">Select a contestant to start scoring.</p>
  <div class="pgrid ${tab}">${ps.map(p=>{const sub=isSub(tab,p.id,j);return `<button class="pc${sub?' sub':''}" onclick="pick('${tab}','${p.id}')">${av(p)}<b>No. ${p.no}</b><span class="pn">${esc(p.name)}</span><span class="pill">${sub?'Scored '+fmt(jt(tab,p.id,j)):'Tap to score'}</span></button>`}).join('')||'<p class="muted">No contestants in this category yet.</p>'}</div>`;
}
function scoreV(j){
  const{c,id}=JS.sel,p=list(S.cfg[c]).find(x=>x.id===id);if(!p||p.disqualified){JS.sel=null;return listV(j)}
  const cr=judgeCrits(j),sub=isSub(c,id,j),sv=slot(c,id,j)||{},mx=cr.reduce((a,x)=>a+x.max,0);
  const cur=x=>D[`${c}|${id}|${x.k}`]??sv[x.k]??'';
  return `<div class="sheet ${c}"><button class="ghost" onclick="back()" style="margin:0">Back to contestants</button>
  <div class="who">${av(p,'lg')}<div><div class="muted">${CATS[c]}</div><h2>No. ${p.no} ${esc(p.name)}</h2>${sub?'<span class="done">Submitted and locked</span>':''}</div></div>
  <div class="card">${cr.map(x=>{const k=`${c}|${id}|${x.k}`;return `<div class="crit"><label for="i-${k}" style="margin:0;color:var(--ink)">${esc(x.name)} <span class="muted">(max ${fmt(x.max)})</span></label><input id="i-${k}" type="number" min="0" max="${x.max}" step="0.01" inputmode="decimal" value="${esc(cur(x))}" ${sub?'disabled':''} oninput="D['${k}']=this.value;pv('${c}','${id}')"></div>`}).join('')}
  <div class="tot">Total <span id="t-${c}-${id}">${fmt(cr.reduce((a,x)=>a+(+cur(x)||0),0))}</span> <small>out of ${fmt(mx)}</small></div></div>
  ${sub?`<button onclick="nextC('${c}','${id}')">Next candidate</button>`:`<button id="sb" onclick="jSubmit('${c}','${id}')">Submit score</button>`}<div class="err" id="e-${c}-${id}"></div>
  <p class="muted">Each score is from 0 up to that criterion's maximum. After you submit, the score is locked and shown on the leaderboard.</p></div>`;
}
function finV(j){
  const{c,id,t,mx}=JS.fin,p=list(S.cfg[c]).find(x=>x.id===id)||{name:''},n=nextOf(c,id,j);
  return `<div class="sheet fin ${c}"><div class="seal" aria-hidden="true">&#10003;</div><h2 class="gold">Score submitted</h2>
  <p>You gave ${esc(p.name)} <b>${fmt(t)}</b> out of ${fmt(mx)}. It is now on the leaderboard.</p>
  ${n?`<button onclick="nextC('${c}','${id}')">Next candidate</button>`:`<p class="muted">You have scored every ${CATS[c]} contestant.</p>`}<button class="ghost" onclick="back()">All contestants</button></div>`;
}
function nextOf(c,id,j){const ps=byNo(c),i=ps.findIndex(x=>x.id===id);return ps.slice(i+1).concat(ps.slice(0,i)).find(x=>!isSub(c,x.id,j))}
function pick(c,id){tab=c;JS={sel:{c,id},fin:null};render(true);scrollTo(0,0)}
function back(){JS={sel:null,fin:null};render(true);scrollTo(0,0)}
function nextC(c,id){const n=nextOf(c,id,USER_JUDGE_INDEX);JS={sel:n?{c,id:n.id}:null,fin:null};render(true);scrollTo(0,0)}
function vals(c,id,cr){return cr.map(x=>{const e=document.getElementById(`i-${c}|${id}|${x.k}`);return e?e.value:''})}
function pv(c,id){const cr=judgeCrits(USER_JUDGE_INDEX),v=vals(c,id,cr);$(`#t-${c}-${id}`).textContent=fmt(v.reduce((a,x)=>a+(+x||0),0))}
async function signIn(expectedRole){if(!auth){msg='Firebase is not configured. Complete firebase-config.js first.';render(true);return;}const email=$('#login-email')?.value.trim(),password=$('#login-password')?.value;if(!email||!password){msg='Enter your email and password.';render(true);return;}try{await auth.signInWithEmailAndPassword(email,password);const u=auth.currentUser;const snap=await db.ref('roles/'+u.uid).once('value');const role=snap.val();if(!role||role.role!==expectedRole){await auth.signOut();msg='This account does not have '+expectedRole+' access. Ask the administrator to check its role assignment.';render(true);return;}USER_ROLE=role.role;USER_JUDGE_INDEX=role.role==='judge'?Number(role.judgeIndex):null;msg='';JS={sel:null,fin:null};render(true);}catch(e){msg=e.code==='auth/invalid-credential'?'Email or password is incorrect.':e.message;render(true);}}
async function signOut(){if(auth)await auth.signOut();AUTH_USER=null;USER_ROLE=null;USER_JUDGE_INDEX=null;JS={sel:null,fin:null};render(true);}
function jOut(){signOut()}
function jSubmit(c,id){
  if(!AUTH_USER||USER_ROLE!=='judge'||!Number.isInteger(USER_JUDGE_INDEX)){msg='Please sign in with an assigned judge account.';render(true);return;}
  const j=USER_JUDGE_INDEX,cr=judgeCrits(j),v=vals(c,id,cr),e=$(`#e-${c}-${id}`),b=$('#sb');
  const bad=v.findIndex((x,i)=>x===''||isNaN(+x)||+x<0||+x>cr[i].max);
  if(bad>-1){e.textContent=v[bad]===''?'Enter a score for every criterion.':`${cr[bad].name} must be between 0 and ${fmt(cr[bad].max)}.`;return}
  if(!confirm('Submit this score? It will be locked.'))return;
  const o={};cr.forEach((x,i)=>o[x.k]=+v[i]);const t=v.reduce((a,x)=>a+(+x),0),mx=cr.reduce((a,x)=>a+x.max,0);
  e.textContent='';b.disabled=true;b.textContent='Submitting';
  db.ref().update({[`scores/${c}/${id}/${j}`]:o,[`sub/${c}/${id}/${j}`]:true}).then(()=>{cr.forEach(x=>delete D[`${c}|${id}|${x.k}`]);JS={sel:{c,id},fin:{c,id,t,mx}};render(true);scrollTo(0,0)}).catch(er=>{b.disabled=false;b.textContent='Submit score';e.textContent='Not saved: '+er.message});
}

/* ---------- Admin ---------- */
const cdGet=()=>CD||(CD=crit().map(x=>({...x})));
function cdSet(i,f,v){const d=cdGet();d[i][f]=f==='judge'?+v:v;const t=$('#cd-total');if(t)t.textContent=fmt(d.reduce((a,x)=>a+(+x.max||0),0))}
function cdAdd(){const d=cdGet(),k=Math.max(+S.cfg.nextK||0,CDNEXT,...d.map(x=>+x.k+1));CDNEXT=k+1;d.push({name:'',max:'',judge:0,k});render(true)}
function cdDel(i){const d=cdGet();if(!confirm(`Remove "${d[i].name||'this criterion'}"? Scores already given for it stop counting.`))return;d.splice(i,1);render(true)}

function adminV(){
  if(!AUTH_USER)return `<div class="wrap"><h1 class="gold">Administrator sign in</h1><div class="card"><label for="login-email">Email address</label><input id="login-email" type="email" autocomplete="username"><label for="login-password">Password</label><input id="login-password" type="password" autocomplete="current-password"><button onclick="signIn('admin')">Sign in</button><div class="err">${esc(msg)}</div></div></div>`;
  if(USER_ROLE!=='admin')return `<div class="wrap"><h1 class="gold">Administrator access</h1><p class="err">This account is not assigned administrator permissions.</p><button class="ghost" onclick="signOut()">Sign out</button></div>`;
  if(!S.cfg)return `<div class="wrap"><h1 class="gold">First-time setup</h1><div class="card"><p class="muted">Create the initial leaderboard settings. Your Firebase administrator account protects this page.</p><button onclick="firstSetup()">Create default setup</button><div class="err">${esc(msg)}</div></div></div>`;
  const cd=cdGet(),jd=judges();
  const person=(c,p)=>`<div class="admin-person ${p.disqualified?'disqualified':''}">${av(p)}<div class="person-info"><b>No. ${p.no}</b> <input class="nm-edit" value="${esc(p.name)}" aria-label="Name of contestant ${p.no}" onchange="renameContestant('${c}','${p.id}',this.value)"><div class="${p.disqualified?'status-dq':'status-active'}">${p.disqualified?'DISQUALIFIED':'ACTIVE'}</div></div>
    <div class="person-actions"><label class="filebtn">${p.photo?'Change photo':'Upload photo'}<input type="file" accept="image/*,application/pdf" hidden onchange="setPhoto('${c}','${p.id}',this)"></label>${p.photo?`<button class="ghost" onclick="clearPhoto('${c}','${p.id}')">Remove photo</button>`:''}${p.disqualified?`<button class="ghost" onclick="reinstateContestant('${c}','${p.id}')">Reinstate</button>`:`<button class="ghost danger" onclick="disqualifyContestant('${c}','${p.id}')">Disqualify</button>`}<button class="ghost danger" onclick="removeContestant('${c}','${p.id}')">Remove</button></div></div>`;
  return `<h1 class="gold">Admin</h1>
  <div class="card"><h3>Public leaderboard</h3><p class="muted">Now: ${S.show?'scores show on the leaderboard as judges submit':'scores are hidden on the leaderboard'}.</p>
    <button onclick="db.ref('show').set(${!S.show})">${S.show?'Hide scores':'Show scores'}</button></div>

  <div class="card"><h3>Criteria and maximum scores</h3><p class="muted">Name each criterion, set its maximum points, and choose which judge scores it. A contestant's total is the sum of all criteria, so the maximum total is the sum of the maximums.</p>
    <div class="cr-head"><span>Criterion</span><span>Max points</span><span>Judge</span><span></span></div>
    ${cd.map((x,i)=>`<div class="cr-row"><input value="${esc(x.name)}" placeholder="e.g. Talent" aria-label="Criterion name" oninput="cdSet(${i},'name',this.value)"><input type="number" min="0" step="any" value="${esc(x.max)}" placeholder="e.g. 20" aria-label="Maximum points" oninput="cdSet(${i},'max',this.value)"><select aria-label="Assigned judge" onchange="cdSet(${i},'judge',this.value)">${jd.map((j,ji)=>`<option value="${ji}"${x.judge===ji?' selected':''}>${esc(j.name)}</option>`).join('')}</select><button class="ghost danger" onclick="cdDel(${i})">Remove</button></div>`).join('')||'<p class="muted">No criteria yet.</p>'}
    <button class="ghost" onclick="cdAdd()">Add criterion</button>
    <p class="muted" style="margin-top:12px">Maximum total: <b id="cd-total">${fmt(cd.reduce((a,x)=>a+(+x.max||0),0))}</b> points</p></div>

  <div class="card"><h3>Judges</h3><label for="a-jd">Judge display names, one per line (same order as the assigned accounts)</label><textarea id="a-jd">${esc(jd.map(x=>x.name).join('\n'))}</textarea></div>
  <button onclick="saveSetup()">Save criteria and judges</button><span class="err" id="a-err"></span>

  <div class="card" style="margin-top:20px"><h3>Add contestant</h3>
    <div class="grid"><div><label for="new-cat">Category</label><select id="new-cat"><option value="mr">Mr. Career Guidance</option><option value="ms">Ms. Career Guidance</option></select></div><div><label for="new-no">Contestant number</label><input id="new-no" type="number" min="1" placeholder="e.g. 7"></div><div><label for="new-name">Full name</label><input id="new-name" placeholder="Contestant name"></div><div><label for="new-photo">Photo (PNG, JPG, WebP, PDF)</label><input id="new-photo" type="file" accept="image/*,application/pdf"></div></div>
    <button onclick="addContestant()">Add contestant</button><span class="err" id="add-err"></span></div>

  <div class="card"><h3>Contestants</h3><p class="muted">Disqualify keeps a contestant's records and can be undone. Remove deletes the contestant and all of their scores for good.</p><div class="err" id="photo-note"></div>
    ${['mr','ms'].map(c=>`<h3 style="margin-top:18px">${CATS[c]}</h3>${allByNo(c).map(p=>person(c,p)).join('')||'<p class="muted">No contestants added.</p>'}`).join('')}</div>

  <div class="card"><h3>Submission status and unlock</h3>${['mr','ms'].map(c=>`<div class="tscroll"><table><tr><th>${CATS[c]}</th>${jd.map(j=>`<th>${esc(j.name)}</th>`).join('')}</tr>
    ${byNo(c).map(p=>`<tr><td>${p.no} ${esc(p.name)}</td>${jd.map((_,j)=>`<td>${!judgeCrits(j).length?'n/a':isSub(c,p.id,j)?`<button class="ghost" style="margin:0;padding:4px 12px" onclick="unlock('${c}','${p.id}',${j})">Unlock</button>`:'Waiting'}</td>`).join('')}</tr>`).join('')}</table></div>`).join('<br>')}</div>
  <button class="ghost" onclick="resetScores()">Delete all scores</button><button class="ghost" onclick="signOut()">Sign out</button>`;
}
function firstSetup(){if(!AUTH_USER||USER_ROLE!=='admin')return;db.ref('cfg').set({criteria:DEFJ.map((j,i)=>({name:['Career Attire','Talent','Poise and Projection','Career Awareness','Question and Answer'][i],max:20,judge:j,k:i})),nextK:DEFJ.length,judges:[1,2,3,4].map(n=>({name:'Judge '+n})),mr:[],ms:[]}).then(()=>{msg='Default setup created. Add contestants and update judge display names.';render(true)}).catch(e=>{msg=e.message;render(true)});}
function saveSetup(){
  if(!AUTH_USER||USER_ROLE!=='admin')return;
  const e=$('#a-err');
  try{
    const jd=$('#a-jd').value.split('\n').map(x=>x.trim()).filter(Boolean).map(name=>({name}));
    if(!jd.length)throw Error('Enter at least one judge name.');
    const d=cdGet();if(!d.length)throw Error('Add at least one criterion.');
    const cr=d.map(x=>{const name=String(x.name||'').trim(),max=+x.max;
      if(!name)throw Error('Every criterion needs a name.');
      if(x.max===''||!isFinite(max)||max<=0)throw Error(`"${name}" needs a maximum above 0.`);
      if(!Number.isInteger(x.judge)||x.judge<0||x.judge>=jd.length)throw Error(`"${name}" is assigned to a judge that does not exist.`);
      return{name,max,judge:x.judge,k:+x.k}});
    const nextK=Math.max(+S.cfg.nextK||0,CDNEXT,...cr.map(x=>x.k+1));
    db.ref('cfg').update({criteria:cr,judges:jd,nextK}).then(()=>{CD=null;CDNEXT=0;e.className='done';e.textContent='Saved.'}).catch(er=>{e.className='err';e.textContent=er.message});
  }catch(x){e.className='err';e.textContent=x.message}
}
async function addContestant(){
  if(!AUTH_USER||USER_ROLE!=='admin')return;
  const c=$('#new-cat').value,n=Number($('#new-no').value),name=$('#new-name').value.trim(),f=$('#new-photo').files[0],e=$('#add-err');
  e.className='err';e.textContent='';
  if(!Number.isInteger(n)||n<1||!name){e.textContent='Enter a valid contestant number and full name.';return}
  if(allByNo(c).some(p=>+p.no===n)){e.textContent='That contestant number is already in use in this category.';return}
  const p={id:'c'+n,no:n,name};
  try{
    if(f){e.className='muted';e.textContent='Processing photo...';p.photo=await fileToPhoto(f)}
    await db.ref('cfg/'+c).push(p);
    $('#new-no').value='';$('#new-name').value='';$('#new-photo').value='';e.className='done';e.textContent='Contestant added.';
  }catch(er){e.className='err';e.textContent='Could not add contestant: '+er.message}
}
function renameContestant(c,id,v){
  if(!AUTH_USER||USER_ROLE!=='admin')return;const k=keyOf(c,id),name=v.trim();
  if(k===undefined)return;if(!name){render(true);return}
  db.ref(`cfg/${c}/${k}/name`).set(name);
}
async function setPhoto(c,id,input){
  if(!AUTH_USER||USER_ROLE!=='admin')return;const f=input.files[0],k=keyOf(c,id),n=$('#photo-note');
  if(!f||k===undefined)return;
  try{n.className='muted';n.textContent='Processing photo...';await db.ref(`cfg/${c}/${k}/photo`).set(await fileToPhoto(f));const m=$('#photo-note');if(m){m.className='done';m.textContent='Photo updated.'}}
  catch(er){const m=$('#photo-note');if(m){m.className='err';m.textContent='Photo not saved: '+er.message}}
}
function clearPhoto(c,id){if(!AUTH_USER||USER_ROLE!=='admin')return;const k=keyOf(c,id);if(k!==undefined)db.ref(`cfg/${c}/${k}/photo`).remove()}
function removeContestant(c,id){
  if(!AUTH_USER||USER_ROLE!=='admin')return;
  const p=list(S.cfg[c]).find(x=>x.id===id),k=keyOf(c,id);if(!p||k===undefined)return;
  if(!confirm(`Remove ${p.name} permanently? Their scores will be deleted and this cannot be undone.`))return;
  db.ref().update({[`cfg/${c}/${k}`]:null,[`scores/${c}/${id}`]:null,[`sub/${c}/${id}`]:null}).catch(er=>alert('Could not remove: '+er.message));
}
function disqualifyContestant(c,id){
  if(!AUTH_USER||USER_ROLE!=='admin')return;
  const p=list(S.cfg[c]).find(x=>x.id===id);if(!p||!confirm(`Disqualify ${p.name}? They will be removed from judging and active rankings, but their scores will be preserved.`))return;
  const key=keyOf(c,id);if(key!==undefined)db.ref(`cfg/${c}/${key}/disqualified`).set(true);
}
function reinstateContestant(c,id){
  if(!AUTH_USER||USER_ROLE!=='admin')return;
  const key=keyOf(c,id);if(key!==undefined)db.ref(`cfg/${c}/${key}/disqualified`).remove();
}
function unlock(c,id,j){if(!AUTH_USER||USER_ROLE!=='admin')return;db.ref(`sub/${c}/${id}/${j}`).remove()}
function resetScores(){if(!AUTH_USER||USER_ROLE!=='admin')return;if(confirm('Delete ALL scores? This cannot be undone.')&&confirm('Really delete every score?'))db.ref().update({scores:null,sub:null})}
