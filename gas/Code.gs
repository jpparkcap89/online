/**
 * 율포초 온라인 교무실 – 서버 (Google Apps Script)
 *
 * 이 서버는 기존 on.yulpo.es.kr 과 완전히 별개로 이 시트만 데이터베이스로 씁니다.
 *
 * 처음 한 번:
 *   1) 이 코드를 시트에 연결된 Apps Script에 붙여 넣고 저장
 *   2) setup 실행 → 시트 탭과 기본값이 만들어집니다
 *   3) 배포 › 새 배포 › 웹 앱 (실행: 나, 액세스: 모든 사용자) → /exec 주소를 js/config.js 의 API_URL 에 넣기
 *   4) 사이트에서 ⚙️ 관리자 로그인 (처음 비밀번호 5678) → ‘기존 자료 가져오기’로 기존 자료를 이 시트에 복사
 *      관리자 화면에서 관리자 비밀번호와 교직원 비밀번호를 바꿀 수 있어요.
 */

var DEFAULT_ADMIN_PASSWORD = '5678';
var TOKEN_HOURS = 12;
var DEFAULT_SHEET_ID = '1Q1o_IuK9snz0KUnhRTEjyqxskdriXPMqhLqBaKlE828'; // 새 ‘온라인 교무실’ 시트

var SHEETS = {
  Settings: ['key', 'value'],
  Menu:     ['name', 'icon', 'sub', 'url'],
  Depts:    ['name', 'group', 'icon', 'color'],
  Apps:     ['id', 'dept', 'cat', 'title', 'type', 'desc', 'owner', 'url', 'created'],
  Events:   ['id', 'title', 'start', 'end', 'time', 'cat', 'memo', 'owner', 'created', 'updated']
};
var EVENT_CATS = ['school', 'student', 'train', 'work', 'due', 'meet'];

/* 연간 교육활동 계획 앱 연동: 그 앱의 날짜별 JSON(?action=date&date=YYYY-MM-DD)을 읽어 학교 공동 일정으로 맞춤 */
var PLAN_URL_DEFAULT = 'https://script.google.com/a/macros/yulpo.es.kr/s/AKfycbxN9XvV_HGzVjbb-SEE51Bmnr1OvNRuOKEbnLEhkXHTJZrnVtGixevhTAjH6-7AOKbH/exec';
var PLAN_OWNER = '연간 교육활동 계획';      // 연동으로 들어온 일정의 owner 표시
var PLAN_MARK = '(연간 교육활동 계획에서 가져옴)';

