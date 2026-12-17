/* 율포초 온라인 교무실 – 업무달력형 화면
   - 부서별 자료 · 공지 · 주요 메뉴: 기존 사이트와 같은 구글 Apps Script 서버에서 불러옴
   - 업무달력 · 할 일 · 메모 · 즐겨찾기: 이 브라우저(localStorage)에 저장 */
(function () {
'use strict';
var API_URL = (window.CONFIG || {}).API_URL || '';

/* ───────── 기본 데이터 ───────── */
var DEPTS = [
  {g:'업무 부서',n:'교무기획부',e:'🗂️'},{g:'업무 부서',n:'교육과정부',e:'📚'},{g:'업무 부서',n:'생활인성부',e:'🤝'},{g:'업무 부서',n:'정보과학부',e:'💻'},{g:'업무 부서',n:'체육안전부',e:'🦺'},
  {g:'교실 · 지원',n:'교무실',e:'🏫'},{g:'교실 · 지원',n:'급식실',e:'🍱'},{g:'교실 · 지원',n:'도서실',e:'📖'},{g:'교실 · 지원',n:'보건실',e:'🩺'},{g:'교실 · 지원',n:'수석교사',e:'🎓'},{g:'교실 · 지원',n:'연구학교',e:'🔬'},{g:'교실 · 지원',n:'율포방송국',e:'🎬'},{g:'교실 · 지원',n:'행정실',e:'🏛️'}
];
var TYPES = {
  doc:{e:'📄',l:'구글 문서',c:'#e3f7ec'}, app:{e:'⚙️',l:'앱',c:'#e8eefc'}, video:{e:'▶️',l:'영상',c:'#ffe4ea'},
  drive:{e:'📁',l:'드라이브',c:'#fff1d6'}, notion:{e:'📝',l:'노션',c:'#f1f1f4'}, ai:{e:'🤖',l:'AI 도우미',c:'#efe9ff'},
  web:{e:'🌐',l:'웹사이트',c:'#e6f6fd'}, form:{e:'🧾',l:'구글 설문',c:'#efe9ff'}, slide:{e:'🖼️',l:'구글 슬라이드',c:'#fff1d6'},
  sheet:{e:'📊',l:'구글 시트',c:'#e3f7ec'}, none:{e:'•',l:'링크 없음',c:'#f1f1f4'}
};
var CATS = [
  {k:'school',n:'학교행사'},{k:'student',n:'학생행사'},{k:'train',n:'연수·출장'},{k:'work',n:'업무'},
  {k:'due',n:'마감'},{k:'meet',n:'회의'},{k:'holiday',n:'공휴일'}
];
/* 공휴일 (대체공휴일 포함). 2027년은 추정치라 확인 필요 */
var HOLIDAYS = {
  '2026-01-01':'신정','2026-02-16':'설날 연휴','2026-02-17':'설날','2026-02-18':'설날 연휴','2026-03-01':'삼일절','2026-03-02':'대체공휴일',
  '2026-05-05':'어린이날','2026-05-24':'부처님오신날','2026-05-25':'대체공휴일','2026-06-03':'지방선거','2026-06-06':'현충일',
  '2026-08-15':'광복절','2026-08-17':'대체공휴일','2026-09-24':'추석 연휴','2026-09-25':'추석','2026-09-26':'추석 연휴',
  '2026-10-03':'개천절','2026-10-05':'대체공휴일','2026-10-09':'한글날','2026-12-25':'성탄절',
  '2027-01-01':'신정','2027-02-06':'설날 연휴','2027-02-07':'설날','2027-02-08':'설날 연휴','2027-02-09':'대체공휴일',
  '2027-03-01':'삼일절','2027-05-05':'어린이날','2027-05-13':'부처님오신날','2027-06-06':'현충일','2027-08-15':'광복절','2027-08-16':'대체공휴일',
  '2027-09-14':'추석 연휴','2027-09-15':'추석','2027-09-16':'추석 연휴','2027-10-03':'개천절','2027-10-04':'대체공휴일',
  '2027-10-09':'한글날','2027-10-11':'대체공휴일','2027-12-25':'성탄절','2027-12-27':'대체공휴일'
};
var WD = ['일','월','화','수','목','금','토'];

/* ───────── 상태 · 저장 ───────── */
var store = {
  get:function(k,d){try{var v=localStorage.getItem('yon_'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},
  set:function(k,v){try{localStorage.setItem('yon_'+k,JSON.stringify(v))}catch(e){}}
};
var S = {
  token:'', demo:false, settings:{}, menu:[], apps:[],
  me:store.get('me',''),
  events:store.get('events',null), shared:[], todos:store.get('todos',[]), memos:store.get('memos',[]),
  favs:store.get('favs',[]), recents:store.get('recents',[]), links:store.get('links',null),
  hide:store.get('hide',{}), showPersonal:store.get('showPersonal',true), expand:store.get('expand',false),
  ym:null
};
var now=new Date(); S.ym={y:now.getFullYear(),m:now.getMonth()};
function save(k){store.set(k,S[k])}

/* ───────── 도움 함수 ───────── */
function $(id){return document.getElementById(id)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function pad(n){return (n<10?'0':'')+n}
function ymd(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function parse(s){var p=s.split('-');return new Date(+p[0],+p[1]-1,+p[2])}
function addDays(d,n){var x=new Date(d);x.setDate(x.getDate()+n);return x}
function todayStr(){return ymd(new Date())}
function diffDays(a,b){return Math.round((parse(b)-parse(a))/864e5)}
function uid(){return 'e'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function catOf(k){for(var i=0;i<CATS.length;i++)if(CATS[i].k===k)return CATS[i];return CATS[3]}
function deptOf(n){for(var i=0;i<DEPTS.length;i++)if(DEPTS[i].n===n)return DEPTS[i];return{n:n,e:'📌',g:'기타'}}
function byId(id){for(var i=0;i<S.apps.length;i++)if(S.apps[i].id===id)return S.apps[i];return null}
function ownerOk(o){return o&&!/^[ㄱ-ㅎ]$/.test(String(o).trim())}
function toast(msg){var t=document.createElement('div');t.className='toast';t.textContent=msg;$('toasts').appendChild(t);setTimeout(function(){t.remove()},2600)}
function fmtDate(s){var d=parse(s);return (d.getMonth()+1)+'.'+d.getDate()+' '+WD[d.getDay()]}
function ddLabel(s){var n=diffDays(todayStr(),s);return n===0?'오늘 마감':n>0?'D-'+n:'D+'+(-n)}
function ddClass(s){var n=diffDays(todayStr(),s);return n===0?'dd today':n<0?'dd over':'dd'}

/* ───────── 서버 ───────── */
function api(action,data){
  return fetch(API_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(Object.assign({action:action,token:S.token},data||{}))})
    .then(function(r){return r.json()}).then(function(j){if(j.error)throw j;return j});
}
function loadLive(){
  return api('bootstrap').then(function(j){
    S.settings=j.settings||{}; S.menu=j.menu||[]; S.apps=j.apps||[]; S.shared=j.events||[]; S.sharedOn=Array.isArray(j.events);
    if(j.depts&&j.depts.length) DEPTS=j.depts.map(function(d){return{n:d.name,g:d.group||'기타',e:d.icon||'📌'}});
  });
}
function loadDemo(){
  var D=window.DEMO; S.demo=true; S.settings=D.settings; S.menu=D.menu; S.apps=D.apps;
}

/* ───────── 로그인 ───────── */
function initGate(){
  var saved=store.get('token',null);
  $('gName').value=S.me;
  if(API_URL&&saved&&saved.exp>Date.now()){S.token=saved.t;enter(loadLive())}
  $('gateForm').addEventListener('submit',function(e){
    e.preventDefault();
    var pw=$('gPw').value, go=$('gGo');
    if(!pw){$('gErr').textContent='비밀번호를 입력해 주세요';return}
    go.disabled=true; go.textContent='확인 중…'; $('gErr').textContent='';
    fetch(API_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'login',password:pw,name:$('gName').value.trim()})})
      .then(function(r){return r.json()})
      .then(function(j){
        go.disabled=false; go.textContent='입장하기';
        if(!j.token){$('gErr').textContent=j.message||'비밀번호가 맞지 않아요';return}
        S.token=j.token; store.set('token',{t:j.token,exp:j.exp});
        S.me=$('gName').value.trim()||S.me; store.set('me',S.me);
        enter(loadLive());
      }).catch(function(){go.disabled=false;go.textContent='입장하기';$('gErr').textContent='서버에 연결하지 못했어요'});
  });
  $('gDemo').addEventListener('click',function(){loadDemo();enter(Promise.resolve())});
}
function enter(p){
  $('gate').hidden=true;
  p.then(boot).catch(function(){store.set('token',null);$('gate').hidden=false;$('gErr').textContent='로그인이 만료됐어요. 다시 입장해 주세요'});
}
function logout(){store.set('token',null);location.hash='';location.reload()}

/* ───────── 예시 일정 (처음 한 번만) ───────── */
function seedEvents(){
  if(S.events) return;
  if(S.sharedOn&&!S.demo){S.events=[];save('events');return}
  var t=new Date(), y=t.getFullYear(), m=t.getMonth();
  function d(n){return ymd(new Date(y,m,n))}
  S.events=[
    {id:uid(),title:'(예시) 2회고사',start:d(14),end:d(16),time:'',cat:'school'},
    {id:uid(),title:'(예시) 교직원 협의회',start:d(16),end:d(16),time:'15:00',cat:'meet'},
    {id:uid(),title:'(예시) 교육과정 평가회',start:d(18),end:d(18),time:'13:30',cat:'meet'},
    {id:uid(),title:'(예시) 체육 과세특 작성',start:d(19),end:d(19),time:'',cat:'due'},
    {id:uid(),title:'(예시) 1~2학년 진로체험',start:d(22),end:d(22),time:'',cat:'student'},
    {id:uid(),title:'(예시) 교감 연수 출장',start:d(9),end:d(9),time:'13:00',cat:'train'},
    {id:uid(),title:'(예시) 학교운영위원회',start:d(23),end:d(23),time:'11:00',cat:'work'},
    {id:uid(),title:'(예시) 나의 상담 일정',start:d(17),end:d(17),time:'14:00',cat:'work',personal:true}
  ];
  save('events');
  if(!S.todos.length){S.todos=[{id:uid(),text:'(예시) 체육 과세특 작성',due:d(19),done:false,star:true},{id:uid(),text:'(예시) 스포츠클럽 명단 제출',due:d(21),done:false}];save('todos')}
}

/* ───────── 시작 ───────── */
function boot(){
  seedEvents();
  var st=S.settings;
  $('schoolName').textContent=st.schoolName||'율포초등학교';
  $('modePill').textContent=S.demo?'둘러보기 · 예시 자료':'개인 기록은 이 브라우저에만 저장';
  $('modePill').classList.toggle('demo',S.demo);
  $('meName').textContent=(S.me?S.me+' ':'')+'선생님';
  $('meAv').textContent=S.me?S.me.charAt(0):'율';
  $('foot').innerHTML='© '+new Date().getFullYear()+' '+esc(st.schoolName||'율포초등학교')+' 온라인 교무실'+(st.adminContact?' · 문의: '+esc(st.adminContact):'');
  buildDeptNav(); buildBell(); buildMe(); sideToday();
  route(); renderRight();
}
function notices(){
  var n=S.settings.notices;
  if(typeof n==='string'){try{n=JSON.parse(n)}catch(e){n=null}}
  if(Array.isArray(n)&&n.length) return n.filter(function(x){return x&&x.text&&x.show!==false}).map(function(x){return x.text});
  return S.settings.noticeText&&S.settings.showNotice!==false?[S.settings.noticeText]:[];
}

/* ───────── 왼쪽 메뉴 ───────── */
function buildDeptNav(){
  var h='', g='';
  DEPTS.forEach(function(d){
    if(d.g!==g){g=d.g;h+='<div class="grp">'+esc(g)+'</div>'}
    var c=S.apps.filter(function(a){return a.dept===d.n}).length;
    h+='<a href="#dept/'+encodeURIComponent(d.n)+'" data-dept="'+esc(d.n)+'"><span>'+d.e+'</span>'+esc(d.n)+'<em>'+c+'</em></a>';
  });
  var known={}; DEPTS.forEach(function(d){known[d.n]=1});
  var extra={}; S.apps.forEach(function(a){if(!known[a.dept])extra[a.dept]=(extra[a.dept]||0)+1});
  Object.keys(extra).forEach(function(n,i){if(!i)h+='<div class="grp">기타</div>';h+='<a href="#dept/'+encodeURIComponent(n)+'" data-dept="'+esc(n)+'"><span>📌</span>'+esc(n)+'<em>'+extra[n]+'</em></a>'});
  $('deptList').innerHTML=h;
}
$('deptToggle').addEventListener('click',function(){
  var open=this.getAttribute('aria-expanded')!=='true';
  this.setAttribute('aria-expanded',open); $('deptList').hidden=!open;
  if(open&&!/^#dept/.test(location.hash)) location.hash='#depts';
});
$('navToggle').addEventListener('click',function(){document.body.classList.toggle('nav-open')});
function syncNav(r){
  document.querySelectorAll('.nav[data-nav]').forEach(function(a){a.classList.toggle('on',a.getAttribute('data-nav')===r.v)});
  var inDept=r.v==='dept'||r.v==='depts';
  $('deptToggle').classList.toggle('on',inDept);
  if(inDept){$('deptToggle').setAttribute('aria-expanded','true');$('deptList').hidden=false}
  $('deptList').querySelectorAll('a').forEach(function(a){a.classList.toggle('on',r.v==='dept'&&a.getAttribute('data-dept')===r.d)});
  document.body.classList.remove('nav-open');
}
function sideToday(){
  var d=new Date();
  $('sideToday').innerHTML='<small>'+d.getFullYear()+'년 '+(d.getMonth()+1)+'월</small><b>'+d.getDate()+'</b><small>'+WD[d.getDay()]+'요일</small>';
}

/* ───────── 라우팅 ───────── */
function parseHash(){
  var h=decodeURIComponent(location.hash.replace(/^#/,''));
  if(!h||h==='calendar') return {v:'calendar'};
  if(h.indexOf('dept/')===0) return {v:'dept',d:h.slice(5)};
  return {v:h};
}
function route(){
  var r=parseHash(), m=$('main');
  syncNav(r);
  var f={calendar:renderCalendar,dept:renderDept,depts:renderDepts,menu:renderMenu,favs:renderFavs,recent:renderRecent,todo:renderTodo,memo:renderMemo,links:renderLinks}[r.v]||renderCalendar;
  f(m,r);
  window.scrollTo(0,0);
}
window.addEventListener('hashchange',route);

/* ───────── 업무달력 ───────── */
function allEvents(){return S.events.concat(S.shared.map(function(e){e.shared=true;return e}))}
function visibleEvents(){
  var list=allEvents().filter(function(e){return !S.hide[e.cat]&&(S.showPersonal||!e.personal)});
  if(!S.hide.holiday) Object.keys(HOLIDAYS).forEach(function(k){list.push({id:'h'+k,title:HOLIDAYS[k],start:k,end:k,cat:'holiday',fixed:true})});
  return list;
}
function sortEv(a,b){
  var la=diffDays(a.start,a.end), lb=diffDays(b.start,b.end);
  if(a.start!==b.start) return a.start<b.start?-1:1;
  if(la!==lb) return lb-la;
  return (a.time||'00').localeCompare(b.time||'00');
}
function evLabel(e){return (e.time?e.time+' ':'')+e.title}
function renderCalendar(m){
  var y=S.ym.y, mo=S.ym.m, h='';
  var ns=notices();
  if(ns.length) h+='<div class="notice"><b>📢 공지</b><div>'+ns.map(esc).join('<br>')+'</div></div>';
  h+='<div class="cal-head"><button class="btn" id="prevM" aria-label="이전 달">‹</button><h2>'+y+'년 '+(mo+1)+'월</h2><button class="btn" id="nextM" aria-label="다음 달">›</button><button class="btn" id="todayM">오늘</button><span class="sp"></span>'
    +'<button class="btn '+(S.expand?'':'btn-on')+'" id="compact">간략히 보기</button><button class="btn '+(S.expand?'btn-on':'')+'" id="expand">전체 펼치기</button><button class="btn btn-primary" id="addEv">+ 일정 등록</button></div>';
  h+='<div class="legend">'+CATS.map(function(c){return '<button class="lg'+(S.hide[c.k]?' off':'')+'" data-cat="'+c.k+'" title="눌러서 보이기/숨기기"><i class="d-'+c.k+'"></i>'+c.n+'</button>'}).join('')
    +'<label class="chk"><input type="checkbox" id="showPv"'+(S.showPersonal?' checked':'')+'> 개인 일정</label></div>';
  var first=new Date(y,mo,1), start=addDays(first,-((first.getDay()+6)%7));
  var last=new Date(y,mo+1,0), end=addDays(last,(7-last.getDay())%7);
  var evs=visibleEvents().sort(sortEv), today=todayStr(), MAX=S.expand?99:3;
  h+='<div class="cal"><div class="dow">'+['월','화','수','목','금','토','일'].map(function(d){return '<div>'+d+'</div>'}).join('')+'</div>';
  for(var ws=new Date(start); ws<=end; ws=addDays(ws,7)){
    var wsS=ymd(ws), weS=ymd(addDays(ws,6)), lanes=[], items=[], overflow=[0,0,0,0,0,0,0];
    evs.forEach(function(e){
      if(e.end<wsS||e.start>weS) return;
      var s=Math.max(0,diffDays(wsS,e.start)), en=Math.min(6,diffDays(wsS,e.end));
      var lane=0; while(true){var ok=true;for(var c=s;c<=en;c++)if(lanes[lane]&&lanes[lane][c]){ok=false;break} if(ok)break; lane++}
      if(lane>=MAX){for(var c2=s;c2<=en;c2++)overflow[c2]++;return}
      lanes[lane]=lanes[lane]||[]; for(var c3=s;c3<=en;c3++)lanes[lane][c3]=1;
      items.push({e:e,s:s,en:en,lane:lane,cl:e.start<wsS,cr:e.end>weS});
    });
    h+='<div class="week"><div class="wbg">';
    for(var i=0;i<7;i++){
      var d0=addDays(ws,i), c0=[]; if(d0.getMonth()!==mo)c0.push('out'); if(i===5)c0.push('sat'); if(i===6)c0.push('sun'); if(ymd(d0)===today)c0.push('today');
      h+='<div class="daybg '+c0.join(' ')+'" data-day="'+ymd(d0)+'"></div>';
    }
    h+='</div>';
    for(var i=0;i<7;i++){
      var d=addDays(ws,i), ds=ymd(d), cls=[]; if(d.getMonth()!==mo)cls.push('out'); if(i===5)cls.push('sat'); if(i===6)cls.push('sun'); if(ds===today)cls.push('today');
      var nc=cls.slice(); if(HOLIDAYS[ds])nc.push('hol');
      h+='<div class="dnum '+nc.join(' ')+'" style="grid-column:'+(i+1)+'"><span>'+d.getDate()+'</span></div>';
    }
    items.forEach(function(it){
      var e=it.e;
      h+='<button class="ev k-'+e.cat+(it.cl?' cont-l':'')+(it.cr?' cont-r':'')+(e.done?' done':'')+'" style="grid-column:'+(it.s+1)+' / '+(it.en+2)+';grid-row:'+(it.lane+2)+'" data-ev="'+esc(e.id)+'" title="'+esc(evLabel(e))+'">'+(e.personal?'<span class="pv">🔒</span>':'')+esc(evLabel(e))+'</button>';
    });
    var maxLane=items.reduce(function(a,it){return Math.max(a,it.lane)},-1);
    overflow.forEach(function(n,i){if(n)h+='<button class="more" style="grid-column:'+(i+1)+';grid-row:'+(maxLane+3)+'" data-day="'+ymd(addDays(ws,i))+'" data-more="1">+'+n+'개 더보기</button>'});
    h+='</div>';
  }
  h+='</div>';
  m.innerHTML=h;
  $('prevM').onclick=function(){S.ym.m--;if(S.ym.m<0){S.ym.m=11;S.ym.y--}renderCalendar(m)};
  $('nextM').onclick=function(){S.ym.m++;if(S.ym.m>11){S.ym.m=0;S.ym.y++}renderCalendar(m)};
  $('todayM').onclick=function(){var t=new Date();S.ym={y:t.getFullYear(),m:t.getMonth()};renderCalendar(m)};
  $('compact').onclick=function(){S.expand=false;save('expand');renderCalendar(m)};
  $('expand').onclick=function(){S.expand=true;save('expand');renderCalendar(m)};
  $('addEv').onclick=function(){openEvent(null,todayStr())};
  $('showPv').onchange=function(){S.showPersonal=this.checked;save('showPersonal');renderCalendar(m);renderRight()};
  m.querySelectorAll('.lg').forEach(function(b){b.onclick=function(){var k=b.getAttribute('data-cat');S.hide[k]=!S.hide[k];save('hide');renderCalendar(m)}});
  m.querySelector('.cal').addEventListener('click',function(ev){
    var t=ev.target.closest('[data-ev],[data-day]'); if(!t) return;
    if(t.hasAttribute('data-ev')) return openEventById(t.getAttribute('data-ev'));
    if(t.hasAttribute('data-more')) return openDay(t.getAttribute('data-day'));
    openEvent(null,t.getAttribute('data-day'));
  });
}
function openEventById(id){
  if(id.charAt(0)==='h'){toast(HOLIDAYS[id.slice(1)]+' (공휴일)');return}
  var e=allEvents().filter(function(x){return x.id===id})[0]; if(e) openEvent(e);
}
function openDay(ds){
  var list=visibleEvents().filter(function(e){return e.start<=ds&&e.end>=ds}).sort(sortEv);
  modal('<h3>'+fmtDate(ds)+' 일정</h3><div class="day-list">'+list.map(function(e){return '<button class="ev k-'+e.cat+'" data-ev="'+esc(e.id)+'">'+esc(evLabel(e))+'</button>'}).join('')+'</div>'
    +'<div class="mf-foot"><button class="btn" data-close>닫기</button><button class="btn btn-primary" id="dAdd">+ 이 날 일정 등록</button></div>',function(c){
    c.querySelectorAll('[data-ev]').forEach(function(b){b.onclick=function(){closeModal();openEventById(b.getAttribute('data-ev'))}});
    $('dAdd').onclick=function(){closeModal();openEvent(null,ds)};
  });
}
function openEvent(e,ds){
  var isNew=!e; e=e||{title:'',start:ds,end:ds,time:'',cat:'work',memo:'',personal:false};
  modal('<h3>'+(isNew?'일정 등록':'일정 수정')+'</h3><form id="evForm" novalidate>'
    +'<label class="fl"><span>제목</span><input class="inp" id="eT" maxlength="60" value="'+esc(e.title)+'" placeholder="예: 교직원 협의회"></label>'
    +'<div class="fl2"><label class="fl"><span>시작일</span><input class="inp" type="date" id="eS" value="'+e.start+'"></label><label class="fl"><span>종료일</span><input class="inp" type="date" id="eE" value="'+e.end+'"></label></div>'
    +'<label class="fl"><span>시각 (비우면 종일)</span><input class="inp" type="time" id="eH" value="'+esc(e.time||'')+'"></label>'
    +'<div class="fl"><span>분류</span><div class="cats">'+CATS.filter(function(c){return c.k!=='holiday'}).map(function(c){return '<label><input type="radio" name="eC" value="'+c.k+'"'+(c.k===e.cat?' checked':'')+'><i class="d-'+c.k+'"></i>'+c.n+'</label>'}).join('')+'</div></div>'
    +'<label class="fl"><span>메모</span><textarea class="inp" id="eM" rows="2">'+esc(e.memo||'')+'</textarea></label>'
    +'<label class="chk" style="margin:0"><input type="checkbox" id="eP"'+(e.personal||(!S.sharedOn&&isNew)?' checked':'')+'> 🔒 개인 일정 (나만 보기)</label>'
    +'<p class="empty" style="margin:6px 0 0">'+(S.sharedOn?'체크를 풀면 <b>학교 공동 일정</b>으로 저장돼 모든 선생님 달력에 보여요.':'지금 서버에는 공동 일정 기능이 없어 이 브라우저에만 저장돼요.')+(e.owner?' · 등록: '+esc(e.owner):'')+'</p>'
    +'<p class="err" id="eErr"></p>'
    +'<div class="mf-foot">'+(isNew?'':'<button class="btn btn-danger" type="button" id="eDel">삭제</button>')+'<span class="sp"></span><button class="btn" type="button" data-close>취소</button><button class="btn btn-primary" type="submit">저장</button></div></form>',function(){
    $('eT').focus();
    $('eS').onchange=function(){if($('eE').value<this.value)$('eE').value=this.value};
    if(!isNew) $('eDel').onclick=function(){
      if(!confirm('‘'+e.title+'’ 일정을 지울까요?'+(e.shared?'\n학교 공동 일정이라 모든 선생님 달력에서 사라져요.':'')))return;
      if(e.shared){api('deleteEvent',{id:e.id}).then(function(){S.shared=S.shared.filter(function(x){return x.id!==e.id});closeModal();refresh();toast('공동 일정을 지웠어요')}).catch(function(er){$('eErr').textContent=(er&&er.message)||'지우지 못했어요'});return}
      S.events=S.events.filter(function(x){return x.id!==e.id});save('events');closeModal();refresh();toast('일정을 지웠어요')};
    $('evForm').onsubmit=function(ev){
      ev.preventDefault();
      var t=$('eT').value.trim(), s=$('eS').value, en=$('eE').value||s;
      if(!t){$('eErr').textContent='제목을 넣어 주세요';return}
      if(!s){$('eErr').textContent='날짜를 골라 주세요';return}
      if(en<s){$('eErr').textContent='종료일이 시작일보다 빨라요';return}
      var o={id:e.id||uid(),title:t,start:s,end:en,time:$('eH').value,cat:(document.querySelector('input[name=eC]:checked')||{}).value||'work',memo:$('eM').value.trim(),personal:$('eP').checked};
      var d=parse(s);
      function done(msg){closeModal();S.ym={y:d.getFullYear(),m:d.getMonth()};refresh();toast(msg)}
      var wasShared=!!e.shared;
      if(S.sharedOn&&!o.personal){
        /* 학교 공동 일정 → 서버에 저장 (모든 선생님 달력에 보임) */
        if(!isNew&&!wasShared){S.events=S.events.filter(function(x){return x.id!==o.id});save('events')}
        var sb=ev.submitter||document.querySelector('#evForm [type=submit]'); sb.disabled=true; sb.textContent='저장 중…';
        api(isNew||!wasShared?'addEvent':'updateEvent',{item:o}).then(function(j){
          S.shared=S.shared.filter(function(x){return x.id!==o.id}).concat([j.item]); done(isNew?'학교 일정에 등록했어요':'학교 일정을 고쳤어요');
        }).catch(function(er){sb.disabled=false;sb.textContent='저장';$('eErr').textContent=(er&&er.message)||'저장하지 못했어요'});
        return;
      }
      if(wasShared){api('deleteEvent',{id:o.id}).catch(function(){});S.shared=S.shared.filter(function(x){return x.id!==o.id});o.id=uid();isNew=true}
      if(isNew) S.events.push(o); else S.events=S.events.map(function(x){return x.id===o.id?o:x});
      save('events'); done(isNew?'일정을 등록했어요':'일정을 고쳤어요');
    };
  });
}
function refresh(){route();renderRight()}

/* ───────── 오른쪽 패널 ───────── */
function renderRight(){
  var t=todayStr(), d=new Date(), h='';
  var todays=visibleEvents().filter(function(e){return e.start<=t&&e.end>=t}).sort(function(a,b){return (a.time||'').localeCompare(b.time||'')});
  h+='<section class="box"><h3>오늘의 일정 <small>'+(d.getMonth()+1)+'.'+d.getDate()+' '+WD[d.getDay()]+'</small><button class="add" id="rAddEv" aria-label="오늘 일정 등록">+</button></h3>'
    +(todays.length?todays.map(function(e){return '<div class="li"><i class="d-'+e.cat+'"></i><button class="lk" data-ev="'+esc(e.id)+'">'+(e.time||'종일')+' '+esc(e.title)+'</button></div>'}).join(''):'<div class="empty">오늘 등록된 일정이 없어요</div>')+'</section>';
  var open=S.todos.filter(function(x){return !x.done});
  h+='<section class="box"><h3>나의 할 일 <button class="add" id="rAddTd" aria-label="할 일 추가">+</button><a href="#todo">전체</a></h3>'
    +(open.length?open.slice(0,6).map(todoHTML).join(''):'<div class="empty">남은 할 일이 없어요 🎉</div>')+'</section>';
  var lim=ymd(addDays(new Date(),21)), dues=[];
  S.todos.forEach(function(x){if(!x.done&&x.due&&x.due<=lim)dues.push({t:x.text,d:x.due})});
  allEvents().forEach(function(e){if(e.cat==='due'&&(S.showPersonal||!e.personal)&&e.end>=t&&e.end<=lim)dues.push({t:e.title,d:e.end})});
  dues.sort(function(a,b){return a.d<b.d?-1:1});
  var seen={}; dues=dues.filter(function(x){var k=x.t+x.d;if(seen[k])return false;seen[k]=1;return true});
  h+='<section class="box"><h3>다가오는 마감</h3>'+(dues.length?dues.slice(0,6).map(function(x){return '<div class="li"><span class="'+ddClass(x.d)+'">'+ddLabel(x.d)+'</span><span>'+esc(x.t)+'</span></div>'}).join(''):'<div class="empty">3주 안에 마감이 없어요</div>')+'</section>';
  var links=quickLinks();
  h+='<section class="box"><h3>업무 바로가기 <a href="#links">편집</a></h3><div class="links">'+(links.length?links.map(function(l){return '<a class="lnk'+(l.hot?' hot':'')+'" href="'+esc(l.url||'#')+'" target="_blank" rel="noopener" title="'+esc(l.sub||l.name)+'">'+esc(l.name)+' ↗</a>'}).join(''):'<div class="empty">바로가기가 없어요</div>')+'</div></section>';
  var favs=S.favs.map(byId).filter(Boolean);
  h+='<section class="box"><h3>즐겨찾는 자료 <a href="#favs">전체</a></h3>'+(favs.length?favs.slice(0,8).map(function(a){var ty=TYPES[a.type]||TYPES.web;return '<div class="li"><span>'+ty.e+'</span><button class="lk" data-go="'+esc(a.id)+'">'+esc(a.title)+'</button></div>'}).join(''):'<div class="empty">자료실에서 ☆를 누르면 여기에 모여요</div>')+'</section>';
  var r=$('right'); r.innerHTML=h;
  $('rAddEv').onclick=function(){openEvent(null,t)};
  $('rAddTd').onclick=function(){addTodoPrompt()};
  bindTodos(r); bindGo(r);
  r.querySelectorAll('[data-ev]').forEach(function(b){b.onclick=function(){openEventById(b.getAttribute('data-ev'))}});
}
/* 업무 바로가기: 내가 고친 목록이 있으면 그것, 없으면 학교 주요 메뉴 + 자주 쓰는 외부 사이트 */
var DEFAULT_LINKS=[
  {name:'RAS 업무포털',url:'https://goe.eduptl.kr/',sub:'경기도교육청 업무포털 (RAS)',hot:true},
  {name:'K-에듀파인',url:'https://klef.goe.go.kr/',sub:'경기 업무포털 · K-에듀파인'},
  {name:'나이스',url:'https://goe.neis.go.kr/',sub:'경기 나이스'},
  {name:'경기도교육청',url:'https://www.goe.go.kr/',sub:'경기도교육청 누리집'},
  {name:'에듀넷',url:'https://www.edunet.net/',sub:'에듀넷·티-클리어'},
  {name:'중앙교육연수원',url:'https://www.neti.go.kr/',sub:'원격 연수'}
];
function quickLinks(){
  if(S.links) return S.links;
  return DEFAULT_LINKS.concat(S.menu.filter(function(m){return m.url}).map(function(m){return{name:m.name,url:m.url,sub:m.sub}}));
}

/* ───────── 할 일 ───────── */
function todoHTML(x){
  return '<div class="todo'+(x.done?' done':'')+'" data-td="'+x.id+'"><input type="checkbox"'+(x.done?' checked':'')+' aria-label="완료"><span>'+(x.star?'★ ':'')+esc(x.text)+'</span>'+(x.due?'<small>'+fmtDate(x.due)+'</small>':'')+'<button class="x" aria-label="지우기">✕</button></div>';
}
function bindTodos(root){
  root.querySelectorAll('[data-td]').forEach(function(r){
    var id=r.getAttribute('data-td');
    r.querySelector('input').onchange=function(){S.todos.forEach(function(x){if(x.id===id)x.done=!x.done});save('todos');refresh()};
    r.querySelector('.x').onclick=function(){S.todos=S.todos.filter(function(x){return x.id!==id});save('todos');refresh()};
  });
}
function addTodoPrompt(){
  modal('<h3>할 일 추가</h3><form id="tdF"><label class="fl"><span>할 일</span><input class="inp" id="tdT" maxlength="80"></label><label class="fl"><span>마감일 (선택)</span><input class="inp" type="date" id="tdD"></label><label class="chk" style="margin:0"><input type="checkbox" id="tdS"> ★ 중요</label><div class="mf-foot"><button class="btn" type="button" data-close>취소</button><button class="btn btn-primary">추가</button></div></form>',function(){
    $('tdT').focus();
    $('tdF').onsubmit=function(e){e.preventDefault();var t=$('tdT').value.trim();if(!t)return;S.todos.unshift({id:uid(),text:t,due:$('tdD').value,star:$('tdS').checked,done:false});save('todos');closeModal();refresh()};
  });
}
function renderTodo(m){
  var open=S.todos.filter(function(x){return !x.done}), done=S.todos.filter(function(x){return x.done});
  open.sort(function(a,b){return (b.star?1:0)-(a.star?1:0)||(a.due||'9')<(b.due||'9')?-1:1});
  m.innerHTML='<div class="ph"><span class="em">✅</span><div><h2>MY 업무</h2><p>남은 일 '+open.length+'개 · 끝낸 일 '+done.length+'개 · 마감일을 넣으면 오른쪽 ‘다가오는 마감’에 보여요</p></div></div>'
    +'<form class="addrow" id="tdAdd"><input class="inp" id="tdNew" placeholder="할 일을 적고 Enter" maxlength="80"><input class="inp" type="date" id="tdDue" aria-label="마감일"><button class="btn btn-primary">추가</button></form>'
    +'<div class="big-todo">'+(open.length?open.map(todoHTML).join(''):'<div class="empty" style="padding:12px 0">남은 할 일이 없어요 🎉</div>')+'</div>'
    +(done.length?'<h3 style="margin:22px 0 8px;font-size:15px;color:var(--muted)">끝낸 일</h3><div class="big-todo">'+done.map(todoHTML).join('')+'</div>':'');
  $('tdAdd').onsubmit=function(e){e.preventDefault();var t=$('tdNew').value.trim();if(!t)return;S.todos.unshift({id:uid(),text:t,due:$('tdDue').value,done:false});save('todos');refresh();$('tdNew').focus()};
  bindTodos(m);
}

/* ───────── 개인 메모 ───────── */
function renderMemo(m){
  m.innerHTML='<div class="ph"><span class="em">📝</span><div><h2>개인 메모</h2><p>쓰는 즉시 이 브라우저에 저장돼요. 다른 사람에게는 보이지 않아요.</p></div><span class="sp"></span><button class="btn btn-primary" id="mAdd">+ 새 메모</button></div>'
    +'<div class="memos">'+(S.memos.length?S.memos.map(function(x){return '<div class="memo" data-mm="'+x.id+'"><textarea aria-label="메모">'+esc(x.text)+'</textarea><div class="mf"><span>'+esc(x.at||'')+'</span><button aria-label="메모 지우기">지우기</button></div></div>'}).join(''):'<div class="empty">메모가 없어요. ‘새 메모’를 눌러 시작하세요.</div>')+'</div>';
  $('mAdd').onclick=function(){S.memos.unshift({id:uid(),text:'',at:stamp()});save('memos');renderMemo(m);var t=m.querySelector('textarea');if(t)t.focus()};
  m.querySelectorAll('[data-mm]').forEach(function(c){
    var id=c.getAttribute('data-mm'), tm;
    c.querySelector('textarea').oninput=function(){var v=this.value;clearTimeout(tm);tm=setTimeout(function(){S.memos.forEach(function(x){if(x.id===id){x.text=v;x.at=stamp()}});save('memos')},300)};
    c.querySelector('button').onclick=function(){if(!confirm('이 메모를 지울까요?'))return;S.memos=S.memos.filter(function(x){return x.id!==id});save('memos');renderMemo(m)};
  });
}
function stamp(){var d=new Date();return (d.getMonth()+1)+'.'+d.getDate()+' '+pad(d.getHours())+':'+pad(d.getMinutes())}

/* ───────── 자료실 ───────── */
function rowHTML(a){
  var t=TYPES[a.type]||TYPES.web, fav=S.favs.indexOf(a.id)>=0;
  return '<div class="row"><span class="ticon" style="background:'+t.c+'">'+t.e+'</span>'
    +'<button class="row-main" data-go="'+esc(a.id)+'" title="새 탭에서 열기"><b>'+esc(a.title)+'</b><small>'+esc(a.dept)+' · '+esc(t.l)+(a.desc?' · '+esc(a.desc):'')+'</small></button>'
    +(ownerOk(a.owner)?'<span class="who">👤 '+esc(a.owner)+'</span>':'')
    +'<button class="ibtn fav" data-fav="'+esc(a.id)+'" aria-pressed="'+fav+'" aria-label="즐겨찾기">'+(fav?'★':'☆')+'</button></div>';
}
function bindGo(root){
  root.querySelectorAll('[data-go]').forEach(function(b){b.onclick=function(){openApp(b.getAttribute('data-go'))}});
  root.querySelectorAll('[data-fav]').forEach(function(b){b.onclick=function(){
    var id=b.getAttribute('data-fav'), i=S.favs.indexOf(id);
    if(i>=0)S.favs.splice(i,1); else S.favs.unshift(id);
    save('favs'); b.setAttribute('aria-pressed',i<0); b.textContent=i<0?'★':'☆'; renderRight();
    toast(i<0?'즐겨찾기에 넣었어요':'즐겨찾기에서 뺐어요');
  }});
}
function openApp(id){
  var a=byId(id); if(!a) return;
  S.recents=[id].concat(S.recents.filter(function(x){return x!==id})).slice(0,20); save('recents');
  if(a.url) window.open(a.url,'_blank','noopener'); else toast(S.demo?'예시 자료라 링크가 없어요':'링크가 등록되지 않은 자료예요');
}
function renderDepts(m){
  m.innerHTML='<div class="ph"><span class="em">🗂️</span><div><h2>부서별 자료실</h2><p>전체 '+S.apps.length+'개 자료 · 부서를 고르세요</p></div><span class="sp"></span>'+(S.demo?'':'<button class="btn btn-primary" id="addApp">+ 자료 등록</button>')+'</div>'
    +'<div class="grid-cards">'+DEPTS.map(function(d){var c=S.apps.filter(function(a){return a.dept===d.n}).length;return '<a class="gcard" href="#dept/'+encodeURIComponent(d.n)+'"><span class="em">'+d.e+'</span><span><b>'+esc(d.n)+'</b><small>'+c+'개 자료 · '+esc(d.g)+'</small></span></a>'}).join('')+'</div>';
  if($('addApp')) $('addApp').onclick=function(){openAdd()};
}
function renderDept(m,r){
  var d=deptOf(r.d), list=S.apps.filter(function(a){return a.dept===r.d}), by={}, cats=[];
  list.forEach(function(a){var c=a.cat||'기타';if(!by[c]){by[c]=[];cats.push(c)}by[c].push(a)});
  m.innerHTML='<div class="ph"><span class="em">'+d.e+'</span><div><h2>'+esc(d.n)+'</h2><p>'+list.length+'개 자료 · 카테고리 '+cats.length+'개</p></div><span class="sp"></span>'+(S.demo?'':'<button class="btn btn-primary" id="addApp">+ 이 부서에 자료 등록</button>')+'</div>'
    +'<div class="toolbar"><input class="inp" id="fq" placeholder="이 부서에서 찾기"></div><div id="catWrap"></div>';
  function draw(q){
    q=(q||'').trim().toLowerCase();
    $('catWrap').innerHTML=cats.map(function(c){
      var items=by[c].filter(function(a){return !q||(a.title+' '+(a.desc||'')+' '+(a.owner||'')).toLowerCase().indexOf(q)>=0});
      if(!items.length) return '';
      return '<section class="cat"><div class="cat-h">'+esc(c)+' <em>'+items.length+'개</em></div>'+items.map(rowHTML).join('')+'</section>';
    }).join('')||'<div class="empty">'+(list.length?'찾는 자료가 없어요':'아직 등록된 자료가 없어요')+'</div>';
    bindGo($('catWrap'));
  }
  draw(); $('fq').oninput=function(){draw(this.value)};
  if($('addApp')) $('addApp').onclick=function(){openAdd(r.d)};
}
function listPage(m,icon,title,desc,list,emptyMsg){
  m.innerHTML='<div class="ph"><span class="em">'+icon+'</span><div><h2>'+title+'</h2><p>'+desc+'</p></div></div>'
    +(list.length?'<section class="cat">'+list.map(rowHTML).join('')+'</section>':'<div class="empty">'+emptyMsg+'</div>');
  bindGo(m);
}
function renderFavs(m){listPage(m,'⭐','즐겨찾기','자료실에서 ☆를 누른 자료가 모여요 (이 브라우저에 저장)',S.favs.map(byId).filter(Boolean),'아직 즐겨찾기가 없어요. 부서별 자료실에서 ☆를 눌러 보세요.')}
function renderRecent(m){listPage(m,'🕘','최근 본 자료','최근에 연 순서대로 20개까지 보여요',S.recents.map(byId).filter(Boolean),'자료를 열어 보면 여기에 모여요.')}
function renderMenu(m){
  m.innerHTML='<div class="ph"><span class="em">📌</span><div><h2>주요 메뉴</h2><p>학교 전체 교직원에게 보이는 주요 메뉴예요. 편집은 기존 관리 화면에서 할 수 있어요.</p></div></div>'
    +'<div class="grid-cards">'+(S.menu.length?S.menu.map(function(x){return '<a class="gcard" href="'+esc(x.url||'#')+'" target="_blank" rel="noopener"><span class="em">'+(x.e||'🔗')+'</span><span><b>'+esc(x.name)+'</b><small>'+esc(x.sub||'바로 가기')+'</small></span></a>'}).join(''):'<div class="empty">주요 메뉴가 없어요</div>')+'</div>';
}
function renderLinks(m){
  var list=quickLinks().map(function(x){return{name:x.name,url:x.url,sub:x.sub||'',hot:x.hot}});
  function draw(){
    m.innerHTML='<div class="ph"><span class="em">↗️</span><div><h2>업무 바로가기</h2><p>오른쪽 패널에 보이는 바로가기예요. 나만의 목록으로 바꿀 수 있어요 (이 브라우저에 저장).</p></div><span class="sp"></span><button class="btn" id="lReset">기본값으로</button><button class="btn btn-primary" id="lSave">저장</button></div>'
      +'<div class="big-todo" id="lRows">'+list.map(function(x,i){return '<div class="todo" data-i="'+i+'"><input class="inp" style="height:36px;width:auto;flex:1" data-k="name" value="'+esc(x.name)+'" placeholder="이름"><input class="inp" style="height:36px;width:auto;flex:2" data-k="url" value="'+esc(x.url)+'" placeholder="https://"><button class="x" aria-label="삭제">✕</button></div>'}).join('')+'</div>'
      +'<button class="btn" id="lAdd" style="margin-top:10px">+ 바로가기 추가</button>'
      +'<p class="empty" style="margin-top:14px">기본 목록은 경기도교육청 기준(RAS, 업무포털, 나이스)에 학교 주요 메뉴를 더한 것이에요. 주소가 바뀌면 여기서 고쳐 주세요.</p>';
    m.querySelectorAll('#lRows .x').forEach(function(b){b.onclick=function(){pull();list.splice(+b.parentNode.getAttribute('data-i'),1);draw()}});
    $('lAdd').onclick=function(){pull();list.push({name:'',url:''});draw()};
    $('lReset').onclick=function(){S.links=null;save('links');list=quickLinks().slice();draw();renderRight();toast('기본값으로 돌렸어요')};
    $('lSave').onclick=function(){pull();S.links=list.filter(function(x){return x.name&&/^https?:\/\//.test(x.url)});save('links');renderRight();toast('바로가기를 저장했어요');list=S.links.slice();draw()};
  }
  function pull(){m.querySelectorAll('#lRows .todo').forEach(function(r){var i=+r.getAttribute('data-i');r.querySelectorAll('[data-k]').forEach(function(inp){list[i][inp.getAttribute('data-k')]=inp.value.trim()})})}
  draw();
}

/* 자료 등록 (기존 서버의 add 기능 사용) */
function detectType(u){
  u=(u||'').toLowerCase();
  if(/docs\.google\.com\/spreadsheets/.test(u)) return 'sheet';
  if(/docs\.google\.com\/document/.test(u)) return 'doc';
  if(/docs\.google\.com\/presentation/.test(u)) return 'slide';
  if(/docs\.google\.com\/forms|forms\.gle/.test(u)) return 'form';
  if(/drive\.google\.com/.test(u)) return 'drive';
  if(/script\.google\.com/.test(u)) return 'app';
  if(/youtu/.test(u)) return 'video';
  if(/notion\./.test(u)) return 'notion';
  return 'web';
}
function openAdd(dept){
  modal('<h3>새 자료 등록</h3><form id="aF" novalidate>'
    +'<label class="fl"><span>공유 링크</span><input class="inp" id="aU" type="url" placeholder="https://docs.google.com/…"></label>'
    +'<label class="fl"><span>자료 이름</span><input class="inp" id="aT" maxlength="60"></label>'
    +'<div class="fl2"><label class="fl"><span>부서</span><select class="inp" id="aD">'+DEPTS.map(function(d){return '<option'+(d.n===dept?' selected':'')+'>'+esc(d.n)+'</option>'}).join('')+'</select></label>'
    +'<label class="fl"><span>카테고리</span><input class="inp" id="aC" placeholder="기타"></label></div>'
    +'<label class="fl"><span>설명 (선택)</span><input class="inp" id="aDs"></label>'
    +'<label class="fl"><span>담당자 (선택)</span><input class="inp" id="aO" value="'+esc(S.me)+'"></label>'
    +'<p class="err" id="aErr"></p><div class="mf-foot"><button class="btn" type="button" data-close>취소</button><button class="btn btn-primary" id="aGo">등록</button></div></form>',function(){
    $('aU').focus();
    $('aF').onsubmit=function(e){
      e.preventDefault();
      var u=$('aU').value.trim(), t=$('aT').value.trim();
      if(!/^https?:\/\/\S+\.\S+/.test(u)){$('aErr').textContent='https:// 로 시작하는 링크를 넣어 주세요';return}
      if(!t){$('aErr').textContent='자료 이름을 넣어 주세요';return}
      var item={dept:$('aD').value,cat:$('aC').value.trim()||'기타',title:t,url:u,type:detectType(u),desc:$('aDs').value.trim(),owner:$('aO').value.trim()};
      $('aGo').disabled=true; $('aGo').textContent='등록 중…';
      api('add',{item:item}).then(function(j){S.apps.push(j.item);closeModal();buildDeptNav();location.hash='#dept/'+encodeURIComponent(item.dept);route();toast('‘'+t+'’ 등록 완료')})
        .catch(function(er){$('aGo').disabled=false;$('aGo').textContent='등록';$('aErr').textContent=(er&&er.message)||'등록하지 못했어요'});
    };
  });
}

/* ───────── 검색 (Ctrl K) ───────── */
(function(){
  var q=$('q'), pop=$('qPop'), sel=0, res=[];
  document.addEventListener('keydown',function(e){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();q.focus();q.select()}});
  q.addEventListener('input',draw); q.addEventListener('focus',draw);
  q.addEventListener('keydown',function(e){
    if(e.key==='ArrowDown'){sel=Math.min(res.length-1,sel+1);mark();e.preventDefault()}
    else if(e.key==='ArrowUp'){sel=Math.max(0,sel-1);mark();e.preventDefault()}
    else if(e.key==='Enter'&&res[sel]){res[sel].go();close()}
    else if(e.key==='Escape'){close();q.blur()}
  });
  document.addEventListener('click',function(e){if(!e.target.closest('.search'))close()});
  function close(){pop.hidden=true}
  function draw(){
    var v=q.value.trim().toLowerCase(); sel=0; res=[];
    if(!v){close();return}
    var h='', apps=S.apps.filter(function(a){return (a.title+' '+(a.desc||'')+' '+a.dept+' '+(a.cat||'')+' '+(a.owner||'')).toLowerCase().indexOf(v)>=0}).slice(0,8);
    var evs=allEvents().filter(function(e){return e.title.toLowerCase().indexOf(v)>=0}).sort(sortEv).slice(0,6);
    if(apps.length){h+='<div class="sr-h">자료</div>';apps.forEach(function(a){var t=TYPES[a.type]||TYPES.web;h+=item(t.e,a.title,a.dept+' › '+(a.cat||'기타'));res.push({go:function(){openApp(a.id)}})})}
    if(evs.length){h+='<div class="sr-h">일정</div>';evs.forEach(function(e){h+=item('📅',e.title,fmtDate(e.start)+(e.end!==e.start?' ~ '+fmtDate(e.end):'')+(e.time?' '+e.time:''));res.push({go:function(){var d=parse(e.start);S.ym={y:d.getFullYear(),m:d.getMonth()};location.hash='#calendar';route();openEvent(e)}})})}
    DEPTS.forEach(function(d){if(d.n.toLowerCase().indexOf(v)>=0){if(h.indexOf('부서</div>')<0)h+='<div class="sr-h">부서</div>';h+=item(d.e,d.n,'부서별 자료실');res.push({go:function(){location.hash='#dept/'+encodeURIComponent(d.n)}})}});
    pop.innerHTML=h||'<div class="empty" style="padding:10px">찾는 결과가 없어요</div>'; pop.hidden=false;
    pop.querySelectorAll('.sr').forEach(function(b,i){b.onclick=function(){res[i].go();close()}});
    mark();
  }
  function item(e,t,s){return '<button class="sr" type="button"><span>'+e+'</span><span><b>'+esc(t)+'</b><small>'+esc(s)+'</small></span></button>'}
  function mark(){pop.querySelectorAll('.sr').forEach(function(b,i){b.classList.toggle('on',i===sel)})}
})();

/* ───────── 상단 버튼 ───────── */
function buildBell(){
  var ns=notices();
  $('bellDot').hidden=!ns.length;
  $('bellPop').innerHTML='<h4>📢 공지사항</h4>'+(ns.length?ns.map(function(n){return '<div class="row-n">'+esc(n)+'</div>'}).join(''):'<div class="empty">공지사항이 없어요</div>');
}
function buildMe(){
  $('mePop').innerHTML='<h4>'+esc(S.me||'선생님')+'</h4>'
    +'<button class="btn" id="mName">이름 바꾸기</button>'
    +'<button class="btn" id="mExport">내 달력·할 일·메모 내보내기</button>'
    +'<button class="btn" id="mImport">내보낸 파일 가져오기</button>'
    +'<a class="btn" href="'+esc((window.CONFIG||{}).OLD_SITE||'#')+'" target="_blank" rel="noopener">관리 화면 (기존 사이트) ↗</a>'
    +'<button class="btn btn-danger" id="mOut">'+(S.demo?'둘러보기 끝내기':'로그아웃')+'</button>';
  $('mName').onclick=function(){var v=prompt('화면에 표시할 이름',S.me||'');if(v==null)return;S.me=v.trim();store.set('me',S.me);boot()};
  $('mExport').onclick=function(){
    var data={events:S.events,todos:S.todos,memos:S.memos,favs:S.favs,links:S.links,exported:new Date().toISOString()};
    var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,1)],{type:'application/json'}));a.download='교무실-내기록-'+todayStr()+'.json';a.click();
  };
  $('mImport').onclick=function(){
    var f=document.createElement('input');f.type='file';f.accept='application/json';
    f.onchange=function(){var r=new FileReader();r.onload=function(){try{var d=JSON.parse(r.result);['events','todos','memos','favs','links'].forEach(function(k){if(d[k]!==undefined){S[k]=d[k];save(k)}});refresh();toast('가져왔어요')}catch(e){toast('파일을 읽지 못했어요')}};r.readAsText(f.files[0])};
    f.click();
  };
  $('mOut').onclick=logout;
}
function popToggle(btn,pop){
  $(btn).addEventListener('click',function(e){e.stopPropagation();var o=$(pop).hidden;document.querySelectorAll('.pop').forEach(function(p){p.hidden=true});$(pop).hidden=!o});
}
popToggle('bellBtn','bellPop'); popToggle('meBtn','mePop');
document.addEventListener('click',function(e){if(!e.target.closest('.pop-wrap'))document.querySelectorAll('.pop').forEach(function(p){p.hidden=true})});
$('printBtn').addEventListener('click',function(){if(parseHash().v!=='calendar'){location.hash='#calendar';setTimeout(function(){window.print()},200)}else window.print()});

/* ───────── 모달 ───────── */
function modal(html,after){
  $('modalCard').innerHTML=html; $('modal').hidden=false;
  $('modalCard').querySelectorAll('[data-close]').forEach(function(b){b.onclick=closeModal});
  if(after) after($('modalCard'));
}
function closeModal(){$('modal').hidden=true;$('modalCard').innerHTML=''}
$('modal').addEventListener('click',function(e){if(e.target===this)closeModal()});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!$('modal').hidden)closeModal()});

initGate();
})();
