/* 율포초 온라인 교무실 – 업무달력형 화면
   - 부서별 자료 · 공지 · 주요 메뉴 · 학교 일정: 이 사이트 전용 구글 Apps Script 서버(‘온라인 교무실’ 시트)
   - ⚙️ 관리자: 공지 · 메뉴 · 부서 · 자료 · 비밀번호 관리, 기존 사이트 자료 가져오기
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
  token:'', role:'', demo:false, settings:{}, menu:[], apps:[],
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


/* ───────── 기다림 애니메이션 (Lucian UX/UI Prompt #080 · #083 · MIT License (c) 2026 Seokwoooo) ─────────
   Big: 로그인·자료 불러오기처럼 오래 걸릴 때 화면 가운데 궤도 스피너, 끝나면 궤도가 핵으로 모이며 체크
   Top: 저장·고치기처럼 짧을 때 화면 맨 위 가는 막대 (기다리는 동안 조각이 흐르다 끝나면 차오름) */
var RM=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var Big=(function(){
  /* Lucian UX/UI Prompt #080 궤도가 모이는 동기화 스피너 (MIT, Seokwoooo) — 실제 응답에 맞춰 끝남 */
  var ov=$('bigLoad'), root=ov.querySelector('.u080'), sys=root.querySelector('.u080-sys'), core=root.querySelector('.u080-core'), tWrap=root.querySelector('.u080-t'), sub=$('bigLoadSub');
  var on=false, running=false, orbitT=0, lastF=0, hideT=0, subT=0;
  // 행성은 기울어진 타원 위의 좌표를 직접 계산하고, 뒤쪽 반에 있을 때는 핵 뒤로 숨깁니다
  var O=[[105,-18,5.5,'#22C3A6',12],[75,24,3.6,'#FF6B8B',10],[50,-58,2.2,'#FFB547',9]], planets=[];
  O.forEach(function(o,i){[0,Math.PI].forEach(function(ph,k){
    var p=document.createElement('i'); p.className='u080-p'; p.style.setProperty('--c',o[3]); p.style.setProperty('--s',(k?o[4]-4:o[4])+'px'); if(k)p.style.opacity='.7';
    sys.insertBefore(p,core); planets.push({el:p,o:o,ph:ph+i});
  })});
  function orbit(now){
    if(!running) return;
    if(!RM) orbitT+=(now-lastF)/1000; lastF=now;
    planets.forEach(function(p){
      var o=p.o, a=p.ph+orbitT*Math.PI*2/o[2], tl=o[1]*Math.PI/180;
      var x=Math.cos(a)*o[0], y=Math.sin(a)*o[0]*0.38, rx=x*Math.cos(tl)-y*Math.sin(tl), ry=x*Math.sin(tl)+y*Math.cos(tl);
      p.el.style.transform='translate('+(115+rx).toFixed(1)+'px,'+(100+ry).toFixed(1)+'px)'; p.el.style.zIndex=Math.sin(a)<0?0:2;
    });
    requestAnimationFrame(orbit);
  }
  orbit.started=false;
  // 단계 문구는 위로 빠지고 새 문구가 아래에서 올라옵니다
  function title(txt){
    var old=tWrap.querySelector('b:not(.out)'); if(old&&old.textContent===txt) return;
    var b=document.createElement('b'); b.textContent=txt; b.className='in'; tWrap.appendChild(b); void b.offsetWidth; b.className='';
    if(old){old.className='out';setTimeout(function(){old.remove()},450)}
  }
  function start(label,subText){
    clearTimeout(hideT); clearTimeout(subT);
    title(label||'불러오는 중'); sub.textContent=subText||'잠시만 기다려 주세요';
    if(on) return; on=true;
    root.classList.remove('is-done'); ov.classList.remove('is-out'); ov.hidden=false;
    if(!running){running=true;lastF=performance.now();requestAnimationFrame(orbit)}
    subT=setTimeout(function(){if(on)sub.textContent='조금만 더 기다려 주세요'},6000);
  }
  function label(l,subText){title(l);if(subText)sub.textContent=subText}
  function done(msg){
    if(!on) return; on=false; clearTimeout(subT);
    root.classList.add('is-done'); title(msg||'다 불러왔어요'); sub.textContent='방금';
    hideT=setTimeout(function(){ov.classList.add('is-out');hideT=setTimeout(function(){ov.hidden=true;running=false},450)},RM?300:1000);
  }
  function fail(){on=false;clearTimeout(subT);clearTimeout(hideT);ov.hidden=true;running=false}
  return {start:start,label:label,done:done,fail:fail,active:function(){return on}};
})();
var Top=(function(){
  var root=$('topLoad'), fill=root.querySelector('.u083-fill'), cnt=0, t=0;
  function begin(){
    if(Big.active()) return false;
    cnt++; clearTimeout(t);
    if(cnt===1){root.classList.remove('is-det','is-done');fill.style.setProperty('--p',0);root.classList.add('is-on')}
    return true;
  }
  function end(){
    cnt=Math.max(0,cnt-1); if(cnt) return;
    root.classList.add('is-det'); void fill.offsetWidth; fill.style.setProperty('--p',1);
    t=setTimeout(function(){root.classList.add('is-done');t=setTimeout(function(){root.classList.remove('is-on')},450)},450);
  }
  return {begin:begin,end:end};
})();
/* 버튼이 왼쪽에서 오른쪽으로 차오르는 대기 표시 (입장하기·관리자 로그인) */
function Fill(btn){
  var txt=btn.textContent, v=0, t=0, bar;
  btn.classList.add('fillbtn');
  btn.innerHTML='<span class="fb-bar"></span><span class="fb-t"></span>';
  bar=btn.querySelector('.fb-bar'); var tEl=btn.querySelector('.fb-t'); tEl.textContent=txt;
  function set(x){v=x;bar.style.width=x+'%';btn.classList.toggle('past-half',x>=50)}
  function creep(){ /* 응답을 모르니 처음엔 빠르게, 90%에 가까울수록 천천히 */
    var inc=v<40?4+Math.random()*6:v<70?1.5+Math.random()*3:v<88?0.4+Math.random()*0.9:0.1;
    set(Math.min(92,v+inc)); t=setTimeout(creep,RM?400:180);
  }
  return {
    start:function(label){clearTimeout(t);btn.disabled=true;btn.classList.add('is-filling');btn.classList.remove('is-full');tEl.textContent=label||'확인 중…';set(0);void bar.offsetWidth;creep()},
    label:function(l){tEl.textContent=l},
    to:function(x){if(v<x)set(x)},
    done:function(label,cb){clearTimeout(t);tEl.textContent=label||'입장해요';btn.classList.add('is-full');set(100);setTimeout(function(){cb&&cb()},RM?150:450)},
    fail:function(){clearTimeout(t);btn.disabled=false;btn.classList.remove('is-filling','is-full','past-half');set(0);tEl.textContent=txt}
  };
}