/* ───────── 진입점 ───────── */
function doGet() {
  return json({ ok: true, name: '율포초 온라인 교무실 API' });
}
function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json({ error: true, message: '요청 형식이 잘못됐어요' }); }
  try {
    return json(route(req));
  } catch (err) {
    return json({ error: true, message: err.message || String(err) });
  }
}
function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function route(req) {
  var a = req.action;
  if (a === 'login') return login(req);
  var who = verify(req.token);
  var admin = who.role === 'admin';
  switch (a) {
    case 'bootstrap':     return bootstrap();
    case 'add':           return { item: addApp(req.item) };
    case 'updateApp':     return updateApp(req.id, req.fields, admin);
    case 'deleteApp':     need(admin); return deleteRow('Apps', req.id);
    case 'inspect':       return inspect(req.url);
    case 'addEvent':      return { item: saveEvent(req.item, who, true) };
    case 'updateEvent':   return { item: saveEvent(req.item, who, false) };
    case 'deleteEvent':   return deleteRow('Events', req.id);
    case 'updateSettings':need(admin); return updateSettings(req.settings);
    case 'saveMenu':      need(admin); return saveMenu(req.menu);
    case 'saveDepts':     need(admin); return saveDepts(req.depts);
    case 'addDept':       need(admin); appendObj('Depts', { name: req.dept.name, group: req.dept.group, icon: req.dept.icon, color: req.dept.color }); return { ok: true };
    case 'adminInfo':     need(admin); return { staffSet: !!props().getProperty('STAFF_PASSWORD'), adminDefault: !props().getProperty('ADMIN_PASSWORD'), counts: { apps: readAll('Apps').length, menu: readAll('Menu').length, depts: readAll('Depts').length, events: readAll('Events').length } };
    case 'changeAdminPassword': need(admin); return changeAdminPassword(req.current, req.next);
    case 'setStaffPassword':    need(admin); return setStaffPassword(req.next);
    case 'importAll':     need(admin); return importAll(req.data, req.staffPassword);
    case 'syncPlan':      need(admin); return syncPlan();
    case 'planInfo':      need(admin); return planInfo();
    case 'setPlanUrl':    need(admin); if (req.url && !/^https:\/\/script\.google\.com\//.test(req.url)) throw new Error('연간 계획 앱의 /exec 주소를 넣어 주세요'); props().setProperty('PLAN_URL', String(req.url || '').trim()); return planInfo();
  }
  throw new Error('알 수 없는 요청이에요: ' + a);
}
function need(admin) { if (!admin) throw new Error('최고 관리자만 할 수 있어요'); }

/* ───────── 인증 (서명된 토큰, 서버에 세션 저장 안 함) ───────── */
function props() { return PropertiesService.getScriptProperties(); }
function secret() {
  var p = props(), s = p.getProperty('TOKEN_SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('TOKEN_SECRET', s); }
  return s;
}
function sign(s) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, secret())).replace(/=+$/, '');
}
function login(req) {
  var pw = String(req.password || '');
  var staff = props().getProperty('STAFF_PASSWORD'), adminPw = adminPassword();
  var role = '';
  if (pw && pw === adminPw) role = 'admin';
  else if (!req.admin && staff && pw === staff) role = 'staff';
  if (!role) {
    Utilities.sleep(600);
    if (!req.admin && !staff) return { message: '교직원 비밀번호가 아직 정해지지 않았어요. 관리자(⚙️)에게 문의해 주세요' };
    return { message: req.admin ? '관리자 비밀번호가 맞지 않아요' : '비밀번호가 맞지 않아요' };
  }
  var exp = Date.now() + TOKEN_HOURS * 3600 * 1000;
  var name = String(req.name || '').slice(0, 20).replace(/[.|]/g, '');
  var body = Utilities.base64EncodeWebSafe(Utilities.newBlob(JSON.stringify({ r: role, e: exp, n: name })).getBytes()).replace(/=+$/, '');
  return { token: body + '.' + sign(body), exp: exp, role: role };
}
function adminPassword() { return props().getProperty('ADMIN_PASSWORD') || DEFAULT_ADMIN_PASSWORD; }
function changeAdminPassword(cur, next) {
  cur = String(cur || ''); next = String(next || '').trim();
  if (cur !== adminPassword()) { Utilities.sleep(600); throw new Error('지금 관리자 비밀번호가 맞지 않아요'); }
  if (next.length < 4) throw new Error('새 비밀번호는 4자 이상으로 정해 주세요');
  props().setProperty('ADMIN_PASSWORD', next);
  return { ok: true };
}
function setStaffPassword(next) {
  next = String(next || '').trim();
  if (next.length < 4) throw new Error('교직원 비밀번호는 4자 이상으로 정해 주세요');
  if (next === adminPassword()) throw new Error('관리자 비밀번호와 다르게 정해 주세요');
  props().setProperty('STAFF_PASSWORD', next);
  return { ok: true };
}
function verify(token) {
  var p = String(token || '').split('.');
  if (p.length !== 2 || sign(p[0]) !== p[1]) throw new Error('로그인이 필요해요');
  var o = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p[0] + '==='.slice((p[0].length + 3) % 4))).getDataAsString());
  if (o.e < Date.now()) throw new Error('로그인이 만료됐어요');
  return { role: o.r, name: o.n };
}