/* ───────── 서버 ───────── */
function api(action,data){
  var tb=Top.begin();
  return fetch(API_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(Object.assign({action:action,token:S.token},data||{}))})
    .then(function(r){return r.json()}).then(function(j){if(tb)Top.end();if(j.error)throw j;return j},function(e){if(tb)Top.end();throw e});
}
function loadLive(){
  return api('bootstrap').then(function(j){
    S.planUrl=j.planUrl||''; S.settings=j.settings||{}; S.menu=j.menu||[]; S.apps=j.apps||[]; S.shared=j.events||[]; S.sharedOn=Array.isArray(j.events);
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
  if(API_URL&&saved&&saved.exp>Date.now()){S.token=saved.t;S.role=saved.role||'staff';$('gate').hidden=true;enter(loadLive())}
  $('gGear').addEventListener('click',function(){adminLogin()});
  $('gateForm').addEventListener('submit',function(e){
    e.preventDefault();
    var pw=$('gPw').value, go=$('gGo');
    if(!pw){$('gErr').textContent='비밀번호를 입력해 주세요';return}
    $('gErr').textContent='';
    var f=go._fill||(go._fill=Fill(go)); f.start('교직원 확인 중…');
    fetch(API_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'login',password:pw,name:$('gName').value.trim()})})
      .then(function(r){return r.json()})
      .then(function(j){
        if(!j.token){f.fail();$('gErr').textContent=j.message||'비밀번호가 맞지 않아요';return}
        S.token=j.token; S.role=j.role||'staff'; store.set('token',{t:j.token,exp:j.exp,role:S.role});
        S.me=$('gName').value.trim()||S.me; store.set('me',S.me);
        f.to(55); f.label('자료 불러오는 중…');
        return loadLive().then(function(){
          f.done('입장해요',function(){$('gate').hidden=true;boot();f.fail();if(S.role==='admin')toast('관리자로 입장했어요 (⚙️에서 관리)')});
        });
      }).catch(function(){f.fail();$('gErr').textContent='서버에 연결하지 못했어요'});
  });
}
function enter(p){
  Big.start('교무실을 여는 중','부서별 자료 · 공지 · 학교 일정');
  p.then(function(){$('gate').hidden=true;boot();Big.done()}).catch(function(){Big.fail();store.set('token',null);S.token='';S.role='';$('gate').hidden=false;$('gErr').textContent='로그인이 만료됐어요. 다시 입장해 주세요'});
}
function logout(){store.set('token',null);location.hash='';location.reload()}
function isAdmin(){return S.role==='admin'&&!S.demo}