/* ───────── 시트 도움 함수 ───────── */
function ss() {
  /* 시트에서 ‘확장 프로그램 › Apps Script’로 연 프로젝트면 그대로, 따로 만든 프로젝트면 스크립트 속성 SHEET_ID 사용 */
  var id = props().getProperty('SHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  return SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(DEFAULT_SHEET_ID);
}
function sheet(name) {
  var sh = ss().getSheetByName(name);
  if (!sh) { sh = ss().insertSheet(name); sh.appendRow(SHEETS[name]); sh.setFrozenRows(1); }
  return sh;
}
function readAll(name) {
  var sh = sheet(name), rg = sh.getDataRange(), v = rg.getValues(), dv = rg.getDisplayValues(), head = v.shift(); dv.shift();
  return v.map(function (r, j) { return [r, dv[j]]; }).filter(function (x) { return x[0].join('') !== ''; }).map(function (x) {
    var r = x[0], d = x[1], o = {};
    head.forEach(function (h, i) {
      if (h === 'time') { var m = String(d[i]).match(/(\d{1,2}):(\d{2})/); o[h] = m ? ('0' + m[1]).slice(-2) + ':' + m[2] : ''; } // 시트가 시각으로 바꿔 둔 값도 보이는 그대로 HH:MM
      else o[h] = r[i] instanceof Date ? fmtDate(r[i]) : r[i];
    });
    return o;
  });
}
function fmtDate(d) { return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function appendObj(name, o) {
  var sh = sheet(name);
  if (SHEETS[name][0] === 'id') sh.getRange('A:A').setNumberFormat('@');
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  sh.appendRow(head.map(function (h) { return o[h] == null ? '' : o[h]; }));
}
function findRow(name, id) {
  var sh = sheet(name), ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  for (var i = 1; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 1;
  return 0;
}
function deleteRow(name, id) {
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { var r = findRow(name, id); if (!r) throw new Error('찾을 수 없어요'); sheet(name).deleteRow(r); return { ok: true }; }
  finally { lock.releaseLock(); }
}
function writeTable(name, rows) {
  var sh = sheet(name), head = SHEETS[name];
  sh.clearContents(); sh.getRange(1, 1, 1, head.length).setValues([head]);
  if (head[0] === 'id') sh.getRange('A:A').setNumberFormat('@'); // 번호(예: 003)를 글자 그대로 보관
  if (rows.length) sh.getRange(2, 1, rows.length, head.length).setValues(rows.map(function (o) { return head.map(function (h) { return o[h] == null ? '' : o[h]; }); }));
}
function newId(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
function clip(s, n) { return String(s == null ? '' : s).trim().slice(0, n); }

/* ───────── 읽기 ───────── */
function bootstrap() {
  var settings = {};
  readAll('Settings').forEach(function (r) {
    var v = r.value; try { v = JSON.parse(v); } catch (e) {}
    settings[r.key] = v;
  });
  return {
    settings: settings,
    menu: readAll('Menu').map(function (m) { return { name: m.name, e: m.icon, sub: m.sub, url: m.url }; }),
    depts: readAll('Depts'),
    apps: readAll('Apps').map(function (a) { a.id = String(a.id); return a; }),
    events: readAll('Events').map(function (e) { e.id = String(e.id); e.time = timeStr(e.time); if (isPlanEvent(e)) e.plan = true; return e; }),
    planUrl: planUrl()
  };
}
function timeStr(t) {
  if (t instanceof Date) return Utilities.formatDate(t, Session.getScriptTimeZone(), 'HH:mm');
  return String(t || '');
}

/* ───────── 자료 ───────── */
function addApp(it) {
  if (!it || !it.title || !/^https?:\/\//.test(it.url || '')) throw new Error('이름과 링크를 확인해 주세요');
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var key = normKey(it.url);
    var dup = readAll('Apps').filter(function (a) { return normKey(a.url) === key; })[0];
    if (dup) throw new Error('이미 등록된 자료예요: ' + dup.title + ' (' + dup.dept + ')');
    var o = { id: newId('A'), dept: clip(it.dept, 30), cat: clip(it.cat, 30) || '기타', title: clip(it.title, 60), type: clip(it.type, 10) || 'web',
              desc: clip(it.desc, 3000), owner: clip(it.owner, 20), url: clip(it.url, 500), created: new Date() };
    appendObj('Apps', o); o.created = ''; return o;
  } finally { lock.releaseLock(); }
}
function updateApp(id, fields, admin) {
  var allowed = admin ? ['dept', 'cat', 'title', 'type', 'desc', 'owner', 'url'] : ['owner'];
  var r = findRow('Apps', id); if (!r) throw new Error('찾을 수 없어요');
  var sh = sheet('Apps'), head = SHEETS.Apps;
  Object.keys(fields || {}).forEach(function (k) { if (allowed.indexOf(k) >= 0) sh.getRange(r, head.indexOf(k) + 1).setValue(clip(fields[k], 3000)); });
  return { ok: true };
}
function inspect(url) {
  var key = normKey(url);
  var dup = readAll('Apps').filter(function (a) { return normKey(a.url) === key; })[0];
  if (dup) return { duplicate: { id: dup.id, title: dup.title, dept: dup.dept } };
  var m = String(url).match(/\/d\/(?:e\/)?([A-Za-z0-9_-]{15,})/);
  if (m) { try { var f = DriveApp.getFileById(m[1]); return { title: f.getName(), owner: '' }; } catch (e) {} }
  return {};
}
function normKey(u) {
  u = String(u || '').trim(); if (!u) return ''; var m;
  if ((m = u.match(/\/macros\/(?:[^/]+\/)?s\/([A-Za-z0-9_-]{20,})/))) return 'gas:' + m[1];
  if ((m = u.match(/\/d\/(?:e\/)?([A-Za-z0-9_-]{15,})/))) return 'g:' + m[1];
  if ((m = u.match(/[?&]id=([A-Za-z0-9_-]{15,})/))) return 'g:' + m[1];
  if ((m = u.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/)([A-Za-z0-9_-]{11})/))) return 'yt:' + m[1];
  return 'u:' + u.replace(/^https?:\/\/(www\.)?/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();
}

/* ───────── 학교 공동 일정 ───────── */
function saveEvent(it, who, isNew) {
  var start = clip(it.start, 10), end = clip(it.end, 10) || start;
  if (!it.title || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end < start) throw new Error('제목과 날짜를 확인해 주세요');
  var o = { id: isNew ? newId('E') : String(it.id), title: clip(it.title, 60), start: start, end: end, time: clip(it.time, 5),
            cat: EVENT_CATS.indexOf(it.cat) >= 0 ? it.cat : 'work', memo: clip(it.memo, 300), owner: who.name || '', updated: new Date() };
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var sh = sheet('Events'), head = SHEETS.Events;
    sh.getRange('C:E').setNumberFormat('@');
    if (isNew) { o.created = new Date(); appendObj('Events', o); }
    else {
      var r = findRow('Events', o.id); if (!r) throw new Error('일정을 찾을 수 없어요');
      var cur = sh.getRange(r, 1, 1, head.length).getValues()[0];
      o.created = cur[head.indexOf('created')]; if (!o.owner) o.owner = cur[head.indexOf('owner')];
      sh.getRange(r, 1, 1, head.length).setValues([head.map(function (h) { return o[h] == null ? '' : o[h]; })]);
    }
    sh.getRange('C:E').setNumberFormat('@'); // 날짜·시각은 글자로 보관
  } finally { lock.releaseLock(); }
  o.created = ''; o.updated = '';
  return o;
}

/* ───────── 관리 ───────── */
function updateSettings(s) {
  var cur = {}; readAll('Settings').forEach(function (r) { cur[r.key] = r.value; });
  Object.keys(s || {}).forEach(function (k) { cur[k] = typeof s[k] === 'string' ? s[k] : JSON.stringify(s[k]); });
  writeTable('Settings', Object.keys(cur).map(function (k) { return { key: k, value: cur[k] }; }));
  return { ok: true };
}
function saveMenu(list) {
  writeTable('Menu', (list || []).map(function (m) { return { name: clip(m.name, 30), icon: m.e || '🔗', sub: clip(m.sub, 40), url: clip(m.url, 500) }; }));
  return { ok: true };
}
function saveDepts(list) {
  var rename = {};
  writeTable('Depts', (list || []).map(function (d) { if (d.old && d.old !== d.name) rename[d.old] = d.name; return { name: clip(d.name, 30), group: clip(d.group || d.g, 20), icon: d.icon || d.e || '📌', color: d.color || d.c || '' }; }));
  if (Object.keys(rename).length) {
    var sh = sheet('Apps'), col = SHEETS.Apps.indexOf('dept') + 1, n = sh.getLastRow() - 1;
    if (n > 0) { var v = sh.getRange(2, col, n, 1).getValues().map(function (r) { return [rename[r[0]] || r[0]]; }); sh.getRange(2, col, n, 1).setValues(v); }
  }
  return { ok: true };
}

/* ───────── 처음 설정 · 기존 자료 가져오기 (편집기에서 직접 실행) ───────── */
function setup() {
  Object.keys(SHEETS).forEach(sheet);
  var s1 = ss().getSheetByName('시트1'); if (s1 && s1.getLastRow() === 0 && ss().getSheets().length > 1) ss().deleteSheet(s1);
  if (!readAll('Settings').length) updateSettings({ schoolName: '율포초등학교', mainTitle: '온라인 교무실', notices: [], adminContact: '' });
  if (!readAll('Depts').length) writeTable('Depts', [
    ['교무기획부','업무 부서','🗂️'],['교육과정부','업무 부서','📚'],['생활인성부','업무 부서','🤝'],['정보과학부','업무 부서','💻'],['체육안전부','업무 부서','🦺'],
    ['교무실','교실 · 지원','🏫'],['급식실','교실 · 지원','🍱'],['도서실','교실 · 지원','📖'],['보건실','교실 · 지원','🩺'],['수석교사','교실 · 지원','🎓'],
    ['연구학교','교실 · 지원','🔬'],['율포방송국','교실 · 지원','🎬'],['행정실','교실 · 지원','🏛️']
  ].map(function (d) { return { name: d[0], group: d[1], icon: d[2], color: '' }; }));
  sheet('Events').getRange('C:E').setNumberFormat('@');
  secret();
  Logger.log('준비 완료. 웹 앱으로 배포한 뒤 사이트에서 ⚙️ 관리자(처음 비밀번호 5678)로 들어가세요.');
}

/* ───────── 연간 교육활동 계획 연동 ───────── */
function planUrl() { return props().getProperty('PLAN_URL') || PLAN_URL_DEFAULT; }
function planInfo() {
  var p = props(), last = p.getProperty('PLAN_LAST');
  var hasTrigger = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'syncPlanTrigger'; });
  return { url: planUrl(), last: last ? JSON.parse(last) : null, auto: hasTrigger };
}
function ymdStr(d) { return Utilities.formatDate(d, 'Asia/Seoul', 'yyyy-MM-dd'); }
function planCat(t) {
  if (/공동체|전학공|회의|협의|위원회|간담회/.test(t)) return 'meet';
  if (/연수|출장|컨설팅/.test(t)) return 'train';
  if (/제출|마감|완료|입력|점검|작성|조사/.test(t)) return 'due';
  if (/방학|휴업|개학|졸업식|입학|종업|시업|재량|공휴|시수조정/.test(t)) return 'school';
  if (/학생|체험|발표|운동회|축제|현장|English|교실|캠프|대회|공연|선거|학습|돌봄|예비소집|수업/.test(t)) return 'student';
  return 'school';
}
/* 이번 학년도(3월 1일 ~ 다음 해 2월 말) 날짜를 모두 읽어 옴 */
function readPlan() {
  var now = new Date(), y = +Utilities.formatDate(now, 'Asia/Seoul', 'yyyy'), m = +Utilities.formatDate(now, 'Asia/Seoul', 'M');
  var sy = m >= 3 ? y : y - 1, days = [];
  for (var d = new Date(sy, 2, 1, 12); d < new Date(sy + 1, 2, 1, 12); d.setDate(d.getDate() + 1)) days.push(ymdStr(d));
  var base = planUrl() + '?action=date&date=', evs = [], bad = 0;
  for (var i = 0; i < days.length; i += 40) {
    var chunk = days.slice(i, i + 40);
    var res = UrlFetchApp.fetchAll(chunk.map(function (ds) { return { url: base + ds, muteHttpExceptions: true, followRedirects: true }; }));
    res.forEach(function (r, k) {
      try { var j = JSON.parse(r.getContentText()); (j.events || []).forEach(function (e) { e.date = e.date || chunk[k]; evs.push(e); }); }
      catch (err) { bad++; }
    });
  }
  if (bad > days.length / 2) throw new Error('연간 계획 앱을 읽지 못했어요 (주소나 공개 설정을 확인해 주세요)');
  return { year: sy, events: evs, bad: bad };
}
function planItems(evs) {
  evs = evs.filter(function (e) { return String(e.title || '').trim(); }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  function next(ds) { var p = ds.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2] + 1, 12); return ymdStr(d); }
  var merged = [];
  evs.forEach(function (e) {
    var k = String(e.title).trim() + '|' + e.target + '|' + e.time + '|' + e.location;
    var prev = null; for (var i = merged.length - 1; i >= 0; i--) if (merged[i].k === k && next(merged[i].end) === e.date) { prev = merged[i]; break; }
    if (prev) prev.end = e.date; else merged.push({ k: k, start: e.date, end: e.date, e: e });
  });
  return merged.map(function (m) {
    var e = m.e, raw = String(e.time || '').replace(/\s+/g, ' ').trim(), tm = raw.match(/(\d{1,2}):(\d{2})/);
    var memo = [e.target && '대상: ' + e.target, raw && '일시: ' + raw, e.location && '장소: ' + e.location, e.manager && '담당: ' + e.manager, e.weekly && '주간운영: ' + e.weekly, PLAN_MARK].filter(Boolean).join('\n');
    return { title: clip(e.title, 60), start: m.start, end: m.end, time: tm ? ('0' + tm[1]).slice(-2) + ':' + tm[2] : '', cat: planCat(e.title), memo: clip(memo, 300) };
  });
}
function isPlanEvent(o) { return o.owner === PLAN_OWNER || String(o.memo || '').indexOf(PLAN_MARK) >= 0; }
/* 계획에서 온 일정만 지우고 새로 씀. 선생님이 직접 등록한 일정은 그대로 */
function syncPlan() {
  var plan = readPlan(), items = planItems(plan.events);
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  var kept, before;
  try {
    var cur = readAll('Events'); before = cur.filter(isPlanEvent).length;
    kept = cur.filter(function (o) { return !isPlanEvent(o); });
    var stamp = new Date();
    var rows = kept.concat(items.map(function (x, i) {
      return { id: 'Y' + x.start.replace(/-/g, '') + '-' + i, title: x.title, start: x.start, end: x.end, time: x.time, cat: x.cat, memo: x.memo, owner: PLAN_OWNER, created: stamp, updated: stamp };
    }));
    var sh = sheet('Events'); sh.getRange('C:E').setNumberFormat('@');
    writeTable('Events', rows);
  } finally { lock.releaseLock(); }
  var info = { at: Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'), count: items.length, removed: before, kept: kept.length, year: plan.year };
  props().setProperty('PLAN_LAST', JSON.stringify(info));
  return info;
}
/* 1시간마다 자동으로 맞춤 (편집기에서 setupPlanSync 를 한 번 실행) */
function syncPlanTrigger() { syncPlan(); }
function setupPlanSync() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'syncPlanTrigger') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('syncPlanTrigger').timeBased().everyHours(1).create();
  Logger.log(JSON.stringify(syncPlan()));
}

/* 기존 사이트에서 받아 온 자료 전체를 이 시트에 기록 (관리자 화면 ‘기존 자료 가져오기’) */
function importAll(d, staffPw) {
  if (!d || !Array.isArray(d.apps)) throw new Error('가져올 자료가 없어요');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    writeTable('Apps', d.apps.map(function (a) { return { id: String(a.id || newId('A')), dept: clip(a.dept, 30), cat: clip(a.cat, 30), title: clip(a.title, 100), type: clip(a.type, 10), desc: clip(a.desc, 3000), owner: clip(a.owner, 30), url: clip(a.url, 1000), created: '' }; }));
    writeTable('Menu', (d.menu || []).map(function (m) { return { name: clip(m.name, 30), icon: m.e || m.icon || '🔗', sub: clip(m.sub, 60), url: clip(m.url, 1000) }; }));
    if (d.depts && d.depts.length) writeTable('Depts', d.depts.map(function (x) { return { name: clip(x.name, 30), group: clip(x.group, 20), icon: x.icon || '📌', color: x.color || '' }; }));
    if (d.settings) updateSettings(d.settings);
    if (Array.isArray(d.events) && d.events.length) writeTable('Events', d.events.map(function (e) { return { id: String(e.id || newId('E')), title: clip(e.title, 60), start: e.start, end: e.end || e.start, time: e.time || '', cat: e.cat || 'work', memo: clip(e.memo, 300), owner: e.owner || '', created: '', updated: '' }; }));
    sheet('Events').getRange('C:E').setNumberFormat('@');
  } finally { lock.releaseLock(); }
  if (staffPw) setStaffPassword(staffPw);
  return { ok: true, counts: { apps: d.apps.length, menu: (d.menu || []).length, depts: (d.depts || []).length, events: (d.events || []).length } };
}