/* ───────── 관리자 로그인 (⚙️) ───────── */
function adminLogin(){
  if(isAdmin()){location.hash='#admin';return}
  modal('<h3>⚙️ 관리자 로그인</h3><form id="adF" novalidate><label class="fl"><span>관리자 비밀번호</span><input class="inp" id="adPw" type="password" autocomplete="current-password"></label>'
    +'<p class="err" id="adErr"></p><div class="mf-foot"><button class="btn" type="button" data-close>취소</button><button class="btn btn-primary" id="adGo">로그인</button></div></form>',function(){
    $('adPw').focus();
    $('adF').onsubmit=function(e){
      e.preventDefault(); var pw=$('adPw').value; if(!pw){$('adErr').textContent='비밀번호를 입력해 주세요';return}
      var go=$('adGo'), f=Fill(go), gateOpen=!$('gate').hidden; f.start('관리자 확인 중…');
      fetch(API_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'login',admin:true,password:pw,name:S.me||($('gName')&&$('gName').value.trim())||''})})
        .then(function(r){return r.json()}).then(function(j){
          if(!j.token||j.role!=='admin'){f.fail();$('adErr').textContent=j.message||'비밀번호가 맞지 않아요';return}
          S.token=j.token; S.role='admin'; S.demo=false; store.set('token',{t:j.token,exp:j.exp,role:'admin'});
          f.to(55); f.label('자료 불러오는 중…');
          return loadLive().then(function(){
            f.done('들어가요',function(){closeModal();if(gateOpen)$('gate').hidden=true;location.hash='#admin';boot();toast('관리자로 로그인했어요')});
          });
        }).catch(function(){f.fail();$('adErr').textContent='서버에 연결하지 못했어요'});
    };
  });
}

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
  $('adminDot').hidden=!isAdmin();
  $('foot').innerHTML='© '+new Date().getFullYear()+' '+esc(st.schoolName||'율포초등학교')+' 온라인 교무실'+(st.adminContact?' · 문의: '+esc(st.adminContact):'');
  buildDeptNav(); buildBell(); buildMe(); sideToday();
  route(); renderRight();
}
function notices(){
  var n=S.settings.notices;
  if(typeof n==='string'){try{n=JSON.parse(n)}catch(e){n=null}}
  if(Array.isArray(n)&&n.length) return n.filter(function(x){return x&&x.text&&x.show!==false});
  return S.settings.noticeText&&S.settings.showNotice!==false?[{text:S.settings.noticeText}]:[];
}
/* 공지: 제목만 보이고, 누르면 내용 창이 열림 */
function noticeList(ns){
  return ns.map(function(x,i){return '<button class="nt" type="button" data-nt="'+i+'"><span class="nt-t">'+esc(x.text)+'</span>'+(x.date?'<small>'+esc(fmtNoticeDate(x.date))+'</small>':'')+'<em aria-hidden="true">›</em></button>'}).join('');
}
function fmtNoticeDate(d){var p=String(d).split('-');return p.length===3?(+p[1])+'.'+(+p[2]):d}
function bindNotices(root){
  var ns=notices();
  root.querySelectorAll('[data-nt]').forEach(function(b){b.onclick=function(){document.querySelectorAll('.pop').forEach(function(p){p.hidden=true});openNotice(ns[+b.getAttribute('data-nt')])}});
}
function openNotice(x){
  if(!x) return;
  var body=String(x.body||'').trim();
  modal('<h3 class="nt-h">📢 '+esc(x.text)+'</h3>'+(x.date?'<p class="nt-d">'+esc(x.date)+'</p>':'')
    +'<div class="nt-body">'+(body?linkify(esc(body)).replace(/\n/g,'<br>'):'<span class="empty">자세한 내용이 없는 공지예요.</span>')+'</div>'
    +'<div class="mf-foot">'+(isAdmin()?'<a class="btn" href="#admin/basic" data-close>⚙️ 공지 편집</a>':'')+'<span class="sp"></span><button class="btn btn-primary" data-close>닫기</button></div>');
}
function linkify(h){return h.replace(/(https?:\/\/[^\s<]+)/g,'<a href="$1" target="_blank" rel="noopener">$1</a>')}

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
  if(h.indexOf('admin')===0) return {v:'admin',t:h.split('/')[1]||'basic'};
  return {v:h};
}
function route(){
  var r=parseHash(), m=$('main');
  syncNav(r);
  var f={calendar:renderCalendar,dept:renderDept,depts:renderDepts,menu:renderMenu,favs:renderFavs,recent:renderRecent,todo:renderTodo,memo:renderMemo,links:renderLinks,admin:renderAdmin}[r.v]||renderCalendar;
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
  if(ns.length) h+='<div class="notice"><b>📢 공지</b><div class="nt-list">'+noticeList(ns)+'</div></div>';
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
  bindNotices(m);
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
function openPlanEvent(e){
  var memo=String(e.memo||'').replace('(연간 교육활동 계획에서 가져옴)','').trim();
  modal('<h3>'+esc(e.title)+'</h3>'
    +'<p class="nt-d"><i class="d-'+e.cat+'" style="display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px"></i>'+esc(catOf(e.cat).n)+' · '+fmtDate(e.start)+(e.end!==e.start?' ~ '+fmtDate(e.end):'')+(e.time?' · '+esc(e.time):'')+'</p>'
    +(memo?'<div class="nt-body">'+esc(memo).replace(/\n/g,'<br>')+'</div>':'')
    +'<p class="plan-note">📅 <b>연간 교육활동 계획</b>에서 자동으로 가져온 일정이에요. 고치거나 지우려면 연간 계획 앱에서 바꿔 주세요. 1시간마다 이 달력에 맞춰져요.</p>'
    +'<div class="mf-foot">'+(S.planUrl?'<a class="btn" href="'+esc(S.planUrl)+'" target="_blank" rel="noopener">연간 계획 앱 열기 ↗</a>':'')+'<span class="sp"></span><button class="btn btn-primary" data-close>닫기</button></div>');
}
/* 메모 안의 '대상: / 장소: / 담당:' 줄 ↔ 입력 칸 (연간 계획 일정과 같은 저장 방식) */
var META=[['target','대상'],['place','장소'],['manager','담당']];
function splitMeta(memo){
  var o={target:'',place:'',manager:''}, rest=[];
  String(memo||'').split('\n').forEach(function(line){
    var hit=false;
    META.forEach(function(m){var p=m[1]+':';if(!hit&&line.indexOf(p)===0){o[m[0]]=line.slice(p.length).trim();hit=true}});
    if(!hit) rest.push(line);
  });
  o.rest=rest.join('\n').trim(); return o;
}
function joinMeta(o){return META.map(function(m){return o[m[0]]?m[1]+': '+o[m[0]]:''}).filter(Boolean).concat(o.rest?[o.rest]:[]).join('\n')}
function openEvent(e,ds){
  if(e&&e.plan) return openPlanEvent(e);
  var isNew=!e; e=e||{title:'',start:ds,end:ds,time:'',cat:'work',memo:'',personal:false};
  modal('<h3>'+(isNew?'일정 등록':'일정 수정')+'</h3><form id="evForm" novalidate>'
    +'<label class="fl"><span>제목</span><input class="inp" id="eT" maxlength="60" value="'+esc(e.title)+'" placeholder="예: 교직원 협의회"></label>'
    +'<div class="fl2"><label class="fl"><span>시작일</span><input class="inp" type="date" id="eS" value="'+e.start+'"></label><label class="fl"><span>종료일</span><input class="inp" type="date" id="eE" value="'+e.end+'"></label></div>'
    +'<label class="fl"><span>시각 (비우면 종일)</span><input class="inp" type="time" id="eH" value="'+esc(e.time||'')+'"></label>'
    +'<div class="fl"><span>분류</span><div class="cats">'+CATS.filter(function(c){return c.k!=='holiday'}).map(function(c){return '<label><input type="radio" name="eC" value="'+c.k+'"'+(c.k===e.cat?' checked':'')+'><i class="d-'+c.k+'"></i>'+c.n+'</label>'}).join('')+'</div></div>'
    +(function(){var mt=splitMeta(e.memo);e._rest=mt.rest;return '<div class="fl3"><label class="fl"><span>대상</span><input class="inp" id="eTg" maxlength="40" value="'+esc(mt.target)+'" placeholder="예: 전교사"></label>'
      +'<label class="fl"><span>장소</span><input class="inp" id="ePl" maxlength="40" value="'+esc(mt.place)+'" placeholder="예: 도서실"></label>'
      +'<label class="fl"><span>담당</span><input class="inp" id="eMg" maxlength="30" value="'+esc(mt.manager)+'" placeholder="예: '+esc(S.me||'교무부장')+'"></label></div>'})()
    +'<label class="fl"><span>메모</span><textarea class="inp" id="eM" rows="2">'+esc(e._rest||'')+'</textarea></label>'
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
      var o={id:e.id||uid(),title:t,start:s,end:en,time:$('eH').value,cat:(document.querySelector('input[name=eC]:checked')||{}).value||'work',memo:joinMeta({target:$('eTg').value.trim(),place:$('ePl').value.trim(),manager:$('eMg').value.trim(),rest:$('eM').value.trim()}).slice(0,300),personal:$('eP').checked};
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
    +(isAdmin()?'<span class="adm-act"><button class="ibtn" data-aedit="'+esc(a.id)+'" aria-label="자료 고치기" title="고치기">✏️</button><button class="ibtn" data-adel="'+esc(a.id)+'" aria-label="자료 지우기" title="지우기">🗑️</button></span>':'')
    +'<button class="ibtn fav" data-fav="'+esc(a.id)+'" aria-pressed="'+fav+'" aria-label="즐겨찾기">'+(fav?'★':'☆')+'</button></div>';
}
function bindGo(root){
  root.querySelectorAll('[data-aedit]').forEach(function(b){b.onclick=function(){editApp(b.getAttribute('data-aedit'))}});
  root.querySelectorAll('[data-adel]').forEach(function(b){b.onclick=function(){delApp(b.getAttribute('data-adel'))}});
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
  m.innerHTML='<div class="ph"><span class="em">📌</span><div><h2>주요 메뉴</h2><p>학교 전체 교직원에게 보이는 주요 메뉴예요.</p></div>'+(isAdmin()?'<span class="sp"></span><a class="btn" href="#admin/menu">⚙️ 메뉴 편집</a>':'')+'</div>'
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

/* 자료 등록 */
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


/* ═════════════ 관리자 화면 ═════════════ */
var ADM_TABS=[['basic','📢 공지 · 기본'],['menu','📌 주요 메뉴'],['depts','🗂️ 부서'],['apps','📚 자료 관리'],['plan','📅 일정 연동'],['pw','🔑 비밀번호'],['import','📥 기존 자료 가져오기']];
function admReload(msg){return loadLive().then(function(){buildDeptNav();buildBell();boot();if(msg)toast(msg)})}
function admErr(el){return function(er){if(el){el.disabled=false;if(el.dataset.t)el.textContent=el.dataset.t}toast((er&&er.message)||'처리하지 못했어요')}}
function busy(b,t){b.dataset.t=b.textContent;b.disabled=true;b.textContent=t||'저장 중…'}
function renderAdmin(m,r){
  if(!isAdmin()){m.innerHTML='<div class="ph"><span class="em">⚙️</span><div><h2>관리자</h2><p>관리자 로그인이 필요해요.</p></div><span class="sp"></span><button class="btn btn-primary" id="admIn">관리자 로그인</button></div>';$('admIn').onclick=adminLogin;return}
  var t=r.t;
  m.innerHTML='<div class="ph"><span class="em">⚙️</span><div><h2>관리자</h2><p>여기서 고친 내용은 이 사이트 데이터베이스(구글 시트)에 바로 저장돼 모든 선생님 화면에 보여요.</p></div><span class="sp"></span><button class="btn" id="admOut">관리자 로그아웃</button></div>'
    +'<div class="adm-tabs">'+ADM_TABS.map(function(x){return '<button data-t="'+x[0]+'" class="'+(x[0]===t?'on':'')+'">'+x[1]+'</button>'}).join('')+'</div><div id="admBody"></div>';
  m.querySelectorAll('.adm-tabs button').forEach(function(b){b.onclick=function(){location.hash='#admin/'+b.getAttribute('data-t')}});
  $('admOut').onclick=function(){if(confirm('관리자에서 로그아웃할까요? 다시 입장 화면으로 돌아가요.'))logout()};
  var body=$('admBody');
  ({basic:admBasic,menu:admMenu,depts:admDepts,apps:admApps,plan:admPlan,pw:admPw,'import':admImport}[t]||admBasic)(body);
}
function rowsUI(body,opt){
  /* opt: {title,desc,cols:[{k,ph,cls}],list,blank,onSave} */
  var list=opt.list.map(function(x){return Object.assign({},x)});
  function draw(){
    body.innerHTML='<div class="adm-card"><h3>'+opt.title+'</h3><p>'+opt.desc+'</p><div class="adm-rows" id="rr">'
      +list.map(function(x,i){return '<div class="adm-row" data-i="'+i+'">'+opt.cols.map(function(c){
        if(c.opts) return '<select class="inp '+(c.cls||'')+'" data-k="'+c.k+'">'+c.opts.map(function(o){return '<option'+(o===x[c.k]?' selected':'')+'>'+esc(o)+'</option>'}).join('')+'</select>';
        return '<input class="inp '+(c.cls||'')+'" data-k="'+c.k+'" value="'+esc(x[c.k]==null?'':x[c.k])+'" placeholder="'+esc(c.ph)+'">'}).join('')
        +(opt.chk?'<label class="chk" style="margin:0"><input type="checkbox" data-c="'+opt.chk.k+'"'+(x[opt.chk.k]!==false?' checked':'')+'> '+opt.chk.l+'</label>':'')
        +'<button class="mini" data-mv="-1" aria-label="위로">↑</button><button class="mini" data-mv="1" aria-label="아래로">↓</button><button class="mini" data-rm aria-label="삭제">✕</button></div>'}).join('')
      +(list.length?'':'<div class="empty">항목이 없어요</div>')+'</div>'
      +'<div class="adm-foot"><button class="btn" id="rAdd">+ 추가</button><span class="sp"></span><button class="btn btn-primary" id="rSave">저장</button></div></div>'+(opt.extra||'');

    body.querySelectorAll('[data-rm]').forEach(function(b){b.onclick=function(){pull();list.splice(+b.parentNode.getAttribute('data-i'),1);draw()}});
    body.querySelectorAll('[data-mv]').forEach(function(b){b.onclick=function(){pull();var i=+b.parentNode.getAttribute('data-i'),j=i+(+b.getAttribute('data-mv'));if(j<0||j>=list.length)return;var t=list[i];list[i]=list[j];list[j]=t;draw()}});
    $('rAdd').onclick=function(){pull();list.push(Object.assign({},opt.blank));draw();var r=body.querySelectorAll('.adm-row');var inp=r[r.length-1]&&r[r.length-1].querySelector('.inp:not(.ic)');if(inp)inp.focus()};
    $('rSave').onclick=function(){pull();opt.onSave(list,this)};
    if(opt.after) opt.after(body);
  }
  function pull(){body.querySelectorAll('#rr .adm-row').forEach(function(r){var i=+r.getAttribute('data-i');r.querySelectorAll('[data-k]').forEach(function(inp){list[i][inp.getAttribute('data-k')]=inp.value.trim()});r.querySelectorAll('[data-c]').forEach(function(inp){list[i][inp.getAttribute('data-c')]=inp.checked})})}
  draw();
}
function admBasic(body){
  var n=S.settings.notices; if(typeof n==='string'){try{n=JSON.parse(n)}catch(e){n=[]}} if(!Array.isArray(n))n=S.settings.noticeText?[{text:S.settings.noticeText,show:S.settings.showNotice!==false}]:[];
  var list=n.map(function(x){return{text:x.text||'',body:x.body||'',date:x.date||'',show:x.show!==false}});
  function draw(){
    body.innerHTML='<div class="adm-card"><h3>📢 공지사항</h3><p>업무달력 위와 🔔에는 <b>제목</b>만 보이고, 누르면 <b>내용</b>이 열려요. 체크를 풀면 숨겨져요.</p><div class="adm-rows" id="ntRows">'
      +list.map(function(x,i){return '<div class="nt-edit" data-i="'+i+'">'
        +'<div class="adm-row"><input class="inp" data-k="text" value="'+esc(x.text)+'" placeholder="공지 제목" maxlength="80"><input class="inp sm" type="date" data-k="date" value="'+esc(x.date)+'" aria-label="날짜"><label class="chk" style="margin:0"><input type="checkbox" data-c="show"'+(x.show?' checked':'')+'> 보이기</label>'
        +'<button class="mini" data-mv="-1" aria-label="위로">↑</button><button class="mini" data-mv="1" aria-label="아래로">↓</button><button class="mini" data-rm aria-label="삭제">✕</button></div>'
        +'<textarea class="inp" data-k="body" rows="3" placeholder="공지 내용 (누르면 보이는 자세한 내용 · 링크도 넣을 수 있어요)">'+esc(x.body)+'</textarea></div>'}).join('')
      +(list.length?'':'<div class="empty">공지가 없어요</div>')+'</div>'
      +'<div class="adm-foot"><button class="btn" id="ntAdd">+ 공지 추가</button><span class="sp"></span><button class="btn btn-primary" id="ntSave">저장</button></div></div>'
      +'<div class="adm-card"><h3>🏫 기본 정보</h3><p>화면 위·아래에 표시되는 정보예요.</p><div class="adm-rows">'
      +'<label class="fl"><span>학교 이름</span><input class="inp" id="bSchool" value="'+esc(S.settings.schoolName||'')+'"></label>'
      +'<label class="fl"><span>문의 (화면 맨 아래)</span><input class="inp" id="bContact" value="'+esc(S.settings.adminContact||'')+'" placeholder="예: 수석교사"></label></div>'
      +'<div class="adm-foot"><button class="btn btn-primary" id="bSave">저장</button></div></div>';
    body.querySelectorAll('[data-rm]').forEach(function(b){b.onclick=function(){pull();list.splice(+b.closest('.nt-edit').getAttribute('data-i'),1);draw()}});
    body.querySelectorAll('[data-mv]').forEach(function(b){b.onclick=function(){pull();var i=+b.closest('.nt-edit').getAttribute('data-i'),j=i+(+b.getAttribute('data-mv'));if(j<0||j>=list.length)return;var t=list[i];list[i]=list[j];list[j]=t;draw()}});
    $('ntAdd').onclick=function(){pull();list.unshift({text:'',body:'',date:todayStr(),show:true});draw();body.querySelector('.nt-edit [data-k=text]').focus()};
    $('ntSave').onclick=function(){pull();var b=this;busy(b);api('updateSettings',{settings:{notices:list.filter(function(x){return x.text})}}).then(function(){return admReload('공지를 저장했어요')}).catch(admErr(b))};
    $('bSave').onclick=function(){var b=this;busy(b);api('updateSettings',{settings:{schoolName:$('bSchool').value.trim()||'율포초등학교',adminContact:$('bContact').value.trim()}}).then(function(){return admReload('기본 정보를 저장했어요')}).catch(admErr(b))};
  }
  function pull(){body.querySelectorAll('.nt-edit').forEach(function(r){var i=+r.getAttribute('data-i');r.querySelectorAll('[data-k]').forEach(function(inp){list[i][inp.getAttribute('data-k')]=inp.value.trim()});r.querySelectorAll('[data-c]').forEach(function(inp){list[i][inp.getAttribute('data-c')]=inp.checked})})}
  draw();
}
function admMenu(body){
  rowsUI(body,{title:'📌 주요 메뉴',desc:'모든 선생님의 ‘주요 메뉴’와 업무 바로가기에 보여요. 아이콘은 이모지 하나를 넣어 주세요.',
    cols:[{k:'e',ph:'🔗',cls:'ic'},{k:'name',ph:'메뉴 이름'},{k:'sub',ph:'짧은 설명'},{k:'url',ph:'https://'}],list:S.menu,blank:{e:'🔗',name:'',sub:'',url:''},
    onSave:function(list,b){var bad=list.filter(function(x){return x.name&&x.url&&!/^https?:\/\//.test(x.url)})[0];if(bad){toast('‘'+bad.name+'’ 주소는 https:// 로 시작해야 해요');return}
      busy(b);api('saveMenu',{menu:list.filter(function(x){return x.name})}).then(function(){return admReload('주요 메뉴를 저장했어요')}).catch(admErr(b))}});
}
function admDepts(body){
  var groups=[];DEPTS.forEach(function(d){if(groups.indexOf(d.g)<0)groups.push(d.g)});['업무 부서','교실 · 지원'].forEach(function(g){if(groups.indexOf(g)<0)groups.push(g)});
  rowsUI(body,{title:'🗂️ 부서',desc:'부서 이름을 바꾸면 그 부서의 자료도 함께 옮겨져요. 묶음은 왼쪽 메뉴의 소제목이에요.',
    cols:[{k:'e',ph:'📌',cls:'ic'},{k:'n',ph:'부서 이름'},{k:'g',ph:'묶음 (예: 업무 부서)',cls:'sm'}],
    list:DEPTS.map(function(d){return{e:d.e,n:d.n,g:d.g,old:d.n}}),blank:{e:'📌',n:'',g:groups[0]||'업무 부서',old:''},
    onSave:function(list,b){
      list=list.filter(function(x){return x.n});
      var names=list.map(function(x){return x.n});if(names.some(function(n,i){return names.indexOf(n)!==i})){toast('같은 이름의 부서가 있어요');return}
      var gone=DEPTS.filter(function(d){return !list.some(function(x){return x.old===d.n})}).filter(function(d){return S.apps.some(function(a){return a.dept===d.n})});
      if(gone.length&&!confirm('지운 부서에 자료가 남아 있어요: '+gone.map(function(d){return d.n}).join(', ')+'\n자료는 ‘기타’ 묶음에 그대로 남아요. 저장할까요?'))return;
      busy(b);api('saveDepts',{depts:list.map(function(x){return{name:x.n,group:x.g||'기타',icon:x.e||'📌',old:x.old}})}).then(function(){return admReload('부서를 저장했어요')}).catch(admErr(b))}});
}
function admApps(body){
  var q='',dp='';
  body.innerHTML='<div class="adm-card"><h3>📚 자료 관리</h3><p>전체 '+S.apps.length+'개 자료 · 고치거나 지울 수 있어요. 부서별 자료실 화면에서도 ✏️ 🗑️ 버튼이 보여요.</p>'
    +'<div class="adm-row" style="margin-bottom:10px"><input class="inp" id="apQ" placeholder="자료 이름·설명·담당자로 찾기"><select class="inp sm" id="apD"><option value="">전체 부서</option>'+DEPTS.map(function(d){return '<option>'+esc(d.n)+'</option>'}).join('')+'</select><button class="btn btn-primary" id="apAdd">+ 자료 등록</button></div>'
    +'<div style="overflow:auto"><table class="adm-table"><thead><tr><th>부서</th><th>카테고리</th><th>자료 이름</th><th>담당</th><th></th></tr></thead><tbody id="apT"></tbody></table></div></div>';
  function draw(){
    var v=q.toLowerCase(), list=S.apps.filter(function(a){return (!dp||a.dept===dp)&&(!v||(a.title+' '+(a.desc||'')+' '+(a.owner||'')+' '+(a.cat||'')).toLowerCase().indexOf(v)>=0)});
    $('apT').innerHTML=list.slice(0,300).map(function(a){var ty=TYPES[a.type]||TYPES.web;return '<tr><td>'+esc(a.dept)+'</td><td>'+esc(a.cat||'')+'</td><td class="t" title="'+esc(a.url||'')+'">'+ty.e+' '+esc(a.title)+'</td><td>'+esc(a.owner||'')+'</td><td style="white-space:nowrap"><button class="ibtn" data-aedit="'+esc(a.id)+'" title="고치기">✏️</button><button class="ibtn" data-adel="'+esc(a.id)+'" title="지우기">🗑️</button></td></tr>'}).join('')
      ||'<tr><td colspan="5" class="empty">자료가 없어요</td></tr>';
    bindGo($('apT'));
  }
  $('apQ').oninput=function(){q=this.value.trim();draw()};
  $('apD').onchange=function(){dp=this.value;draw()};
  $('apAdd').onclick=function(){openAdd(dp)};
  draw();
}
function editApp(id){
  var a=byId(id); if(!a) return;
  modal('<h3>자료 고치기</h3><form id="eaF" novalidate>'
    +'<label class="fl"><span>자료 이름</span><input class="inp" id="eaT" maxlength="100" value="'+esc(a.title)+'"></label>'
    +'<label class="fl"><span>링크</span><input class="inp" id="eaU" value="'+esc(a.url||'')+'"></label>'
    +'<div class="fl2"><label class="fl"><span>부서</span><select class="inp" id="eaD">'+DEPTS.map(function(d){return '<option'+(d.n===a.dept?' selected':'')+'>'+esc(d.n)+'</option>'}).join('')+(DEPTS.some(function(d){return d.n===a.dept})?'':'<option selected>'+esc(a.dept)+'</option>')+'</select></label>'
    +'<label class="fl"><span>카테고리</span><input class="inp" id="eaC" value="'+esc(a.cat||'')+'"></label></div>'
    +'<div class="fl2"><label class="fl"><span>종류</span><select class="inp" id="eaY">'+Object.keys(TYPES).map(function(k){return '<option value="'+k+'"'+(k===a.type?' selected':'')+'>'+TYPES[k].e+' '+TYPES[k].l+'</option>'}).join('')+'</select></label>'
    +'<label class="fl"><span>담당자</span><input class="inp" id="eaO" value="'+esc(a.owner||'')+'"></label></div>'
    +'<label class="fl"><span>설명</span><input class="inp" id="eaS" value="'+esc(a.desc||'')+'"></label>'
    +'<p class="err" id="eaErr"></p><div class="mf-foot"><button class="btn btn-danger" type="button" id="eaDel">삭제</button><span class="sp"></span><button class="btn" type="button" data-close>취소</button><button class="btn btn-primary" id="eaGo">저장</button></div></form>',function(){
    $('eaDel').onclick=function(){closeModal();delApp(id)};
    $('eaF').onsubmit=function(e){
      e.preventDefault();
      var f={title:$('eaT').value.trim(),url:$('eaU').value.trim(),dept:$('eaD').value,cat:$('eaC').value.trim()||'기타',type:$('eaY').value,owner:$('eaO').value.trim(),desc:$('eaS').value.trim()};
      if(!f.title){$('eaErr').textContent='자료 이름을 넣어 주세요';return}
      if(f.url&&!/^https?:\/\//.test(f.url)){$('eaErr').textContent='링크는 https:// 로 시작해야 해요';return}
      busy($('eaGo'));
      api('updateApp',{id:id,fields:f}).then(function(){Object.assign(a,f);closeModal();buildDeptNav();route();toast('자료를 고쳤어요')})
        .catch(function(er){$('eaGo').disabled=false;$('eaGo').textContent='저장';$('eaErr').textContent=(er&&er.message)||'저장하지 못했어요'});
    };
  });
}
function delApp(id){
  var a=byId(id); if(!a) return;
  if(!confirm('‘'+a.title+'’ 자료를 지울까요?\n모든 선생님 화면에서 사라지고 되돌릴 수 없어요.')) return;
  api('deleteApp',{id:id}).then(function(){S.apps=S.apps.filter(function(x){return x.id!==id});buildDeptNav();route();renderRight();toast('자료를 지웠어요')}).catch(admErr());
}
function admPlan(body){
  var n=S.shared.filter(function(e){return e.plan}).length;
  body.innerHTML='<div class="adm-card"><h3>📅 연간 교육활동 계획 연동</h3><p>연간 계획 앱의 이번 학년도 일정을 학교 공동 일정으로 가져와요. 계획에서 온 일정만 새로 맞추고, 선생님들이 직접 등록한 일정은 건드리지 않아요.</p>'
    +'<div class="adm-stat"><span>달력에 있는 계획 일정<b>'+n+'</b></span><span id="plLast">마지막으로 맞춘 때 <b>…</b></span><span id="plAuto">자동 맞춤 <b>…</b></span></div>'
    +'<label class="fl"><span>연간 계획 앱 주소 (/exec)</span><input class="inp" id="plUrl" value="'+esc(S.planUrl||'')+'"></label>'
    +'<p class="err" id="plErr"></p>'
    +'<div class="adm-foot"><button class="btn" id="plSaveUrl">주소 저장</button><span class="sp"></span><button class="btn btn-primary" id="plSync">지금 맞추기</button></div></div>';
  function show(j){
    $('plLast').innerHTML='마지막으로 맞춘 때 <b>'+(j.last?esc(j.last.at)+' · '+j.last.count+'건':'아직 없음')+'</b>';
    $('plAuto').innerHTML='자동 맞춤 <b>'+(j.auto?'1시간마다 켜짐':'꺼짐')+'</b>';
  }
  api('planInfo').then(show).catch(function(er){$('plErr').textContent=(er&&er.message)||''});
  $('plSaveUrl').onclick=function(){var b=this;busy(b);api('setPlanUrl',{url:$('plUrl').value.trim()}).then(function(j){b.disabled=false;b.textContent=b.dataset.t;S.planUrl=j.url;show(j);toast('주소를 저장했어요')}).catch(admErr(b))};
  $('plSync').onclick=function(){
    var b=this; busy(b,'맞추는 중…'); $('plErr').textContent='';
    api('syncPlan').then(function(j){return admReload('연간 계획 일정 '+j.count+'건을 맞췄어요')}).catch(function(er){b.disabled=false;b.textContent=b.dataset.t;$('plErr').textContent=(er&&er.message)||'맞추지 못했어요'});
  };
}
function admPw(body){
  body.innerHTML='<div class="adm-card"><h3>🔑 관리자 비밀번호</h3><p id="pwInfo">⚙️ 관리자 로그인에 쓰는 비밀번호예요. 이 비밀번호는 교직원 입장에도 쓸 수 있어요(모든 권한).</p>'
    +'<div class="adm-rows"><label class="fl"><span>지금 관리자 비밀번호</span><input class="inp" type="password" id="pwC" autocomplete="current-password"></label>'
    +'<div class="fl2"><label class="fl"><span>새 비밀번호 (4자 이상)</span><input class="inp" type="password" id="pwN" autocomplete="new-password"></label><label class="fl"><span>새 비밀번호 확인</span><input class="inp" type="password" id="pwN2" autocomplete="new-password"></label></div></div>'
    +'<div class="adm-foot"><button class="btn btn-primary" id="pwGo">관리자 비밀번호 바꾸기</button></div></div>'
    +'<div class="adm-card"><h3>👩‍🏫 교직원 비밀번호</h3><p id="stInfo">선생님들이 입장할 때 쓰는 비밀번호예요.</p>'
    +'<div class="fl2"><label class="fl"><span>새 교직원 비밀번호 (4자 이상)</span><input class="inp" type="password" id="stN" autocomplete="new-password"></label><label class="fl"><span>확인</span><input class="inp" type="password" id="stN2" autocomplete="new-password"></label></div>'
    +'<div class="adm-foot"><button class="btn btn-primary" id="stGo">교직원 비밀번호 정하기</button></div></div>';
  api('adminInfo').then(function(j){
    if(j.adminDefault) $('pwInfo').innerHTML+=' <b style="color:#c0392b">지금은 처음 비밀번호(5678)예요. 바꿔 두세요.</b>';
    $('stInfo').innerHTML+=j.staffSet?' 지금 정해져 있어요.':' <b style="color:#c0392b">아직 정해지지 않아 선생님들이 입장할 수 없어요.</b>';
  }).catch(function(){});
  $('pwGo').onclick=function(){
    var n=$('pwN').value; if(n.length<4){toast('새 비밀번호는 4자 이상이에요');return} if(n!==$('pwN2').value){toast('새 비밀번호 확인이 달라요');return}
    var b=this; busy(b,'바꾸는 중…');
    api('changeAdminPassword',{current:$('pwC').value,next:n}).then(function(){b.disabled=false;b.textContent=b.dataset.t;['pwC','pwN','pwN2'].forEach(function(k){$(k).value=''});toast('관리자 비밀번호를 바꿨어요');admPw(body)}).catch(admErr(b));
  };
  $('stGo').onclick=function(){
    var n=$('stN').value; if(n.length<4){toast('4자 이상으로 정해 주세요');return} if(n!==$('stN2').value){toast('확인이 달라요');return}
    var b=this; busy(b,'저장 중…');
    api('setStaffPassword',{next:n}).then(function(){toast('교직원 비밀번호를 정했어요');admPw(body)}).catch(admErr(b));
  };
}
function admImport(body){
  var OLD=(window.CONFIG||{}).OLD_API;
  body.innerHTML='<div class="adm-card"><h3>📥 기존 사이트 자료 가져오기</h3><p>기존 on.yulpo.es.kr 의 부서별 자료 · 공지 · 주요 메뉴 · 부서를 읽어 와서 이 사이트 데이터베이스에 그대로 기록해요. 가져온 뒤에는 기존 사이트와 상관없이 이 사이트에서만 관리돼요.</p>'
    +'<div class="adm-stat" id="imNow"></div>'
    +'<label class="fl"><span>기존 사이트 교직원 비밀번호</span><input class="inp" type="password" id="imPw" autocomplete="off"></label>'
    +'<label class="chk" style="margin:4px 0 0"><input type="checkbox" id="imUse" checked> 이 비밀번호를 이 사이트 교직원 비밀번호로도 쓰기 (선생님들이 쓰던 비밀번호 그대로 입장)</label>'
    +'<div class="adm-stat" id="imPrev"></div><p class="err" id="imErr"></p>'
    +'<div class="adm-foot"><button class="btn" id="imLoad">기존 자료 읽어 오기</button><button class="btn btn-primary" id="imGo" disabled>이 사이트에 기록하기</button></div></div>';
  api('adminInfo').then(function(j){var c=j.counts;$('imNow').innerHTML='<span>지금 이 사이트 · 자료<b>'+c.apps+'</b></span><span>메뉴<b>'+c.menu+'</b></span><span>부서<b>'+c.depts+'</b></span><span>학교 일정<b>'+c.events+'</b></span>'}).catch(function(){});
  var got=null;
  function oldCall(o){return fetch(OLD,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(o)}).then(function(r){return r.json()})}
  $('imLoad').onclick=function(){
    var pw=$('imPw').value; if(!pw){$('imErr').textContent='기존 사이트 교직원 비밀번호를 넣어 주세요';return}
    var b=this; busy(b,'읽어 오는 중…'); $('imErr').textContent='';
    var tb=Top.begin();
    oldCall({action:'login',password:pw,name:'자료 이전'}).then(function(t){
      if(!t.token) throw {message:'기존 사이트 로그인 실패: '+(t.message||'비밀번호를 확인해 주세요')};
      return oldCall({action:'bootstrap',token:t.token});
    }).then(function(d){
      if(d.error) throw d;
      got={apps:d.apps||[],menu:d.menu||[],depts:d.depts||[],settings:d.settings||{},events:Array.isArray(d.events)?d.events:[]};
      $('imPrev').innerHTML='<span>읽어 온 자료<b>'+got.apps.length+'</b></span><span>메뉴<b>'+got.menu.length+'</b></span><span>부서<b>'+got.depts.length+'</b></span><span>공지<b>'+((got.settings.notices||[]).length||(got.settings.noticeText?1:0))+'</b></span>';
      b.disabled=false; b.textContent=b.dataset.t; $('imGo').disabled=false; if(tb)Top.end();
    }).catch(function(er){if(tb)Top.end();b.disabled=false;b.textContent=b.dataset.t;$('imErr').textContent=(er&&er.message)||'기존 사이트에 연결하지 못했어요'});
  };
  $('imGo').onclick=function(){
    if(!got) return;
    if(!confirm('이 사이트의 자료 · 메뉴 · 부서를 기존 사이트 내용으로 바꿔 기록할까요?\n(지금 이 사이트에 있는 자료 목록은 덮어써져요)')) return;
    var b=this; busy(b,'기록하는 중…');
    (api('importAll',{data:got,staffPassword:$('imUse').checked?$('imPw').value:''}).then(function(j){
      var c=j.counts; got=null; $('imPw').value='';
      return admReload('가져오기 완료: 자료 '+c.apps+'개 · 메뉴 '+c.menu+'개 · 부서 '+c.depts+'개');
    })).catch(admErr(b));
  };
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
  $('bellPop').innerHTML='<h4>📢 공지사항</h4>'+(ns.length?'<div class="nt-list">'+noticeList(ns)+'</div>':'<div class="empty">공지사항이 없어요</div>');
  bindNotices($('bellPop'));
}
function buildMe(){
  $('mePop').innerHTML='<h4>'+esc(S.me||'선생님')+'</h4>'
    +'<button class="btn" id="mName">이름 바꾸기</button>'
    +'<button class="btn" id="mExport">내 달력·할 일·메모 내보내기</button>'
    +'<button class="btn" id="mImport">내보낸 파일 가져오기</button>'
    +'<button class="btn" id="mAdmin">⚙️ '+(isAdmin()?'관리자 화면':'관리자 로그인')+'</button>'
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
  $('mAdmin').onclick=function(){document.querySelectorAll('.pop').forEach(function(p){p.hidden=true});adminLogin()};
}
function popToggle(btn,pop){
  $(btn).addEventListener('click',function(e){e.stopPropagation();var o=$(pop).hidden;document.querySelectorAll('.pop').forEach(function(p){p.hidden=true});$(pop).hidden=!o});
}
popToggle('bellBtn','bellPop'); popToggle('meBtn','mePop');
$('gearBtn').addEventListener('click',function(){adminLogin()});
$('sideAdmin').addEventListener('click',function(){adminLogin()});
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
