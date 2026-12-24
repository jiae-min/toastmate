// Folder the app is served from ('/' on Cloudflare Pages, '/toastmate/' on GitHub Pages)
const BASE = (() => { try { const src = document.currentScript && document.currentScript.src; if (src) return new URL('.', src).pathname; } catch (e) {} return '/'; })();
'use strict';
/* ================= basics ================= */
const $app = document.getElementById('app');
const S = {
  lang: 'ko', uid: null, isOwner: false, mode: 'local',
  me: null, meLoaded: false, clubs: {}, members: {}, meetings: {}, events: {}, refl: {}, myReqs: {}, clubReqs: {}, invite: {}, reqSeen: new Set(),
  view: 'home', sub: null, curClub: null, sheet: null, toastMsg: '', calMonth: null,
  loading: true, offline: false, pendingRender: false, draft: {}, year: new Date().getFullYear(),
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const T = (ko, en) => S.biLang ? (ko === en ? ko : `${ko} / ${en}`) : S.lang === 'en' ? en : ko;
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const todayStr = () => ymd(new Date());
const parseD = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
const WD_KO = ['일','월','화','수','목','금','토'], WD_EN = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const MON_EN = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const shortD = s => { if (!s) return ''; const d = parseD(s); return S.lang === 'en' ? `${MON_EN[d.getMonth()]} ${d.getDate()}` : `${d.getMonth() + 1}월 ${d.getDate()}일`; };
const ddayOf = s => { const n = Math.round((parseD(s) - parseD(todayStr())) / 864e5); return n === 0 ? 'D-Day' : n > 0 ? 'D-' + n : 'D+' + (-n); };
const ddayTag = s => { const n = Math.round((parseD(s) - parseD(todayStr())) / 864e5); return `<span class="tag ${n < 0 ? 'gray' : n <= 7 ? 'red' : ''}" style="flex:none">${ddayOf(s)}</span>`; };
const dateBig = s => { const d = parseD(s); return S.lang === 'en' ? esc(fmtDate(s, true)) : `${d.getMonth() + 1}월 ${d.getDate()}일 <span class="wd">${WD_KO[d.getDay()]}요일</span>`; };
const fmtDate = (s, long) => { if (!s) return ''; const d = parseD(s); return S.lang === 'en' ? `${long ? WD_EN[d.getDay()] + ', ' : ''}${MON_EN[d.getMonth()]} ${d.getDate()}` : `${d.getMonth() + 1}월 ${d.getDate()}일 (${WD_KO[d.getDay()]})`; };
const fmtTime = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); if (S.lang === 'en') { const ap = h >= 12 ? 'pm' : 'am'; return `${((h + 11) % 12) + 1}:${pad(m)}${ap}`; } return `${h >= 12 ? '오후' : '오전'} ${((h + 11) % 12) + 1}:${pad(m)}`; };
const fmtRange = (a, b) => S.lang === 'en' ? `${fmtTime(a)}–${fmtTime(b)}` : `${fmtTime(a)}–${fmtTime(b).replace(/^오[전후] /, '')}`;
const addMin = (t, m) => { const [h, mm] = t.split(':').map(Number); const x = h * 60 + mm + m; return pad(Math.floor(x / 60) % 24) + ':' + pad(x % 60); };
const uidGen = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const deepMerge = (a, b) => { const o = Array.isArray(a) ? [...a] : { ...(a || {}) }; for (const k in b) { const v = b[k]; if (v && typeof v === 'object' && !Array.isArray(v) && o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) o[k] = deepMerge(o[k], v); else o[k] = v; } return o; };
const clone = o => JSON.parse(JSON.stringify(o));

/* ================= store: shared db, or this browser ================= */
const SUPA = { client: null, user: null };
const loadScript = src => new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = src; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
function supaPath(path) {
  const s = path.split('/');
  if (s[0] === 'people') return { table: 'profiles', id: s[1] };
  if (s[0] === 'clubs' && s.length === 2) return { table: 'clubs', id: s[1] };
  if (s[0] === 'clubs' && s[2] === 'members') return { table: 'members', id: s[3], keys: { club_id: s[1] } };
  if (s[0] === 'clubs' && s[2] === 'meetings') return { table: 'meetings', id: s[3], keys: { club_id: s[1] } };
  if (s[0] === 'clubs' && s[2] === 'notes') return { table: 'member_notes', id: s[3], keys: { club_id: s[1] } };
  if (s[0] === 'events') return { table: 'events', id: s[1] };
  if (s[0] === 'data') return { table: 'reflections', id: s[3], keys: { uid: s[2] } };
  throw new Error('unknown path ' + path);
}
function supaCol(path) {
  const s = path.split('/');
  if (path === 'clubs') return { table: 'clubs' };
  if (s[0] === 'clubs' && s[2] === 'members') return { table: 'members', eq: ['club_id', s[1]] };
  if (s[0] === 'clubs' && s[2] === 'meetings') return { table: 'meetings', eq: ['club_id', s[1]] };
  if (s[0] === 'clubs' && s[2] === 'notes') return { table: 'member_notes', eq: ['club_id', s[1]] };
  if (path === 'events') return { table: 'events' };
  if (s[0] === 'data') return { table: 'reflections', eq: ['uid', s[2]] };
  throw new Error('unknown collection ' + path);
}
/* ================= demo mode: example data in memory only ================= */
const DEMO_ON = (() => { try { return sessionStorage.getItem('toastmate-demo') === '1'; } catch (e) { return false; } })();
function demoSeed() {
  const db = {}; const ME = 'demo-me';
  const flow = () => [['opening', 5], ['roles', 5], ['tt', 20], ['break', 10], ['speeches', 0], ['evaluation', 0], ['awards', 5], ['closing', 5]].map(([type, min], i) => ({ id: 'f' + (i + 1), type, min }));
  db['clubs/kutm'] = { official: 'Korea University Toastmasters Club', nick: 'KUTM', division: 'A', area: '14', langs: ['en'], start: '19:30', end: '21:30', venue: '블루라움 안암오거리점 지하 1층', address: '서울 동대문구 약령시로 3 지하1층', maps: { naver: 'https://naver.me/GOPEra0V', kakao: 'https://kko.to/rRNb2JUKMF', google: 'https://maps.app.goo.gl/MMsy5m89WK89kWM27' }, fee: { on: true, target: 'guest', bank: '카카오뱅크', account: '3333-00-0000000', holder: 'KUTM', amount: '5,000원' }, flow: flow(), dcp: { '2026-27': { l1: 3, l2: 2, l3: 1, l4: 0, newm: 5, t1: 4, t2: 0, base: 18, members: 22, csp: true, dues: true } } };
  db['clubs/gwanghwamun'] = { official: 'GwangHwaMun Korean Toastmasters Club', nick: '광화문', division: 'A', area: '13', langs: ['ko'], start: '19:30', end: '21:30', venue: '공간클라크', address: '서울 종로구 새문안로 42 피어선빌딩 1108호', maps: { naver: 'https://naver.me/FvEI4Ck5', kakao: 'https://kko.to/5a9oqO26c9', google: 'https://maps.app.goo.gl/Vid51WSbPrCWXkD9A' }, fee: { on: true, target: 'all', bank: '국민은행', account: '000000-00-000000', holder: '광화문토스트마스터즈', amount: '10,000원' }, flow: flow(), dcp: { '2026-27': { l1: 4, l2: 3, l3: 2, l4: 1, newm: 4, t1: 5, t2: 2, base: 20, members: 24, csp: true, dues: true } } };
  const people = {
    kutm: [['Jiae', true, 'President', ME], ['Daniel', true, 'VP Education'], ['Sora', true, 'VP Membership'], ['Kevin', false], ['Mina', false], ['Jason', false], ['Yuna', false], ['Chris', false], ['Hana', false], ['Leo', false], ['Grace', false], ['Tom', false]],
    gwanghwamun: [['민지애', true, '교육 부회장', ME], ['김하늘', true, '회장'], ['박서준', true, '홍보 부회장'], ['이수민', false], ['정우진', false], ['최유리', false], ['한도윤', false], ['오지민', false], ['윤채원', false], ['강민호', false], ['서지안', false], ['임다은', false]],
  };
  for (const c in people) people[c].forEach(([name, officer, position, uid], i) => { db[`clubs/${c}/members/${c[0]}m${i}`] = { name, officer, position: position || '', uid: uid || '', ...(uid ? { names: { en: 'Jiae', ko: '민지애' } } : {}) }; });
  const pick = (c, i) => ({ mid: `${c[0]}m${((i % 11) + 11) % 11 + 1}` });
  const meKey = c => ({ mid: `${c[0]}m0` });
  const themesEn = [['Fresh Starts', 'What is one habit you started this year?', 'Resilient', 'Able to recover quickly from difficulties', 'She stayed resilient after the setback.'], ['Small Joys', 'What made you smile this week?', 'Savor', 'To enjoy something slowly', 'Savor every bite of the cake.'], ['Crossroads', 'Tell us about a choice that changed you.', 'Pivotal', 'Of crucial importance', 'It was a pivotal moment in my career.'], ['Home', 'Where do you feel most at home?', 'Cozy', 'Warm and comfortable', 'The café felt cozy on a rainy day.']];
  const themesKo = [['새로운 시작', '올해 새로 시작한 일이 있나요?', '설렘', '마음이 들떠서 두근거림', '첫 연설 날 아침은 설렘으로 가득했다.'], ['작은 행복', '이번 주 나를 웃게 한 일은?', '소소하다', '작고 대수롭지 않다', '소소한 일상이 가장 큰 힘이 된다.'], ['갈림길', '나를 바꾼 선택에 대해 들려주세요.', '결단', '결정적인 판단을 내림', '그날의 결단이 지금의 나를 만들었다.'], ['쉼', '나만의 쉬는 방법은 무엇인가요?', '여유', '느긋하고 넉넉한 상태', '바쁜 와중에도 여유를 잃지 않았다.']];
  const projects = [['Presentation Mastery', 1, 'Ice Breaker', 4, 6], ['Presentation Mastery', 2, 'Understanding Your Communication Style', 5, 7], ['Dynamic Leadership', 1, 'Evaluation and Feedback', 5, 7], ['Engaging Humor', 3, 'Persuasive Speaking', 5, 7], ['Motivational Strategies', 2, 'Introduction to Toastmasters Mentoring', 5, 7], ['Visionary Communication', 3, 'Connect with Storytelling', 5, 7]];
  const titlesEn = ['My Name Has a Story', 'Coffee and Courage', 'The Map I Never Used', 'Lessons from a Broken Bike', 'Why I Learn German', 'Three Seconds of Silence'];
  const titlesKo = ['내 이름의 이야기', '서툴러도 괜찮아', '퇴근길의 발견', '처음 무대에 선 날', '독일어를 배우는 이유', '말하기 전 3초'];
  const myRot = ['tm', 'timer', 'ev1', 'sp1', 'gram', 'ttm', 'ge', 'ah', 'sp2', 'ev2', 'tts'];
  const build = (c, startDate, stepDays, startNo, en) => {
    const d0 = parseD(startDate); let n = 0;
    for (let d = new Date(d0); d <= parseD('2027-01-15'); d.setDate(d.getDate() + stepDays), n++) {
      const date = ymd(d); const past = date < todayStr(); const no = String(startNo + n); const th = (en ? themesEn : themesKo)[n % 4];
      const roles = {}; const keys = ['tm', 'ge', 'ttm', 'timer', 'gram', 'ah', 'sp1', 'sp2', 'sp3', 'ev1', 'ev2', 'ev3'];
      const mine = myRot[n % myRot.length]; const fillAll = past || n % 3 !== 2;
      keys.forEach((k, i) => { if (!fillAll && i % 3 === 1) return; roles[k] = pick(c, n * 3 + i); });
      const near = date >= todayStr() && date <= '2026-12-10';
      if ((past && n % 5 !== 2 && n % 5 !== 4) || near) { if (mine !== 'tts') roles[mine] = meKey(c); }
      if (!past && date > '2026-12-10') { for (const k of ['ge', 'sp2', 'sp3', 'ev2', 'ev3', 'timer']) delete roles[k]; }
      for (const s of [1, 2, 3]) if (roles['sp' + s]) { const p = projects[(n + s) % projects.length]; roles['sp' + s] = { ...roles['sp' + s], path: p[0], level: p[1], project: p[2], tmin: p[3], tmax: p[4], title: (en ? titlesEn : titlesKo)[(n + s) % 6] }; }
      const tts = past ? [pick(c, n + 4), pick(c, n + 6)].concat(mine === 'tts' ? [meKey(c)] : []) : [];
      db[`clubs/${c}/meetings/${c[0]}mt${n}`] = { no, date, start: '19:30', end: '21:30', theme: th[0], tq: th[1], wod: th[2], wodMeaning: th[3], wodExample: th[4], roles, tts, status: past ? 'final' : 'open', flow: flow() };
    }
  };
  build('kutm', '2026-01-08', 7, 781, true);
  build('gwanghwamun', '2026-01-09', 14, 23, false);
  const today = todayStr();
  db['events/demo1'] = { title: 'District 93 외국인 한국어 스피치 페스티벌', date: '2026-12-12', time: '13:00', place: '서울' };
  db['events/demo2'] = { title: 'Area 13 & 14 Council Meeting', date: '2026-11-28', time: '10:00', place: 'Online' };
  db['people/' + ME] = { name: 'Jiae', names: { en: 'Jiae', ko: '민지애' }, realName: '민지애', clubs: ['kutm', 'gwanghwamun'], path: 'Presentation Mastery', level: 3, goal: 40, manual: {} };
  const refl = [
    ['kutm', 'kmt40', 4, { nerve: 1, conf: 2, time: 0, words: 0, next: [2] }, 'TM은 흐름 잡는 게 제일 어려웠다. 다음엔 전환 멘트를 미리 써 가자.'],
    ['kutm', 'kmt41', 3, { nerve: 2, conf: 1, time: 1, words: 1, next: [0] }, '타이머 신호 보느라 집중이 흩어졌다.'],
    ['kutm', 'kmt42', 5, { nerve: 0, conf: 3, time: 0, words: 0, next: [3] }, '평가할 때 칭찬-제안-칭찬 구조가 잘 먹혔다.'],
    ['kutm', 'kmt43', 4, { nerve: 1, conf: 2, time: 1, words: 1, next: [1] }, ''],
    ['gwanghwamun', 'gmt19', 4, { nerve: 1, conf: 2, time: 0, words: 0, next: [2] }, '한국어로 연설하니 오히려 단어 선택이 더 신경 쓰였다.'],
    ['gwanghwamun', 'gmt20', 5, { nerve: 0, conf: 3, time: 0, words: 0, next: [0] }, '주제 질문 진행이 즐거웠다.'],
    ['gwanghwamun', 'gmt21', 3, { nerve: 2, conf: 1, time: 2, words: 2, next: [1, 3] }, '시간을 많이 넘겼다. 연습할 때 타이머를 켜자.'],
    ['', '', 4, { nerve: 1, conf: 2, time: 3, words: 1, next: [2] }, '회사 발표. 모임에서 연습한 오프닝이 도움이 됐다.', '회사 발표'],
  ];
  refl.forEach(([c, m, rating, a, note, roleText], i) => {
    const mt = c ? db[`clubs/${c}/meetings/${m}`] : null; const key = c ? `${c}_${m}` : 'out' + i;
    const roles = mt ? Object.keys(mt.roles).filter(k => mt.roles[k].mid === `${c[0]}m0`) : [];
    db[`data/users/${ME}/${key}`] = { answers: { ...a, rating, note }, savedAt: Date.now() - i * 864e5, date: mt ? mt.date : '2026-10-21', ...(mt ? { club: c, meeting: m, roles } : { club: '', roleText }) };
  });
  // extra reflections across the year so the growth view has a trend
  const mine = Object.entries(db).filter(([k, v]) => k.includes('/meetings/') && v.status === 'final' && Object.values(v.roles).some(e => e.mid === (k.startsWith('clubs/kutm') ? 'km0' : 'gm0'))).sort((a, b) => a[1].date.localeCompare(b[1].date));
  mine.forEach(([k, mt], i) => {
    if (i % 3 || mt.date >= '2026-10-01') return; const [, c, , m] = k.split('/'); const key = `${c}_${m}`; if (db[`data/users/${ME}/${key}`]) return;
    const p = Math.min(1, mt.date.slice(5, 7) / 11); const j = (i * 7) % 3 === 0 ? 1 : 0; // progress 0..1 with a little noise
    const nerve = Math.max(0, Math.min(2, Math.round(2 - p * 2) + j - (i % 2))), conf = Math.max(0, Math.min(3, Math.round(p * 3) - j)), time = Math.max(0, Math.min(2, Math.round(2 - p * 2.4) + j)), words = Math.max(0, Math.min(2, Math.round(2 - p * 2) + (i % 2)));
    db[`data/users/${ME}/${key}`] = { answers: { nerve, conf, time, words, next: [i % 4], rating: Math.max(2, Math.min(5, Math.round(2.6 + p * 2) - j)), note: '' }, savedAt: Date.now() - (300 - i) * 864e5, date: mt.date, club: c, meeting: m, roles: Object.keys(mt.roles).filter(r => mt.roles[r].mid === `${c[0]}m0`) };
  });
  return db;
}
/* ================= shared example link (/example/): live snapshot of the real clubs, edits stay in this browser tab ================= */
const EXAMPLE_ON = !!window.TM_EXAMPLE;
const EX_UID = '4ba309c9-4c86-4d7a-94c5-a6db7e34bd8a';
function exampleRefl(db) {
  const mids = Object.entries(db).filter(([k, v]) => k.includes('/members/') && v.uid === EX_UID).map(([k]) => [k.split('/')[1], k.split('/')[3]]);
  const notes = ['오프닝을 미리 외워 가니 첫 30초가 편했다.', '전환 멘트를 준비 못 해서 흐름이 끊겼다. 다음엔 카드에 써 가자.', '시간 신호를 보면서도 마무리를 잘 지었다.', '평가할 때 구체적인 장면을 짚어 주니 반응이 좋았다.', '긴장해서 말이 빨라졌다. 숨 고르는 연습이 필요하다.', '청중 눈을 더 오래 보려고 했고, 어느 정도 됐다.', '', '질문을 받았을 때 바로 답하지 않고 3초 생각하니 훨씬 정리됐다.'];
  const out = {}; let i = 0;
  const list = [];
  for (const [c, mid] of mids) for (const [k, m] of Object.entries(db)) {
    if (!k.startsWith(`clubs/${c}/meetings/`) || !m || !m.date || m.date >= todayStr()) continue;
    const roles = Object.keys(m.roles || {}).filter(r => m.roles[r] && m.roles[r].mid === mid);
    if (Array.isArray(m.tts) && m.tts.some(e => e && e.mid === mid)) roles.push('tts');
    if (roles.length) list.push({ c, id: k.split('/')[3], m, roles });
  }
  list.sort((a, b) => a.m.date.localeCompare(b.m.date));
  list.forEach(({ c, id, m, roles }, n) => {
    if (n % 4 === 3) return; // not every meeting gets a reflection
    const p = list.length > 1 ? n / (list.length - 1) : 1, j = n % 3 === 1 ? 1 : 0;
    const cl = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
    out[`data/users/${EX_UID}/${c}_${id}`] = { answers: { nerve: cl(Math.round(2 - p * 2) + j, 0, 2), conf: cl(Math.round(p * 3) - j, 0, 3), time: cl(Math.round(2 - p * 2.2) + j, 0, 3), words: cl(Math.round(2 - p * 2) + (n % 2), 0, 2), next: [n % 4], rating: cl(Math.round(3 + p * 2) - j, 2, 5), note: notes[i++ % notes.length] }, savedAt: parseD(m.date).getTime() + 864e5, date: m.date, club: c, meeting: id, roles };
  });
  out[`data/users/${EX_UID}/out1`] = { answers: { nerve: 1, conf: 2, time: 1, words: 1, next: [2], rating: 4, note: '회사 발표에서 모임에서 연습한 오프닝을 써 봤다.' }, savedAt: Date.now() - 20 * 864e5, date: '2026-11-27', club: '', roleText: '회사 발표' };
  return out;
}
const Store = {
  db: null, local: null, listeners: [], supa: null,
  async init() {
    const cfg = window.TOASTMATE_CONFIG || {};
    // Example data: anyone in local mode; with Supabase only for accounts listed in config.js ownerIds
    if (EXAMPLE_ON) {
      S.mode = 'local'; S.demo = true; S.example = true; S.uid = EX_UID; S.isOwner = false;
      let db = {};
      try { const r = await fetch(cfg.supabaseUrl + '/rest/v1/rpc/tm_example_snapshot', { method: 'POST', headers: { apikey: cfg.supabaseAnonKey, Authorization: 'Bearer ' + cfg.supabaseAnonKey, 'Content-Type': 'application/json' }, body: '{}' }); if (r.ok) db = await r.json() || {}; } catch (e) {}
      this.local = { ...db, ...exampleRefl(db) }; return;
    }
    if (DEMO_ON && !(cfg.supabaseUrl && cfg.supabaseAnonKey)) { S.mode = 'local'; S.demo = true; this.local = demoSeed(); S.uid = 'demo-me'; S.isOwner = true; return; }
    if (cfg.supabaseUrl && cfg.supabaseAnonKey) {
      try {
        if (!window.supabase) await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2');
        const client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } });
        SUPA.client = client; this.supa = client; S.mode = 'supa'; S.isOwner = false;
        const { data } = await client.auth.getSession();
        client.auth.onAuthStateChange((ev, session) => { if ((ev === 'SIGNED_IN' && !S.uid) || ev === 'SIGNED_OUT') location.replace(location.pathname); });
        if (!data.session) { try { sessionStorage.removeItem('toastmate-demo'); } catch (e) {} S.needLogin = true; return; }
        if (DEMO_ON) {
          if ((cfg.ownerIds || []).includes(data.session.user.id)) { SUPA.user = data.session.user; this.supa = null; S.mode = 'local'; S.demo = true; this.local = demoSeed(); S.uid = 'demo-me'; S.isOwner = true; return; }
          try { sessionStorage.removeItem('toastmate-demo'); } catch (e) {}
        }
        SUPA.user = data.session.user; S.uid = data.session.user.id;
        try { const r = await client.rpc('tm_is_district_admin'); S.districtAdmin = !!(r && r.data); } catch (e) {}
        try { const r = await client.rpc('tm_is_app_owner'); S.appOwner = !!(r && r.data); } catch (e) {}
        await loadAdmins();
        if (location.search.includes('code=')) history.replaceState(null, '', location.pathname + location.hash);
        return;
      } catch (e) { console.warn('supabase', e); S.mode = 'supa'; S.needLogin = true; S.supaError = true; return; }
    }
    let db = null, user = null;
    if (window.claude && typeof window.claude.use === 'function') {
      try { [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); } catch (e) { db = null; }
    }
    if (db && user) {
      let id = null; try { id = await user.id(); } catch (e) {}
      if (id) { this.db = db; S.uid = id; S.mode = 'shared'; try { S.isOwner = !!user.isOwner(); } catch (e) {} return; }
    }
    S.mode = 'local';
    let raw = null; try { raw = localStorage.getItem('toastmate-db'); } catch (e) {}
    this.local = raw ? JSON.parse(raw) : {};
    let id = null; try { id = localStorage.getItem('toastmate-uid'); } catch (e) {}
    if (!id) { id = 'u' + uidGen(); try { localStorage.setItem('toastmate-uid', id); } catch (e) {} }
    S.uid = id; S.isOwner = true;
  },
  persist() { if (S.demo) return; try { localStorage.setItem('toastmate-db', JSON.stringify(this.local)); } catch (e) {} },
  emitLocal(path) { for (const l of this.listeners) { if (l.doc ? l.path === path : path.startsWith(l.path + '/') && path.split('/').length === l.path.split('/').length + 1) l.fire(); } },
  supaRefresh(path) { for (const l of this.listeners) { if (l.supa && (l.doc ? l.path === path : path.startsWith(l.path + '/') && path.split('/').length === l.path.split('/').length + 1)) l.fire(); } },
  supaRow(table, r) {
    const d = { ...(r.data || {}) };
    if (table === 'members') { d.uid = r.uid || ''; d.officer = !!r.officer; }
    return d;
  },
  /* Supabase reads, kept small:
     - every collection is cached in this browser; later visits fetch only rows changed since the last sync (+ a list of ids to drop deleted rows)
     - live changes arrive as the changed row itself, no refetch
     - meetings come without their agenda flow (fetched per meeting when an agenda screen opens) and only from the last ~13 months until a history screen needs more */
  cache: {},
  ckey(path) { return 'tmc1:' + S.uid + ':' + path; },
  cload(path) { try { const v = JSON.parse(localStorage.getItem(this.ckey(path)) || 'null'); if (v && v.rows) return v; } catch (e) {} return { rows: {}, sync: '', from: '', hist: false }; },
  csave(path) { const c = this.cache[path]; if (!c) return; try { localStorage.setItem(this.ckey(path), JSON.stringify({ rows: c.rows, sync: c.sync, from: c.from, hist: !!c.hist })); } catch (e) {} },
  cclear() { try { Object.keys(localStorage).filter(k => k.startsWith('tmc1:')).forEach(k => localStorage.removeItem(k)); } catch (e) {} },
  cemit(path) { const c = this.cache[path]; if (!c) return; const docs = Object.entries(c.rows).map(([id, r]) => ({ id, ...r })); for (const f of c.cbs) f(docs); },
  crow(table, r) { const d = this.supaRow(table === 'meetings_lite' ? 'meetings' : table, r); if (table === 'meetings_lite' && r.has_flow) d._lite = true; return d; },
  async supaFetch(path, full) {
    const c = this.cache[path]; const q = supaCol(path); const isM = q.table === 'meetings'; const table = isM ? 'meetings_lite' : q.table;
    const run = req => { if (q.eq) req = req.eq(q.eq[0], q.eq[1]); return req; };
    if (isM && !c.sync && !c.from && !c.hist) c.from = ymd(new Date(Date.now() - 400 * 864e5)); // first visit: recent months only
    let req = run(this.supa.from(table).select('*'));
    if (c.sync) req = req.gte('updated_at', c.sync);
    if (isM && c.from && !c.hist) req = req.gte('data->>date', c.from);
    const [res, ids] = await Promise.all([req, full && c.sync ? run(this.supa.from(table).select('id')) : null]);
    if (res.error) { console.warn('supa', path, res.error); S.offline = true; scheduleRender(); return; }
    S.offline = false;
    for (const r of res.data || []) { const old = c.rows[r.id]; const row = this.crow(table, r); if (old && old.flow && row._lite && old._flowAt === r.updated_at) { row.flow = old.flow; row._lite = false; row._flowAt = old._flowAt; } c.rows[r.id] = row; if (!c.sync || r.updated_at > c.sync) c.sync = r.updated_at; }
    if (ids && !ids.error) { const keep = new Set((ids.data || []).map(x => String(x.id))); for (const id of Object.keys(c.rows)) if (!keep.has(id)) delete c.rows[id]; }
    if (!c.sync) c.sync = new Date(0).toISOString();
    this.csave(path); this.cemit(path);
  },
  supaCol(path, cb) {
    const q = supaCol(path);
    let c = this.cache[path];
    if (!c) {
      c = this.cache[path] = { ...this.cload(path), cbs: [] };
      if (Object.keys(c.rows).length) setTimeout(() => this.cemit(path), 0);
      this.supaFetch(path, true);
      if (q.table !== 'reflections') {
        const opts = { event: '*', schema: 'public', table: q.table }; if (q.eq) opts.filter = `${q.eq[0]}=eq.${q.eq[1]}`;
        c.ch = this.supa.channel('tm-' + path.replace(/\//g, '-') + '-' + uidGen()).on('postgres_changes', opts, p => {
          if (p.eventType === 'DELETE') { const id = p.old && p.old.id; if (id != null) delete c.rows[id]; }
          else if (p.new && p.new.id != null) { const row = this.crow(q.table, p.new); if (q.table === 'meetings') row._flowAt = p.new.updated_at; c.rows[p.new.id] = row; }
          this.csave(path); this.cemit(path);
        }).subscribe();
      }
    } else if (Object.keys(c.rows).length) setTimeout(() => this.cemit(path), 0);
    const l = { path, supa: true, fire: () => this.supaFetch(path, false) };
    c.cbs.push(cb); this.listeners.push(l);
    return () => { this.listeners = this.listeners.filter(x => x !== l); c.cbs = c.cbs.filter(f => f !== cb); };
  },
  // older meetings, once per device (history screens)
  async loadHistory() {
    for (const [path, c] of Object.entries(this.cache)) {
      if (!this.supa || c.hist || !/^clubs\/[^/]+\/meetings$/.test(path)) continue;
      c.hist = true; const q = supaCol(path);
      const { data, error } = await this.supa.from('meetings_lite').select('*').eq(q.eq[0], q.eq[1]).lt('data->>date', c.from || '9999');
      if (error) { c.hist = false; continue; }
      for (const r of data || []) c.rows[r.id] = this.crow('meetings_lite', r);
      this.csave(path); this.cemit(path);
    }
  },
  // the agenda flow of one meeting, when a screen needs it
  _flowReq: {},
  needFlow(club, id) {
    const path = `clubs/${club}/meetings`; const c = this.cache[path]; const key = club + '/' + id;
    if (!this.supa || !c || !c.rows[id] || !c.rows[id]._lite || this._flowReq[key]) return;
    this._flowReq[key] = this.supa.from('meetings').select('id,updated_at,flow:data->flow').eq('id', id).maybeSingle().then(({ data }) => {
      delete this._flowReq[key]; const r = c.rows[id]; if (!r || !data) return;
      r.flow = data.flow || []; r._lite = false; r._flowAt = data.updated_at; this.csave(path); this.cemit(path);
    });
  },
  onCol(path, cb) {
    if (this.supa) return this.supaCol(path, cb);
    if (this.db) {
      return this.db.collection(path).onSnapshot(snap => { S.offline = false; cb(snap.docs.map(d => ({ id: d.id, ...d.data() }))); }, err => { console.warn('db', path, err); S.offline = true; scheduleRender(); });
    }
    const l = { path, fire: () => { const out = []; const n = path.split('/').length + 1; for (const p in this.local) if (p.startsWith(path + '/') && p.split('/').length === n) out.push({ id: p.split('/').pop(), ...this.local[p] }); cb(out); } };
    this.listeners.push(l); setTimeout(l.fire, 0); return () => { this.listeners = this.listeners.filter(x => x !== l); };
  },
  onDoc(path, cb) {
    if (this.supa) {
      const q = supaPath(path);
      const fire = async () => {
        const { data, error } = await this.supa.from(q.table).select('*').eq('id', q.id).maybeSingle();
        if (error) { console.warn('supa', path, error); S.offline = true; scheduleRender(); return; }
        cb(data ? this.supaRow(q.table, data) : null);
      };
      const l = { path, doc: true, supa: true, fire }; this.listeners.push(l); fire();
      return () => { this.listeners = this.listeners.filter(x => x !== l); };
    }
    if (this.db) return this.db.doc(path).onSnapshot(s => cb(s.exists ? s.data() : null), err => { console.warn('db', path, err); S.offline = true; scheduleRender(); });
    const l = { path, doc: true, fire: () => cb(this.local[path] ? clone(this.local[path]) : null) };
    this.listeners.push(l); setTimeout(l.fire, 0); return () => { this.listeners = this.listeners.filter(x => x !== l); };
  },
  queue: {},
  async run(path, fn) { const prev = this.queue[path] || Promise.resolve(); const p = prev.catch(() => {}).then(fn); this.queue[path] = p; return p; },
  async set(path, data) {
    if (this.supa) {
      const q = supaPath(path); const row = { id: q.id, data: clone(data), ...(q.keys || {}) };
      const { error } = await this.supa.from(q.table).upsert(row, { onConflict: q.table === 'reflections' ? 'uid,id' : 'id' });
      if (error) return writeFail(error);
      this.supaRefresh(path); return;
    }
    if (this.db) return this.run(path, () => this.db.doc(path).set(data)).catch(writeFail);
    this.local[path] = clone(data); this.persist(); this.emitLocal(path);
  },
  async update(path, data) {
    if (this.supa) {
      const q = supaPath(path);
      const { error } = await this.supa.rpc('tm_patch', { p_table: q.table, p_id: q.id, p_patch: clone(data) });
      if (error) return writeFail(error);
      this.supaRefresh(path); return;
    }
    if (this.db) return this.run(path, () => this.db.doc(path).update(data)).catch(writeFail);
    this.local[path] = deepMerge(this.local[path] || {}, clone(data)); this.persist(); this.emitLocal(path);
  },
  async del(path) {
    if (this.supa) {
      const q = supaPath(path); let req = this.supa.from(q.table).delete().eq('id', q.id); if (q.table === 'reflections') req = req.eq('uid', q.keys.uid);
      const { error } = await req; if (error) return writeFail(error);
      this.supaRefresh(path); return;
    }
    if (this.db) return this.run(path, () => this.db.doc(path).delete()).catch(writeFail);
    delete this.local[path]; this.persist(); this.emitLocal(path);
  },
};
function writeFail(e) {
  console.warn(e);
  const code = e && e.code; const msg = (e && e.message) || '';
  if (msg.includes('TM_ROLE_TAKEN')) { toast(T('이미 다른 분이 예약한 역할이에요', 'Someone else already has this role')); throw e; }
  if (msg.includes('TM_BAD_CODE')) { toast(T('초대 코드가 맞지 않아요. 운영진에게 다시 확인해 주세요.', 'That invite code is not valid.')); throw e; }
  if (msg.includes('TM_REQUESTS_OFF')) { toast(T('이 클럽은 초대 코드로만 가입할 수 있어요', 'This club accepts invite codes only')); throw e; }
  if (msg.includes('TM_NEED_APPROVAL')) { toast(T('운영진 승인이 필요해요. 가입 요청을 보내 주세요.', 'An officer must approve. Please send a request.')); throw e; }
  if (msg.includes('TM_FINAL')) { toast(T('확정된 모임은 운영진만 고칠 수 있어요', 'Only officers can change a finalized meeting')); throw e; }
  if (msg.includes('TM_OFFICERS_ONLY') || code === '42501') { toast(T('운영진만 할 수 있는 작업이에요', 'Only officers can do this')); throw e; }
  toast(code === 'quota_exceeded' ? T('저장 공간이 가득 찼어요. 오래된 기록을 지워 주세요.', 'Storage is full. Please delete old records.')
    : code === 'invalid_argument' ? T('저장할 권한이 없어요. 공유 권한을 Contributor 이상으로 받아야 해요.', 'You cannot save here. Ask for Contributor access.')
    : T('저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'Could not save. Please try again.'));
  throw e;
}

/* ================= reference data ================= */
const ROLES = {
  tm: { ko: '진행자', en: 'Toastmaster', type: 'tm', short: 'TM' },
  ge: { ko: '총평가자', en: 'General Evaluator', type: 'ge', short: 'GE' },
  ttm: { ko: '주제 질문 세션 진행자', en: 'Table Topics Master', type: 'ttm', short: 'TTM' },
  sp1: { ko: '발표자 1', en: 'Speaker 1', type: 'sp' }, sp2: { ko: '발표자 2', en: 'Speaker 2', type: 'sp' }, sp3: { ko: '발표자 3', en: 'Speaker 3', type: 'sp' },
  ev1: { ko: '평가자 1', en: 'Evaluator 1', type: 'ev' }, ev2: { ko: '평가자 2', en: 'Evaluator 2', type: 'ev' }, ev3: { ko: '평가자 3', en: 'Evaluator 3', type: 'ev' },
  timer: { ko: '시간지기', en: 'Timer', type: 'timer' }, gram: { ko: '어법지기', en: 'Grammarian', type: 'gram' }, ah: { ko: '어지기', en: 'Ah-Counter', type: 'ah' },
};
const ROLE_ORDER = ['tm', 'ge', 'ttm', 'sp1', 'ev1', 'sp2', 'ev2', 'sp3', 'ev3', 'timer', 'gram', 'ah'];
const TYPES = { dsm: ['토론 세션 진행자', 'Discussion Session Master'], dbm: ['디베이트 세션 진행자', 'Debate Session Master'], cs: ['세션 진행자', 'Session leader'], tm: ['진행자', 'Toastmaster'], ge: ['총평가자', 'General Evaluator'], ttm: ['주제 질문 세션 진행자', 'Table Topics Master'], sp: ['발표자', 'Speaker'], ev: ['평가자', 'Evaluator'], timer: ['시간지기', 'Timer'], gram: ['어법지기', 'Grammarian'], ah: ['어지기', 'Ah-Counter'], tts: ['주제 질문 발표자', 'Table Topics Speaker'] };
const RADAR_TYPES = ['tm', 'ge', 'ttm', 'sp', 'ev', 'timer', 'gram', 'ah'];
/* yearly goals, each optional: variety = number of role kinds, level = Pathways level to reach, stretch = times taking a "less sure" role */
const goalsOf = me => { const g = (me && me.goals) || {}; return { variety: g.variety || null, level: g.level || null, stretch: g.stretch || null }; };
function goalProgress(rec) {
  const g = goalsOf(S.me), out = [];
  if (g.variety) { const n = new Set(rec.map(r => r.type).filter(t => RADAR_TYPES.includes(t))).size; out.push({ k: 'variety', label: T(`역할 ${g.variety}가지 골고루 해보기`, `Try ${g.variety} different roles`), v: n, max: g.variety, txt: T(`${n}/${g.variety}가지`, `${n}/${g.variety} kinds`) }); }
  if (g.level) { const lv = Number((S.me && S.me.level) || 1); out.push({ k: 'level', label: T(`패스웨이 레벨 ${g.level} 도달`, `Reach Pathways level ${g.level}`), v: Math.min(lv, g.level), max: g.level, txt: T(`지금 레벨 ${lv}`, `Now level ${lv}`) }); }
  if (g.stretch) { const un = (S.me && S.me.unsure) || []; const n = rec.filter(r => un.includes(r.type)).length; out.push({ k: 'stretch', label: T(`자신 없는 역할 ${g.stretch}번 맡기`, `Take a less-sure role ${g.stretch} times`), v: n, max: g.stretch, txt: un.length ? T(`${n}/${g.stretch}번`, `${n}/${g.stretch}`) : T('프로필에서 자신 없는 역할을 골라 주세요', 'Pick your less-sure roles in your profile') }); }
  return out;
}
const sessionsOf = m => (m && Array.isArray(m.sessions) ? m.sessions : [{ id: 'tt', type: 'tt' }]);
const sessionKey = x => x.type === 'tt' ? 'ttm' : x.type === 'ds' ? 'dsm' : x.type === 'db' ? 'dbm' : 'cs' + x.id;
const roleType = k => ROLES[k] ? ROLES[k].type : k === 'dsm' ? 'dsm' : k === 'dbm' ? 'dbm' : String(k).startsWith('cs') ? 'cs' : k;
const roleName = (k, m) => {
  if (ROLES[k]) return T(ROLES[k].ko, ROLES[k].en);
  if (k === 'dsm') return T('토론 세션 진행자', 'Discussion Session Master');
  if (k === 'dbm') return T('디베이트 세션 진행자', 'Debate Session Master');
  if (String(k).startsWith('cs')) { const x = m && typeof m === 'object' ? sessionsOf(m).find(y => 'cs' + y.id === k) : null; return x && x.title ? T(`${x.title} 진행자`, `${x.title} leader`) : T('세션 진행자', 'Session leader'); }
  return TYPES[k] ? T(TYPES[k][0], TYPES[k][1]) : k;
};
const leaderKeys = m => sessionsOf(m).map(sessionKey);
const roleKeysOf = m => [...ROLE_ORDER.filter(k => k !== 'ttm'), ...leaderKeys(m)];
const typeName = t => TYPES[t] ? T(TYPES[t][0], TYPES[t][1]) : t;
const PATHS = ['Dynamic Leadership', 'Engaging Humor', 'Motivational Strategies', 'Persuasive Influence', 'Presentation Mastery', 'Visionary Communication', 'Effective Coaching', 'Innovative Planning', 'Leadership Development', 'Strategic Relationships', 'Team Collaboration', 'Basic Training for Toastmasters', 'The Communication Series: Entertaining Speaker + Storytelling'];
const SPEECH_TIMES = [[4, 6], [5, 7], [8, 10], [18, 22]];
const LANGS = { en: ['영어', 'English'], ko: ['한국어', 'Korean'], ja: ['일본어', 'Japanese'], 'zh-Hans': ['중국어', 'Mandarin'], 'zh-Hant': ['대만어', 'Taiwanese Hokkien'] };
// Districts: Korea is 93, Japan is 76. Clubs and events without a district count as 93.
const DISTRICTS = { '93': ['Toastmasters Korea (District 93)', 'www.district93.org'], '76': ['Toastmasters Japan (District 76)', 'www.district76.org'] };
/* districts people can pick, with country and flag */
/* flag emoji: shown only where they really draw as flags and never on PC widths (Windows prints letters like "KR") */
const FLAG_OK = (() => { try { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.textBaseline = 'top'; x.font = '14px sans-serif'; x.fillText('\u{1F1F0}\u{1F1F7}', 0, 0); const d = x.getImageData(0, 0, 16, 16).data; for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3]; if (a > 40 && (Math.abs(r - g) > 30 || Math.abs(g - b) > 30)) return true; } return false; } catch { return false; } })();
const flagsOn = () => FLAG_OK && !window.matchMedia('(min-width:900px)').matches;
document.documentElement.classList.toggle('noflag', !FLAG_OK);
const DIST_LIST = [['93', '🇰🇷', '한국', 'Korea'], ['76', '🇯🇵', '일본', 'Japan'], ['80', '🇸🇬', '싱가포르', 'Singapore'], ['67', '🇹🇼', '대만', 'Taiwan'], ['85', '🇨🇳', '중국', 'China'], ['88', '🇨🇳', '중국', 'China'], ['89', '🇨🇳', '중국', 'China'], ['118', '🇨🇳', '중국', 'China'], ['128', '🇨🇳', '중국', 'China']];
const distRow = x => DIST_LIST.find(r => r[0] === String(x));
const distFlag = x => (distRow(x) || [])[1] || '';
const distCountry = x => { const r = distRow(x); return r ? T(r[2], r[3]) : ''; };
/* official divisions and areas, 2026-27 program year (Toastmasters club performance dashboard, as of Dec 2026).
   "A:4" means areas 1-4; a list gives exact area numbers. Districts realign every July, so refresh this each year. */
const TM_GEO_SRC = {
  '93': 'A:11,12,13,14|B:21,22,23,24|C:51,61,71,81|D:31,32,33,34',
  '76': 'A:4|B:4|C:5|D:8|E:7|F:7|G:6',
  '80': 'C:5|J:5|L:6|M:5|N:5|P:5|T:5|V:6|Y:4',
  '67': 'A:4|B:4|C:4|D:4|E:4|F:5|G:5|H:4|I:4',
  '85': 'K:4|L:4|N:4|O:5|P:4|Q:4|R:5',
  '88': 'A:4|B:4|C:4|D:4|E:5|F:4|G:4|H:6|K:4',
  '89': 'G:4|H:4|K:4|O:4|R:4|W:4|Z:4',
  '118': 'A:6|C:4|D:6|E:6|G:5|H:6|I:5|N:6|S:5',
  '128': 'G:4|R:5|S:4|T:4|W:4|Y:4'
};
const TM_GEO = Object.fromEntries(Object.entries(TM_GEO_SRC).map(([d, src]) => [d, Object.fromEntries(src.split('|').map(part => { const [v, a] = part.split(':'); const list = a.includes(',') ? a.split(',').map(Number) : Array.from({ length: Number(a) }, (_, i) => i + 1); return [v, list]; }))]));
/* an area is named by its division letter and number, e.g. A14, G1 */
const areaCode = (v, a) => { a = String(a || '').trim().toUpperCase(); if (!a) return ''; if (/^[A-Z]/.test(a)) return a.replace(/^([A-Z])0*/, '$1'); const n = String(Number(a)) === 'NaN' ? a : String(Number(a)); return (v || '') + n; };
const distOf = c => String((S.clubs[c] || {}).district || '93');
const myDists = () => [...new Set([...myClubIds().map(distOf), ...(S.me && S.me.district ? [String(S.me.district)] : [])])];
const evDays = e => { const out = [e.date]; if (e.endDate && e.endDate > e.date) { const d = parseD(e.date); for (let i = 0; i < 31; i++) { d.setDate(d.getDate() + 1); const k = ymd(d); if (k > e.endDate) break; out.push(k); } } return out; };
const myEvents = (scope = 'mine') => { const d = myDists(); return Object.values(S.events).filter(e => scope === 'all' || d.includes(String(e.district || '93'))); };
const distLabel = (ds = myDists()) => T('디스트릭트 ', 'District ') + (ds.length ? ds : ['93']).join(', ');
const MISSION = {
  en: 'We provide a supportive and positive learning experience in which members are empowered to develop communication and leadership skills, resulting in greater self-confidence and personal growth.',
  ko: '우리는 지지적이고 긍정적인 학습 경험을 제공함으로써 회원들이 커뮤니케이션과 리더십 기술을 개발해 자신감을 키우고 개인 성장을 이루게 합니다.',
};
// Pathways required roles by level (2025 enhancements). Each requirement lists the role types that satisfy it.
const LEVEL_REQS = {
  1: [{ ko: '주제 질문 발표자 (자기소개 연설 전)', en: 'Table Topics Speaker (before Ice Breaker)', of: ['tts'] }, { ko: '평가자', en: 'Evaluator', of: ['ev'] }, { ko: '시간지기 또는 어지기', en: 'Timer or Ah-Counter', of: ['timer', 'ah'] }],
  2: [{ ko: '어법지기', en: 'Grammarian', of: ['gram'] }, { ko: '주제 질문 세션 진행자', en: 'Table Topics Master', of: ['ttm'] }, { ko: '연설 평가자', en: 'Speech Evaluator', of: ['ev'] }, { ko: '진행자, 시간지기 또는 어지기', en: 'Toastmaster, Timer, or Ah-Counter', of: ['tm', 'timer', 'ah'] }],
  3: [{ ko: '연설 평가자', en: 'Speech Evaluator', of: ['ev'] }, { ko: '주제 질문 세션 진행자 또는 발표자', en: 'Table Topics Master or Speaker', of: ['ttm', 'tts'] }, { ko: '진행자', en: 'Toastmaster of the Day', of: ['tm'] }, { ko: 'Successful Club Series 발표 1회', en: '1 Successful Club Series presentation', manual: 'l3scs' }],
  4: [{ ko: '진행자', en: 'Toastmaster of the Day', of: ['tm'] }, { ko: '연설 평가자', en: 'Speech Evaluator', of: ['ev'] }, { ko: '총평가자', en: 'General Evaluator', of: ['ge'] }, { ko: '주제 질문 발표자, 진행자 또는 위 역할 반복', en: 'TT Speaker, TTM, or repeat a role above', of: ['tts', 'ttm', 'tm', 'ev', 'ge', 'timer', 'ah', 'gram'] }, { ko: 'Successful Club Series 발표 (1/2)', en: 'Successful Club Series presentation (1/2)', manual: 'l4scs1' }, { ko: 'Successful Club Series 발표 (2/2)', en: 'Successful Club Series presentation (2/2)', manual: 'l4scs2' }],
};
// Independence notice — shown in both languages on the login screen and in Settings.
const DISCLAIMER = {
  ko: 'ToastMate는 Toastmasters International의 공식 앱이 아니며, 제휴하거나 승인받지 않은 개인 개발 도구입니다. Toastmasters 및 관련 명칭은 Toastmasters International의 상표입니다.',
  en: 'ToastMate is an independent tool and is not an official app of, affiliated with, or endorsed by Toastmasters International. "Toastmasters" and related names are trademarks of Toastmasters International.',
};
const OPERATOR = { ko: '운영: 민지애(개인)', en: 'Operated by Jiae Min (individual)' };
const disclaimerHtml = () => `<p class="xs muted" style="margin:0 0 6px">${esc(DISCLAIMER.ko)}</p><p class="xs muted" style="margin:0 0 6px">${esc(DISCLAIMER.en)}</p><p class="xs muted" style="margin:0">${esc(OPERATOR.ko)} / ${esc(OPERATOR.en)}</p>`;
const tplsOf = cl => { const t = cl && Array.isArray(cl.templates) && cl.templates.length ? cl.templates : [{ name: '', flow: (cl && cl.flow && cl.flow.length) ? cl.flow : DEFAULT_FLOW() }]; return t.slice(0, 3).map((x, i) => ({ name: x.name || (i ? T('템플릿', 'Template') + ' ' + (i + 1) : T('기본', 'Default')), flow: x.flow && x.flow.length ? x.flow : DEFAULT_FLOW() })); };
const DEFAULT_FLOW = () => [
  { id: uidGen(), type: 'opening', min: 5 }, { id: uidGen(), type: 'roles', min: 5 }, { id: uidGen(), type: 'tt', min: 20 },
  { id: uidGen(), type: 'break', min: 10 }, { id: uidGen(), type: 'speeches', min: 0 }, { id: uidGen(), type: 'evaluation', min: 0 },
  { id: uidGen(), type: 'awards', min: 5 }, { id: uidGen(), type: 'closing', min: 5 },
];
const BLOCK = {
  opening: ['개회', 'Opening'], roles: ['역할 소개', 'Meeting roles'], tt: ['주제 질문 세션', 'Table Topics Session'], break: ['쉬는 시간', 'Break'],
  speeches: ['준비 연설 세션', 'Prepared Speech Session'], evaluation: ['평가 세션', 'Evaluation Session'], awards: ['시상 세션', 'Awards Session'], closing: ['폐회', 'Closing'],
  education: ['교육', 'Education'], ds: ['토론 세션', 'Discussion Session'], db: ['디베이트 세션', 'Debate Session'], qa: ['연설 질의응답', 'Speech Q&A'], custom: ['직접 만든 세션', 'Custom session'],
};

/* ================= derived helpers ================= */
const myClubIds = () => (S.me && Array.isArray(S.me.clubs) ? [...new Set(S.me.clubs)].filter(c => S.clubs[c]) : []);
const clubNick = c => (S.clubs[c] && (S.clubs[c].nick || S.clubs[c].official)) || '';
const clubName = c => clubNick(c);
const clubLang = c => (S.clubs[c] && S.clubs[c].langs && S.clubs[c].langs[0]) || 'ko';
// Home follows the club's language: Korean-only → ko, no Korean → en, Korean + another language → both (bilingual).
const clubUi = c => { const ls = (S.clubs[c] && S.clubs[c].langs && S.clubs[c].langs.length) ? S.clubs[c].langs : ['ko']; const ko = ls.includes('ko'); return ko && ls.some(l => l !== 'ko') ? 'bi' : ko ? 'ko' : 'en'; };
function inClubLang(c, fn) { const keep = [S.lang, S.biLang]; const ui = clubUi(c); S.lang = ui === 'bi' ? (clubLang(c) === 'ko' ? 'ko' : 'en') : ui; S.biLang = ui === 'bi'; try { return fn(); } finally { S.lang = keep[0]; S.biLang = keep[1]; } }
const myMember = c => Object.values(S.members[c] || {}).find(m => m.uid === S.uid) || null;
const canDistrict = () => S.mode === 'local' || !!S.districtAdmin;
const isAppOwner = () => S.mode !== 'supa' || S.demo || ((window.TOASTMATE_CONFIG || {}).ownerIds || []).includes(S.uid);
// Server owner / admin badges. Owner = app_owners, admin = district_admins (supabase/admins.sql).
async function loadAdmins() { if (!SUPA.client) return; try { const { data } = await SUPA.client.rpc('tm_admin_uids'); const a = {}; (data || []).forEach(r => { a[r.uid] = r.owner ? 'owner' : 'admin'; }); S.admins = a; } catch (e) {} }
const adminRole = uid => { if (!uid) return ''; if (uid === S.uid && (S.appOwner || (S.demo && isAppOwner()))) return 'owner'; if (S.admins && S.admins[uid]) return S.admins[uid]; return uid === S.uid && S.districtAdmin ? 'admin' : ''; };
const adminTag = uid => { const r = adminRole(uid); return r === 'owner' ? `<span class="tag red">${T('서버 관리자', 'Server admin')}</span>` : r === 'admin' ? `<span class="tag red">${T('관리자', 'Admin')}</span>` : ''; };
// Owner-only grant/revoke control: [Manager] grants, 해지 revokes
const adminBtn = uid => adminRole(uid) === 'owner' ? '' : adminRole(uid) === 'admin' ? `<button class="btn sec sm" style="flex:none" data-act="setadmin" data-u="${esc(uid)}" data-v="0">${T('해지', 'Revoke')}</button>` : `<button class="btn tint sm" style="flex:none" data-act="setadmin" data-u="${esc(uid)}" data-v="1">Manager</button>`;
const isOfficer = c => { const m = myMember(c); return !!(S.isOwner || (m && m.officer)); };
const memberName = (c, entry) => { if (!entry) return ''; const m = entry.mid && S.members[c] && S.members[c][entry.mid]; if (m && m.names) { const cl = String(clubLang(c)); const n = cl === 'zh-Hant' ? (m.names.nan || m.names.zh) : m.names[cl.startsWith('zh') ? 'zh' : cl]; if (n) return n; } return (m && m.name) || entry.name || ''; };
const isMine = (c, entry) => { const m = myMember(c); return !!(entry && m && entry.mid === m.id); };
const meetingsOf = c => Object.values(S.meetings[c] || {}).sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || '')));
const allMyMeetings = () => myClubIds().flatMap(c => meetingsOf(c).map(m => ({ ...m, club: c })));
const meetingOver = (c, m, graceMin = 30) => { const cl = S.clubs[c] || {}; const t = m.end || cl.end || addMin(m.start || cl.start || '19:30', 120); const [h, mm] = t.split(':').map(Number); const end = parseD(m.date); end.setHours(h, mm + graceMin, 0, 0); if (t < (m.start || cl.start || '00:00')) end.setDate(end.getDate() + 1); return Date.now() >= end.getTime(); };
const nextMeeting = c => meetingsOf(c).find(m => m.date >= todayStr() && !meetingOver(c, m)) || null;
const meetingLabel = (c, m) => `${clubName(c)}${m.no ? ' #' + m.no : ''}`;
function myRolesIn(c, m) {
  const me = myMember(c); if (!me || !m) return [];
  const out = [];
  for (const k of new Set([...roleKeysOf(m), ...Object.keys(m.roles || {})])) { const e = m.roles && m.roles[k]; if (e && e.mid === me.id) out.push(k); }
  if (Array.isArray(m.tts) && m.tts.some(e => e && e.mid === me.id)) out.push('tts');
  return out;
}
function memberRecords(c, id) { // finalized meetings of club c, one entry per role member id held
  const out = [];
  for (const m of meetingsOf(c)) {
    if (m.status !== 'final') continue;
    for (const [k, e] of Object.entries(m.roles || {})) if (e && e.mid === id) out.push({ club: c, meeting: m, key: k, type: roleType(k), date: m.date });
    if (Array.isArray(m.tts) && m.tts.some(e => e && e.mid === id)) out.push({ club: c, meeting: m, key: 'tts', type: 'tts', date: m.date });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
function myRecords() { // finalized meetings, one entry per role held
  const out = [];
  for (const c of myClubIds()) for (const m of meetingsOf(c)) {
    if (m.status !== 'final') continue;
    for (const k of myRolesIn(c, m)) out.push({ club: c, meeting: m, key: k, type: roleType(k), date: m.date });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/* ================= render plumbing ================= */
let renderTimer = null;
function scheduleRender() { if (renderTimer) return; renderTimer = setTimeout(() => { renderTimer = null; render(); }, 16); }
/* ===== segment animation: a sliding "selected" pill. The page is re-rendered on each click, so the last position is
   remembered by segment key and the new pill starts there, then slides to the new choice. ===== */
const SEG_SEL = '.seg,.segs';
function segKeyOf(el, idx) { const b = el.querySelector('button'); return (el.id || (b && (b.dataset.act || '')) || 'seg') + ':' + (b && b.dataset.k || '') + ':' + idx; }
function segKeys() { const count = {}; return [...$app.querySelectorAll(SEG_SEL)].map(el => { const base = segKeyOf(el, ''); count[base] = (count[base] || 0) + 1; return [el, base + count[base]]; }); }
function segRect(b) { return { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight }; }
function segSnapshot() { const m = {}; for (const [el, k] of segKeys()) { const on = el.querySelector(':scope > button.on'); if (on) m[k] = segRect(on); } return m; }
function segPlace(ind, r) { ind.style.transform = `translate(${r.x}px, ${r.y}px)`; ind.style.width = r.w + 'px'; ind.style.height = r.h + 'px'; }
function segSync(el, from) {
  const on = el.querySelector(':scope > button.on'); let ind = el.querySelector(':scope > .seg-ind');
  if (!on) { if (ind) ind.remove(); el.classList.remove('hasind'); return; }
  const to = segRect(on);
  if (from === 'keep' && ind) { segPlace(ind, to); return; }
  if (!ind) { const cs = getComputedStyle(on); ind = document.createElement('span'); ind.className = 'seg-ind'; ind.setAttribute('aria-hidden', 'true'); ind.style.borderRadius = cs.borderTopLeftRadius; ind.style.background = cs.backgroundColor; el.prepend(ind); }
  el.classList.add('hasind');
  const start = from && from !== 'keep' ? from : to;
  ind.classList.add('still'); segPlace(ind, start); void ind.offsetWidth; ind.classList.remove('still');
  if (start !== to) requestAnimationFrame(() => segPlace(ind, to));
}
function segAnimate(prev) { for (const [el, k] of segKeys()) segSync(el, prev[k]); }
// segments that switch without a re-render (class change only) slide from where the pill is now
new MutationObserver(list => { const seen = new Set(); for (const m of list) { const t = m.target; if (t.tagName !== 'BUTTON') continue; const el = t.parentElement; if (el && el.matches(SEG_SEL) && !seen.has(el)) { seen.add(el); segSync(el, 'keep'); } } })
  .observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true });
window.addEventListener('resize', () => { for (const [el] of segKeys()) { const ind = el.querySelector(':scope > .seg-ind'); const on = el.querySelector(':scope > button.on'); if (ind && on) { ind.classList.add('still'); segPlace(ind, segRect(on)); void ind.offsetWidth; ind.classList.remove('still'); } } });
/* role mix: the box appears when it scrolls into view; 1-6 grows 0.02 s later, 7-12 0.4 s after that */
const rmIO = 'IntersectionObserver' in window ? new IntersectionObserver(es => { for (const e of es) { if (!e.isIntersecting) continue; const el = e.target; el.classList.add('inview'); if (S._rmSeen) S._rmSeen.k.add(el.dataset.rmkey); rmIO.unobserve(el); } }, { threshold: 0.35 }) : null;
function rmObserve() { if (rmIO) rmIO.disconnect(); for (const el of $app.querySelectorAll('.rmwait:not(.inview), .gwait:not(.inview)')) { if (rmIO) rmIO.observe(el); else el.classList.add('inview'); } }
function render() {
  const ae = document.activeElement;
  if (ae && $app.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && !ae.dataset.live) { S.pendingRender = true; return; }
  S.pendingRender = false;
  const sy = window.scrollY, segPrev = S.view === S._lastView ? segSnapshot() : {};
  if (S.view === S._lastView && S.sub === S._lastSub) $app.classList.remove('pgin'); // re-render on the same page: no entrance replay
  $app.innerHTML = page();
  const samePage = S.view === S._lastView && S.sub === S._lastSub;
  if (samePage) window.scrollTo(0, sy); else window.scrollTo(0, 0);
  segAnimate(segPrev);
  // entrance animations only when something newly appears, not on every re-render
  if (!samePage) { $app.classList.remove('pgin'); void $app.offsetWidth; $app.classList.add('pgin'); }
  for (const [sel, flag] of [['.overlay', '_hadSheet'], ['.toast', '_hadToast'], ['.ddlist', '_hadDD']]) { const el = $app.querySelector(sel); if (el && !S[flag]) el.classList.add('enter'); S[flag] = !!el; }
  S._lastView = S.view; S._lastSub = S.sub;
  syncUrl();
  afterRender();
  rmObserve();
}
document.addEventListener('focusout', () => setTimeout(() => { if (S.pendingRender) render(); }, 0));
function toast(msg) { S.toastMsg = msg; scheduleRender(); clearTimeout(toast.t); toast.t = setTimeout(() => { S.toastMsg = ''; scheduleRender(); }, 2600); }
function go(view, sub) { S.pick = null; S.route = null; S.view = view; S.sub = sub || null; S.sheet = null; render(); }

/* ================= page addresses =================
   /                              home        /meetings/  /log/  /profile/
   /summary/total|2025|2026|…     summary     /settings/  /settings/<club-slug>
   /role-signup/<club-slug>/<no>  book roles  /agenda/<club-slug>/<no>  preview & export
   Other screens (paste, flow, reflect…) keep the address of the page they were opened from. */
const slugify = t => String(t || '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9가-힣]+/g, '-').replace(/^-+|-+$/g, '');
const clubSlug = c => { const cl = S.clubs[c] || {}; return slugify(cl.slug) || slugify(cl.official) || slugify(cl.nick) || c; };
function clubBySlug(x) {
  const v = slugify(x); const ids = myClubIds();
  return ids.find(c => c === x) || ids.find(c => clubSlug(c) === v) || ids.find(c => slugify(clubNick(c)) === v) || null;
}
const meetingSeg = (c, m) => m.no && meetingsOf(c).filter(x => String(x.no) === String(m.no)).length === 1 ? String(m.no) : m.id;
function meetingBySeg(c, seg) { const ms = S.meetings[c]; if (!ms) return undefined; if (ms[seg]) return seg; const hit = Object.values(ms).filter(x => String(x.no) === String(seg)); return hit.length === 1 ? hit[0].id : null; }
function routeOf() {
  const v = S.view, sub = S.sub || {};
  if (v === 'home') return '';
  if (v === 'log') return 'log/' + (S.logTab === 'path' ? 'pathways' : 'reflection') + '/';
  if (v === 'officer') return 'officer/' + (S.offTab === 'members' ? 'members' : 'dcp') + '/';
  if (['meetings', 'settings', 'profile'].includes(v)) return v + '/';
  if (v === 'summary') return 'summary/' + (S.year === 'all' ? 'total' : S.year);
  if (v === 'clubset') return sub.c && S.clubs[sub.c] ? 'settings/' + encodeURIComponent(clubSlug(sub.c)) : null;
  if (v === 'reserve' || v === 'export') { const m = sub.c && getM(sub.c, sub.m); return m ? (v === 'reserve' ? 'role-signup/' : 'agenda/') + encodeURIComponent(clubSlug(sub.c)) + '/' + encodeURIComponent(meetingSeg(sub.c, m)) : null; }
  return null;
}
function syncUrl() {
  if (S.example) return;
  if (S.needLogin || S.loading || S.route) return;
  const r = routeOf(); if (r === null) return;
  const want = BASE + r; if (location.pathname === want && !location.hash && !location.search) return;
  try { history[S._routeReplace ? 'replaceState' : 'pushState'](null, '', want); } catch (e) {}
  S._routeReplace = false;
}
function parseRoute() {
  if (EXAMPLE_ON) return { view: 'home' };
  let p = location.pathname; if (p.startsWith(BASE)) p = p.slice(BASE.length);
  p = p.replace(/(^|\/)index\.html$/, '').replace(/^\/+|\/+$/g, '');
  const [a, b, c] = p.split('/').map(x => { try { return decodeURIComponent(x); } catch (e) { return x; } });
  if (!a) { const h = (location.hash || '').slice(1); return { view: ['home', 'meetings', 'log', 'summary', 'settings'].includes(h) ? h : 'home' }; } // old #links
  if (a === 'log') return { view: 'log', logTab: b === 'pathways' ? 'path' : 'refl' };
  if (a === 'officer') return { view: 'officer', offTab: b === 'members' ? 'members' : 'dcp' };
  if (['meetings', 'settings', 'profile'].includes(a) && !b) return { view: a };
  if (a === 'summary') return { view: 'summary', year: b === 'total' || b === 'all' ? 'all' : /^\d{4}$/.test(b || '') ? Number(b) : null };
  if (a === 'settings') return { view: 'clubset', club: b };
  if ((a === 'role-signup' || a === 'agenda') && b && c) return { view: a === 'agenda' ? 'export' : 'reserve', club: b, meeting: c };
  if (a === 'role-signup' || a === 'agenda') return { view: 'meetings' };
  return { view: 'home' };
}
function applyRoute(r) {
  S.sheet = null; S.draft = {}; S.pick = null; S.sub = null; S.view = r.view;
  if (r.view === 'summary' && r.year) S.year = r.year;
  if (r.logTab) S.logTab = r.logTab; if (r.offTab) S.offTab = r.offTab;
  S.route = r.club ? { ...r, t0: Date.now() } : null;
  if (r.club) S.backTo = r.view === 'clubset' ? 'settings' : 'meetings';
}
// Deep links wait for the club and its meetings to load. Returns true while still waiting.
function resolveRoute() {
  const r = S.route; if (!r) return false;
  const late = Date.now() - r.t0 > 8000;
  const fail = v => { S.route = null; S.view = v; S._routeReplace = true; return false; };
  const c = clubBySlug(r.club);
  if (!c) return late ? fail(r.view === 'clubset' ? 'settings' : 'meetings') : true;
  if (r.view === 'clubset') { S.sub = { c }; S.route = null; return false; }
  const mid = meetingBySeg(c, r.meeting);
  if (mid === undefined) return late ? fail('meetings') : true;
  if (!mid) return fail('meetings');
  S.sub = { c, m: mid }; S.curClub = c; S.route = null; return false;
}
const val = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };

/* ================= icons ================= */
const IC = {
  exit: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 16l-4-4 4-4"/><path d="M6 12h10"/></svg>',
  share: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="M7 8l5-5 5 5"/><path d="M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  home: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 11l8-7 8 7v8a2 2 0 0 1-2 2h-3v-6h-6v6H6a2 2 0 0 1-2-2z"/></svg>',
  meetings: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c.8-3.2 3.2-5 6-5s5.2 1.8 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14c2.4 0 4.3 1.5 5 4"/></svg>',
  log: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M12 21.5L6.6 12.2a2 2 0 0 1 .2-2.3L9.2 7h5.6l2.4 2.9a2 2 0 0 1 .2 2.3z"/><path d="M9.2 7V3.5h5.6V7"/><path d="M12 21.5v-7.3"/><circle cx="12" cy="12.4" r="1.5"/></svg>',
  officer: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="17" rx="2"/><path d="M9 4V2.5h6V4"/><path d="M8.5 11l2 2 4-4"/><path d="M8 17h8"/></svg>',
  summary: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z" stroke-linejoin="round"/></svg>',
  settings: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9.26 5.56 L9.84 2.65 L14.16 2.65 L14.74 5.56 L16.21 6.41 L19.02 5.45 L21.18 9.19 L18.95 11.15 L18.95 12.85 L21.18 14.81 L19.02 18.55 L16.21 17.59 L14.74 18.44 L14.16 21.35 L9.84 21.35 L9.26 18.44 L7.79 17.59 L4.98 18.55 L2.82 14.81 L5.05 12.85 L5.05 11.15 L2.82 9.19 L4.98 5.45 L7.79 6.41 Z" stroke-linejoin="round"/><circle cx="12" cy="12" r="3"/></svg>',
  back: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0C0C0C" stroke-width="2.4" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>',
  trash: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  x: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  pen: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  copy: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M10 3h5.2l4.3 4.3V15a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M8 7H6.5a2 2 0 0 0-2 2v10.5a2 2 0 0 0 2 2H14a2 2 0 0 0 2-2V17"/></svg>',
  paste: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h3"/><path d="M15 4h0a2 2 0 0 1 2 2v3"/><rect x="9" y="2.5" width="6" height="3.5" rx="1.2"/><rect x="13" y="11" width="7.5" height="10.5" rx="2"/><path d="M15.5 15h2.5M15.5 18h2.5"/></svg>',
  agenda: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4.5" width="16" height="16.5" rx="4"/><path d="M8.5 2.5v4M15.5 2.5v4M8.5 10.5h4M8.5 14h7M8.5 17.5h7"/></svg>',
  star: '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>',
  ok: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M5 12l5 5 9-10"/></svg>',
};
function logoSvg(size) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true"><rect width="120" height="120" rx="28" fill="#0B3954"/><g transform="translate(0 4)"><polygon points="16,56 60,90 104,56 104,65 60,99 16,65" fill="#D6D6D6" stroke="#D6D6D6" stroke-width="8" stroke-linejoin="round"/><polygon points="60,22 104,56 60,90 16,56" fill="#fff" stroke="#fff" stroke-width="8" stroke-linejoin="round"/><path d="M34 68 Q34 60 45 61 Q52 57 60 60 Q68 57 75 61 Q86 60 86 68 Q86 76 75 75 Q68 79 60 76 Q52 79 45 75 Q34 76 34 68 Z" fill="#F2DF74" opacity=".5"/><rect x="42" y="34" width="36" height="12" rx="5" fill="#F8EDB0"/><rect x="42" y="40" width="36" height="30" rx="6" fill="#F2DF74"/><circle cx="53" cy="52" r="2.6" fill="#0B3954"/><circle cx="67" cy="52" r="2.6" fill="#0B3954"/><path d="M53.5 58.5 Q60 64 66.5 58.5" stroke="#0B3954" stroke-width="2.8" fill="none" stroke-linecap="round"/></g></svg>`;
}

/* ================= page shell ================= */
function loginPage() {
  const up = S.authMode === 'signup';
  return `<div class="main">${langBar()}<div style="padding:12vh 16px 0;text-align:center">${logoSvg(76)}<h1 class="blue" style="font-size:var(--f30);margin-top:14px">ToastMate</h1><p class="small muted" style="margin:6px 0 32px">${T('역할 예약부터 아젠다, 한 해 결산까지', 'From role booking to agendas and your year in review')}</p>
  <div class="col" style="max-width:360px;margin:0 auto;gap:12px">
  <div class="seg" role="tablist" style="margin-bottom:6px"><button class="${up ? '' : 'on'}" role="tab" aria-selected="${!up}" data-act="authmode" data-v="signin">${T('로그인', 'Sign in')}</button><button class="${up ? 'on' : ''}" role="tab" aria-selected="${up}" data-act="authmode" data-v="signup">${T('회원가입', 'Sign up')}</button></div>
  <p class="xs muted" style="margin:0 0 4px">${up ? T('처음이신가요? 계정을 고르고 내 정보를 입력하면 가입이 끝나요.', 'New here? Pick an account, then fill in your profile.') : T('가입할 때 쓴 계정으로 로그인해 주세요.', 'Sign in with the account you signed up with.')}</p>
  <button class="btn block" style="background:#FEE500;color:rgba(0,0,0,.85)" data-act="login" data-p="kakao"><img src="assets/kakao-login.png" width="22" height="22" alt="" style="border-radius:4px">${up ? T('카카오로 가입하기', 'Sign up with Kakao') : T('카카오로 로그인', 'Sign in with Kakao')}</button>
  <button class="btn block" style="background:#fff;color:#0C0C0C" data-act="login" data-p="google"><img src="assets/google-login.png" width="20" height="20" alt="">${up ? T('Google로 가입하기', 'Sign up with Google') : T('Google로 로그인', 'Sign in with Google')}</button>
  ${S.supaError ? `<p class="xs red">${T('로그인 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.', 'Could not reach the sign-in server. Please try again.')}</p>` : ''}
  <p class="xs muted" style="margin-top:14px">${up ? T('가입하면 ToastMate의 개인정보 처리방침에 동의하게 돼요.', 'By signing up you agree to the ToastMate privacy policy.') : T('로그인하면 ToastMate의 개인정보 처리방침에 동의하게 돼요.', 'By signing in you agree to the ToastMate privacy policy.')} <a href="privacy.html" target="_blank" rel="noopener">${T('개인정보 처리방침', 'Privacy policy')}</a></p></div></div><div style="max-width:420px;margin:40px auto 24px;padding:0 16px;text-align:center">${disclaimerHtml()}</div></div>`;
}
function page() {
  if (S.needLogin) return loginPage();
  if (S.loading) return `<div class="main"><div class="empty-state" style="padding-top:30vh">${logoSvg(56)}<p>${T('불러오는 중…', 'Loading…')}</p></div></div>`;
  if (!S.me || !S.me.name) return onboardingProfile();
  if (!myClubIds().length && S.view !== 'clubjoin' && S.view !== 'clubnew') return `<div class="main">${clubJoin(true)}</div>${S.toastMsg ? `<div class="toast">${esc(S.toastMsg)}</div>` : ''}`;
  if (resolveRoute()) { setTimeout(scheduleRender, 500); return `<div class="main"><div class="empty-state" style="padding-top:30vh">${logoSvg(56)}<p>${T('불러오는 중…', 'Loading…')}</p></div></div>`; }
  const views = { home: vHome, meetings: vMeetings, log: vLog, summary: vSummary, officer: vOfficer, settings: vSettings, reserve: vReserve, paste: vPaste, flow: vFlow, export: vExport, reflect: vReflect, clubset: vClubSettings, clubjoin: () => clubJoin(false), clubnew: vClubNew, profile: vProfile, admins: vAdmins };
  if (['summary', 'log', 'officer'].includes(S.view)) Store.loadHistory && Store.loadHistory();
  const fm = ['reserve', 'export', 'flow'].includes(S.view) && S.sub && S.sub.c && S.sub.m ? getM(S.sub.c, S.sub.m) : null;
  if (fm && fm._lite) Store.needFlow(S.sub.c, S.sub.m);
  const body = fm && fm._lite ? `<div class="empty-state" style="padding-top:20vh">${T('불러오는 중…', 'Loading…')}</div>` : (views[S.view] || vHome)();
  const tabs = [['home', T('홈', 'Home')], ['meetings', T('모임', 'Meetings')], ['log', T('기록', 'Log')], ['summary', T('결산', 'Summary')], ...(myClubIds().some(isOfficer) ? [['officer', T('운영', 'Officer')]] : []), ['settings', T('설정', 'Settings')]];
  const navOn = v => (S.view === v || (v === 'log' && S.view === 'reflect' && S.backTo === 'log') || (v === 'meetings' && (['reserve', 'paste', 'flow', 'export'].includes(S.view) || (S.view === 'reflect' && S.backTo !== 'log'))) || (v === 'settings' && ['clubset', 'clubjoin', 'clubnew', 'admins'].includes(S.view)));
  const side = `<aside class="side"><div class="row" style="padding:0 8px 20px">${logoSvg(40)}<h2 class="blue">ToastMate</h2></div>${tabs.filter(([v]) => v !== 'settings').map(([v, l]) => `<a data-act="go" data-v="${v}" class="${navOn(v) ? 'on' : ''}">${IC[v]}${l}</a>`).join('')}<div style="flex:1"></div><a class="me ${S.view === 'profile' ? 'on' : ''}" data-act="go" data-v="profile" aria-label="${T('내 정보 수정', 'Edit my profile')}"><span class="av">${esc(Array.from(S.me.name || '?')[0].toUpperCase())}</span><span class="grow" style="min-width:0"><b class="small ell" style="display:block">${esc(S.me.name)}</b><span class="xs muted">${adminRole(S.uid) === 'owner' ? T('서버 관리자', 'Server admin') : adminRole(S.uid) === 'admin' ? T('관리자', 'Admin') : T('내 정보 수정', 'Edit profile')}</span></span></a>${(tabs.find(([v]) => v === 'settings') || []).length ? `<a data-act="go" data-v="settings" class="${navOn('settings') ? 'on' : ''}">${IC.settings}${T('설정', 'Settings')}</a>` : ''}${S.mode === 'supa' ? `<a class="sideout" data-act="logout" role="button"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/></svg>${T('로그아웃', 'Sign out')}</a>` : ''}</aside>`;
  const nav = `<nav class="nav">${tabs.map(([v, l]) => `<a data-act="go" data-v="${v}" class="${navOn(v) ? 'on' : ''}"><i>${IC[v]}</i>${l}</a>`).join('')}</nav>`;
  return `<div class="shell">${side}<div class="main">${S.example ? `<div class="demobar"><span class="small">${T('공유용 예시 화면이라 눌러 봐도 저장되지 않아요', 'Shared preview, nothing you change is saved')}</span></div>` : S.demo ? `<div class="demobar"><span class="small">${T('예시 화면이라 저장되지 않아요', 'Example data, nothing is saved')}</span><button class="btn sm" data-act="demo" data-v="0">${T('끄기', 'Turn off')}</button></div>` : ''}${S.offline ? `<div class="card warnbox" style="padding:12px 16px"><span class="small red">${T('데이터에 연결하지 못했어요. 화면이 최신이 아닐 수 있어요.', 'Cannot reach the data. This view may be out of date.')}</span></div>` : ''}${body}</div></div>${nav}${S.sheet ? `<div class="overlay" data-act="closesheet"><div class="sheet" data-stop="1"><div class="grab"></div>${S.sheet()}</div></div>` : ''}${S.toastMsg ? `<div class="toast">${esc(S.toastMsg)}</div>` : ''}`;
}
const topbar = (title, sub, back = true, right = '') => `<div class="top">${back ? `<button class="back" data-act="back" aria-label="${T('뒤로', 'Back')}">${IC.back}</button>` : ''}<div class="grow"><h1 style="font-size:var(--f20)">${esc(title)}</h1>${sub ? `<div class="xs muted ell">${esc(sub)}</div>` : ''}</div>${right}</div>`;
function clubSwitcher() {
  const ids = myClubIds(); if (!S.curClub || !ids.includes(S.curClub)) S.curClub = ids[0];
  return ids.map(c => `<button class="cchip ${c === S.curClub ? 'on' : ''}" data-act="club" data-c="${c}" aria-pressed="${c === S.curClub}">${esc(clubName(c))}</button>`).join('');
}

/* ================= onboarding ================= */
const langBar = () => `<div class="row end" style="padding:16px 16px 0"><div class="seg" style="width:190px" role="radiogroup" aria-label="Language"><button class="${S.lang === 'ko' ? 'on' : ''}" data-act="lang" data-l="ko">한국어</button><button class="${S.lang === 'en' ? 'on' : ''}" data-act="lang" data-l="en">English</button></div></div>`;
function onboardingProfile() {
  const meta = (SUPA.user && SUPA.user.user_metadata) || {};
  const d = S.me || { name: /^[A-Za-z][A-Za-z .'-]*$/.test(meta.name || meta.full_name || '') ? (meta.name || meta.full_name).split(' ')[0] : '' };
  return `<div class="main">${langBar()}<div class="top" style="padding-top:12px">${logoSvg(52)}<div><h1 class="blue">ToastMate</h1><div class="small muted">${T('역할 예약부터 아젠다, 한 해 결산까지', 'From role booking to agendas and your year in review')}</div></div></div>
  ${S.authNote === 'noacct' ? `<div class="card" style="background:#FBF6D9"><b class="small">${T('이 계정으로 가입된 정보가 없어요', 'No account found for this login')}</b><div class="xs muted" style="margin-top:4px">${T('아래 정보를 입력하면 새로 가입돼요. 다른 계정으로 가입했다면 다른 계정으로 로그인해 주세요.', 'Fill in the form below to sign up, or sign in with the account you used before.')}</div></div>` : ''}
  <div class="card"><h2 style="margin-bottom:4px">${T('내 정보를 알려 주세요', 'Tell us about you')}</h2><p class="small muted" style="margin:0 0 16px">${T('아젠다와 기록에 쓰여요. 나중에 설정에서 바꿀 수 있어요.', 'Used on agendas and records. You can change it later in Settings.')}</p>
  ${profileFields(d)}
  <button class="btn block" data-act="saveprofile" data-next="1">${T('다음', 'Next')}</button>
  <p class="xs muted" style="margin:14px 0 0">${S.mode === 'supa' ? T('입력한 정보는 같은 클럽 멤버에게만 보여요.', 'Only members of your clubs can see this.') : S.mode === 'shared' ? T('claude.ai 계정으로 로그인되어 있어요. 클럽 데이터는 이 페이지를 공유받은 멤버와 함께 써요.', 'You are signed in with your claude.ai account. Club data is shared with members who can open this page.') : T('지금은 이 브라우저에만 저장돼요.', 'Data is saved in this browser only.')}</p><p class="xs muted reqnote"><span class="req" style="margin:0">*</span> ${T('표시는 꼭 입력해야 하는 항목이에요.', 'marks a required field.')}</p></div>${S.mode === 'supa' ? `<div style="text-align:center;margin:4px 0 24px"><button class="btn sec sm" data-act="logout">${T('다른 계정으로 로그인', 'Use a different account')}</button></div>` : ''}</div>`;
}
const FLAG = { en: '🇺🇸', ko: '🇰🇷', ja: '🇯🇵', zh: '🇨🇳', nan: '🇹🇼', 'zh-Hans': '🇨🇳', 'zh-Hant': '🇹🇼' };
const NAME_LANGS = [['en', '영어', 'English', 'Jiae Min'], ['ko', '한국어', 'Korean', '민지애'], ['ja', '일본어', 'Japanese', 'ミン・ジエ'], ['zh', '중국어', 'Mandarin', '闵智爱'], ['nan', '대만어', 'Taiwanese Hokkien', '閔智愛']];
const nameKey = l => String(l || 'en').startsWith('zh') ? 'zh' : String(l || 'en');
const namesOf = d => ({ ...(d && d.name && !(d.names && Object.values(d.names).some(Boolean)) ? { en: d.name } : {}), ...((d && d.names) || {}) });
const nameFor = (d, c) => { const n = namesOf(d); return n[nameKey(clubLang(c))] || (d && d.name) || n.en || n.ko || n.ja || n.zh || ''; };
function profileFields(d, full) {
  const names = namesOf(d || {}); if (!S.nameTab) S.nameTab = 'en';
  return `<div class="pgroup"><div class="f"><div class="plab" style="margin-bottom:6px">${T('이름', 'Name')}<span class="req" aria-hidden="true">*</span></div><div class="utabs" id="nametabs" role="tablist" aria-label="${T('이름 언어', 'Name language')}">${NAME_LANGS.map(([k, ko, en]) => `<button type="button" role="tab" aria-selected="${k === S.nameTab}" class="${k === S.nameTab ? 'on' : ''}${names[k] ? ' filled' : ''}" data-act="nametab" data-l="${k}"><span class="flag" aria-hidden="true">${FLAG[k] || ''}</span>${T(ko, en)}</button>`).join('')}</div>${NAME_LANGS.map(([k, ko, en, ex]) => `<input class="inp" id="p_name_${k}" data-namefield="${k}" style="${k === S.nameTab ? '' : 'display:none'}" value="${esc(names[k] || '')}" placeholder="${T(`${ko} 이름 (예: ${ex})`, `${en} name (e.g. ${ex})`)}" aria-label="${T(ko + ' 이름', en + ' name')}" aria-required="true">`).join('')}<div class="xs muted" style="margin:6px 0 14px">${T('모임 언어에 맞는 이름이 역할표와 아젠다에 들어가요. 그 언어 이름이 비어 있으면 다른 이름을 써요.', 'Each club shows the name in its own language, or another one if that is empty.')}</div></div>
  ${full ? `<label class="f"><span class="plab">${T('회원 번호', 'Member ID')}</span><span class="pfx"><span aria-hidden="true">PN-</span><input class="inp" id="p_no" value="${esc(String(d.memberNo || '').replace(/^PN-?/i, ''))}" inputmode="numeric" pattern="[0-9]*" maxlength="12" autocomplete="off" placeholder="12345678" aria-label="${T('회원 번호 (PN- 뒤 숫자)', 'Member ID (digits after PN-)')}"></span></label>` : ''}
  </div><div class="pgroup"><div class="f" style="margin-bottom:0"><div class="plab" style="margin-bottom:6px">${T('소속 디스트릭트', 'Home district')}<span class="req" aria-hidden="true">*</span></div><div class="xs muted" style="margin:-2px 0 10px">${T('내 디스트릭트 행사를 보여 줄 때 써요.', 'Used to show events in your district.')}</div>${(() => { const cur = S.draft.pdist !== undefined ? S.draft.pdist : String((d && d.district) || (myClubIds()[0] ? distOf(myClubIds()[0]) : '')); return `<div class="dpick" role="radiogroup" aria-label="${T('소속 디스트릭트', 'Home district')}">${DIST_LIST.map(r => `<button type="button" role="radio" aria-checked="${cur === r[0]}" class="dtile ${cur === r[0] ? 'on' : ''}" data-act="pdist" data-v="${r[0]}"><span class="dflag flag" aria-hidden="true">${r[1]}</span><span class="dtname">District ${r[0]}</span><span class="dctry">${esc(T(r[2], r[3]))}</span></button>`).join('')}</div>`; })()}</div>
  </div><!--PW--><div class="pgroup">
  <label class="f"><span class="plab">${T('진행 중인 패스웨이', 'Current Pathways path')}</span><select class="inp" id="p_path"><option value="">${T('선택 안 함', 'None')}</option>${PATHS.map(p => `<option ${d.path === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
  <div class="f" style="margin-bottom:12px"><div class="plab" style="margin-bottom:6px">${T('현재 레벨', 'Current level')}</div><div class="seg" id="lvltabs" role="radiogroup" aria-label="${T('현재 레벨', 'Current level')}">${[1, 2, 3, 4, 5].map(l => `<button type="button" role="radio" aria-checked="${Number(S.draft.plevel || d.level || 1) === l}" class="${Number(S.draft.plevel || d.level || 1) === l ? 'on' : ''}" data-act="plevel" data-v="${l}">${T('레벨', 'Level')} ${l}</button>`).join('')}</div><input type="hidden" id="p_level" value="${Number(S.draft.plevel || d.level || 1)}"></div></div>${donePathsField(d)}`;
}
/* finished paths: path plus optional start and end dates (people may not remember them) */
const donePathsOf = d => (S.draft.done !== undefined ? S.draft.done : ((d && d.donePaths) || []));
function readDonePaths() { const rows = [...$app.querySelectorAll('.dprow')]; return rows.map((r, i) => ({ path: val('dp_path_' + i), start: val('dp_start_' + i), end: val('dp_end_' + i) })); }
function applyDone() { (S.draft.done || []).forEach((x, i) => { for (const [k, v] of [['path', x.path], ['start', x.start], ['end', x.end]]) { const el = document.getElementById('dp_' + k + '_' + i); if (el) el.value = v || ''; } }); }
function donePathsField(d) {
  const list = donePathsOf(d);
  return `<div class="pgroup"><div class="f" style="margin-bottom:0"><div class="plab" style="margin-bottom:6px">${T('완료한 패스웨이', 'Completed paths')}</div><div class="xs muted" style="margin:-2px 0 10px">${T('시작일과 종료일은 기억나는 만큼만 적어도 돼요.', 'Start and end dates are optional.')}</div>
  ${list.map((x, i) => `<div class="dprow"><div class="row" style="gap:8px;flex-wrap:nowrap"><select class="inp grow" id="dp_path_${i}" aria-label="${T('패스웨이', 'Path')}"><option value="">${T('패스웨이 선택', 'Choose a path')}</option>${PATHS.map(p => `<option ${x.path === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select><button type="button" class="ibtn" style="background:#F8F6F7;width:36px;height:36px;flex:none" data-act="dpdel" data-i="${i}" aria-label="${T('지우기', 'Remove')}">✕</button></div>
  <div class="dpdates"><label class="f">${T('시작일', 'Started')}<input class="inp" type="date" id="dp_start_${i}" value="${esc(x.start || '')}"></label><label class="f">${T('종료일', 'Finished')}<input class="inp" type="date" id="dp_end_${i}" value="${esc(x.end || '')}"></label></div></div>`).join('')}
  <button type="button" class="btn sec sm" data-act="dpadd">+ ${T('완료한 패스웨이 추가', 'Add a completed path')}</button></div></div>`;
}
function joinBtn(id, c) {
  if (!Store.supa) return `<button class="btn sm" data-act="joinclub" data-c="${id}">${T('연결', 'Join')}</button>`;
  const st = S.myReqs[id];
  if (st === 'pending') return `<span class="tag gray" style="flex:none">${T('승인 대기 중', 'Waiting for approval')}</span>`;
  if (c.acceptRequests === false) return `<span class="tag gray" style="flex:none">${T('초대 코드로만 가입', 'Invite code only')}</span>`;
  return `${st === 'rejected' ? `<span class="xs red" style="flex:none;margin-right:6px">${T('거절됨', 'Declined')}</span>` : ''}<button class="btn sm" data-act="reqjoin" data-c="${id}">${st === 'rejected' ? T('다시 요청', 'Ask again') : T('가입 요청', 'Request')}</button>`;
}
/* join requests: requester side */
async function loadMyReqs() {
  if (!Store.supa) return;
  const { data } = await Store.supa.from('join_requests').select('club_id,status').eq('uid', S.uid);
  S.myReqs = Object.fromEntries((data || []).map(r => [r.club_id, r.status])); scheduleRender();
}
function watchMyReqs() {
  if (!Store.supa) return; loadMyReqs();
  Store.supa.channel('tm-myreq-' + uidGen()).on('postgres_changes', { event: '*', schema: 'public', table: 'join_requests', filter: `uid=eq.${S.uid}` }, () => {
    setTimeout(() => { loadMyReqs(); Store.supaRefresh('people/' + S.uid); }, 300);
  }).subscribe();
}
async function afterJoined(c, msg) {
  const list = [...new Set([...((S.me && S.me.clubs) || []), c])]; S.me.clubs = list; S.myReqs[c] = 'approved';
  await Store.update('people/' + S.uid, { clubs: list }).catch(() => {}); subscribeClubs();
  setTimeout(() => { const mm = myMember(c); if (mm) Store.update(`clubs/${c}/members/${mm.id}`, { name: nameFor(S.me, c), names: namesOf(S.me) }).catch(() => {}); }, 2000);
  toast(msg); S.curClub = c; S.draft = {}; go('home');
}
/* join requests: officer side */
const reqSubs = {};
function watchClubReqs(c) {
  if (!Store.supa || reqSubs[c]) return;
  const sb = Store.supa;
  const fire = async () => {
    const { data } = await sb.from('join_requests').select('uid,name,status,created_at').eq('club_id', c).eq('status', 'pending').order('created_at');
    S.clubReqs[c] = data || []; scheduleRender();
  };
  fire();
  let t = null; const ch = sb.channel('tm-req-' + c + '-' + uidGen()).on('postgres_changes', { event: '*', schema: 'public', table: 'join_requests', filter: `club_id=eq.${c}` }, () => { clearTimeout(t); t = setTimeout(fire, 200); }).subscribe();
  reqSubs[c] = () => sb.removeChannel(ch);
}
const pendingReqs = () => myClubIds().filter(c => isOfficer(c)).flatMap(c => (S.clubReqs[c] || []).map(r => ({ ...r, club: c })));
function reqBanner() {
  const list = pendingReqs(); if (!list.length) return '';
  return `<div class="card reqban"><div class="row" style="gap:12px;margin-bottom:4px"><span class="reqdot" aria-label="${list.length}">!</span><b class="grow">${T('새 가입 요청이 있어요', 'New join requests')}</b></div><div>${list.map(reqRow).join('')}</div></div>`;
}
const reqRow = r => `<div class="li"><div class="grow row wrap" style="min-width:0;gap:4px 8px;align-items:center"><b class="small">${esc(r.name)}</b><span class="xs muted">${esc(clubName(r.club))}, ${shortD(String(r.created_at).slice(0, 10))}</span></div><button class="btn sec sm" style="flex:none" data-act="reqdecide" data-c="${r.club}" data-u="${r.uid}" data-v="0">${T('거부', 'Decline')}</button><button class="btn sm" style="flex:none" data-act="reqdecide" data-c="${r.club}" data-u="${r.uid}" data-v="1">${T('승인', 'Approve')}</button></div>`;
function clubJoin(first) {
  const mine = myClubIds();
  const all = Object.entries(S.clubs).filter(([id]) => !mine.includes(id)).sort((a, b) => (a[1].division || '').localeCompare(b[1].division || '') || String(a[1].area || '').localeCompare(String(b[1].area || ''), undefined, { numeric: true }));
  const q = (S.draft.clubq || '').toLowerCase();
  const list = all.filter(([, c]) => !q || (c.nick + ' ' + c.official).toLowerCase().includes(q));
  const groups = {};
  for (const [id, c] of list) { const k = c.division || '-'; (groups[k] = groups[k] || {}); const a = c.area || '-'; (groups[k][a] = groups[k][a] || []).push([id, c]); }
  const body = Object.keys(groups).sort().map(dv => `<div class="row" style="margin:14px 0 6px"><b class="small">${T('디비전', 'Division')} ${esc(dv)}</b><span style="flex:1;height:1px;background:#F8F6F7"></span></div>` + Object.keys(groups[dv]).sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true })).map(ar => `<div class="xs muted" style="font-weight:600;margin:18px 4px 0">${T('에어리어', 'Area')} ${esc(ar)}</div>` + groups[dv][ar].map(([id, c]) => `<div class="row" style="background:transparent;border-radius:12px;padding:12px 4px;margin-bottom:2px"><div class="grow row wrap" style="gap:8px"><b>${esc(c.nick || c.official)}</b>${(c.langs || []).map(l => `<span class="tag gray">${esc(LANGS[l] ? T(LANGS[l][0], LANGS[l][1]) : l)}</span>`).join('')}</div>${joinBtn(id, c)}</div>`).join('')).join('')).join('');
  return `${first ? `${langBar()}<div class="top" style="padding-top:12px"><div><h1>${T('활동 중인 클럽을 연결해 주세요', 'Connect your clubs')}</h1><div class="small muted">${Store.supa ? T('초대 코드를 입력하거나, 클럽에 가입 요청을 보내 주세요. 운영진이 승인하면 연결돼요.', 'Enter an invite code, or send a join request. You are in once an officer approves.') : T('여러 클럽을 함께 연결할 수 있어요.', 'You can join more than one club.')}</div></div></div>` : topbar(T('클럽 연결', 'Join a club'), '')}
  ${Store.supa ? `<div class="card"><h2 style="margin-bottom:4px">${T('초대 코드로 가입', 'Join with an invite code')}</h2><p class="xs muted" style="margin:0 0 10px">${T('클럽 운영진에게 받은 8자리 코드를 입력하면 바로 연결돼요.', 'Enter the 8-character code from a club officer to join right away.')}</p><div class="row"><input class="inp" id="invcode" value="${esc(S.draft.invcode || '')}" maxlength="12" autocomplete="off" autocapitalize="characters" placeholder="${T('예: 3F9A1C7B', 'e.g. 3F9A1C7B')}" style="text-transform:uppercase;letter-spacing:2px"><button class="btn" style="flex:none" data-act="joincode">${T('가입', 'Join')}</button></div></div>` : ''}
  <div class="card">${Store.supa ? `<h2 style="margin-bottom:10px">${T('가입 요청 보내기', 'Request to join')}</h2>` : ''}<label class="f">${T('클럽 검색', 'Search clubs')}<input class="inp" id="clubq" data-live="1" data-act-input="clubq" value="${esc(S.draft.clubq || '')}" placeholder="${T('클럽 이름', 'Club name')}"></label>
  <div class="row between"><b class="blue">${esc(distLabel([...new Set(all.map(([, x]) => String(x.district || '93')))]))}</b></div>
  ${body || `<div class="empty-state">${all.length ? T('검색 결과가 없어요.', 'No matches.') : T('아직 등록된 클럽이 없어요.', 'No clubs yet.')}</div>`}
  <button class="btn sec block" style="margin-top:12px" data-act="go" data-v="clubnew">${T('+ 새 클럽 등록하기', '+ Register a new club')}</button></div>`;
}
function vClubNew() {
  return `${topbar(T('새 클럽 등록', 'New club'), T('등록한 사람이 운영진이 돼요.', 'You become an officer of this club.'))}<div class="card">${clubInfoFields({ langs: S.draft.langs || ['ko'], start: '19:30', end: '21:30' })}<button class="btn block" data-act="createclub">${T('등록하기', 'Create club')}</button></div>`;
}
function clubInfoFields(c) {
  const langs = c.langs && c.langs.length ? c.langs : ['ko'];
  return `<label class="f">${T('공식 모임명', 'Official name')}<input class="inp" id="c_off" value="${esc(c.official || '')}"></label>
  <label class="f">${T('모임 별명 (앱에 표시)', 'Nickname (shown in app)')}<input class="inp" id="c_nick" value="${esc(c.nick || '')}"></label>
  <div class="ddarow"><label class="f">${T('디스트릭트', 'District')}<input class="inp" id="c_dist" inputmode="numeric" value="${esc(S.draft.cdist ?? (c.district || '93'))}" data-act-change="cdist" placeholder="93"></label><div class="f"><div>${T('디비전', 'Division')}</div>${String(S.draft.cdist ?? (c.district || '93')) === '93' ? `<div class="seg" id="divseg" style="min-height:44px;align-items:center">${['A', 'B', 'C', 'D'].map(d => `<button type="button" class="${(S.draft.cdiv ?? (c.division || '')).toUpperCase() === d ? 'on' : ''}" data-act="divpick" data-v="${d}">${d}</button>`).join('')}</div><input type="hidden" id="c_div" value="${esc(S.draft.cdiv ?? (c.division || ''))}">` : `<input class="inp" id="c_div" maxlength="2" style="text-transform:uppercase" value="${esc(S.draft.cdiv ?? (c.division || ''))}" placeholder="G">`}</div><label class="f">${T('에어리어', 'Area')}<input class="inp" id="c_area" value="${esc(c.area || '')}" placeholder="14"></label></div>
  <div class="f" style="margin-top:22px"><div style="margin-bottom:8px">${T('클럽 언어', 'Club language')}</div><div class="lchks">${Object.keys(LANGS).map(l => `<button type="button" class="lchk ${langs.includes(l) ? 'on' : ''}" role="checkbox" aria-checked="${langs.includes(l)}" data-act="togglelang" data-l="${l}"><span class="flag" aria-hidden="true">${FLAG[l] || ''}</span>${T(LANGS[l][0], LANGS[l][1])}</button>`).join('')}</div></div>
  <div class="two"><label class="f">${T('모임 시작', 'Starts')}<input class="inp" type="time" id="c_start" value="${esc(c.start || '19:30')}"></label><label class="f">${T('모임 종료', 'Ends')}<input class="inp" type="time" id="c_end" value="${esc(c.end || '21:30')}"></label></div>
  ${(() => { const fm = S.draft.cfmt || c.format || 'offline'; const on = c.online || {}; const showOn = fm !== 'offline', showOff = fm !== 'online';
    return `<div class="row between" style="margin:22px 0 10px;gap:12px"><span class="small muted" style="flex:none">${T('모임 방식', 'Format')}</span><div class="seg" id="fmtseg" style="width:250px;max-width:70%">${[['offline', T('오프라인', 'In person')], ['online', T('온라인', 'Online')], ['hybrid', T('하이브리드', 'Hybrid')]].map(([k, l]) => `<button type="button" class="${fm === k ? 'on' : ''}" data-act="fmtpick" data-v="${k}">${l}</button>`).join('')}</div></div><input type="hidden" id="c_fmt" value="${fm}">
    ${showOn ? `<div class="fmtgrp"><div class="evhead">${T('온라인', 'Online')}</div><label class="f">${T('플랫폼', 'Platform')}<input class="inp" id="c_plat" value="${esc(on.platform || '')}" placeholder="Zoom, Google Meet"></label><label class="f">${T('참여 링크', 'Join link')}<input class="inp" id="c_olink" value="${esc(on.link || '')}" placeholder="https://"></label></div>` : `<input type="hidden" id="c_plat" value="${esc(on.platform || '')}"><input type="hidden" id="c_olink" value="${esc(on.link || '')}">`}
    ${showOff ? `<div class="evhead" style="margin-top:${showOn ? 8 : 0}px">${T('장소', 'Venue')}</div>` : ''}`; })()}
  <div class="${(S.draft.cfmt || c.format || 'offline') === 'online' ? 'hidden' : ''}"><label class="f">${T('이름', 'Name')}<input class="inp" id="c_venue" value="${esc(c.venue || '')}"></label>
  <label class="f">${T('주소', 'Address')}<input class="inp" id="c_addr" value="${esc(c.address || '')}"></label>
  ${String(S.draft.cdist ?? (c.district || '93')) === '93' ? `<label class="f"><span class="row"><img src="assets/naver-map.png" width="18" height="18" alt="">${T('네이버 지도 링크', 'Naver Map link')}</span><input class="inp" id="c_naver" value="${esc((c.maps || {}).naver || '')}"></label>
  <label class="f"><span class="row"><img src="assets/kakao-map.png" width="18" height="18" alt="">${T('카카오맵 링크', 'Kakao Map link')}</span><input class="inp" id="c_kakao" value="${esc((c.maps || {}).kakao || '')}"></label>` : `<input type="hidden" id="c_naver" value="${esc((c.maps || {}).naver || '')}"><input type="hidden" id="c_kakao" value="${esc((c.maps || {}).kakao || '')}">`}
  <label class="f"><span class="row"><img src="assets/google-maps.png" width="18" height="18" alt="">${T('Google 지도 링크', 'Google Maps link')}</span><input class="inp" id="c_google" value="${esc((c.maps || {}).google || '')}"></label></div>`;
}
function readClubFields(base) {
  const langs = S.draft.langs || base.langs || ['ko'];
  return { official: val('c_off'), nick: val('c_nick') || val('c_off'), district: (val('c_dist') || '93').replace(/\D/g, '') || '93', division: val('c_div').toUpperCase(), area: val('c_area'), langs, start: val('c_start') || '19:30', end: val('c_end') || '21:30', format: val('c_fmt') || 'offline', online: { platform: val('c_plat'), link: /^https?:\/\//.test(val('c_olink')) ? val('c_olink') : '' }, venue: val('c_venue'), address: val('c_addr'), maps: { naver: val('c_naver'), kakao: val('c_kakao'), google: val('c_google') } };
}

/* ================= home ================= */
function vHome() {
  const c = S.curClub && myClubIds().includes(S.curClub) ? S.curClub : (S.curClub = myClubIds()[0]);
  const m = nextMeeting(c), off = isOfficer(c);
  const next = c ? inClubLang(c, () => homeNext(c, m, off)) : '';
  const ids = myClubIds();
  const sw = ids.length > 1 ? `<div class="seg hclubs">${ids.map(id => `<button class="${id === c ? 'on' : ''}" data-act="club" data-c="${id}" aria-pressed="${id === c}">${esc(clubName(id))}</button>`).join('')}</div>` : '';
  // headline that nudges the next useful action
  let cta = null;
  const lastMine = c ? meetingsOf(c).filter(x => x.status === 'final' && x.date <= todayStr() && x.date >= ymd(new Date(Date.now() - 21 * 864e5)) && myRolesIn(c, x).length).sort((a, b) => b.date.localeCompare(a.date))[0] : null;
  if (lastMine && !S.refl[c + '_' + lastMine.id]) cta = { t: T('지난 모임 회고는 해보셨나요?', 'Reflected on your last meeting?'), act: 'openreflect', m: lastMine.id };
  else if (m && m.status !== 'final' && !myRolesIn(c, m).length) cta = { t: T('다음 모임 역할을 골라 보세요!', 'Pick a role for the next meeting!'), act: 'openreserve', m: m.id };
  else if (m && myRolesIn(c, m).length) cta = { t: T(`${roleName(myRolesIn(c, m)[0], m)} 준비는 잘 되고 있나요?`, `How’s your ${roleName(myRolesIn(c, m)[0], m)} prep going?`), act: 'openreserve', m: m.id };
  const go = cta ? { openreflect: T('회고하러 가기', 'Reflect now'), openreserve: myRolesIn(c, m || {}).length ? T('준비하러 가기', 'Get ready') : T('역할 고르러 가기', 'Pick a role') }[cta.act] : '';
  const head = `<div class="hhead"><div class="row between" style="gap:16px;align-items:center"><h1 class="ell" style="font-size:var(--f20);min-width:0"><span class="hname">${T(`안녕하세요, ${esc(S.me.name)}님 👋`, `Hello, ${esc(S.me.name)} 👋`)}</span> <span class="hment">${cta ? cta.t : T('오늘도 한 걸음 더!', 'One step further today!')}</span></h1>${cta ? `<button class="hlink" data-act="${cta.act}" data-c="${c}" data-m="${cta.m}">${go}</button>` : ''}</div></div>`;
  return `${reqBanner()}<div class="homegrid">${head}<div class="hleft">${next.replace('<!--SW-->', sw)}${pathNextCard()}</div><div class="hright"><div class="hcal">${c ? homeCalendar() : ''}</div>${roleMixCard(true)}</div></div>`;
}
function homeNext(c, m, off) {
  let next;
  if (!m) next = `<div class="card hnext"><!--SW--><h2>${T('다음 모임', 'Next meeting')}</h2><div class="empty-state">${T('등록된 다음 모임이 없어요.', 'No upcoming meeting yet.')}${off ? `<div style="margin-top:12px"><button class="btn" data-act="addmeeting" data-c="${c}">${T('모임 등록하기', 'Add a meeting')}</button></div>` : `<div class="xs" style="margin-top:6px">${T('운영진이 다음 모임을 등록하면 역할을 예약할 수 있어요.', 'You can book once an officer adds the next meeting.')}</div>`}</div></div>`;
  else {
    const mine = myRolesIn(c, m);
    const wodWarn = mine.includes('gram') && !m.wod;
    const keys = roleKeysOf(m); const open = keys.filter(k => !(m.roles && m.roles[k])).length;
    next = `<div class="card hnext"><div class="hnhead"><div class="hnlabel hnl-out">${T('다음 모임', 'Next meeting')}</div><!--SW--></div><div class="hnextgrid"><div class="hinfo"><div class="hnlabel hnl-in">${T('다음 모임', 'Next meeting')}</div><div class="hwhen"><h1 class="blue hdate">${dateBig(m.date)}</h1><div class="small muted">${esc(fmtRange(m.start, m.end))}${m.status === 'final' ? ` <span class="tag gray">${T('확정됨', 'Finalized')}</span>` : ''}</div></div></div>
    <div class="hmine"><div class="hrolebox"><span class="small muted">${T('내가 맡은 역할', 'My role')}</span><b class="${mine.length ? 'blue' : ''}">${mine.length ? esc(mine.map(k => roleName(k, m)).join(', ')) : T('아직 없어요', 'None yet')}</b>${wodWarn ? `<span class="tag red" style="margin-top:4px">${T('오늘의 단어 미정', 'WOD not set')}</span>` : ''}</div>${homeCta(c, m, mine, open)}</div></div></div>
    <div class="card"><div class="row between wrap" style="margin-bottom:12px"><h2 class="blue orttl">${T('빈 역할', 'Open roles')}</h2><div class="row end" style="gap:8px">${off ? `<button class="ibtn tool" data-act="copytext" data-c="${c}" data-m="${m.id}" aria-label="${T('텍스트 반출', 'Copy text')}" title="${T('텍스트 반출', 'Copy text')}">${IC.copy}</button><button class="ibtn tool" data-act="openpaste" data-c="${c}" data-m="${m.id}" aria-label="${T('텍스트로 입력', 'Paste text')}" title="${T('텍스트로 입력', 'Paste text')}">${IC.paste}</button><button class="ibtn tool red bigico" data-act="openreserve" data-c="${c}" data-m="${m.id}" aria-label="${T('역할 예약하기', 'Book roles')}" title="${T('역할 예약하기', 'Book roles')}">${IC.pen}</button>` : ''}<button class="ibtn tool red" data-act="openexport" data-c="${c}" data-m="${m.id}" aria-label="${T('아젠다 보기', 'Agenda')}" title="${T('아젠다 보기', 'Agenda')}">${IC.agenda}</button></div></div>
    <div class="slots">${[['tm', 'ge', ...leaderKeys(m)], ['sp1', 'sp2', 'sp3'], ['ev1', 'ev2', 'ev3'], ['timer', 'gram', 'ah']].map((r, i, a) => `<div class="grid3" style="${i < a.length - 1 ? 'margin-bottom:8px' : ''}">${r.map(k => slot(c, m, k)).join('')}</div>`).join('')}</div>
    <div class="row wrap between xs muted" style="gap:8px 12px;margin-top:10px"><span style="font-weight:600">${T('눌러서 예약 & 취소', 'Tap to book & cancel')}</span><span class="row wrap" style="gap:8px 12px"><span class="row" style="gap:4px"><i style="width:10px;height:10px;border-radius:4px;background:#fff;box-shadow:0 0 0 1px #EBEBEB;display:inline-block"></i>${T('빈 역할', 'Open')}</span><span class="row" style="gap:4px"><i style="width:10px;height:10px;border-radius:4px;background:#F8F6F7;display:inline-block"></i>${T('예약됨', 'Booked')}</span><span class="row" style="gap:4px"><i style="width:10px;height:10px;border-radius:4px;background:#8D0801;display:inline-block"></i>${T('내 역할', 'Mine')}</span></span></div></div>`;
  }
  return next;
}
function homeCta(c, m, mine, open) {
  if (m.status === 'final') return '';
  const btn = (label, act, extra = '') => `<button class="btn red block" style="margin-top:12px" data-act="${act}" data-c="${c}" data-m="${m.id}" ${extra}>${label}</button>`;
  const order = ['tm', 'gram', 'sp1', 'sp2', 'sp3', 'ge', 'ev1', 'ev2', 'ev3', 'ttm', 'dsm', 'dbm', 'timer', 'ah'];
  const k = order.find(x => mine.includes(x)) || mine.find(x => String(x).startsWith('cs'));
  if (!k) return open ? btn(T(`빈 역할 ${open}개 중 하나 예약하기`, `Book one of ${open} open roles`), 'openreserve') : btn(T('전체 역할 보기', 'See all roles'), 'openreserve');
  const t = roleType(k), e = m.roles[k] || {};
  if (k === 'tm') return !m.theme ? btn(T('테마 정하기', 'Set the theme'), 'editfield', 'data-f="themeq"') : !m.tq ? btn(T('테마 질문 정하기', 'Set the Theme Question'), 'editfield', 'data-f="themeq"') : btn(T('발표자 소개 준비하기', 'Prepare speaker intros'), 'openreserve');
  if (k === 'gram') return !m.wod ? btn(T('오늘의 단어 정하기', 'Choose the WOD'), 'editfield', 'data-f="wod"') : btn(T('오늘의 단어 다듬기', 'Polish the WOD'), 'editfield', 'data-f="wod"');
  if (t === 'sp') return btn(e.title ? T('연설 정보 확인하기', 'Review my speech details') : T('연설 정보 입력하기', 'Add my speech details'), 'book', `data-k="${k}"`);
  if (t === 'ev') return btn(T('담당 발표자의 목표 확인하기', "Check my speaker's goals"), 'openreserve');
  if (k === 'ge') return btn(T('평가팀 확인하기', 'Check my evaluation team'), 'openreserve');
  if (k === 'timer') return btn(T('연설 시간 기준 확인하기', 'Check speech time limits'), 'openreserve');
  if (k === 'ah') return btn(T('내 역할 확인하기', 'Review my role'), 'openreserve');
  return btn(m.theme ? T(`테마 "${m.theme}"로 질문 준비하기`, `Prepare topics for "${m.theme}"`) : T('세션 질문 준비하기', 'Prepare your session'), 'openreserve');
}
function slotName(k, m) { if (!S.biLang) return esc(roleName(k, m)).replace(/^Toastmaster$/, 'Toast<br class="mbr">master').replace(/^General Evaluator$/, 'General <br class="mbr">Evaluator').replace(/^Table Topics Master$/, 'Table Topics <br class="mbr">Master'); const keep = S.biLang; S.biLang = false; const L = S.lang; S.lang = 'ko'; const ko = roleName(k, m); S.lang = 'en'; const en = roleName(k, m); S.lang = L; S.biLang = keep; return ko === en ? esc(ko) : `${esc(ko)}<br><span style="font-weight:400">${esc(en)}</span>`; }
function slot(c, m, k) {
  const e = m.roles && m.roles[k];
  const locked = m.status === 'final';
  if (!e) return `<button class="slot empty" ${locked ? 'disabled' : ''} data-act="book" data-c="${c}" data-m="${m.id}" data-k="${k}"><span class="sr">${slotName(k, m)}</span><b>${T('예약 가능', 'Open')}</b></button>`;
  if (isMine(c, e)) return `<button class="slot mine" ${locked ? 'disabled' : ''} data-act="cancelask" data-c="${c}" data-m="${m.id}" data-k="${k}"><span class="sr">${slotName(k, m)}</span><b class="ell" style="max-width:100%">${esc(memberName(c, e))}</b></button>`;
  return `<div class="slot"><span class="sr">${slotName(k, m)}</span><b class="ell" style="max-width:100%">${esc(memberName(c, e))}</b></div>`;
}

/* ================= role composition (radar) ================= */
// all: records to draw (default mine); bare: just the chart, for the officer member card
/* home (wide screens): what is left on the Pathways checklist at the current level */
function pathNextCard() {
  if (!S.me) return '';
  const pr = pathwaysProgress(); const lv0 = Number(S.me.level || 1);
  let lv = lv0; while (pr[lv] && pr[lv].every(x => x.done) && pr[lv + 1]) lv++;
  const items = pr[lv] || []; const left = items.filter(x => !x.done); const done = items.length - left.length;
  const body = !items.length ? `<p class="small muted" style="margin:0">${T('이 레벨에는 정해진 필수 역할이 없어요.', 'No required roles at this level.')}</p>`
    : !left.length ? `<p class="small" style="margin:0;color:#0C0C0C">${T(`레벨 ${lv} 필수 역할을 모두 마쳤어요 🎉`, `All level ${lv} roles done 🎉`)}</p>`
    : `<div class="list nolines pwl">${left.map(x => `<div class="li"><span class="check off"></span><div class="grow pwtext"><b class="small">${esc(T(x.rq.ko, x.rq.en))}</b>${x.rq.manual ? `<div class="xs muted">${T('발표했다면 기록에서 체크해요', 'Tick it in Log when done')}</div>` : ''}</div></div>`).join('')}</div>`;
  return `<div class="card pathnext"><div class="row between" style="gap:12px;margin-bottom:10px"><div class="row" style="gap:10px;min-width:0"><h2>${T('다음 패스웨이 단계', 'Next Pathways step')}</h2><span class="tag gray">${T('레벨', 'Level')} ${lv} (${done}/${items.length})</span></div><button class="btn sec sm" data-act="go" data-v="log" data-t="path">${T('패스웨이 보기', 'See Pathways')}</button></div>${body}${lv !== lv0 ? `<p class="xs muted" style="margin:10px 0 0">${T(`레벨 ${lv0} 필수 역할은 끝났어요. 프로필의 현재 레벨을 바꿔 주세요.`, `Level ${lv0} is done. Update your level in your profile.`)}</p>` : ''}</div>`;
}
function roleMixCard(home, all, bare, key) {
  // home / officer cards compare two half-years that slide with the calendar:
  // Jul–Dec shows this year's Jan–Jun vs Jul–Dec; Jan–Jun shows last year's Jul–Dec vs this year's Jan–Jun.
  const Y = Number(todayStr().slice(0, 4)), Mo = Number(todayStr().slice(5, 7));
  let A, B, la, lb;
  if (home || bare) {
    if (Mo <= 6) { A = [`${Y - 1}-07-01`, `${Y - 1}-12-31`]; B = [`${Y}-01-01`, `${Y}-06-30`]; la = `${Y - 1}.7–12`; lb = `${Y}.1–6`; }
    else { A = [`${Y}-01-01`, `${Y}-06-30`]; B = [`${Y}-07-01`, `${Y}-12-31`]; la = '1–6'; lb = '7–12'; }
  } else { const y = yrKey(); A = [`${y}-01-01`, `${y}-06-30`]; B = [`${y}-07-01`, `${y}-12-31`]; la = '1–6'; lb = '7–12'; }
  const byWindow = !!(home || bare || yrKey());
  const inR = (d, r) => d >= r[0] && d <= r[1];
  const all2 = all || myRecords();
  const rec = byWindow ? all2.filter(r => inR(r.date, A) || inR(r.date, B)) : all2;
  const h1 = {}, h2 = {}; RADAR_TYPES.forEach(t => { h1[t] = 0; h2[t] = 0; });
  for (const r of rec) { const t = r.type === 'tts' ? null : r.type; if (!t) continue; ((byWindow ? inR(r.date, A) : Number(r.date.slice(5, 7)) <= 6) ? h1 : h2)[t]++; }
  const total = rec.length;
  const max = Math.max(2, ...RADAR_TYPES.map(t => Math.max(h1[t], h2[t])));
  const cx = 190, cy = 150, R = 96, N = RADAR_TYPES.length; const RL = { tm: ['진행자', 'Toastmaster'], ge: ['총평가자', 'General\nEvaluator'], ttm: ['주제 질문 진행', 'Topics Master'], sp: ['발표자', 'Speaker'], ev: ['평가자', 'Evaluator'], timer: ['시간지기', 'Timer'], gram: ['어법지기', 'Grammarian'], ah: ['어지기', 'Ah-Counter'] };
  const pt = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / N; return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v]; };
  let g = '';
  for (const lv of [0.25, 0.5, 0.75, 1]) g += `<polygon points="${RADAR_TYPES.map((_, i) => pt(i, lv).join(',')).join(' ')}" fill="none" stroke="#EBEBEB"/>`;
  RADAR_TYPES.forEach((t, i) => { const [x, y] = pt(i, 1); g += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#EBEBEB"/>`; const [lx, ly] = pt(i, 1.2); g += `<text x="${lx}" y="${ly}" font-size="11" font-weight="600" fill="#0C0C0C" text-anchor="${Math.abs(lx - cx) < 8 ? 'middle' : lx < cx ? 'end' : 'start'}" dominant-baseline="middle">${(() => { const ln = T(RL[t][0], RL[t][1]).split('\n'); return ln.length < 2 ? esc(ln[0]) : ln.map((w, j) => `<tspan x="${lx}" dy="${j ? '1.2em' : '-0.6em'}">${esc(w)}</tspan>`).join(''); })()}</text>`; });
  const poly = (d, fill, stroke) => `<polygon points="${RADAR_TYPES.map((t, i) => pt(i, d[t] / max).join(',')).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>`;
  const seen = S._rmSeen && S._rmSeen.v === S.view + '/' + (S.sub || '') ? S._rmSeen : (S._rmSeen = { v: S.view + '/' + (S.sub || ''), k: new Set() });
  const akey = (home ? 'h' : bare ? 'm' : 's') + ':' + (key || 'me') + ':' + (S.year || '');
  const anim = !seen.k.has(akey); // marked as seen once it scrolls into view (afterRender)
  const gp = (html, i) => `<g class="${anim ? 'rgrow' : ''}" style="transform-origin:${cx}px ${cy}px;animation-delay:${(0.02 + i * 0.4).toFixed(2)}s">${html}</g>`;
  g += gp(poly(h1, 'rgba(127,151,172,.45)', 'none'), 0) + gp(poly(h2, 'rgba(141,8,1,.32)', 'none'), 1); // previous half: light navy, current half: red, no outlines
  const q = {}; RADAR_TYPES.forEach(t => { q[t] = [0, 0, 0, 0]; }); for (const r of rec) if (q[r.type]) q[r.type][Math.floor((Number(r.date.slice(5, 7)) - 1) / 3)]++;
  RADAR_TYPES.forEach((t, i) => { const [x, y] = pt(i, 1); const [lx, ly] = pt(i, 1.2); const tip = `${T(RL[t][0], RL[t][1]).replace('\n', ' ')}|${T('총', 'Total')} ${q[t].reduce((a, b) => a + b, 0)}|${q[t].map((v, j) => `Q${j + 1} ${v}`).join(',')}`; g += `<g class="rtip" data-tip="${esc(tip)}" style="cursor:pointer"><line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="transparent" stroke-width="22"/><circle cx="${lx}" cy="${ly}" r="26" fill="transparent"/></g>`; });
  if (bare) { const bl = `<div class="row xs muted" style="gap:12px;justify-content:flex-end;flex-wrap:wrap;font-weight:400">`; const parts = [bl + `<span>${T(`역할 ${total}회`, `${total} roles`)}</span><span class="row" style="gap:4px"><i style="width:10px;height:10px;border-radius:4px;background:#7F97AC;display:inline-block"></i>${la}</span><span class="row" style="gap:4px"><i style="width:10px;height:10px;border-radius:4px;background:#8D0801;display:inline-block"></i>${lb}</span></div>`, `<div class="rmw ${anim ? 'rmwait' : ''}" data-rmkey="${esc(akey)}" style="position:relative"><svg viewBox="0 0 380 300" width="100%" style="max-width:380px;display:block;margin:0 auto">${g}</svg><div class="tipbox" hidden></div></div>`]; return bare === 'parts' ? parts : parts.join(''); }
  const done = RADAR_TYPES.map(t => [t, h1[t] + h2[t]]).sort((a, b) => a[1] - b[1]);
  const least = done[0];
  const leg = cls => `<div class="${cls} row xs muted" style="gap:12px;justify-content:flex-end"><span class="row" style="gap:4px"><i style="width:10px;height:10px;border-radius:4px;background:#7F97AC;display:inline-block"></i>${la}</span><span class="row" style="gap:4px"><i style="width:10px;height:10px;border-radius:4px;background:#8D0801;display:inline-block"></i>${lb}</span></div>`;
  return `<div class="card"><div class="row between" style="margin-bottom:6px;gap:12px"><h2>${T('역할 구성', 'Role mix')}</h2><div class="row" style="gap:12px">${home ? leg('mixleg wide') : leg('')}${home ? `<button class="btn sec sm" data-act="go" data-v="summary">${T('결산 전체 보기', 'Full summary')}</button>` : ''}</div></div>
  ${home ? leg('mixleg narrow') : ''}
  <div class="rmw ${anim ? 'rmwait' : ''}" data-rmkey="${esc(akey)}" style="position:relative"><svg viewBox="0 0 380 300" width="100%" style="max-width:420px;display:block;margin:0 auto">${g}</svg><div class="tipbox" hidden></div></div>
  ${total ? '' : `<p class="xs muted" style="text-align:center;margin:0">${T('모임이 확정되면 맡은 역할이 여기에 쌓여요.', 'Roles appear here once meetings are finalized.')}</p>`}
  ${home && least ? `<div class="infobox" style="margin-top:12px;flex-direction:row;align-items:center;gap:12px"><div class="grow"><b class="blue small">${(Mo <= 6 ? T(`${typeName(least[0])}는 최근 1년 동안 ${least[1]}회예요`, `${typeName(least[0])}: ${least[1]} in the past year`) : T(`${typeName(least[0])}는 올해 ${least[1]}회예요`, `${typeName(least[0])}: ${least[1]} this year`))}</b><div class="xs muted" style="margin-top:2px">${T('다음 모임에서 맡아보면 역할 구성이 더 고르게 돼요.', 'Try it next time to balance your roles.')}</div></div><button class="btn red sm" style="flex:none" data-act="go" data-v="meetings">${T('예약하러 가기', 'Book a role')}</button></div>` : ''}</div>`;
}

/* ================= meetings (calendar) ================= */
function homeCalendar() { S._calOnly = true; try { return vMeetings(); } finally { S._calOnly = false; } }
/* meetings filter: "My clubs" plus any districts / divisions / areas, all multi-select */
const mfOf = () => { const f = S.mf || (S.mf = { mine: true, d: [], v: [], r: [], a: [] }); if (!f.r) f.r = []; return f; };
const mfAny = f => !!f.d.length;
const mfCount = () => { const f = mfOf(); return f.d.length + f.v.length + f.r.length + f.a.length; };
const mfIsDefault = () => { const f = mfOf(); return f.mine && !mfCount(); };
const geoOfClub = c => { const cl = S.clubs[c] || {}; const v = String(cl.division || '').toUpperCase(); return { d: String(cl.district || '93'), v, r: String(cl.region || ''), a: areaCode(v, cl.area) }; };
const geoOfEvent = e => { const v = String(e.division || '').toUpperCase(); return { d: String(e.district || '93'), v, r: String(e.region || ''), a: areaCode(v, e.area) }; };
/* each district is filtered on its own: no divisions / areas picked for it means the whole district */
const mfIn = (list, d) => list.filter(x => x.split('|')[0] === d);
function geoPass(g, f) {
  if (!f.d.includes(g.d)) return false;
  const vs = mfIn(f.v, g.d), rs = mfIn(f.r, g.d), as = mfIn(f.a, g.d);
  return (!vs.length || vs.includes(g.d + '|' + g.v)) && (!as.length || as.includes(g.d + '|' + g.a));
}
function mfEvent(e) { const f = mfOf(), g = geoOfEvent(e); if (f.mine && myDists().includes(g.d)) return true; if (mfAny(f)) return geoPass(g, f); return !f.mine; }
function mfMeeting(m) { const f = mfOf(); if (f.mine || !mfAny(f)) return true; return geoPass(geoOfClub(m.club), f); }
const mfGeos = () => [...myClubIds().map(geoOfClub), ...Object.values(S.events).map(geoOfEvent)];
const natSort = (a, b) => a.localeCompare(b, undefined, { numeric: true });
function mfDivs(d) { return [...new Set([...Object.keys(TM_GEO[d] || {}), ...mfGeos().filter(g => g.d === d && g.v).map(g => g.v)])].sort(natSort).map(v => d + '|' + v); }
function mfRegions(d) { const vs = mfIn(mfOf().v, d); return [...new Set(mfGeos().filter(g => g.d === d && g.r && (!vs.length || vs.includes(d + '|' + g.v))).map(g => g.r))].sort(natSort).map(r => d + '|' + r); }
function mfAreas(d) { const f = mfOf(), vs = mfIn(f.v, d), okV = v => !vs.length || vs.includes(d + '|' + v); const official = Object.entries(TM_GEO[d] || {}).filter(([v]) => okV(v)).flatMap(([v, l]) => l.map(n => v + n)); return [...new Set([...official, ...mfGeos().filter(g => g.d === d && g.a && okV(g.v)).map(g => g.a)])].sort(natSort).map(a => d + '|' + a); }
function mfPrune() { const f = mfOf(); f.v = f.v.filter(x => f.d.includes(x.split('|')[0])); f.r = f.r.filter(x => f.d.includes(x.split('|')[0]) && mfRegions(x.split('|')[0]).includes(x)); f.a = f.a.filter(x => f.d.includes(x.split('|')[0]) && mfAreas(x.split('|')[0]).includes(x)); if (S._mfFocus && !DIST_LIST.some(r => r[0] === S._mfFocus)) S._mfFocus = null; }
const distLabelFull = d => `District ${d} ${distCountry(d)}`.trim();
function meetingFilterSheet() {
  const f = mfOf(), wide = window.matchMedia('(min-width:900px)').matches;
  const opt = (k, x, label, extra = '', act = 'mftoggle') => { const on = f[k].includes(x); return `<button type="button" class="mfopt ${on ? 'on' : ''} ${extra}" role="checkbox" aria-checked="${on}" data-act="${act}" data-k="${k}" data-v="${esc(x)}"><span class="check ${on ? 'on' : 'off'}">${on ? IC.ok : ''}</span><span class="grow">${label}</span></button>`; };
  const dOpt = r => opt('d', r[0], `<span class="mfflag flag">${r[1]}</span>${r[0]} <span class="muted">${esc(T(r[2], r[3]))}</span>`, wide && S._mfFocus === r[0] ? 'focus' : '', wide ? 'mfdrow' : 'mftoggle');
  const tail = x => esc(x.split('|')[1]);
  const lvOpt = k => x => opt(k, x, tail(x));
  const empty = t => `<p class="xs muted mfempty">${t}</p>`;
  const none = T('아직 없어요', 'None yet');
  const LV = [['v', T('디비전', 'Division'), mfDivs], ['a', T('에어리어', 'Area'), mfAreas]];
  const head = `<div class="row between" style="gap:8px"><h2>${T('필터', 'Filter')}</h2><div class="row" style="gap:8px"><button type="button" class="mfmine ${f.mine ? 'on' : ''}" role="checkbox" aria-checked="${f.mine}" data-act="mfmine">${T('내 클럽', 'My clubs')}</button><button class="ibtn" style="background:#F8F6F7;width:36px;height:36px" data-act="closesheet" aria-label="${T('닫기', 'Close')}">✕</button></div></div>`;
  const foot = `<div class="mffoot"><button class="btn sec" data-act="mfreset">${T('처음 설정으로', 'Reset')}</button><button class="btn" data-act="closesheet">${T('완료', 'Done')}</button></div>`;
  const chip = (k, x, l) => `<button type="button" class="mfchip" data-act="mftoggle" data-k="${k}" data-v="${esc(x)}" aria-label="${T('빼기', 'Remove')} ${esc(l)}">${l}<span aria-hidden="true">✕</span></button>`;
  // one row per district: 93 > A > R1 > 14
  const pickedRow = d => { const parts = [chip('d', d, `<span class="flag">${distFlag(d)}</span>${d}`), ...LV.map(([k]) => [k, mfIn(f[k], d)]).filter(([, l]) => l.length).map(([k, l]) => l.map(x => chip(k, x, tail(x))).join(''))]; return `<div class="mfprow">${parts.join('<span class="mfgt" aria-hidden="true">›</span>')}</div>`; };
  const picked = `<div class="mfpicked"><div class="goalttl">${T('선택한 조건', 'Selected')}</div>${f.d.length ? f.d.map(pickedRow).join('') : `<p class="xs muted" style="margin:6px 0 0">${f.mine ? T('내 클럽 기준으로 보여요', 'Showing my clubs') : T('전체 행사를 보여요', 'Showing all events')}</p>`}</div>`;
  if (wide) {
    // columns like a job-site region picker: district, then that district's division, region and area
    const fd = S._mfFocus && f.d.includes(S._mfFocus) ? S._mfFocus : f.d[f.d.length - 1]; S._mfFocus = fd || null;
    const col = ([k, title, fn]) => { const l = fd ? fn(fd) : []; return `<div class="mfcol"><div class="mfch">${title}${fd ? ` <span class="muted">${fd}</span>` : ''}</div><div class="mfcl">${!fd ? empty(T('디스트릭트를 고르면 나와요', 'Pick a district first')) : l.length ? l.map(lvOpt(k)).join('') : empty(none)}</div></div>`; };
    return `<div class="mfwide">${head}
    <div class="mfcols"><div class="mfcol"><div class="mfch">${T('디스트릭트', 'District')}</div><div class="mfcl">${DIST_LIST.map(dOpt).join('')}</div></div>${LV.map(col).join('')}</div>${picked}${foot}</div>`;
  }
  // phones: districts first; each picked district opens its own lists
  const dd = (key, title, sum, list) => { const open = S._mfOpen === key; return `<div class="mfsec"><div class="goalttl" style="margin-bottom:8px">${title}</div><button type="button" class="mfsel ${open ? 'open' : ''} ${sum ? 'has' : ''}" data-act="mfdd" data-k="${key}" aria-expanded="${open}"><span class="mfsum">${esc(sum || T('전체', 'All'))}</span><svg class="mfcar" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}"/></svg></button>${open ? `<div class="mflist">${list}</div>` : ''}</div>`; };
  const dSum = f.d.map(d => (flagsOn() ? distFlag(d) + ' ' : '') + d).join(', ');
  const fold = S._mfFold || (S._mfFold = {});
  const per = f.d.map(d => `<div class="mfdist ${fold[d] ? 'folded' : ''}"><div class="mfdh"><span class="mfflag flag">${distFlag(d)}</span>${d} <span class="muted">${esc(distCountry(d))}</span><span class="grow"></span><button type="button" class="fbtn" style="background:#fff" data-act="mffold" data-v="${d}" aria-expanded="${!fold[d]}" aria-label="${fold[d] ? T('펼치기', 'Expand') : T('접기', 'Collapse')}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${fold[d] ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'}"/></svg></button></div>
    ${fold[d] ? '' : LV.map(([k, title, fn]) => { const l = fn(d); return dd(k + ':' + d, title, mfIn(f[k], d).map(x => x.split('|')[1]).join(', '), l.length ? l.map(lvOpt(k)).join('') : empty(none)); }).join('')}</div>`).join('');
  return `${head}<p class="xs muted" style="margin:6px 0 4px">${T('디스트릭트를 고르면 그 디스트릭트의 디비전과 에어리어를 고를 수 있어요.', 'Pick a district to choose its divisions and areas.')}</p>
  ${dd('d', T('디스트릭트', 'District'), dSum, DIST_LIST.map(dOpt).join(''))}${per}${picked}${foot}`;
}
function vMeetings() {
  const now = new Date(); if (!S.calMonth) S.calMonth = [now.getFullYear(), now.getMonth()];
  const [y, mo] = S.calMonth; const first = new Date(y, mo, 1); const start = new Date(y, mo, 1 - first.getDay());
  const ids = myClubIds(); const colors = [['#0B3954', '#fff'], ['#BFD7EA', '#0B3954'], ['#F2DF74', '#0C0C0C'], ['#FBF6D9', '#5C4B00'], ['#F4E6E6', '#8D0801']];
  const byDate = {}; for (const m of allMyMeetings().filter(m => S._calOnly || mfMeeting(m))) (byDate[m.date] = byDate[m.date] || []).push(m);
  const evByDate = {}; for (const e of (S._calOnly ? myEvents('mine') : Object.values(S.events).filter(mfEvent))) for (const dd of evDays(e)) (evByDate[dd] = evByDate[dd] || []).push(e);
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i); const ds = ymd(d);
    if (i >= 35 && d.getMonth() !== mo) break;
    const blocks = (byDate[ds] || []).map(m => { const [bg, fg] = ds < todayStr() ? ['#F8F6F7', '#A1A1AA'] : colors[ids.indexOf(m.club) % colors.length]; const mv = isOfficer(m.club) && m.status !== 'final'; return `<button class="blk ${mv ? 'mv' : ''}" style="background:${bg};color:${fg}" data-act="meetingsheet" data-c="${m.club}" data-m="${m.id}">${esc(clubName(m.club))}</button>`; }).join('');
    const evs = evByDate[ds] || [];
    cells += `<div class="d ${d.getMonth() !== mo ? 'out' : ''}" data-act="daytap" data-d="${ds}"><span class="n ${ds === todayStr() ? 'today' : ''}" style="${d.getDay() === 0 && ds !== todayStr() ? 'color:#8D0801' : ''}">${d.getDate()}</span>${blocks}${evs.length ? `<button class="blk" style="background:#8D0801;color:#fff" data-act="eventsheet" data-e="${evs[0].id}" title="${esc(evs[0].title)}">${esc(evs[0].title)}</button>` : ''}</div>`;
  }
  const mKey = m => m.date + ' ' + (m.start || (S.clubs[m.club] || {}).start || '');
  const monthList = allMyMeetings().filter(m => m.date.startsWith(`${y}-${pad(mo + 1)}`) && (S._calOnly || mfMeeting(m))).sort((a, b) => mKey(a).localeCompare(mKey(b)));
  const anyOfficer = ids.some(isOfficer);
  const ym = `${y}-${pad(mo + 1)}`; const events = Object.values(S.events).filter(mfEvent).filter(e => evDays(e).some(dd => dd.startsWith(ym))).sort((a, b) => a.date.localeCompare(b.date));
  const calCard = `<div class="card" style="padding:16px 12px"><div class="row calhead${S._calOnly ? '' : ' calwrap'}" style="padding:0 8px 8px;gap:4px"><button class="calnav" data-act="cal" data-d="-1" aria-label="${T('이전 달', 'Previous month')}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><h2 class="calttl ${S.lang === 'en' ? 'en' : ''}">${S.lang === 'en' ? `${MON_EN[mo]} ${y}` : `${y}년 ${mo + 1}월`}</h2><button class="calnav" data-act="cal" data-d="1" aria-label="${T('다음 달', 'Next month')}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></button><span class="grow"></span>${(() => { const k = new Date(Date.now() + 9 * 3600e3); return S.calMonth[0] === k.getUTCFullYear() && S.calMonth[1] === k.getUTCMonth() ? '' : `<button class="btn sec sm" data-act="caltoday">${T('오늘', 'Today')}</button>`; })()}${S._calOnly ? '' : `<button class="ibtn tool mfbtn ${mfIsDefault() ? '' : 'on'}" data-act="mfopen" aria-label="${T('필터', 'Filter')}" title="${T('필터', 'Filter')}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>${mfCount() ? `<span class="mfbadge">${mfCount()}</span>` : ''}</button>`}${(S._calOnly ? isOfficer(S.curClub) : anyOfficer) ? `<button class="btn sec sm" data-act="addmeeting" data-c="${S.curClub || ids[0]}">${T('일정 추가 +', 'Add +')}</button>` : ''}</div>
  <div class="cal">${(S.lang === 'en' ? WD_EN : WD_KO).map((w, i) => `<div class="h" style="${i === 0 ? 'color:#8D0801' : ''}">${w}</div>`).join('')}${cells}</div>
  <div class="row wrap end xs muted" style="gap:12px;padding:8px 8px 0"><span class="row" style="gap:4px"><i style="width:10px;height:10px;border-radius:4px;background:#8D0801;display:inline-block"></i>${T('디스트릭트 행사', 'District Events')}</span></div></div>`;
  if (S._calOnly) return calCard;
  return `<div class="mgrid"><div class="mleft">${calCard}</div><div class="mright">
  <div class="card"><h2 style="margin-bottom:8px">${T('이번 달 모임', 'This month')}</h2><div class="list nolines monthlist">${monthList.length ? monthList.map(m => { const mine = myRolesIn(m.club, m); const past = m.date < todayStr(); return `<div class="li ${past ? 'pastrow' : ''}"><span class="dcol"><span class="dnum">${parseD(m.date).getMonth() + 1}/${parseD(m.date).getDate()}</span><br><b class="dwd">${(S.lang === 'en' ? WD_EN : WD_KO)[parseD(m.date).getDay()]}</b></span><button class="grow" style="border:0;background:none;text-align:left;cursor:pointer;padding:0;font:inherit;min-width:0;color:inherit" data-act="meetingsheet" data-c="${m.club}" data-m="${m.id}"><span class="row" style="gap:8px;min-width:0"><b class="ell" style="min-width:0">${esc(meetingLabel(m.club, m))}</b>${past ? '' : ddayTag(m.date)}</span></button>${past ? (mine.length ? `<span class="xs" style="flex:none;color:#A1A1AA;text-align:right">${esc(mine.map(k => roleName(k, m)).join(', '))}</span>` : '') : (mine.length ? `<button class="btn tint sm" data-act="openreserve" data-c="${m.club}" data-m="${m.id}">${esc(roleName(mine[0], m))}${IC.pen}</button>` : m.status !== 'final' ? `<button class="btn sm" data-act="openreserve" data-c="${m.club}" data-m="${m.id}">${T('역할 예약하기', 'Book a role')}</button>` : `<span class="xs muted" style="flex:none">${T('완료', 'Completed')}</span>`)}</div>`; }).join('') : `<div class="empty-state">${T('이번 달에는 모임이 없어요.', 'No meetings this month.')}</div>`}</div></div>
  <div class="card" style="padding:0;overflow:hidden"><div class="row between" style="background:#8D0801;color:#fff;padding:16px 20px"><h2 style="color:#fff">${T('디스트릭트 행사', 'District Events')}</h2>${S.uid ? `<button class="btn sec sm" data-act="addevent">${T('행사 추가 +', 'Add +')}</button>` : ''}</div><div class="list" style="padding:4px 20px 8px">${events.length ? events.map(e => { const past = (e.endDate || e.date) < todayStr(); return `<div class="li ${past ? 'pastrow' : ''}"><span class="dcol"><span class="dnum">${parseD(e.date).getMonth() + 1}/${parseD(e.date).getDate()}</span><br><b style="color:#0C0C0C">${(S.lang === 'en' ? WD_EN : WD_KO)[parseD(e.date).getDay()]}</b></span><div class="grow row" style="gap:8px;min-width:0"><span class="tag gray" style="flex:none">${esc('D' + String(e.district || '93') + (e.division || e.area ? ' ' + String(e.division || '').toUpperCase() + String(e.area || '') : ''))}</span><b class="ell" style="min-width:0">${esc(e.title)}</b>${past ? '' : ddayTag(e.date)}</div>${e.link && !past ? `<a class="btn sm" href="${esc(e.link)}" target="_blank" rel="noopener">${T('신청하기', 'Sign up')}</a>` : ''}</div>`; }).join('') : `<div class="empty-state">${T('이 달에는 행사가 없어요.', 'No events this month.')}</div>`}</div></div></div></div>`;
}
function mapsHtml(club) {
  const mp = (club && club.maps) || {};
  const items = [['naver', 'naver-map', T('네이버 지도', 'Naver Map')], ['kakao', 'kakao-map', T('카카오맵', 'Kakao Map')], ['google', 'google-maps', T('Google 지도', 'Google Maps')]].filter(([k]) => mp[k]);
  return items.length ? `<div class="maps">${items.map(([k, img, l]) => `<a href="${esc(mp[k])}" target="_blank" rel="noopener" aria-label="${l}"><img src="assets/${img}.png" alt=""></a>`).join('')}</div>` : '';
}
function meetingSheet(c, mid) {
  return () => {
    const m = S.meetings[c] && S.meetings[c][mid]; if (!m) return `<div class="empty-state">${T('삭제된 모임이에요.', 'This meeting was deleted.')}</div>`;
    const club = S.clubs[c] || {}; const mine = myRolesIn(c, m); const off = isOfficer(c);
    const meM = myMember(c), absent = absentIds(m), iAbs = !!(meM && absent.includes(meM.id));
    const absBtn = meM && m.status !== 'final' && m.date >= todayStr() ? `<button class="btn sm ${iAbs ? 'absoff' : 'abson'}" style="height:36px;flex:none" data-act="absent" data-c="${c}" data-m="${m.id}" aria-pressed="${iAbs}">${iAbs ? T('불참 취소', 'Undo absence') : T('불참', 'Absent')}</button>` : '';
    const absNames = absent.map(id => ((S.members[c] || {})[id] || {}).name).filter(Boolean);
    const fmt = club.format || 'offline', onl = club.online || {};
    const missing = fmt === 'online' ? [!onl.link && T('참여 링크', 'join link')].filter(Boolean) : [!club.venue && T('장소', 'venue'), !club.address && T('주소', 'address')].filter(Boolean);
    return `<div class="row" style="gap:8px;align-items:flex-start"><div class="grow" style="min-width:0;align-self:center"><h1 class="ell" style="font-size:var(--f22)"><span class="blue" style="margin-right:8px">${m.no ? '#' + esc(m.no) : T('회차 미정', 'No. TBD')}</span>${esc(clubName(c))}</h1></div><div class="row wrap end" style="gap:8px;flex:none">${absBtn}${off ? `<button class="ibtn" style="background:#F4E6E6;color:#8D0801;width:36px;height:36px" data-act="delmeetingask" data-c="${c}" data-m="${m.id}" aria-label="${T('모임 삭제', 'Delete meeting')}" title="${T('모임 삭제', 'Delete meeting')}">${IC.trash}</button>` : ''}<button class="ibtn" style="background:#F8F6F7;width:36px;height:36px" data-act="closesheet" aria-label="${T('닫기', 'Close')}">✕</button></div></div>
    ${iAbs ? `<div class="warnbox" style="margin:14px 0 0"><b class="small red">${T('이 모임에 불참한다고 해놨어요.', "You've said you'll miss this meeting.")}</b>${mine.length ? `<span class="xs muted">${T('맡은 역할은 그대로예요. 필요하면 역할 예약 화면에서 취소해 주세요.', 'Your roles are unchanged. Cancel them on the roles page if needed.')}</span>` : ''}</div>` : ''}
    <div class="sgroups">
    <div class="sgroup"><div class="kv"><span>${T('모임 방식', 'Format')}</span><b>${({ offline: T('오프라인', 'In person'), online: T('온라인', 'Online'), hybrid: T('하이브리드', 'Hybrid') })[fmt] || T('오프라인', 'In person')}</b></div><div class="kv"><span>${T('날짜', 'Date')}</span><b>${esc(fmtDate(m.date, true))}</b></div>${m.start ? `<div class="kv"><span>${T('시간', 'Time')}</span><b>${esc(fmtRange(m.start, m.end))}</b></div>` : ''}</div>
    ${fmt !== 'offline' ? `<div class="sgroup"><div class="kv"><span>${T('온라인', 'Online')}</span><div class="row" style="gap:8px;min-width:0"><b class="ell grow" style="min-width:0">${esc(onl.platform || T('온라인 모임', 'Online meeting'))}</b>${onl.link ? `<a class="btn sm" href="${esc(onl.link)}" target="_blank" rel="noopener">${T('참여하기', 'Join')}</a>` : ''}</div></div></div>` : ''}
    ${fmt === 'online' ? '' : `<div class="sgroup"><div class="kv"><span>${T('장소', 'Venue')}</span><b class="ell">${esc(club.venue || '-')}</b></div><div class="kv"><span>${T('주소', 'Address')}</span><div class="row addrrow" style="gap:8px;min-width:0"><b class="addrtxt">${esc(club.address || '-')}</b><span class="row addricons" style="gap:8px">${club.address ? `<button class="ibtn" style="background:#F8F6F7;width:36px;height:36px" data-act="copyaddr" data-c="${c}" aria-label="${T('주소 복사', 'Copy address')}">${IC.copy}</button>` : ''}${mapsHtml(club)}</span></div></div></div>`}
    <div class="sgroup"><div class="kv"><span>${T('소속', 'District')}</span><b><span class="flag" aria-hidden="true">${distFlag(distOf(c))} </span>${esc(distOf(c))} ${esc(distCountry(distOf(c)))}</b></div></div>
    <div class="sgroup"><div class="hrolebox"><span class="small muted">${T('내가 맡은 역할', 'My role')}</span><b class="${mine.length ? 'blue' : ''}">${mine.length ? esc(mine.map(k => roleName(k, m)).join(', ')) : T('아직 없어요', 'None yet')}</b></div>${!mine.length && m.status !== 'final' && m.date >= todayStr() ? `<button class="btn red block" style="margin-top:8px" data-act="openreserve" data-c="${c}" data-m="${m.id}">${T('역할 예약하기', 'Book a role')}</button>` : ''}</div>
    </div>
    ${missing.length ? `<div class="warnbox" style="margin-bottom:10px"><span class="small red">${T(`${missing.join(', ')} 정보가 비어 있어요. 클럽 설정에서 채워 주세요.`, `Missing ${missing.join(' & ')}. Fill it in club settings.`)}</span></div>` : ''}
    ${mine.includes('gram') && !m.wod ? `<div class="warnbox" style="margin-bottom:10px"><b class="small red">${T('오늘의 단어를 아직 정하지 않았어요', 'Word of the Day is not set')}</b><span class="xs muted">${T('모임 전까지 정하면 아젠다에 자동으로 들어가요.', 'It goes into the agenda automatically.')}</span><div class="row end"><button class="btn sm" data-act="editfield" data-c="${c}" data-m="${m.id}" data-f="wod">${T('오늘의 단어 입력하기', 'Enter WOD')}</button></div></div>` : ''}
    
    ${m.date < todayStr() ? `<button class="btn block" style="margin-top:6px" data-act="openreflect" data-c="${c}" data-m="${m.id}">${T('오늘의 나 평가하기', 'Reflect on today')}</button>` : `<div class="two" style="margin-top:6px"><button class="btn sec" data-act="openreserve" data-c="${c}" data-m="${m.id}">${T('전체 역할 보기', 'All roles')}</button><button class="btn" data-act="openreflect" data-c="${c}" data-m="${m.id}">${T('오늘의 나 평가하기', 'Reflect on today')}</button></div>`}
    ${off ? `<div class="row wrap end" style="margin-top:14px"><button class="btn sec sm" data-act="editmeeting" data-c="${c}" data-m="${m.id}">${T('날짜 & 회차 수정', 'Edit date/no.')}</button><button class="btn sec sm" data-act="openpaste" data-c="${c}" data-m="${m.id}">${T('텍스트로 입력', 'Paste text')}</button><button class="btn sec sm" data-act="openexport" data-c="${c}" data-m="${m.id}">${T('아젠다', 'Agenda')}</button></div>` : ''}
    ${absNames.length ? `<div class="kv" style="margin-top:12px"><span>${T('불참자', 'Absent')}</span><div class="row wrap" style="gap:8px">${absNames.map(n => `<span class="tag abs">${esc(n)}</span>`).join('')}</div></div>` : ''}`;
  };
}

/* ================= reserve / roles page ================= */
const absentIds = m => Object.entries((m && m.absent) || {}).filter(([, v]) => v).map(([k]) => k);
function getM(c, mid) { return (S.meetings[c] || {})[mid] || null; }
function vReserve() {
  const { c, m: mid } = S.sub || {}; const m = getM(c, mid);
  if (!m) return topbar(T('역할', 'Roles'), '') + `<div class="card empty-state">${T('모임을 찾을 수 없어요.', 'Meeting not found.')}</div>`;
  const off = isOfficer(c), mine = myRolesIn(c, m), final = m.status === 'final', locked = final && !off;
  const canTheme = off || mine.includes('tm'), canWod = off || mine.includes('gram');
  const dnd = off && !locked; // officers drag names from the roster panel onto role rows
  const field = (f, label, can, sub) => `<div class="li"><div class="grow"><div class="xs blue" style="font-weight:600">${label}</div><div class="${m[f] ? '' : 'muted small'}">${m[f] ? esc(m[f]) : T('미정', 'TBD')}${sub && m[sub] ? `<span class="muted small">, ${esc(m[sub])}</span>` : ''}</div></div>${can && !locked ? `<button class="ibtn tool" data-act="editfield" data-c="${c}" data-m="${mid}" data-f="${f}" aria-label="${m[f] ? T('수정', 'Edit') : T('추가', 'Add')}" title="${m[f] ? T('수정', 'Edit') : T('추가', 'Add')}">${IC.pen}</button>` : ''}</div>`;
  const row = (k, label, plain) => {
    const e = m.roles && m.roles[k]; const sp = roleType(k) === 'sp';
    let right;
    if (!e) right = final ? `<span class="tag gray">${T('비어 있음', 'Open')}</span>` : `<button class="btn tint sm${dnd ? ' dtarget' : ''}" data-act="book" data-c="${c}" data-m="${mid}" data-k="${k}">${T('예약', 'Book')}</button>`;
    else if (isMine(c, e)) right = `<b class="small red${dnd ? ' dtarget dname' : ''}">${esc(memberName(c, e))}</b>${!final ? `<button class="btn red sm" data-act="cancelask" data-c="${c}" data-m="${mid}" data-k="${k}">${T('취소', 'Cancel')}</button>` : ''}`;
    else right = `<b class="small${dnd ? ' dtarget dname' : ''}">${esc(memberName(c, e))}</b>${e.mid ? '' : `<span class="tag gray">${T('게스트', 'Guest')}</span>`}`;
    const infoBtn = sp && e && ((isMine(c, e) && !final) || (off && !locked)) ? `<button class="btn sec sm" data-act="book" data-c="${c}" data-m="${mid}" data-k="${k}">${T('연설 정보', 'Speech info')}</button>` : '';
    // officers: names are dragged in from the roster panel; this slot lights up as the drop spot
    if (dnd && e && !isMine(c, e)) right += `<span class="dslot">${e && !isMine(c, e) ? `<button class="dclear" data-act="setrole" data-c="${c}" data-m="${mid}" data-k="${k}" data-id="" aria-label="${T('비우기', 'Clear')}">${IC.x}</button>` : ''}</span>`;
    const projLine = sp && e ? projText(e, true) : '';
    const sub = sp && e ? `<div class="xs muted" style="line-height:1.6">${[projLine ? esc(projLine) : T('[프로젝트 미정]', '[Project TBD]'), esc(e.title || T('[연설 제목 미정]', '[Title TBD]')), e.tmin ? `${e.tmin}–${e.tmax}${T('분', ' min')}` : T('[시간 미정]', '[Time TBD]')].join('<br>')}</div>` : '';
    return `<div class="${plain ? 'rrow' : 'li'}${dnd ? ' drop' : ''}" style="flex-wrap:wrap"${dnd ? ` data-drop="${k}" data-c="${c}" data-m="${mid}"` : ''}><div class="grow row" style="gap:8px"><span class="small">${esc(label || roleName(k, m))}</span>${infoBtn}</div><div class="row">${right}</div>${sub ? `<div style="flex-basis:100%;margin-top:-6px">${sub}</div>` : ''}</div>`;
  };
  const ses = sessionsOf(m);
  const has = t => ses.some(x => x.type === t);
  const sesLabel = x => x.type === 'tt' ? T('주제 질문 세션', 'Table Topics Session') : x.type === 'ds' ? T('토론 세션', 'Discussion Session') : x.type === 'db' ? T('디베이트 세션', 'Debate Session') : (x.title || T('세션', 'Session'));
  return `<div class="top rsvtop"><button class="back" data-act="back" aria-label="${T('뒤로', 'Back')}">${IC.back}</button><div class="rsvtitle"><h1 style="font-size:var(--f20)">${T('역할 예약하기', 'Book roles')}</h1><span class="muted">${esc(meetingLabel(c, m))}</span></div>
  ${off ? `<div class="row wrap end offbar" style="gap:8px"><button class="btn sec sm" data-act="openpaste" data-c="${c}" data-m="${mid}">${T('텍스트로 입력', 'Paste text')}</button><button class="btn sec sm" data-act="copytext" data-c="${c}" data-m="${mid}">${T('텍스트 반출', 'Copy text')}</button><button class="btn sec sm" data-act="openflow" data-c="${c}" data-m="${mid}">${T('아젠다 플로우', 'Agenda flow')}</button><button class="btn sm" data-act="openexport" data-c="${c}" data-m="${mid}">${T('미리보기 & 내보내기', 'Preview & export')}</button></div>` : ''}</div>
  ${dnd ? '<div class="rsv"><div class="rsv-main">' : ''}
  ${final ? `<div class="card infobox" style="padding:16px 16px;flex-direction:row;align-items:center"><span class="small blue grow">${T('확정된 모임이에요. 기록에 반영됐어요.', 'This meeting is finalized and recorded.')}</span>${off ? `<button class="btn sec sm" data-act="unfinal" data-c="${c}" data-m="${mid}">${T('확정 취소', 'Reopen')}</button>` : ''}</div>` : ''}
  <div class="card"><h2>${T('모임 정보', 'Meeting info')}</h2><div class="list nolines minfo">
  <div class="li"><div class="grow"><div class="flabel">${T('테마 & 테마 질문', 'Theme & Theme Question')}</div><div class="fgroup"><div class="${m.theme ? 'fval' : 'fval muted'}">${m.theme ? esc(m.theme) : T('[테마 미정]', '[Theme TBD]')}</div><div class="${m.tq ? 'fval' : 'fval muted'}">${m.tq ? esc(m.tq) : T('[테마 질문 미정]', '[Theme Question TBD]')}</div></div></div>${canTheme && !locked ? `<button class="ibtn tool" data-act="editfield" data-c="${c}" data-m="${mid}" data-f="themeq" aria-label="${T('수정', 'Edit')}" title="${T('수정', 'Edit')}">${IC.pen}</button>` : ''}</div>
  <div class="li"><div class="grow"><div class="flabel">${T('오늘의 단어', 'Word of the Day')}</div><div class="fgroup"><div class="${m.wod ? 'fval' : 'fval muted'}">${m.wod ? esc(m.wod) : T('[단어 미정]', '[Word TBD]')}</div>${m.wodMeaning ? `<div class="fval">${esc(m.wodMeaning)}</div>` : ''}</div>${m.wodExample ? `<div class="fgroup" style="margin-top:12px"><div class="fval muted">${esc(m.wodExample)}</div></div>` : ''}</div>${canWod && !locked ? `<button class="ibtn tool" data-act="editfield" data-c="${c}" data-m="${mid}" data-f="wod" aria-label="${T('수정', 'Edit')}" title="${T('수정', 'Edit')}">${IC.pen}</button>` : ''}</div></div></div>
  <div class="card"><h2>${T('진행 & 평가', 'Leaders')}</h2><div class="list nolines tight">${['tm', 'ge'].map(k => row(k)).join('')}</div></div>
  <div class="card"><div class="row between wrap" style="gap:8px"><h2>${T('세션', 'Sessions')}</h2>${off && !locked ? `<div class="row wrap end" style="gap:8px"><button class="chip ${has('tt') ? 'on' : ''}" data-act="sesstoggle" data-t="tt" data-c="${c}" data-m="${mid}">${T('주제 질문 세션', 'Table Topics')}</button><button class="chip ${has('ds') ? 'on' : ''}" data-act="sesstoggle" data-t="ds" data-c="${c}" data-m="${mid}">${T('토론 세션', 'Discussion')}</button><button class="chip ${has('db') ? 'on' : ''}" data-act="sesstoggle" data-t="db" data-c="${c}" data-m="${mid}">${T('디베이트 세션', 'Debate')}</button><button class="chip" data-act="sessadd" data-c="${c}" data-m="${mid}">+ ${T('다른 세션', 'Other')}</button></div>` : ''}</div>
  <div class="sesl" style="margin-top:8px">${ses.length ? ses.map(x => `<div class="sesg"><div class="row" style="flex-wrap:wrap;gap:8px"><span class="flabel grow" style="margin:0">${esc(sesLabel(x))}</span>${(x.type === 'ds' || x.type === 'db') ? (() => { const tf = x.type + 'Topic'; const can = (off || isMine(c, m.roles && m.roles[sessionKey(x)])) && !locked; return `<div style="flex-basis:100%;display:flex;align-items:center;gap:8px;margin-top:4px"><div class="grow small ${m[tf] ? '' : 'muted'}">${m[tf] ? esc(m[tf]) : T('주제 미정', 'Topic TBD')}</div>${can ? `<button class="ibtn tool" data-act="editfield" data-c="${c}" data-m="${mid}" data-f="${tf}" aria-label="${T('주제 수정', 'Edit topic')}" title="${T('주제 수정', 'Edit topic')}">${IC.pen}</button>` : ''}</div>`; })() : ''}${off && !locked && x.type === 'custom' ? `<button class="xs muted" style="border:0;background:none;cursor:pointer" data-act="sessdel" data-c="${c}" data-m="${mid}" data-id="${esc(x.id)}">${T('삭제', 'Remove')}</button>` : ''}</div>${row(sessionKey(x), '', true)}</div>`).join('') : `<div class="empty-state">${T('이번 모임에는 세션이 없어요.', 'No sessions this meeting.')}</div>`}</div></div>
  <div class="card"><h2 style="margin-bottom:4px">${T('연설', 'Speeches')}</h2>${[1, 2, 3].map(n => `<div class="spg" style="${n > 1 ? 'border-top:1px solid #EBEBEB' : ''}"><div class="spnum"><span class="num">${n}</span>${off && !locked ? `<div class="spmove">${n > 1 ? `<button class="spmv" data-act="spswap" data-c="${c}" data-m="${mid}" data-a="${n}" data-b="${n - 1}" aria-label="${T('위로', 'Move up')}" title="${T('위로', 'Move up')}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg></button>` : ''}${n < 3 ? `<button class="spmv" data-act="spswap" data-c="${c}" data-m="${mid}" data-a="${n}" data-b="${n + 1}" aria-label="${T('아래로', 'Move down')}" title="${T('아래로', 'Move down')}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>` : ''}</div>` : ''}</div><div class="spsp">${row('sp' + n, typeName('sp'), true)}</div><div class="spev">${row('ev' + n, typeName('ev'), true)}</div></div>`).join('')}</div>
  <div class="card"><h2>${T('기능 역할', 'Functionaries')}</h2><div class="list nolines tight">${['timer', 'gram', 'ah'].map(k => row(k)).join('')}</div></div>
  ${dnd ? `</div>${rosterPanel(c, mid)}</div>` : ''}`;
}
/* ---------- roster panel: drag a member/guest name onto a role row (officers) ---------- */
// Saved guest names live on the club (clubs/<id>.guests). Until a club has saved any,
// the list is seeded from guests who already appear in its meetings.
function guestsOf(c) {
  const cl = S.clubs[c] || {};
  if (Array.isArray(cl.guests)) return cl.guests.slice();
  const seen = new Map(); const add = e => { const n = e && !e.mid && e.name ? String(e.name).trim() : ''; if (n && !seen.has(norm(n))) seen.set(norm(n), n); };
  for (const m of meetingsOf(c)) { Object.values(m.roles || {}).forEach(add); (m.tts || []).forEach(add); }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}
async function rememberGuest(c, name) {
  const n = String(name || '').trim(); if (!n || !isOfficer(c)) return;
  const list = guestsOf(c); if (list.some(x => norm(x) === norm(n))) { if (!Array.isArray((S.clubs[c] || {}).guests)) await Store.update('clubs/' + c, { guests: list }); return; }
  await Store.update('clubs/' + c, { guests: [...list, n] });
}
// who: { id } for a roster member, { name } for a guest
async function assignRole(c, mid, k, who) {
  const m = getM(c, mid); if (!m) return;
  const prev = (m.roles && m.roles[k]) || {};
  const keep = roleType(k) === 'sp' ? { title: prev.title || '', path: prev.path || '', level: prev.level || '', sub: prev.sub || '', project: prev.project || '', tmin: prev.tmin || 5, tmax: prev.tmax || 7 } : {};
  const entry = who.id ? { mid: who.id, ...keep } : { mid: '', name: who.name, ...keep };
  await Store.update(`clubs/${c}/meetings/${mid}`, { roles: { [k]: entry } });
  if (!who.id) await rememberGuest(c, who.name).catch(() => {});
  const nm = who.id ? ((S.members[c] || {})[who.id] || {}).name : who.name;
  toast(T(`${nm} → ${roleName(k, m)}`, `${nm} → ${roleName(k, m)}`));
}
function rosterPanel(c, mid) {
  const m = getM(c, mid);
  const abs = new Set(absentIds(m));
  const used = new Set(Object.values((m && m.roles) || {}).filter(Boolean).map(e => e.mid ? 'm:' + e.mid : 'g:' + norm(e.name)));
  const ms = Object.entries(S.members[c] || {}).map(([id, x]) => ({ id, name: x.name || '', officer: !!x.officer })).filter(x => x.name).sort((a, b) => a.name.localeCompare(b.name));
  const gs = guestsOf(c);
  // PC: roles each member still needs for their current level, shown beside the name
  const recFor = id => { const pr = pathwaysProgress(memberRecords(c, id), null); const lv = curLevel(c, id, pr); if (lv > 4) return '<span class="rrec"></span>'; const ks = [...new Set(pr[lv].filter(i => !i.unknown && !i.done).flatMap(i => i.rq.of || []))].filter(k => k !== 'tts').slice(0, 3); return ks.length ? `<span class="rrec" title="${T(`레벨 ${lv}에 필요한 역할`, `Needed for Level ${lv}`)}">${ks.map(k => { const r = NOTE_ROLES.find(z => z[0] === k); return esc(r ? T(r[1], r[2]) : k); }).join(', ')}</span>` : '<span class="rrec"></span>'; };
  const tab = S.rtab === 'g' ? 'g' : 'm'; const open = S.rosterOpen !== false;
  const pick = S.pick || {};
  const chip = (kind, key, label, extra) => `<span class="rchip${used.has(kind + ':' + (kind === 'g' ? norm(key) : key)) ? ' used' : ''}${kind === 'm' && abs.has(key) ? ' absent' : ''}${pick.kind === kind && pick.key === key ? ' on' : ''}" data-rkind="${kind}" data-rkey="${esc(key)}" role="button" tabindex="0"${kind === 'm' && abs.has(key) ? ` title="${T('불참', 'Absent')}"` : ''}>${esc(label)}${extra || ''}</span>`;
  return `<aside class="roster ${open ? 'open' : ''}" data-tab="${tab}" data-c="${c}" data-m="${mid}">
    <div class="rhead"><div class="seg rtabs" id="rtabs">${[['m', T('멤버', 'Members'), ms.length], ['g', T('게스트', 'Guests'), gs.length]].map(([v, l, n]) => `<button class="${tab === v ? 'on' : ''}" data-act="rtab" data-v="${v}">${l} <span class="rcount">${n}</span></button>`).join('')}</div><button class="ibtn rfold" data-act="rfold" aria-label="${open ? T('목록 접기', 'Hide list') : T('목록 펼치기', 'Show list')}">${open ? '▾' : '▴'}</button></div>
    <div class="rpages" id="rpages">
      <section class="rpage" data-page="m"><h3 class="rtitle">${T('멤버', 'Members')}</h3><div class="rchips rmembers">${ms.length ? (() => { const mem = ms.filter(x => !x.officer), off = ms.filter(x => x.officer); const line = x => `<div class="rline">${chip('m', x.id, x.name)}${recFor(x.id)}</div>`; return mem.map(line).join('') + (mem.length && off.length ? '<span class="rsep" aria-hidden="true"></span>' : '') + off.map(line).join(''); })() : `<span class="xs muted">${T('클럽 설정에서 멤버를 추가해 주세요.', 'Add members in club settings.')}</span>`}</div></section>
      <section class="rpage" data-page="g"><h3 class="rtitle">${T('게스트', 'Guests')}</h3><div class="rchips">${gs.length ? gs.map(n => chip('g', n, n, `<button class="rx" data-act="delguest" data-c="${c}" data-v="${esc(n)}" aria-label="${T('목록에서 빼기', 'Remove from list')}">${IC.x}</button>`)).join('') : `<span class="xs muted">${T('저장된 게스트가 없어요.', 'No saved guests yet.')}</span>`}</div>
        <div class="row radd"><input class="inp" id="rg_new" placeholder="${T('새 게스트 이름', 'New guest name')}" enterkeyhint="done"><button class="btn sm" data-act="addguest" data-c="${c}">${T('추가', 'Add')}</button></div></section>
    </div>
  </aside>`;
}
function speechSheet(c, mid, k) {
  return () => {
    const m = getM(c, mid); const e = (m && m.roles && m.roles[k]) || {}; const me = S.me || {};
    const d = S.draft.sp || (S.draft.sp = { title: e.title || '', path: e.path || me.path || '', level: e.title || e.path || e.project ? (e.level || '') : (e.level || me.level || ''), sub: e.sub || '', project: e.project || '', tmin: e.tmin || 5, tmax: e.tmax || 7, custom: false });
    const editing = !!(m && m.roles && m.roles[k]), other = editing && !isMine(c, m.roles[k]);
    return `<div class="row between"><h2>${esc(roleName(k))} ${editing ? T('연설 정보', 'speech info') : T('예약', 'booking')}</h2><button class="ibtn" style="background:#F8F6F7" data-act="closesheet">✕</button></div><p class="xs muted" style="margin:4px 0 14px">${other ? T(`${esc(memberName(c, m.roles[k]))} 님의 연설 정보를 운영진 권한으로 수정해요.`, `Editing ${esc(memberName(c, m.roles[k]))}'s speech info as an officer.`) : T('제목을 아직 정하지 않았다면 비워 두고 나중에 수정할 수 있어요.', 'Leave the title empty if undecided; you can edit it later.')}</p>
    <label class="f">${T('연설 제목', 'Speech title')}<input class="inp" id="sp_title" value="${esc(d.title)}" placeholder="${T('미정이면 비워두기', 'Optional')}"></label>
    <label class="f">${T('패스웨이', 'Path')}<select class="inp" id="sp_path"><option value="">-</option>${PATHS.map(p => `<option ${d.path === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
    <div class="lvrow">${[['level', T('레벨', 'Level')], ['sub', T('세부 레벨', 'Specific level')]].map(([f, lab]) => `<div class="f"><div style="margin-bottom:6px">${lab}</div><div class="seg">${['', 1, 2, 3, 4, 5].map(v => `<button type="button" class="${String(d[f] || '') === String(v) ? 'on' : ''}" data-act="splv" data-f="${f}" data-v="${v}">${v || '-'}</button>`).join('')}</div></div>`).join('')}</div>
    <label class="f">${T('프로젝트', 'Project')}<input class="inp" id="sp_proj" value="${esc(d.project)}" placeholder="${T('예: Reflect on Your Path', 'e.g. Reflect on Your Path')}"></label>
    <div class="f" style="font-size:var(--f13);color:#5E5E5E;margin-bottom:6px">${T('연설 시간', 'Speech time')}</div><div class="row wrap" style="margin-bottom:10px">${SPEECH_TIMES.map(([a, b]) => `<button class="chip ${d.tmin === a && d.tmax === b && !d.custom ? 'on' : ''}" data-act="sptime" data-a="${a}" data-b="${b}">${a}–${b}${T('분', ' min')}</button>`).join('')}<button class="chip ${d.custom ? 'on' : ''}" data-act="sptime" data-a="0">${T('직접 설정', 'Custom')}</button></div>
    ${d.custom ? `<div class="two"><label class="f">${T('최소(분)', 'Min')}<input class="inp" id="sp_tmin" type="number" value="${d.tmin}"></label><label class="f">${T('최대(분)', 'Max')}<input class="inp" id="sp_tmax" type="number" value="${d.tmax}"></label></div>` : ''}
    <button class="btn block" data-act="savespeech" data-c="${c}" data-m="${mid}" data-k="${k}">${editing ? T('저장', 'Save') : T('예약하기', 'Book')}</button>`;
  };
}

/* ================= reflection ================= */
const REFLECT_Q = [
  { id: 'nerve', ko: '시작할 때 얼마나 긴장했나요?', en: 'How nervous were you at the start?', opts: [['편안했음', 'Relaxed'], ['조금 긴장', 'A little nervous'], ['많이 긴장', 'Very nervous']] },
  { id: 'conf', ko: '끝나고 자신감은 어땠나요?', en: 'How was your confidence afterwards?', opts: [['조금 내려감', 'A bit lower'], ['그대로', 'Same'], ['조금 올라감', 'A bit higher'], ['많이 올라감', 'Much higher']] },
  { id: 'time', ko: '시간 안에 마쳤나요?', en: 'Did you finish on time?', opts: [['시간 안에', 'On time'], ['조금 넘김', 'A bit over'], ['많이 넘김', 'Well over'], ['해당 없음', 'N/A']] },
  { id: 'words', ko: '원하는 표현이 떠올랐나요?', en: 'Did the right words come to you?', opts: [['잘 떠올랐음', 'Easily'], ['가끔 막힘', 'Sometimes stuck'], ['자주 막힘', 'Often stuck']] },
  { id: 'next', multi: true, ko: '다음에는 무엇을 해보고 싶나요?', en: 'What would you like to try next?', opts: [['같은 역할 다시', 'Same role again'], ['다른 역할', 'A different role'], ['연설', 'A speech'], ['평가', 'An evaluation']] },
];
/* reflection: one question per page; drafts kept on this device until saved */
const RDRAFT = 'toastmate-refldraft:';
const rDraftKey = key => RDRAFT + (S.uid || 'anon') + ':' + key;
function rDraftLoad(key) { try { const v = localStorage.getItem(rDraftKey(key)); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
function rDraftSave() {
  const sub = S.sub || {}; const key = sub.key; if (!key || !S.draft.refl || S.draft.rdone || S.view !== 'reflect') return;
  try { localStorage.setItem(rDraftKey(key), JSON.stringify({ answers: S.draft.refl, rclub: S.draft.rclub, rdate: S.draft.rdate, rrole: S.draft.rrole, step: S.draft.rstep || 0, c: sub.c, m: sub.m, at: Date.now() })); } catch (e) {}
}
function rDraftClear(key) { clearTimeout(rDraftSave.t); try { localStorage.removeItem(rDraftKey(key)); } catch (e) {} }
function rOpenNewDraftKey() { try { const pre = RDRAFT + (S.uid || 'anon') + ':r'; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(pre) && !S.refl[k.slice(pre.length - 1)]) return k.slice(pre.length - 1); } } catch (e) {} return null; }
function reflSteps() { const sub = S.sub || {}; return [...(sub.c && sub.m ? [] : ['ctx']), ...REFLECT_Q.map(q => q.id), 'rating', 'note']; }
function reflCtx() {
  const sub = S.sub || {}; const saved = S.refl[sub.key] || {};
  const c = S.draft.rclub; const m = c ? meetingsOf(c).find(x => x.date === S.draft.rdate) || null : null;
  const roleTxt = m ? (myRolesIn(c, m).map(k => roleName(k, m)).join(', ') || T('맡은 역할 없음', 'No role')) : (S.draft.rrole !== undefined ? S.draft.rrole : (saved.roleText || ''));
  return { c, m, roleTxt, line: [c ? clubName(c) : T('모임 밖', 'Outside'), fmtMD(S.draft.rdate), roleTxt].filter(Boolean).join(', ') };
}
const fmtMD = d => { if (!d) return ''; const x = parseD(d); return `${x.getMonth() + 1}/${x.getDate()}`; };
function reflInit() {
  const sub = S.sub || {}; const key = sub.key || (sub.c + '_' + sub.m); sub.key = key;
  if (S.draft.refl) return;
  const saved = S.refl[key] || {}; const dr = rDraftLoad(key);
  const savedM = saved.club && saved.meeting ? getM(saved.club, saved.meeting) : null;
  S.draft.redit = !!saved.answers; S.draft.rmode = saved.answers ? 'summary' : 'flow'; S.draft.rfield = null;
  S.draft.refl = clone((dr && dr.answers) || saved.answers || {});
  S.draft.rclub = dr && dr.rclub !== undefined ? dr.rclub : (sub.c || saved.club || (myClubIds()[0] || ''));
  S.draft.rdate = (dr && dr.rdate) || (sub.c && sub.m && getM(sub.c, sub.m) ? getM(sub.c, sub.m).date : savedM ? savedM.date : saved.date) || todayStr();
  S.draft.rrole = dr && dr.rrole !== undefined ? dr.rrole : undefined;
  S.draft.rstep = dr && !saved.answers ? Math.min(dr.step || 0, reflSteps().length - 1) : 0;
  S.draft.rdirty = !!dr && !!saved.answers;
  if (dr && !saved.answers && (dr.step || 0) > 0) setTimeout(() => toast(T('쓰던 곳부터 이어서 써요', 'Picking up where you left off')), 50);
}
function reflAnswerText(id, d) {
  if (id === 'rating') return d.rating ? '★'.repeat(d.rating) + '☆'.repeat(5 - d.rating) : '';
  if (id === 'note') return d.note || '';
  const q = REFLECT_Q.find(x => x.id === id); const v = d[id];
  if (q.multi) return (v || []).map(i => T(q.opts[i][0], q.opts[i][1])).join(', ');
  return typeof v === 'number' ? T(q.opts[v][0], q.opts[v][1]) : '';
}
const reflTitle = id => id === 'ctx' ? T('언제, 어디서였나요?', 'When and where?') : id === 'rating' ? T('오늘의 나, 별점으로', 'Overall rating') : id === 'note' ? T('남기고 싶은 메모가 있나요?', 'Anything to note down?') : (q => T(q.ko, q.en))(REFLECT_Q.find(x => x.id === id));
function reflStepBody(id, d, single) {
  const ctx = reflCtx();
  const nextBtn = label => `<div class="rspace"></div><button class="btn block rcta" data-act="rnext">${label || (single ? T('완료', 'Done') : T('다음', 'Next'))}</button>`;
  let h = `<h2 class="rq-h" tabindex="-1" id="rqh">${esc(reflTitle(id))}</h2>`;
  if (id === 'ctx') {
    h += `<div class="f" style="font-size:var(--f13);color:#5E5E5E;margin-bottom:6px">${T('클럽', 'Club')}</div><div class="seg" style="margin-bottom:14px;flex-wrap:wrap">${myClubIds().map(cid => `<button class="${cid === ctx.c ? 'on' : ''}" style="flex:1 0 auto;white-space:nowrap;padding:0 16px" data-act="rclub" data-c="${cid}">${esc(clubName(cid))}</button>`).join('')}<button class="${!ctx.c ? 'on' : ''}" style="flex:1 0 auto;white-space:nowrap;padding:0 16px" data-act="rclub" data-c="">${T('모임 밖', 'Outside')}</button></div>
    <label class="f">${T('날짜', 'Date')}<input class="inp" type="date" id="r_date" data-act-change="rdate" value="${esc(S.draft.rdate)}"></label>
    <label class="f">${T('내 역할', 'My role')}<input class="inp" id="r_role" value="${esc(ctx.roleTxt)}" ${ctx.m ? 'readonly' : `placeholder="${T(ctx.c ? '이 날짜에 모임이 없어요' : '예: 회사 발표', ctx.c ? 'No meeting on this date' : 'e.g. Work talk')}"`}></label>
    ${ctx.m ? `<div class="xs muted">${esc(meetingLabel(ctx.c, ctx.m))}</div>` : ''}${nextBtn()}`;
  } else if (id === 'rating') {
    h += `<div class="row" style="justify-content:center;gap:8px;margin-top:8px">${[1, 2, 3, 4, 5].map(v => `<button class="rstar" data-act="rstar" data-v="${v}" aria-label="${T(`별 ${v}개`, `${v} star${v > 1 ? 's' : ''}`)}" aria-pressed="${(d.rating || 0) >= v}" style="color:${(d.rating || 0) >= v ? '#8D0801' : '#D5DADA'}">${IC.star}</button>`).join('')}</div>${nextBtn()}`;
  } else if (id === 'note') {
    h += `<textarea class="inp" id="r_note" style="min-height:160px;padding:12px 16px" placeholder="${T('느낀 점, 다음에 해보고 싶은 것을 자유롭게 적어요.', 'Anything you noticed or want to try next time.')}">${esc(d.note || '')}</textarea><div class="xs muted" style="margin-top:6px">${T('선택 사항, 나만 볼 수 있어요', 'Optional, only you can see this')}</div>${single ? nextBtn() : `<div class="rspace"></div><button class="btn block rcta" data-act="savereflect" data-id="${esc(S.sub.key)}">${T('기록 남기기', 'Save reflection')}</button>`}`;
  } else {
    const q = REFLECT_Q.find(x => x.id === id);
    h += q.opts.map((o, i) => { const on = q.multi ? (d[q.id] || []).includes(i) : d[q.id] === i; return `<button class="ropt ${on ? 'on' : ''}" data-act="rq" data-q="${q.id}" data-i="${i}" aria-pressed="${on}">${esc(T(o[0], o[1]))}</button>`; }).join('');
    if (q.multi) h += `<div class="xs muted" style="margin-top:2px">${T('여러 개 골라도 돼요', 'Pick as many as you like')}</div>${nextBtn()}`;
    else if (single) h += nextBtn();
  }
  return h;
}
function vReflect() {
  reflInit();
  const sub = S.sub; const key = sub.key; const d = S.draft.refl; const steps = reflSteps(); const ctx = reflCtx();
  const sideLine = sub.c && sub.m ? ctx.line : T('잘했다, 못했다가 아니라, 어땠는지만 남겨요.', 'No grades, just how it went.');
  if (S.draft.rdone) {
    return `${topbar(T('복기', 'Reflection'), ctx.line)}<div class="card rwrap" style="text-align:center"><div class="rdoneic">${IC.ok}</div><h2 style="margin:0 0 8px">${T('기록했어요', 'Saved')}</h2><p class="small muted" style="line-height:1.6;margin:0">${esc(S.draft.rdone)}</p><div class="rspace"></div><button class="btn block rcta" data-act="rdoneclose">${T('기록 보기', 'See my log')}</button></div>`;
  }
  if (S.draft.rmode === 'summary' && !S.draft.rfield) {
    const rows = [['ctx', T('언제, 어디서', 'When and where'), ctx.line], ...REFLECT_Q.map((q, qi) => [q.id, `${qi + 1}. ${T(q.ko, q.en)}`, reflAnswerText(q.id, d)]), ['rating', T('별점', 'Rating'), reflAnswerText('rating', d)], ['note', T('메모', 'Notes'), reflAnswerText('note', d)]];
    return `${topbar(T('복기 수정', 'Edit reflection'), T('고칠 항목을 눌러 주세요.', 'Tap an item to change it.'))}
    ${S.draft.rdirty ? `<div class="card row" style="gap:8px;padding:12px 16px;background:#FFF8E1"><div class="grow small">${T('저장하지 않은 변경 사항이 있어요.', 'You have unsaved changes.')}</div><button class="btn sec sm" data-act="rdiscard">${T('되돌리기', 'Discard')}</button></div>` : ''}
    <div class="card" style="padding:4px 0">${rows.map(([id, label, ans]) => `<button class="rsum" data-act="rfield" data-f="${id}"><div class="grow"><div class="xs muted">${esc(label)}</div><div class="small ${ans ? '' : 'muted'}" style="margin-top:2px;white-space:pre-wrap">${ans ? esc(ans.length > 80 ? ans.slice(0, 80) + '…' : ans) : T('답하지 않음', 'Not answered')}</div></div><span aria-hidden="true" class="muted">›</span></button>`).join('')}</div>
    <div style="padding:0 12px" class="two"><button class="btn red block" data-act="delrefl" data-id="${esc(key)}">${T('삭제', 'Delete')}</button><button class="btn block" data-act="savereflect" data-id="${esc(key)}">${T('저장', 'Save')}</button></div>`;
  }
  if (S.draft.rfield) {
    return `${topbar(T('복기 수정', 'Edit reflection'), ctx.line)}<div class="card rwrap">${reflStepBody(S.draft.rfield, d, true)}</div>`;
  }
  const i = Math.min(S.draft.rstep || 0, steps.length - 1); const id = steps[i];
  return `${topbar(T('복기', 'Reflection'), sideLine)}
  <div class="card rwrap">
    <div class="row between" style="margin:-4px -6px 0"><button class="rnav" data-act="rprev" aria-label="${T('이전 질문', 'Previous question')}" style="visibility:${i > 0 ? 'visible' : 'hidden'}">${IC.back}</button><span class="xs muted">${i + 1} / ${steps.length}${i === 0 ? T(' (약 1분)', ' (about 1 min)') : ''}</span><button class="rnav xs" data-act="rskip" style="visibility:${i < steps.length - 1 && id !== 'ctx' ? 'visible' : 'hidden'}">${T('건너뛰기', 'Skip')}</button></div>
    <div class="rbar" role="progressbar" aria-valuemin="1" aria-valuemax="${steps.length}" aria-valuenow="${i + 1}" aria-label="${T('진행률', 'Progress')}">${steps.map((_, k) => `<button data-act="rjump" data-i="${k}" class="${k <= i ? 'on' : ''}" aria-label="${T(`${k + 1}번 질문`, `Question ${k + 1}`)}"></button>`).join('')}</div>
    ${reflStepBody(id, d, false)}
  </div>`;
}
function reflKeep() { const d = S.draft.refl; if (!d) return; const n = document.getElementById('r_note'); if (n) d.note = n.value; const r = document.getElementById('r_role'); if (r && !r.readOnly) S.draft.rrole = r.value; const dt = document.getElementById('r_date'); if (dt && dt.value) S.draft.rdate = dt.value; }
function reflGo(fn) { reflKeep(); fn(); if (S.draft.redit) S.draft.rdirty = true; rDraftSave(); render(); const h = document.getElementById('rqh'); if (h) h.focus({ preventScroll: true }); }
function reflTrend(key, doc) {
  const prev = Object.entries(S.refl).filter(([k, r]) => k !== key && r && r.answers && (r.date || '') <= doc.date).map(([, r]) => r).sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 3);
  const msgs = { nerve: T('시작할 때 덜 긴장했어요.', 'you were less nervous at the start.'), conf: T('끝나고 자신감이 더 올라갔어요.', 'your confidence rose more afterwards.'), time: T('시간을 더 잘 지켰어요.', 'you kept to time better.'), words: T('원하는 표현이 더 잘 떠올랐어요.', 'the right words came more easily.') };
  if (prev.length) for (const id of ['nerve', 'conf', 'time', 'words']) {
    const cur = qScore(doc.answers, id); const ps = prev.map(r => qScore(r.answers, id)).filter(v => v !== null);
    if (cur !== null && ps.length && cur > ps.reduce((x, y) => x + y, 0) / ps.length) return ps.length === 1 ? T(`지난번보다 ${msgs[id]}`, `Compared with last time, ${msgs[id]}`) : T(`지난 ${ps.length}번보다 ${msgs[id]}`, `Compared with your last ${ps.length}, ${msgs[id]}`);
  }
  const n = Object.keys(S.refl).filter(k => k !== key).length + 1;
  return T(`${n}번째 복기예요. 꾸준히 쌓이고 있어요.`, `That's reflection #${n}. It's adding up.`);
}

/* ================= paste (VPE) ================= */
const DICT = [
  ['tq', ['tq', 'themequestion', '테마질문', '주제질문', '오늘의질문']], ['wod', ['wod', 'wordoftheday', '오늘의단어', '오늘의 단어']], ['theme', ['theme', '테마', '주제']],
  ['ttm', ['ttm', 'tabletopicsmaster', 'topicsmaster', 'ttmaster', '주제질문세션진행자', '즉흥연설진행자', '테이블토픽마스터', '테이블토픽진행자', '토픽마스터']],
  ['dsm', ['dsm', 'discussionsessionmaster', 'discussionmaster', '토론세션진행자', '토론진행자']],
  ['dbm', ['dbm', 'debatesessionmaster', 'debatemaster', 'debatechair', '디베이트세션진행자', '디베이트진행자']],
  ['tts', ['ttspeaker', 'ttspeakers', 'tabletopicsspeaker', 'tabletopicsspeakers', '주제질문발표자', '즉흥연설발표자']],
  ['ge', ['ge', 'g.e', 'generalevaluator', '총평가자', '총평', '총평가']],
  ['tm', ['tm', 'toastmaster', 'toastmasteroftheday', 'tmod', '진행자', '사회자', '토스트마스터']],
  ['timer', ['t', 'timer', 'timekeeper', '타이머', '시간지기', '타임키퍼']],
  ['gram', ['g', 'grammarian', 'gram', '그래머리언', '어법지기', '문법지기']],
  ['ah', ['a', 'ah', 'ahcounter', 'ahcount', '아카운터', '어지기', '에이카운터', '아-카운터']],
];
const norm = s => String(s || '').toLowerCase().replace(/[\s.\-_·:()]/g, '');
function labelKey(label) {
  const n = norm(label);
  let mm = n.match(/^(sp|speaker|발표자|연사|스피커|preparedspeaker|연설자)(\d)$/); if (mm) return 'sp' + mm[2];
  mm = n.match(/^(ev|e|evaluator|평가자|연설평가자|평가)(\d)$/); if (mm) return 'ev' + mm[2];
  for (const [k, list] of DICT) if (list.some(x => norm(x) === n)) return k;
  return null;
}
function matchMember(c, name) {
  const n = norm(name); if (!n) return null;
  const ms = Object.values(S.members[c] || {});
  return ms.find(m => norm(m.name) === n) || ms.find(m => norm(m.name).startsWith(n) || n.startsWith(norm(m.name))) || null;
}
function parsePaste(c, text) {
  const out = { roles: {}, tts: [], unknown: [], fields: {} };
  const lines = String(text).split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim(); if (!line) continue;
    const hm = line.match(/^\[(.*?)\]\s*(.*)$/);
    if (hm) { const no = hm[1].match(/#\s*(\d+)/); if (no) out.no = no[1]; const dt = (hm[2] || hm[1]).match(/(\d{1,2})\s*[\/.월]\s*(\d{1,2})/); if (dt) out.md = [Number(dt[1]), Number(dt[2])]; continue; }
    const idx = line.search(/[:：]/); if (idx < 0) continue;
    const label = line.slice(0, idx), value = line.slice(idx + 1).trim();
    const k = labelKey(label);
    if (!k) { out.unknown.push(label.trim()); continue; }
    if (k === 'theme' || k === 'tq') { out.fields[k] = value; continue; }
    if (k === 'wod') { const p = value.split(/\s+[-–·]\s+|\s*\(\s*/); out.fields.wod = (p[0] || '').replace(/\)$/, '').trim(); if (p[1]) out.fields.wodMeaning = p[1].replace(/\)$/, '').trim(); continue; }
    if (!value) { if (ROLES[k] || k === 'dsm' || k === 'dbm') out.roles[k] = null; continue; }
    if (k === 'tts') { for (const nm of value.split(/[,，、/]/).map(s => s.trim()).filter(Boolean)) { const mem = matchMember(c, nm); out.tts.push(mem ? { mid: mem.id } : { name: nm }); } continue; }
    let name = value, title = '';
    if (roleType(k) === 'sp') { const p = value.split(/\s+[-–]\s+|\s+-|-\s+/); name = p[0].trim(); title = p.slice(1).join(' - ').trim(); }
    const mem = matchMember(c, name);
    const entry = mem ? { mid: mem.id } : { name };
    if (title) entry.title = title;
    out.roles[k] = entry;
  }
  return out;
}
function vPaste() {
  const { c, m: mid } = S.sub || {}; const m = mid ? getM(c, mid) : null;
  const text = S.draft.paste ?? '';
  const parsed = text.trim() ? parsePaste(c, text) : null;
  const rows = parsed ? [...ROLE_ORDER, 'dsm', 'dbm'].filter(k => k in parsed.roles).map(k => { const e = parsed.roles[k]; return `<div class="li"><span class="small grow">${esc(roleName(k))}</span>${!e ? `<span class="tag gray">${T('비어 있음', 'Open')}</span>` : e.mid ? `<b class="small">${esc(memberName(c, e))}</b><span class="tag">${T('멤버', 'Member')}</span>` : `<b class="small">${esc(e.name)}</b><span class="tag red">${T('명단에 없음', 'Not on roster')}</span>`}</div>`; }).join('') : '';
  return `${topbar(T('텍스트로 입력', 'Paste roles'), m ? `${meetingLabel(c, m)}, ${fmtDate(m.date)}` : clubName(c))}
  <div class="card"><p class="small muted" style="margin:0 0 10px">${T('단톡방의 역할자 텍스트를 그대로 붙여넣으세요. 역할 이름이 조금 달라도 알아서 인식해요.', 'Paste the role list from your group chat. Label variations are recognized.')}</p>
  <textarea class="inp" id="pastebox" data-live="1" data-act-input="paste" placeholder="[KUTM #820 역할자] 11/19(목)&#10;Theme: Work&#10;TM: Gloria&#10;G.E: Abdul&#10;발표자1: Jiae - From President&#10;T: Jiae">${esc(text)}</textarea></div>
  ${parsed ? `<div class="card"><h2>${T('인식 결과', 'Recognized')}</h2><div class="list">${parsed.fields.theme !== undefined ? `<div class="li"><span class="small grow">${T('테마', 'Theme')}</span><b class="small">${esc(parsed.fields.theme)}</b></div>` : ''}${parsed.fields.wod ? `<div class="li"><span class="small grow">${T('오늘의 단어', 'WOD')}</span><b class="small">${esc(parsed.fields.wod)}</b></div>` : ''}${rows}${parsed.tts.length ? `<div class="li"><span class="small grow">${T('주제 질문 발표자', 'TT speakers')}</span><b class="small">${esc(parsed.tts.map(e => memberName(c, e)).join(', '))}</b></div>` : ''}</div>
  ${parsed.unknown.length ? `<p class="xs red" style="margin:10px 0 0">${T('인식하지 못한 항목', 'Not recognized')}: ${esc(parsed.unknown.join(', '))}</p>` : ''}
  <p class="xs muted" style="margin:10px 0 0">${T('명단에 없는 이름은 게스트로 들어가요. 적용 후 역할 화면에서 이름을 눌러 바꿀 수 있어요.', 'Names not on the roster are added as guests. You can reassign them afterwards.')}</p></div>
  <div style="padding:0 12px"><button class="btn block" data-act="applypaste" data-c="${c}" data-m="${mid || ''}">${m ? T('이 모임에 적용하기', 'Apply to this meeting') : T('새 모임으로 만들기', 'Create meeting')}</button></div>` : ''}`;
}

/* ================= flow ================= */
/* agenda templates <-> a meeting's flow and its role sessions */
const SES_TYPES = ['tt', 'ds', 'db'];
const flowSig = f => (f || []).map(b => b.type).join(',');
const flowNorm = (f, L) => JSON.stringify((f || []).map(b => [b.type, b.title || '', Number(b.min) || 0, (b.items && b.items.length ? b.items : itemsOf(b, L)).map(i => i.text || i.auto || '')]));
function tplIndexOf(c, m) { const tpls = tplsOf(S.clubs[c] || {}); if (m && Number.isInteger(m.tpl) && tpls[m.tpl]) return m.tpl; const sig = flowSig(flowOf(c, m)); const i = tpls.findIndex(t => flowSig(t.flow) === sig); return i; }
function sessionsForFlow(m, flow) {
  const want = new Set(flow.map(b => b.type).filter(t => SES_TYPES.includes(t)));
  let ses = sessionsOf(m).filter(x => !SES_TYPES.includes(x.type) || want.has(x.type) || (m.roles && m.roles[sessionKey(x)]));
  for (const t of SES_TYPES) if (want.has(t) && !ses.some(x => x.type === t)) ses = t === 'tt' ? [{ id: 'tt', type: 'tt' }, ...ses] : [...ses, { id: t, type: t }];
  return ses;
}
function sessionMismatch(c, m) {
  const flowTypes = new Set(flowOf(c, m).map(b => b.type)); const on = sessionsOf(m).map(x => x.type).filter(t => SES_TYPES.includes(t) && !flowTypes.has(t));
  if (!on.length) return null; const tpls = tplsOf(S.clubs[c] || {});
  const i = tpls.findIndex(t => { const ty = new Set(t.flow.map(b => b.type)); return on.every(x => ty.has(x)); });
  return i < 0 ? { types: on } : { types: on, tpl: i, name: tpls[i].name };
}
function flowOf(c, m) { if (m && m._lite) Store.needFlow(c, m.id); return (m && Array.isArray(m.flow) && m.flow.length ? m.flow : (S.clubs[c] && S.clubs[c].flow) || DEFAULT_FLOW()); }
function blockMin(b, m) {
  if (b.type === 'speeches' && !b.minSet) { let t = 0; for (const k of ['sp1', 'sp2', 'sp3']) { const e = m && m.roles && m.roles[k]; if (e) t += (Number(e.tmax) || 7) + 2; } return t || 20; }
  if (b.type === 'evaluation' && !b.minSet) { let n = 0; for (const k of ['ev1', 'ev2', 'ev3']) if (m && m.roles && m.roles[k]) n++; return n * 3 + 11 || 15; }
  return Number(b.min) || 0;
}
const blockTitle = (b, lang) => { const L = lang || S.lang; return b.type === 'custom' ? (b.title || BLOCK.custom[L === 'en' ? 1 : 0]) : BLOCK[b.type][L === 'en' ? 1 : 0]; };
/* ---------- agenda items: default lines per block, from the clubs' own agendas ---------- */
const DEFAULT_ITEMS = {
  en: {
    opening: [{ text: "Chair's Welcome" }, { text: 'Read Mission Statement' }, { text: 'Introduction of Toastmasters Club Meeting' }],
    roles: [{ text: "Toastmaster introduces today's theme" }, { text: 'General Evaluator', role: 'ge' }, { text: 'Grammarian', role: 'gram' }, { text: 'Ah-Counter', role: 'ah' }, { text: 'Timer', role: 'timer' }],
    tt: [{ text: 'Table Topics Master explains the rules' }, { text: 'Conduct Table Topics Session (1-2 min)' }, { text: "Call for Timer's Report and Call for Submission of Votes" }],
    ds: [{ text: 'Discussion Session Master explains the topic' }],
    db: [{ text: 'Debate Session Master explains the motion and rules' }],
    speeches: [{ text: '1 min silence for feedback' }, { text: "Call for Timer's Report and Call for Submission of Votes" }],
    evaluation: [{ text: 'Speech Evaluation (2-3 min) per speech' }, { text: "Call for Timer's Report and Submission of Votes" }, { text: "Ah-Counter's report", role: 'ah' }, { text: "Grammarian's report", role: 'gram' }, { text: "General Evaluator's report", role: 'ge' }],
    awards: [{ text: 'Best Evaluator' }, { text: 'Best Table Topics Speaker' }, { text: 'Best Speaker' }],
    closing: [{ auto: 'next' }, { text: 'Announcement and Meeting Role Sign-up' }, { text: 'Guest Feedback and Group Photo' }],
  },
  ko: {
    opening: [{ text: '토스트마스터즈 클럽 미션 낭독' }, { text: '첫 방문자 소개, 역할자 등 순서지 변경사항 공지' }, { text: '오늘의 토스트마스터즈 소개' }],
    roles: [{ text: '모임 주제 및 주제질문 소개' }, { text: '- 총평가자', role: 'ge' }, { text: '- 어지기', role: 'ah' }, { text: '- 시간지기', role: 'timer' }, { text: '- 어법지기', role: 'gram' }],
    tt: [{ text: '주제 질문 세션의 목적, 방법 설명 (1-2분)' }, { text: '주제 질문 진행 (연설자당 1-2분)' }, { text: '- 시간 보고 및 최우수 즉흥연설자 투표' }],
    ds: [{ text: '토론 주제 소개' }],
    db: [{ text: '디베이트 주제 및 규칙 소개' }],
    speeches: [{ text: '연설 후 1분 피드백 작성' }, { text: '- 시간 보고 및 최우수 연설자 투표' }],
    evaluation: [{ text: '각 연설자의 연설 평가 (2-3분)' }, { text: '- 시간 보고 및 최우수 연설 평가자 투표' }, { text: '어지기 보고', role: 'ah' }, { text: '어법지기 보고', role: 'gram' }, { text: '총평가자 보고', role: 'ge' }],
    awards: [{ text: '최우수 연설 평가자, 최우수 즉흥연설자, 최우수 연설자' }],
    closing: [{ text: '손님 소감 발표' }, { text: '다음 모임 계획 및 확인' }, { auto: 'next' }],
  },
};
const AG_TITLES = {
  en: { opening: 'Chair Calls Meeting to Order', roles: 'Toastmaster Calls on Meeting Roles', tt: 'Table Topics Session', ds: 'Discussion Session', db: 'Debate Session', break: 'Break', speeches: 'Prepared Speech Session', evaluation: 'Evaluation Session', awards: 'Awards Session', closing: 'Closing', education: 'Education Session', qa: 'Speech Q&A' },
  ko: { opening: '의장의 개최', roles: '오늘의 토스트마스터즈', tt: '주제 질문 세션', ds: '토론 세션', db: '디베이트 세션', break: '쉬는 시간', speeches: '준비 연설 세션', evaluation: '평가 세션', awards: '시상 세션', closing: '의장의 맺음말', education: '교육 세션', qa: '연설 질의응답' },
};
const agLang = c => clubLang(c) === 'en' ? 'en' : 'ko';
const itemsOf = (b, lang) => Array.isArray(b.items) ? b.items : clone(((DEFAULT_ITEMS[lang] || DEFAULT_ITEMS.en)[b.type] || []).concat(b.desc ? [{ text: b.desc }] : []));
const ROLE_SHORT = { ge: ['총평가자', 'General Evaluator'], gram: ['어법지기', 'Grammarian'], ah: ['어지기', 'Ah-Counter'], timer: ['시간지기', 'Timer'], tm: ['진행자', 'Toastmaster'], ttm: ['주제 질문 세션 진행자', 'Table Topics Master'] };

/* ---------- flow editor (settings template, meeting flow, export page) ---------- */
function flowEditor(f, m, start, lang) {
  let t = start; lang = lang || 'en';
  const rows = f.map((b, i) => {
    if (!Array.isArray(b.items)) { b.items = itemsOf(b, lang); delete b.desc; }
    const mins = blockMin(b, m); const at = t; t = addMin(t, mins); const auto = (b.type === 'speeches' || b.type === 'evaluation') && !b.minSet && m;
    const items = b.items.map((it, j) => `<div class="irow" data-row="item" data-i="${j}"><button type="button" class="drag-i" aria-label="${T('꾹 눌러서 순서 바꾸기', 'Press and hold to reorder')}"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.8"/><circle cx="15" cy="6" r="1.8"/><circle cx="9" cy="12" r="1.8"/><circle cx="15" cy="12" r="1.8"/><circle cx="9" cy="18" r="1.8"/><circle cx="15" cy="18" r="1.8"/></svg></button>${it.auto === 'next' ? `<span class="small muted grow">${lang === 'en' ? 'Next Meeting: dates (auto)' : '다음 모임 날짜 (자동)'}</span>` : `<input class="inp iinp" data-item="${i}:${j}" value="${esc(it.text || '')}" placeholder="${lang === 'en' ? 'Line' : '내용'}">`}${it.role && !(it.text || '').toLowerCase().includes(ROLE_SHORT[it.role][lang === 'en' ? 1 : 0].toLowerCase()) ? `<span class="tag" style="flex:none">${esc(ROLE_SHORT[it.role][lang === 'en' ? 1 : 0])}</span>` : ''}<button class="ibtn" style="background:none;width:26px;height:26px;font-size:var(--f12);color:#A9B2B1" data-act="itemdel" data-b="${i}" data-j="${j}" aria-label="${T('줄 삭제', 'Remove line')}">✕</button></div>`).join('');
    return `<div class="frow" data-row="block" data-i="${i}"><button type="button" class="drag-h" aria-label="${T('꾹 눌러서 순서 바꾸기', 'Press and hold to reorder')}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 8h14M5 12h14M5 16h14"/></svg></button><div class="grow" style="min-width:0"><div class="row" style="gap:8px"><span class="xs blue" style="width:38px;font-weight:600;flex:none">${at}</span>${b.type === 'custom' ? `<input class="inp" style="min-height:34px" data-flow="title" data-i="${i}" value="${esc(b.title || '')}" placeholder="${T('세션 이름', 'Session name')}">` : `<b class="small grow">${esc((AG_TITLES[lang] || {})[b.type] || blockTitle(b, lang))}</b>`}${auto ? `<span class="tag" style="height:20px;font-size:var(--f12)">${T('자동', 'Auto')}</span>` : ''}<input class="inp" type="number" min="0" style="width:56px;min-height:32px;padding:0 8px;text-align:right;flex:none" data-flow="min" data-i="${i}" value="${mins}" aria-label="${T('분', 'minutes')}"><span class="xs muted" style="flex:none">${T('분', 'min')}</span><button class="ibtn" style="background:none" data-act="flowdel" data-i="${i}" aria-label="${T('세션 삭제', 'Remove session')}">✕</button></div>
      <div class="ilist" data-list="items:${i}">${items}</div><button class="addnote" data-act="itemadd" data-b="${i}">+ ${T('줄 추가', 'Add a note')}</button></div></div>`;
  }).join('');
  return { html: `<div class="flist" data-list="flow">${rows}</div><div class="xs muted" style="margin:14px 0 6px;font-weight:600">+ ${T('세션 추가', 'Add session')}</div><div class="row wrap">${['break', 'education', 'qa', 'tt', 'ds', 'db', 'custom'].map(ty => `<button class="chip" data-act="flowadd" data-t="${ty}">${esc(ty === 'custom' ? BLOCK[ty][lang === 'en' ? 1 : 0] : (AG_TITLES[lang] || {})[ty] || BLOCK[ty][lang === 'en' ? 1 : 0])}</button>`).join('')}</div>`, end: t };
}
function vFlow() {
  const { c, m: mid, template } = S.sub || {}; const m = template ? null : getM(c, mid);
  if (!S.draft.flow) S.draft.flow = clone(template ? ((S.clubs[c] && S.clubs[c].flow) || DEFAULT_FLOW()) : flowOf(c, m));
  const ed = flowEditor(S.draft.flow, m, (m && m.start) || (S.clubs[c] && S.clubs[c].start) || '19:30', agLang(c));
  return `${topbar(T('아젠다 플로우 편집', 'Agenda flow'), m ? `${meetingLabel(c, m)}, ${fmtDate(m.date)}` : clubName(c))}
  <div class="card"><p class="small muted" style="margin:0 0 8px">${T('≡를 꾹 눌러 세션을, ⠿를 꾹 눌러 줄을 옮겨요. 종료 예정', 'Press and hold ≡ to move a session, ⠿ to move a line. Ends at')} <b class="blue">${ed.end}</b></p>${ed.html}</div>
  <div class="two" style="padding:0 12px"><button class="btn sec block" data-act="flowsave" data-c="${c}" data-m="${mid || ''}" data-asdefault="1">${T('템플릿으로도 저장', 'Also save as template')}</button><button class="btn block" data-act="flowsave" data-c="${c}" data-m="${mid || ''}">${T('저장', 'Save')}</button></div>`;
}

/* ---------- agenda model ---------- */
// "PM Lv.5-2 Reflect on Your Path" — Path, Level, Specific level, Project. Old free-text projects that already start with a level are shown as typed.
const LV_RE = /(?:^|\s)(?:Lv\.?|Level)\s*\d/i;
const projText = (sp, full) => { if (!sp) return ''; const lv = sp.level ? `Lv.${sp.level}${sp.sub ? '-' + sp.sub : ''}` : ''; const proj = sp.project || ''; if (LV_RE.test(proj)) return proj; return [sp.path ? (full ? sp.path : pathAbbr(sp.path)) : '', lv, proj].filter(Boolean).join(' '); };
const pathAbbr = p => (p || '').replace(/^The /, '').split(/[\s:+]+/).filter(w => /^[A-Z]/.test(w)).map(w => w[0]).join('').slice(0, 3);
const POSITIONS = [['President', '회장', 'President'], ['VPE', '교육 부회장', 'Vice President Education'], ['VPM', '회원 부회장', 'Vice President Membership'], ['VPPR', '홍보 부회장', 'Vice President Public Relations'], ['Treasurer', '재무', 'Treasurer'], ['Secretary', '서기', 'Secretary'], ['SAA', '장내 총무', 'Sergeant at Arms']];
const POS_ALIAS = { 'vp education': 'VPE', 'vp membership': 'VPM', 'vp public relations': 'VPPR', 'vp pr': 'VPPR', 'sergeant-at-arms': 'SAA', 'sgt at arms': 'SAA', '부회장(교육)': 'VPE', '교육부회장': 'VPE', '회원부회장': 'VPM', '홍보부회장': 'VPPR', '장내총무': 'SAA', '총무': 'SAA' };
const posInfo = p => { const v = String(p || '').trim().toLowerCase(); if (!v) return null; const k2 = POS_ALIAS[v]; return POSITIONS.find(([k, ko, en]) => k === k2 || [k, ko, en].some(x => x.toLowerCase() === v)) || null; };
const posKey = p => { const i = posInfo(p); return i ? i[0] : String(p || '').trim(); };
const posLabel = p => { const i = posInfo(p); return i ? T(i[1], i[0]) : String(p || ''); };
const posFull = p => { const i = posInfo(p); return i && S.lang === 'en' && i[2] !== i[0] ? i[2] : ''; };
const posHtml = (p, cls = 'xs muted') => { const f = posFull(p); return `<div class="${cls}">${esc(posLabel(p))}</div>${f ? `<div class="xs muted" style="font-size:var(--f12);opacity:.8">${esc(f)}</div>` : ''}`; };
function chairOf(c, m) {
  const mem = S.members[c] || {};
  if (m && m.chair && mem[m.chair]) return mem[m.chair];
  return Object.values(mem).find(x => /회장|president/i.test(x.position || '') && !/부회장|vice/i.test(x.position || '')) || null;
}
function agendaModel(c, m, flowOverride) {
  const club = S.clubs[c] || {}; const L = agLang(c); const TL = (ko, en) => L === 'en' ? en : ko;
  const nm = k => memberName(c, m.roles && m.roles[k]) || '';
  const pres = chairOf(c, m);
  const d = parseD(m.date);
  const nexts = meetingsOf(c).filter(x => x.date > m.date).slice(0, 3).map(x => { const dd = parseD(x.date); return L === 'en' ? `${dd.getMonth() + 1}/${dd.getDate()}` : `${dd.getMonth() + 1}/${dd.getDate()}(${WD_KO[dd.getDay()]})`; });
  let t = m.start || club.start || '19:30';
  const blocks = [];
  for (const b of (flowOverride || flowOf(c, m))) {
    const mins = blockMin(b, m); const at = t; t = addMin(t, mins);
    const who = ({ opening: pres ? pres.name : '', closing: pres ? pres.name : nm('tm'), roles: nm('tm'), speeches: nm('tm'), awards: nm('tm'), tt: nm('ttm'), ds: nm('dsm'), db: nm('dbm'), evaluation: nm('ge') })[b.type] || '';
    const topic = b.type === 'ds' ? m.dsTopic : b.type === 'db' ? m.dbTopic : '';
    const items = (topic ? [{ text: `${TL('주제', 'Topic')}: ${topic}` }] : []).concat(itemsOf(b, L)).map(it => it.auto === 'next' ? { text: nexts.length ? `${TL('다음 모임 날짜', 'Next Meeting')}: ${nexts.join(', ')}` : '' } : { text: it.text || '', who: it.role ? nm(it.role) : '' }).filter(it => it.text);
    const table = b.type === 'speeches' ? [1, 2, 3].map(n => ({ sp: m.roles && m.roles['sp' + n], ev: m.roles && m.roles['ev' + n] })).filter(r => r.sp).map(r => ({ project: projText(r.sp), title: r.sp.title || '', speaker: memberName(c, r.sp), time: r.sp.tmin ? `${r.sp.tmin}-${r.sp.tmax}${TL('분', 'min')}` : '', evaluator: memberName(c, r.ev) })) : null;
    blocks.push({ at, title: b.type === 'custom' ? (b.title || '') : (AG_TITLES[L][b.type] || blockTitle(b, L)), who, items, table, isBreak: b.type === 'break' });
  }
  const fee = club.fee || {};
  const left = [];
  left.push({ lines: [fmtRangeL(m.start, m.end, L)] }); left[left.length - 1].after = [L === 'en' ? m.date : `${pad(d.getMonth() + 1)}월 ${pad(d.getDate())}일, ${['일', '월', '화', '수', '목', '금', '토'][d.getDay()]}요일`];
  if (L === 'en' && club.venue) left.push({ label: 'Venue', lines: [club.venue] });
  if (m.theme) left.push({ label: TL('주제', 'Theme'), lines: [m.theme] });
  if (m.tq) left.push({ label: TL('주제질문', 'Theme Question'), lines: [m.tq] });
  if (m.wod) left.push({ label: TL('오늘의 단어', 'Word of the Day'), bold: [m.wod], lines: [m.wodMeaning, m.wodExample].filter(Boolean) });
  if (fee.on) left.push({ label: L === 'en' ? 'Bank Account' : (fee.target === 'all' ? '회비' : '모임 장소비'), lines: [[fee.bank, fee.account, fee.holder].filter(Boolean).join(' '), fee.amount].filter(Boolean) });
  const offL = Object.entries(S.members[c] || {}).filter(([, x]) => x.officer).map(([id, x]) => ({ i: posInfo(x.position), raw: String(x.position || '').trim(), name: memberName(c, { mid: id, name: x.name }) || x.name || '' }))
    .sort((a, b) => (a.i ? POSITIONS.indexOf(a.i) : 98 + !a.raw) - (b.i ? POSITIONS.indexOf(b.i) : 98 + !b.raw))
    .map(o => { const pos = o.i ? (L === 'en' ? o.i[0] : o.i[1]) : o.raw; return pos ? `${pos}: ${o.name}` : o.name; }).filter(Boolean);
  if (offL.length) left.push({ label: TL('클럽 임원', 'Club Officers'), lines: offL });
  { const dd = DISTRICTS[distOf(c)]; left.push({ lines: ['Toastmasters International', 'www.toastmasters.org', ...(dd || ['District ' + distOf(c)])], links: dd ? [1, 3] : [1] }); }
  if (L === 'ko' && (club.venue || club.address)) left.push({ label: '모임장소', lines: [club.venue, club.address].filter(Boolean) });
  left.push({ label: TL('토스트마스터즈 클럽 미션', 'Club Mission'), lines: [MISSION[L]] });
  return { L, title: club.official || clubNick(c), no: m.no, blocks, left, end: t };
}
const koRange = (a, b) => { const f = (x, ap) => { if (!x) return ''; const [h, mm] = x.split(':').map(Number); return `${ap ? (h < 12 ? '오전 ' : '오후 ') : ''}${((h + 11) % 12) + 1}:${pad(mm)}`; }; const same = a && b && (Number(a.slice(0, 2)) < 12) === (Number(b.slice(0, 2)) < 12); return `${f(a, true)}~${f(b, !same)}`; };
const fmtRangeL = (a, b, L) => { const f = x => { if (!x) return ''; const [h, mm] = x.split(':').map(Number); return `${((h + 11) % 12) + 1}:${pad(mm)}${h >= 12 ? 'pm' : 'am'}`; }; return `${f(a)}-${f(b)}`; };

function vExport() {
  const { c, m: mid } = S.sub || {}; const m = getM(c, mid); if (!m) return topbar(T('아젠다', 'Agenda'), '');
  const off = isOfficer(c);
  let flowCard = '';
  if (off) {
    if (!S.draft.flow) S.draft.flow = clone(flowOf(c, m));
    const ed = flowEditor(S.draft.flow, m, m.start || (S.clubs[c] || {}).start || '19:30', agLang(c));
    const tpls = tplsOf(S.clubs[c] || {}); const curT = S.draft.tplSel !== undefined ? S.draft.tplSel : tplIndexOf(c, m); const mis = sessionMismatch(c, m);
    const sesName = t => t === 'tt' ? T('테이블 토픽', 'Table Topics') : t === 'ds' ? T('토론 세션', 'Discussion Session') : T('디베이트 세션', 'Debate Session');
    const tplRow = tpls.length > 1 ? `<div class="f" style="font-size:var(--f13);color:#5E5E5E;margin:10px 0 6px">${T('아젠다 템플릿', 'Agenda template')}</div><div class="seg" style="margin-bottom:6px;flex-wrap:wrap">${tpls.map((t, i) => `<button class="${i === curT ? 'on' : ''}" style="flex:1 0 auto;white-space:nowrap;padding:0 16px" data-act="flowtpl" data-c="${c}" data-m="${mid}" data-v="${i}">${esc(t.name)}</button>`).join('')}</div>` : '';
    const misRow = mis ? `<div class="row" style="gap:8px;margin:10px 0 4px;padding:12px 12px;border-radius:12px;background:#FFF8E1"><div class="grow small">${T(`역할 예약에서 ${mis.types.map(sesName).join(', ')}을 켰는데 아젠다에는 없어요.`, `${mis.types.map(sesName).join(', ')} is on in role booking but not in the agenda.`)}</div>${mis.tpl !== undefined ? `<button class="btn sm" style="flex:none" data-act="flowtpl" data-c="${c}" data-m="${mid}" data-v="${mis.tpl}">${T(`'${esc(mis.name)}' 적용`, `Use '${esc(mis.name)}'`)}</button>` : ''}</div>` : '';
    flowCard = `<div class="card xo3"><div class="row between"><h2>${T('모임 순서', 'Program')}</h2><span class="xs muted">${T('종료 예정', 'Ends')} <b class="blue">${ed.end}</b></span></div>${tplRow}${misRow}<p class="xs muted" style="margin:4px 0 6px">${T('여기서 고친 내용이 이 모임의 최종 아젠다가 돼요. ≡를 꾹 눌러 세션을, ⠿를 꾹 눌러 줄을 옮겨요.', 'Edits here become this meeting\'s final agenda. Press and hold ≡ to move a session, ⠿ to move a line.')}</p>${ed.html}<div class="row end" style="margin-top:14px;gap:8px"><button class="btn sec sm" data-act="flowreset" data-c="${c}" data-m="${mid}">${T('템플릿으로 되돌리기', 'Reset to template')}</button><button class="btn sm" data-act="flowsave" data-c="${c}" data-m="${mid}" data-stay="1">${T('순서 저장', 'Save program')}</button></div></div>`;
  }
  return `${topbar(T('미리보기 & 내보내기', 'Preview & export'), `${meetingLabel(c, m)}, ${fmtDate(m.date)}`)}
  <div class="xgrid"><div class="xleft">
  <div class="card xo1"><div class="agwrap"><canvas id="agcanvas" width="1240" height="1754"></canvas></div><div class="row between" style="margin-top:12px;gap:8px"><div class="seg grow" style="max-width:320px">${['pdf', 'jpg', 'png', 'jpeg'].map(f => `<button class="${(S.dlFmt || 'pdf') === f ? 'on' : ''}" data-act="dlfmt" data-f="${f}" aria-pressed="${(S.dlFmt || 'pdf') === f}">${f.toUpperCase()}</button>`).join('')}</div><button class="btn red sm" style="flex:none" data-act="dl" data-f="${S.dlFmt || 'pdf'}" data-c="${c}" data-m="${mid}">${T('저장', 'Save')}</button></div></div>
  ${flowCard}
  </div><div class="xright">
  ${off ? (() => { const offs = Object.entries(S.members[c] || {}).filter(([, x]) => x.officer); const cur = chairOf(c, m); const curId = cur ? Object.keys(S.members[c] || {}).find(k => S.members[c][k] === cur) : ''; return offs.length ? `<div class="card xo2"><div class="row between"><h2>${T('의장', 'Chair')}</h2><span class="xs muted">${T('개최 & 맺음말을 맡을 운영진', 'Officer who opens and closes')}</span></div>${(() => { const open = !!S._chairDD; const curX = curId && S.members[c][curId]; return `<div class="mfsec" style="margin-top:12px"><button type="button" class="mfsel ${open ? 'open' : ''} ${curX ? 'has' : ''}" data-act="chairdd" aria-expanded="${open}"><span class="mfsum">${curX ? `${esc(curX.name)}${curX.position ? ` <span class="muted">${esc(curX.position)}</span>` : ''}` : T('운영진을 골라 주세요', 'Choose an officer')}</span><svg class="mfcar" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}"/></svg></button>${open ? `<div class="mflist">${offs.map(([id, x]) => { const on = id === curId; return `<button type="button" class="mfopt ${on ? 'on' : ''}" role="radio" aria-checked="${on}" data-act="chair" data-c="${c}" data-m="${mid}" data-id="${id}"><span class="check ${on ? 'on' : 'off'}">${on ? IC.ok : ''}</span><span class="grow">${esc(x.name)}${x.position ? ` <span class="muted">${esc(x.position)}</span>` : ''}</span></button>`; }).join('')}</div>` : ''}</div>`; })()}</div>` : ''; })() : ''}
  ${off ? `<div class="card xo4"><div class="row between"><h2>${T('채팅용 전체 텍스트', 'Full chat text')}</h2><button class="ibtn tool" data-act="copytext" data-c="${c}" data-m="${mid}" aria-label="${T('복사', 'Copy')}">${IC.copy}</button></div><pre class="small" style="white-space:pre-wrap;background:#F8F6F7;border-radius:12px;padding:12px;margin:10px 0 0;font-family:inherit">${esc(chatText(c, m))}</pre></div>
  <div class="card xo5"><div class="row between"><h2>${T('변경 사항만', 'Changes only')}</h2><button class="ibtn tool" data-act="copydiff" data-c="${c}" data-m="${mid}" aria-label="${T('복사', 'Copy')}">${IC.copy}</button></div><pre class="small" style="white-space:pre-wrap;background:#F8F6F7;border-radius:12px;padding:12px;margin:10px 0 0;font-family:inherit">${esc(diffText(c, m) || T('지난번 복사 이후 바뀐 역할이 없어요.', 'No changes since the last copy.'))}</pre></div>` : ''}
  ${off ? `<div class="xo6 xdone"><p class="xs muted">${T('모임이 끝나고 완료 처리하면 참석자 각자의 역할 기록에 자동으로 반영돼요.', 'Completing a meeting records each person\'s role automatically.')}</p>${m.status === 'final' ? `<button class="btn sec block" data-act="unfinal" data-c="${c}" data-m="${mid}">${T('완료 취소', 'Reopen meeting')}</button>` : `<button class="btn red block" data-act="final" data-c="${c}" data-m="${mid}">${T('모임 완료 & 기록 반영', 'Complete & record')}</button>`}</div>` : ''}
  </div></div>`;
}
function chatText(c, m) {
  const en = agLang(c) === 'en'; const L = (ko, e) => en ? e : ko; const club = S.clubs[c] || {}; const d = parseD(m.date);
  const nm = k => memberName(c, m.roles && m.roles[k]) || '';
  const dateStr = en ? `${WD_EN[d.getDay()]}, ${MON_EN[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${WD_KO[d.getDay()]})`;
  const out = [`[${m.no ? '#' + m.no + ' ' : ''}${clubNick(c)} ${L('정기 모임', 'Regular Meeting')}]`, `${L('일시', 'Date')}: ${dateStr} ${en ? fmtRangeL(m.start, m.end, 'en') : koRange(m.start, m.end)}`, `${L('장소', 'Venue')}: ${club.venue || ''}`];
  if (club.address) out.push(club.address);
  if (club.maps && club.maps.kakao) out.push(club.maps.kakao);
  const fee = club.fee || {};
  if (fee.on) { out.push('', `${fee.target === 'all' ? L('회비', 'Fee') : L('게스트 회비', 'Guest fee')}: ${fee.amount || ''}`); const acc = [fee.bank, fee.account, fee.holder].filter(Boolean).join(' '); if (acc) out.push(`${L('계좌', 'Account')}: ${acc}`); }
  out.push('—', `${L('테마', 'Theme')}: ${m.theme || ''}`, `${L('테마 질문', 'Theme Question')}: ${m.tq || ''}`, '', `${L('오늘의 단어', 'WOD')}: ${m.wod || ''}`);
  if (m.wodMeaning) out.push(m.wodMeaning);
  if (m.wodExample) out.push(m.wodExample);
  out.push('—', `${L('진행자', 'Toastmaster')}: ${nm('tm')}`, `${L('총평가자', 'General Evaluator')}: ${nm('ge')}`);
  for (const x of sessionsOf(m)) { const k = sessionKey(x); out.push(`${x.type === 'tt' ? L('주제 질문 세션 진행자', 'Table Topics Master') : x.type === 'ds' ? L('토론 세션 진행자', 'Discussion Session Master') : x.type === 'db' ? L('디베이트 세션 진행자', 'Debate Session Master') : (x.title || '') + L(' 진행자', ' Leader')}: ${nm(k)}`); const tp = x.type === 'ds' ? m.dsTopic : x.type === 'db' ? m.dbTopic : ''; if (tp) out.push(`${L('주제', 'Topic')}: ${tp}`); }
  out.push('—');
  [1, 2, 3].forEach(n => { if (n > 1) out.push(''); out.push(`${L('발표자', 'Speaker')} ${n}: ${nm('sp' + n)}`, `${L('평가자', 'Evaluator')} ${n}: ${nm('ev' + n)}`); });
  out.push('—', `${L('시간지기', 'Timer')}: ${nm('timer')}`, `${L('어법지기', 'Grammarian')}: ${nm('gram')}`, `${L('어지기', 'Ah-Counter')}: ${nm('ah')}`);
  return out.join('\n');
}
function diffText(c, m) {
  const prev = m.exported || null; if (!prev) return '';
  const out = [];
  for (const k of ROLE_ORDER) { const a = prev[k] || '', b = memberName(c, m.roles && m.roles[k]) || ''; if (a !== b) out.push(`${roleName(k)}: ${a || T('(미정)', '(TBD)')} → ${b || T('(미정)', '(TBD)')}`); }
  return out.length ? `[${m.no ? '#' + m.no + ' ' : ''}${T('역할 변경', 'Role changes')}]\n` + out.join('\n') : '';
}
const clubLogoCache = {};
const tiLogo = new Image(); tiLogo.src = 'assets/toastmasters-logo.png';
function clubLogo(c) { const u = (S.clubs[c] || {}).logo; if (!u) return tiLogo; let im = clubLogoCache[c]; if (!im || im.src !== u) { im = new Image(); if (/^https?:/.test(u)) im.crossOrigin = 'anonymous'; im.src = u; clubLogoCache[c] = im; } return im; }
function wrapText(ctx, text, x, y, maxW, lh) {
  const words = String(text).split(/(\s+)/); let line = '', yy = y;
  const chars = []; for (const w of words) { if (ctx.measureText(w).width > maxW) chars.push(...w.split('')); else chars.push(w); }
  for (const w of chars) { const test = line + w; if (ctx.measureText(test).width > maxW && line.trim()) { ctx.fillText(line.trim(), x, yy); yy += lh; line = w.trimStart(); } else line = test; }
  if (line.trim()) { ctx.fillText(line.trim(), x, yy); yy += lh; }
  return yy;
}
function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function drawAgenda(canvas, c, m) {
  const A = agendaModel(c, m, S.view === 'export' && S.draft.flow ? S.draft.flow : null);
  const ctx = canvas.getContext('2d'); const W = 1240, H = 1754;
  const FAM = "'Noto Sans KR', 'Pretendard', sans-serif", FH = "Montserrat, 'Noto Sans KR', sans-serif";
  const BLUE = '#0B3954', INK = '#1F2328', SUB = '#3A3F44', LINE = '#B9C0C4';
  const Y0 = 380, LX = 52, LW = 226, SEP = 300, RX = 322, TX = 404, RR = W - 52;
  const fit = (txt, maxW) => { let t = String(txt); while (t && ctx.measureText(t).width > maxW) t = t.slice(0, -1); return t; };
  const lines = (txt, maxW) => { const out = []; let cur = ''; for (const w of String(txt).split(/(\s+)/)) { const parts = ctx.measureText(w).width > maxW ? w.split('') : [w]; for (const p of parts) { const tt = cur + p; if (ctx.measureText(tt).width > maxW && cur.trim()) { out.push(cur.trim()); cur = p.trimStart(); } else cur = tt; } } if (cur.trim()) out.push(cur.trim()); return out; };
  const run = (k, draw) => {
    const F = (w, s, fam) => `${w} ${Math.round(s * k)}px ${fam || FAM}`;
    const txt = (s, x, y, align) => { if (draw) { ctx.textAlign = align || 'left'; ctx.fillText(s, x, y); ctx.textAlign = 'left'; } };
    // left column
    let y = Y0;
    for (const sec of A.left) {
      if (sec.label) { ctx.font = F(700, 21); ctx.fillStyle = BLUE; for (const l of lines(sec.label, LW)) { txt(l, LX, y); y += 29 * k; } y += 4 * k; }
      for (const b of sec.bold || []) { ctx.font = F(700, 20); ctx.fillStyle = INK; for (const l of lines(b, LW)) { txt(l, LX, y); y += 28 * k; } }
      (sec.lines || []).forEach((ln, i) => { ctx.font = F(400, 19.5); ctx.fillStyle = sec.links && sec.links.includes(i) ? '#1A5FB4' : SUB; for (const l of lines(ln, LW)) { txt(l, LX, y); y += 28 * k; } });
      for (const b of sec.after || []) { ctx.font = F(700, 20); ctx.fillStyle = INK; for (const l of lines(b, LW)) { txt(l, LX, y); y += 28 * k; } }
      y += 30 * k;
    }
    const leftEnd = y;
    // right column
    y = Y0;
    for (const b of A.blocks) {
      ctx.font = F(400, 20); ctx.fillStyle = INK; txt(b.at, RX, y);
      ctx.font = F(700, 21.5); ctx.fillStyle = b.isBreak ? INK : BLUE; txt(fit(b.title, RR - TX - 220), TX, y);
      if (b.who) { ctx.font = F(400, 20); ctx.fillStyle = INK; txt(fit(b.who, 210), RR, y, 'right'); }
      y += 34 * k;
      if (b.table && b.table.length) {
        const cols = A.L === 'en' ? ['Project', 'Speech Title', 'Speaker', 'Time', 'Evaluator'] : ['프로젝트', '연설제목', '연설자', '시간제한', '평가자'];
        const wr = [0.2, 0.36, 0.15, 0.12, 0.17]; const TW = RR - TX; const xs = [TX]; wr.forEach(w => xs.push(xs[xs.length - 1] + w * TW));
        const rowH = (cells, fs) => { ctx.font = F(400, fs); return Math.max(...cells.map((cc, i) => lines(cc, xs[i + 1] - xs[i] - 14).length)) * 25 * k + 18 * k; };
        const drawRow = (cells, top, h, head) => {
          ctx.font = F(head ? 500 : 400, head ? 18 : 18.5); ctx.fillStyle = INK;
          cells.forEach((cc, i) => { const ls = lines(cc, xs[i + 1] - xs[i] - 14); let ty = top + h / 2 - (ls.length - 1) * 12.5 * k + 7 * k; ls.forEach(l => { txt(l, (xs[i] + xs[i + 1]) / 2, ty, 'center'); ty += 25 * k; }); });
          if (draw) { ctx.strokeStyle = '#8E979C'; ctx.lineWidth = 1.2; ctx.strokeRect(xs[0], top, TW, h); for (let i = 1; i < xs.length - 1; i++) { ctx.beginPath(); ctx.moveTo(xs[i], top); ctx.lineTo(xs[i], top + h); ctx.stroke(); } }
        };
        y -= 18 * k; const hh = 36 * k; drawRow(cols, y, hh, true); y += hh;
        for (const r of b.table) { const cells = [r.project, r.title, r.speaker, r.time, r.evaluator]; const h = rowH(cells, 18.5); drawRow(cells, y, h, false); y += h; }
        y += 30 * k;
      }
      for (const it of b.items) {
        ctx.font = F(400, 19.5); ctx.fillStyle = SUB;
        const ls = lines(it.text, RR - TX - (it.who ? 230 : 0));
        ls.forEach((l, i) => { txt(l, b.table ? RR : TX, y, b.table ? 'right' : 'left'); if (i === 0 && it.who) { ctx.fillStyle = INK; txt(fit(it.who, 210), RR, y, 'right'); ctx.fillStyle = SUB; } y += 29 * k; });
      }
      y += 26 * k;
    }
    if (draw) { ctx.strokeStyle = LINE; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(SEP, Y0 - 30); ctx.lineTo(SEP, Math.min(H - 40, Math.max(y, leftEnd) - 10)); ctx.stroke(); }
    return Math.max(y, leftEnd);
  };
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.textBaseline = 'alphabetic';
  let k = 1; const need = run(1, false); if (need > H - 40) k = Math.max(0.62, (H - 40 - Y0) / (need - Y0));
  // header: full-width band, logo overlapping its lower edge, number + club name
  ctx.fillStyle = BLUE; ctx.fillRect(0, 0, W, 170);
  const lg = clubLogo(c); const hasLogo = !!(lg && lg.complete && lg.naturalWidth); const X0 = hasLogo ? 320 : 62;
  if (hasLogo && lg === tiLogo) ctx.drawImage(lg, 62, 92, 200, 200);
  else if (hasLogo) { ctx.fillStyle = '#fff'; rrect(ctx, 62, 92, 200, 200, 28); ctx.fill(); ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.stroke(); const sc = Math.min(180 / lg.naturalWidth, 180 / lg.naturalHeight); const lw = lg.naturalWidth * sc, lh = lg.naturalHeight * sc; ctx.drawImage(lg, 62 + (200 - lw) / 2, 92 + (200 - lh) / 2, lw, lh); }
  ctx.fillStyle = INK; let fs = 40; const noTxt = A.no ? '#' + A.no : '';
  const widthAt = f => { ctx.font = `700 ${f}px ${FH}`; return (noTxt ? ctx.measureText(noTxt).width + f * 0.85 : 0) + ctx.measureText(A.title).width; };
  while (fs > 26 && widthAt(fs) > W - 60 - X0) fs--; ctx.font = `700 ${fs}px ${FH}`; let x = X0;
  if (noTxt) { ctx.fillText(noTxt, x, 268); x += ctx.measureText(noTxt).width + fs * 0.85; }
  ctx.fillText(fit(A.title, W - 60 - x), x, 268);
  run(k, true);
}
function canvasBlob(canvas, type, q) { return new Promise(res => canvas.toBlob(res, type, q)); }
async function jpegToPdf(canvas) {
  const blob = await canvasBlob(canvas, 'image/jpeg', 0.92); const img = new Uint8Array(await blob.arrayBuffer());
  const enc = new TextEncoder(); const parts = []; const offs = []; let len = 0;
  const push = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const content = `q 595.28 0 0 841.89 0 0 cm /Im0 Do Q`;
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); if (Array.isArray(body)) body.forEach(push); else push(body); push('\nendobj\n'); };
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
  obj(4, [`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`, img, '\nendstream']);
  obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  const xref = len; let x = 'xref\n0 6\n0000000000 65535 f \n'; for (let i = 1; i <= 5; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
  push(x + `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
async function saveFile(filename, blob) {
  let dl = null; if (window.claude && typeof window.claude.use === 'function') { try { dl = await window.claude.use('downloads'); } catch (e) {} }
  if (dl) { try { await dl.save({ filename, data: blob }); toast(T('저장했어요', 'Saved')); } catch (e) { if (e && e.code !== 'declined') toast(T('저장하지 못했어요', 'Could not save')); } return; }
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
async function copy(text) { try { await navigator.clipboard.writeText(text); toast(T('복사했어요', 'Copied')); return true; } catch (e) { S.sheet = () => `<h2>${T('아래 텍스트를 길게 눌러 복사하세요', 'Copy the text below')}</h2><textarea class="inp" style="margin-top:12px" readonly>${esc(text)}</textarea>`; render(); return false; } }

/* ================= log (pathways) ================= */
// rec: role records (default: mine); prof: profile with manual checks (null when it isn't readable, e.g. another member)
const mmdd = d => { const m = String(d || '').match(/^\d{4}-(\d{2})-(\d{2})/); return m ? `${m[1]}/${m[2]}` : ''; };
function pathwaysProgress(rec = myRecords(), prof = S.me) {
  const used = new Set();
  const scs = ((prof && prof.scs) || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || '')); let scsi = 0;
  const res = {};
  for (const lv of [1, 2, 3, 4]) {
    res[lv] = LEVEL_REQS[lv].map(rq => {
      if (rq.manual) { if (prof === null) return { rq, done: false, unknown: true }; const man = ((prof && prof.manual) || {})[rq.manual]; if (man) return { rq, done: true, date: man }; const e = scs[scsi]; if (e) { scsi++; return { rq, done: true, scs: e }; } return { rq, done: false }; }
      const i = rec.findIndex((r, idx) => !used.has(idx) && rq.of.includes(r.type));
      if (i >= 0) { used.add(i); return { rq, done: true, rec: rec[i] }; }
      return { rq, done: false };
    });
  }
  return res;
}
const MON_FULL_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dayLbl = ds => { const d = parseD(ds); return T(`${pad(d.getDate())} (${WD_KO[d.getDay()]})`, `${pad(d.getDate())} ${WD_EN[d.getDay()]}`); };
const logYears = () => { const y = new Date().getFullYear(); return [y - 2, y - 1, y]; };
const logYear = () => { const ys = logYears(); if (!ys.includes(S.logYear)) S.logYear = ys[2]; return S.logYear; };
const yearSeg = () => `<div class="seg" style="width:210px;flex:none">${logYears().map(y => `<button class="${y === logYear() ? 'on' : ''}" data-act="logyear" data-y="${y}">${y}</button>`).join('')}</div>`;
function monthGroups(items, row) { // items sorted newest first, each with .date
  const groups = []; for (const r of items) { const k = (r.date || '').slice(0, 7); let g = groups[groups.length - 1]; if (!g || g.k !== k) groups.push(g = { k, items: [] }); g.items.push(r); }
  return groups.map((g, i) => { const [yy, mm] = g.k.split('-').map(Number); return `<div style="${i ? 'margin-top:10px;padding-top:15px' : 'padding-top:4px'}"><h3 style="margin-bottom:2px">${T(`${mm}월`, MON_FULL_EN[mm - 1])}</h3>${g.items.map(row).join('')}</div>`; }).join('');
}
function vLog() {
  const tab = S.logTab === 'path' ? 'path' : 'refl';
  const level = Number((S.me && S.me.level) || 1);
  const segs = `<div class="segs offtabs">${[['refl', T('복기', 'Reflection')], ['path', T('패스웨이', 'Pathways')]].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="logtab" data-t="${k}">${l}</button>`).join('')}</div>`;
  let dd = '';
  if (tab === 'refl') {
    const ids = myClubIds(); const rf = S.reflClub || 'all';
    const opts = [['all', T('전체', 'All')], ...ids.map(id => [id, clubName(id)]), ['out', T('모임 밖', 'Outside')]];
    const cur = (opts.find(o => o[0] === rf) || opts[0])[1];
    const chev = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${S.logDD ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}"/></svg>`;
    dd = `<div class="dd">${S.logDD ? '<div class="ddveil" data-act="logdd"></div>' : ''}<button class="ddbox" data-act="logdd" aria-expanded="${!!S.logDD}"><span class="ell">${esc(cur)}</span>${chev}</button>${S.logDD ? `<div class="ddlist">${opts.map(([k, l]) => `<button class="${k === rf ? 'on' : ''}" data-act="reflclub" data-c="${k}">${esc(l)}</button>`).join('')}</div>` : ''}</div>`;
  }
  const add = tab === 'refl' ? `<button class="btn sm logadd" data-act="newrefl"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>${T('새 복기', 'New')}</button>` : '';
  const tabs = `<div class="offbar2">${segs}<div class="row" style="gap:8px;min-width:0">${add}${dd}</div></div>`;
  let body = '';
  if (tab === 'path') {
    const pr = pathwaysProgress(); const all = Object.values(pr).flat(); const done = all.filter(x => x.done).length;
    body = `<div class="card"><div class="row between"><h2 class="blue">${T('레벨별 필수 역할', 'Required roles by level')}</h2><span class="small">${T('전체', 'All')} <b>${done} / ${all.length}</b></span></div><div class="bar" style="margin-top:10px"><i style="width:${all.length ? done / all.length * 100 : 0}%"></i></div><p class="xs muted" style="margin:10px 0 0">${T('운영진이 모임을 완료 처리하면 맡은 역할이 날짜, 회차와 함께 자동으로 체크돼요. Successful Club Series 발표는 동그라미를 눌러 직접 체크해요.', 'Roles are checked when officers complete a meeting. Tap the circle to tick Successful Club Series presentations.')}</p></div>
    ${[1, 2, 3, 4].map(lv => { const items = pr[lv]; const n = items.filter(x => x.done).length; return `<div class="card"><div class="row between" style="margin-bottom:4px"><h2>${T('레벨', 'Level')} ${lv}</h2><span class="tag ${n === items.length ? '' : 'gray'}">${n === items.length ? T('완료', 'Done') + ' ' : ''}${n}/${items.length}</span></div><div class="list nolines pwl">${items.map(x => `<div class="li"><span class="check ${x.done ? 'on' : 'off'}" ${x.rq.manual && !x.scs ? `data-act="manual" data-k="${x.rq.manual}" style="cursor:pointer" role="checkbox" aria-checked="${x.done}"` : ''}>${x.done ? IC.ok : ''}</span><div class="grow pwtext"><div class="pwrow"><b class="small">${esc(T(x.rq.ko, x.rq.en))}</b><span class="xs muted pwhen">${x.rec ? `${mmdd(x.rec.date)} ${esc(meetingLabel(x.rec.club, x.rec.meeting))}` : x.scs ? mmdd(x.scs.date) : x.date ? mmdd(x.date) : T('대기', 'Pending')}</span></div>${x.scs ? `<div class="xs muted">${esc(x.scs.title)}</div>` : x.rq.manual && !x.done ? `<div class="xs muted">${T('발표했다면 눌러서 체크', 'Tap to tick when done')}</div>` : ''}</div></div>`).join('')}</div></div>`; }).join('')}`;
  } else {
    const ids = myClubIds(); const rf = S.reflClub || 'all';
    const list = Object.entries(S.refl).map(([id, v]) => ({ id, ...v })).filter(r => (r.date || '').startsWith(String(logYear()))).filter(r => rf === 'all' || (rf === 'out' ? !r.meeting : r.club === rf)).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.savedAt || 0) - (a.savedAt || 0));
    const stars = n => n ? `<span style="color:#8D0801;letter-spacing:1px">${'★'.repeat(n)}</span><span style="color:#D5DADA;letter-spacing:1px">${'★'.repeat(5 - n)}</span>` : '';
    const chips = '';
    body = `${chips}<button class="fab" data-act="newrefl"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>${T('새 복기', 'New')}</button>
    <div class="card"><div class="row" style="justify-content:center;margin-bottom:4px">${yearSeg()}</div>${list.length ? monthGroups(list, r => { const m = r.club && r.meeting ? getM(r.club, r.meeting) : null; const name = m ? meetingLabel(r.club, m) : (r.roleText || (r.club ? clubName(r.club) : T('모임 밖 복기', 'Outside a meeting'))); return `<div class="row" style="padding:8px 0;gap:12px"><button class="row grow" style="border:0;background:none;text-align:left;cursor:pointer;font:inherit;padding:4px 0;gap:12px;min-width:0" data-act="openrefl" data-id="${esc(r.id)}"><span class="xs muted" style="width:52px;flex:none;white-space:nowrap">${dayLbl(r.date || todayStr())}</span><b class="small ell" style="min-width:0;flex:1">${esc(name)}</b><span class="xs" style="flex:none">${stars((r.answers || {}).rating)}</span></button><span class="row" style="gap:2px;flex:none"><button class="ibtn tool" style="width:32px;height:32px" data-act="openrefl" data-id="${esc(r.id)}" aria-label="${T('수정', 'Edit')}" title="${T('수정', 'Edit')}">${IC.pen}</button><button class="dclear" data-act="delreflask" data-id="${esc(r.id)}" aria-label="${T('삭제', 'Delete')}" title="${T('삭제', 'Delete')}">${IC.x}</button></span></div>`; }) : `<div class="empty-state">${T('아직 복기가 없어요.', 'No reflections yet.')}</div>`}</div>`;
  }
  return `${tabs}${body}`;
}

/* ================= Distinguished Club Program ================= */
const progYear = () => { const d = new Date(); const y = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${String(y + 1).slice(2)}`; };
const DCP_GOALS = [
  ['edu', '레벨 1 수료 4명', 'Four Level 1 awards', x => x.l1 >= 4],
  ['edu', '레벨 2 수료 2명', 'Two Level 2 awards', x => x.l2 >= 2],
  ['edu', '레벨 2 수료 2명 더', 'Two more Level 2 awards', x => x.l2 >= 4],
  ['edu', '레벨 3 수료 2명', 'Two Level 3 awards', x => x.l3 >= 2],
  ['edu', '레벨 4, 패스 완료, DTM 1명', 'One Level 4, Path Completion, or DTM', x => x.l4 >= 1],
  ['edu', '레벨 4, 패스 완료, DTM 1명 더', 'One more Level 4, Path Completion, or DTM', x => x.l4 >= 2],
  ['mem', '신규, 이중, 재가입 회원 4명', 'Four new, dual, or reinstating members', x => x.newm >= 4],
  ['mem', '신규, 이중, 재가입 회원 4명 더', 'Four more new, dual, or reinstating members', x => x.newm >= 8],
  ['train', '운영진 4명 이상 교육 (1, 2차 모두)', 'At least four officers trained in both periods', x => x.t1 >= 4 && x.t2 >= 4],
  ['admin', '회비 기한 내 납부(8명) + 운영진 명단 제출', 'On-time dues (8 members) + officer list', x => !!x.dues && !!x.olist],
];
function dcpCalc(x) {
  const met = DCP_GOALS.map(g => g[3](x)); const n = met.filter(Boolean).length;
  const members = Number(x.members) || 0, growth = members - (Number(x.base) || 0);
  const qualifies = !!x.csp && (members >= 20 || growth >= 3);
  let level = '';
  if (qualifies) { if (n >= 10 && members >= 25) level = 'smedley'; else if (n >= 9 && members >= 20) level = 'president'; else if (n >= 7 && (members >= 20 || growth >= 5)) level = 'select'; else if (n >= 5) level = 'dist'; }
  return { met, n, members, growth, qualifies, level };
}
function dcpView(noSwitch) {
  const offs = myClubIds().filter(isOfficer); if (!S.dcpClub || !offs.includes(S.dcpClub)) S.dcpClub = offs[0];
  const c = S.dcpClub, py = progYear(); const x = { l1: 0, l2: 0, l3: 0, l4: 0, newm: 0, t1: 0, t2: 0, base: 0, members: 0, ...(((S.clubs[c] || {}).dcp || {})[py] || {}) };
  const r = dcpCalc(x);
  const LV = { dist: T('Distinguished', 'Distinguished'), select: 'Select Distinguished', president: "President's Distinguished", smedley: 'Smedley Distinguished' };
  // headline: where the club stands now; nextLine: how far to the next level
  const ORDER = [['dist', 5], ['select', 7], ['president', 9], ['smedley', 10]];
  const memNeed = k => k === 'select' ? Math.max(0, Math.min(20 - r.members, 5 - r.growth)) : k === 'president' ? Math.max(0, 20 - r.members) : k === 'smedley' ? Math.max(0, 25 - r.members) : 0;
  const toGo = ([k, g]) => { const left = Math.max(0, g - r.n), mem = memNeed(k), parts = [];
    if (left) parts.push(T(`${left}개`, `${left} more goal${left > 1 ? 's' : ''}`));
    if (mem) parts.push(T(`회원 ${mem}명`, `${mem} more member${mem > 1 ? 's' : ''}`));
    return parts.join(T(' + ', ' + ')); };
  let headline, nextLine = '';
  const where = r.level ? LV[r.level] : T(`목표 ${r.n}/10 달성`, `${r.n} of 10 goals`) + (r.n >= 5 && !r.qualifies ? T(' (자격 요건 미충족)', ' (not yet qualified)') : '');
  if (r.level) {
    headline = T(`당신 클럽은 ${LV[r.level]}를 달성했습니다!`, `Your club is ${LV[r.level]}!`);
    const nx = ORDER[ORDER.findIndex(o => o[0] === r.level) + 1];
    if (nx) { const g = toGo(nx); nextLine = g ? T(`${LV[nx[0]]}까지 ${g}`, `${g} to ${LV[nx[0]]}`) : ''; }
    else nextLine = T('최고 단계에 올랐어요.', 'Top level reached.');
  } else {
    const left = Math.max(0, 5 - r.n);
    headline = left ? T(`${left}개만 더하면 Distinguished Club이 돼요!`, `${left} more goal${left > 1 ? 's' : ''} to become a Distinguished Club!`) : T('자격 요건만 채우면 Distinguished!', 'Qualify to be Distinguished!');
    const g = toGo(ORDER[1]); nextLine = g ? T(`Select Distinguished까지 ${g}`, `${g} to Select Distinguished`) : '';
  }
  // members still working on each level (officer-set level, else first unfinished level)
  const byLv = {}; for (const [id, mm] of Object.entries(S.members[c] || {})) { if (!mm.name) continue; const lv = Math.min(curLevel(c, id), 4); (byLv[lv] = byLv[lv] || []).push(mm.name); }
  const who = lv => { const ns = (byLv[lv] || []).sort((a, b) => a.localeCompare(b)); return `<div class="dcpwho">${ns.length ? ns.map(n => `<span class="tag gray">${esc(n)}</span>`).join('') : `<span class="xs muted">${T('해당하는 사람이 없어요', 'No one at this level')}</span>`}</div>`; };
  const step = (f, label, max) => `<div class="li"><div class="grow small">${label}</div><button class="ibtn" style="background:#F8F6F7" data-act="dcpstep" data-f="${f}" data-d="-1" aria-label="-">−</button><b style="width:34px;text-align:center">${x[f] || 0}</b><button class="ibtn" style="background:#F8F6F7" data-act="dcpstep" data-f="${f}" data-d="1" aria-label="+">+</button>${max ? `<span class="xs muted" style="width:28px">/${max}</span>` : '<span style="width:28px"></span>'}</div>`;
  const tog = (f, label) => `<div class="li"><div class="grow small">${label}</div><button class="check ${x[f] ? 'on' : 'off'}" style="border:${x[f] ? '0' : '2px solid #C8CDCD'};cursor:pointer;background:${x[f] ? '#8D0801' : 'transparent'}" data-act="dcptog" data-f="${f}" role="checkbox" aria-checked="${!!x[f]}">${x[f] ? IC.ok : ''}</button></div>`;
  return `${offs.length > 1 && !noSwitch ? `<div style="padding:0 12px 12px"><div class="segs">${offs.map(id => `<button class="${id === c ? 'on' : ''}" data-act="dcpclub" data-c="${id}">${esc(clubName(id))}</button>`).join('')}</div></div>` : ''}
  <div class="card"><div class="row between" style="align-items:flex-start;gap:12px"><div><h2>${headline}</h2><div class="xs muted">${py} (${T('7월 1일 ~ 6월 30일', 'Jul 1 – Jun 30')})</div></div><b class="blue" style="font-family:Montserrat;font-size:var(--f26)">${r.n}<span class="small muted">/10</span></b></div>
  <div class="bar" style="margin:12px 0"><i style="width:${r.n * 10}%"></i></div>
  <div class="dcpnow"><div><div class="xs muted">${T('현재 위치', 'Where we are')}</div><b class="small">${where}</b></div><div><div class="xs muted">${T('다음 목표', 'Next goal')}</div><b class="small">${nextLine || '-'}</b></div></div>
  <p class="xs ${r.qualifies ? 'blue' : 'red'}" style="margin:10px 0 0">${r.qualifies ? T('자격 요건을 충족했어요.', 'Qualifying requirements met.') : T('자격 요건: 클럽 성공 계획 9월 30일까지 제출 + 6월 30일 기준 회원 20명 또는 순증가 3명', 'To qualify: Club Success Plan by Sep 30 + 20 members or net growth of 3 by Jun 30')}</p></div>
  <div class="card"><h2 style="margin-bottom:4px">Distinguished Club Program Goals</h2><div class="list nolines">${DCP_GOALS.map((g, i) => `<div class="li"><span class="check ${r.met[i] ? 'on' : 'off'}">${r.met[i] ? IC.ok : ''}</span><span class="small grow">${i + 1}. ${esc(T(g[1], g[2]))}</span></div>`).join('')}</div></div>
  <div class="card"><h2 style="margin-bottom:4px">${T('교육 & 회원', 'Education & membership')}</h2><div class="list nolines edu">${step('l1', T('레벨 1 수료자', 'Level 1 awards'), 4)}${who(1)}${step('l2', T('레벨 2 수료자', 'Level 2 awards'), 4)}${who(2)}${step('l3', T('레벨 3 수료자', 'Level 3 awards'), 2)}${who(3)}${step('l4', T('레벨 4, 패스 완료, DTM', 'Level 4 / Path / DTM'), 2)}${who(4)}${step('newm', T('신규, 이중, 재가입 회원', 'New, dual, reinstating members'), 8)}</div></div>
  <div class="card"><h2 style="margin-bottom:4px">${T('교육 이수 & 행정', 'Training & admin')}</h2><div class="list nolines">${step('t1', T('1차 교육 이수 운영진 (6–8월)', 'Officers trained, Jun–Aug'), 4)}${step('t2', T('2차 교육 이수 운영진 (11–2월)', 'Officers trained, Nov–Feb'), 4)}${tog('dues', T('회비 기한 내 납부 (8명, 갱신 3명 이상)', 'Dues on time (8 members, 3+ renewing)'))}${tog('olist', T('운영진 명단 기한 내 제출', 'Officer list on time'))}</div></div>
  <div class="card"><h2 style="margin-bottom:4px">${T('자격 요건', 'Qualifying')}</h2><div class="list">${tog('csp', T('클럽 성공 계획 제출 (9월 30일까지)', 'Club Success Plan by Sep 30'))}${step('base', T('7월 1일 기준 회원 수', 'Membership base (Jul 1)'), 0)}${step('members', T('현재 회원 수', 'Current members'), 0)}</div><p class="xs muted" style="margin:8px 0 0">${T(`순증가 ${r.growth}명. 공식 진행 상황은 dashboards.toastmasters.org에서 확인하세요.`, `Net growth ${r.growth}. Official progress: dashboards.toastmasters.org`)}</p></div>`;
}

/* ================= officer page: DCP + members' Pathways roles ================= */
function vOfficer() {
  const offs = myClubIds().filter(isOfficer);
  if (!offs.length) return `<div class="card empty-state">${T('운영진만 볼 수 있어요.', 'For club officers only.')}</div>`;
  if (!S.dcpClub || !offs.includes(S.dcpClub)) S.dcpClub = offs[0];
  const c = S.dcpClub, tab = S.offTab === 'members' ? 'members' : 'dcp';
  const tabs = `<div class="segs offtabs">${[['dcp', 'DCP'], ['members', T('멤버 관리', 'Members')]].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="offtab" data-t="${k}">${l}</button>`).join('')}</div>`;
  const chev = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${S.offDD ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}"/></svg>`;
  const dd = offs.length < 2 ? `<div class="ddbox static"><span class="ell">${esc(clubName(c))}</span></div>` : `<div class="dd">${S.offDD ? '<div class="ddveil" data-act="offdd"></div>' : ''}<button class="ddbox" data-act="offdd" aria-expanded="${!!S.offDD}"><span class="ell">${esc(clubName(c))}</span>${chev}</button>${S.offDD ? `<div class="ddlist">${offs.map(id => `<button class="${id === c ? 'on' : ''}" data-act="dcpclub" data-c="${id}">${esc(clubName(id))}</button>`).join('')}</div>` : ''}</div>`;
  const sw = `<div class="offbar2">${tabs}${dd}</div>`;
  return sw + (tab === 'dcp' ? dcpView(true) : memberPathways(c));
}
// Officer notes per member (officers only): goal, current level, liked / disliked roles, memo
const NOTE_ROLES = [['tm', '진행자', 'Toastmaster'], ['ge', '총평가자', 'General Evaluator'], ['ttm', '주제 질문 진행자', 'Table Topics Master'], ['tts', '주제 질문 발표자', 'Table Topics Speaker'], ['sp', '연설자', 'Speaker'], ['ev', '평가자', 'Evaluator'], ['timer', '시간지기', 'Timer'], ['gram', '어법지기', 'Grammarian'], ['ah', '어지기', 'Ah-Counter']];
const notesSub = {};
function notesOf(c) {
  if (!notesSub[c]) { S.notes = S.notes || {}; notesSub[c] = Store.onCol(`clubs/${c}/notes`, docs => { S.notes[c] = Object.fromEntries(docs.map(d => [d.id, d])); scheduleRender(); }); }
  return (S.notes && S.notes[c]) || {};
}
function noteOf(c, id) { return notesOf(c)[id] || {}; }
async function saveNote(c, id, patch) {
  const cur = { ...noteOf(c, id) }; delete cur.id; const next = { ...cur, ...patch };
  S.notes = S.notes || {}; S.notes[c] = { ...(S.notes[c] || {}), [id]: { id, ...next } };
  await Store.set(`clubs/${c}/notes/${id}`, next);
}
// current level: what officers set, else the first level whose required roles aren't all done
function curLevel(c, id, pr) {
  const n = Number(noteOf(c, id).level); if (n >= 1 && n <= 5) return n;
  const own = Number(((S.members[c] || {})[id] || {}).level); if (own >= 1 && own <= 5) return own;
  pr = pr || pathwaysProgress(memberRecords(c, id), null);
  for (const lv of [1, 2, 3, 4]) if (pr[lv].some(i => !i.unknown && !i.done)) return lv;
  return 5;
}
function memberPathways(c) {
  const all = Object.entries(S.members[c] || {}).map(([id, x]) => ({ id, ...x })).filter(x => x.name).sort((a, b) => a.name.localeCompare(b.name));
  const open = S.memOpen || (S.memOpen = {});
  const card = x => {
    const pr = pathwaysProgress(memberRecords(c, x.id), null); const nt = noteOf(c, x.id); const lv = curLevel(c, x.id, pr);
    const items = lv <= 4 ? pr[lv].filter(i => !i.unknown) : []; const done = items.filter(i => i.done).length;
    const isOpen = !!open[x.id];
    if (!isOpen && S._rmSeen) S._rmSeen.k.delete('m:' + c + '/' + x.id + ':' + (S.year || ''));
    const recs = memberRecords(c, x.id); const last = recs.length ? recs[recs.length - 1].date : '';
    const gap = last ? Math.floor((new Date(todayStr()) - new Date(last)) / 864e5) : Infinity;
    const lastTag = gap > 30 ? `<span class="tag punsure">${last ? T(`마지막 역할 ${Number(last.slice(5, 7))}/${Number(last.slice(8))}`, `Last role ${Number(last.slice(5, 7))}/${Number(last.slice(8))}`) : T('역할 기록 없음', 'No roles yet')}</span>` : '';
    // roles the member picked in their own profile (read-only here)
    const picks = (list, cls) => (list || []).length ? `<div class="row wrap" style="gap:8px">${list.map(k => { const r = NOTE_ROLES.find(z => z[0] === k); return `<span class="tag ${cls}">${esc(r ? T(r[1], r[2]) : k)}</span>`; }).join('')}</div>` : `<p class="xs muted" style="margin:0">${T('아직 고르지 않았어요.', 'Not picked yet.')}</p>`;
    const body = isOpen ? `<div class="mbody">
      <div class="mfield"><div class="mlabel">${T('목표', 'Goal')}</div><input class="inp" data-note="goal" data-c="${c}" data-v="${x.id}" value="${esc(nt.goal || '')}" placeholder="${T('예: 올해 레벨 3 완료', 'e.g. Finish Level 3 this year')}"></div>
      <div class="mfield"><div class="mlabel row between"><span>${T('패스웨이', 'Pathways')}</span><div class="seg mlv">${[1, 2, 3, 4, 5].map(v => `<button class="${v === lv ? 'on' : ''}" data-act="notelevel" data-c="${c}" data-v="${x.id}" data-l="${v}">L${v}</button>`).join('')}</div></div>
        ${lv <= 4 ? `<div class="mreqs">${items.map(i => `<div class="mreq ${i.done ? 'done' : ''}"><span class="check ${i.done ? 'on' : 'off'}">${i.done ? IC.ok : ''}</span><span class="small grow">${esc(T(i.rq.ko, i.rq.en))}</span>${i.done && i.rec ? `<span class="xs muted">${esc(fmtDate(i.rec.date))}</span>` : ''}</div>`).join('')}</div>` : `<p class="xs muted" style="margin:6px 0 0">${T('레벨 5는 필수 역할이 없어요.', 'Level 5 has no required roles.')}</p>`}</div>
      ${(() => { const [leg, chart] = roleMixCard(false, recs, 'parts', c + '/' + x.id); return `<div class="mfield"><div class="mlabel row between" style="gap:12px;flex-wrap:wrap"><span>${T('올해 역할 구성', 'Role mix this year')}</span>${leg}</div>${chart}</div>`; })()}
      <div class="mfield mpicks"><div><div class="mlabel">${T('자신 있는 역할', 'Confident roles')}</div>${picks(x.confident, 'pconf')}</div><div><div class="mlabel">${T('자신 없는 역할', 'Less sure roles')}</div>${picks(x.unsure, 'punsure')}</div></div>
      <div class="mfield"><div class="mlabel">${T('메모', 'Memo')} <span class="xs muted" style="font-weight:400">${T('운영진만 볼 수 있어요', 'Officers only')}</span></div><textarea class="inp" rows="3" data-note="memo" data-c="${c}" data-v="${x.id}" placeholder="${T('운영진끼리 공유할 메모', 'Notes for officers')}">${esc(nt.memo || '')}</textarea></div>
    </div>` : '';
    return `<div class="card mcard ${isOpen ? 'open' : ''}"><div class="mhead" data-act="memopen" data-v="${x.id}" role="button" aria-expanded="${isOpen}"><span class="small mname">${esc(x.name)}</span>${x.uid && x.uid === S.uid ? `<span class="tag you">${T('나', 'You')}</span>` : ''}${!nt.level && Number(x.level) ? `<span class="tag pconf">${T('본인', 'Self')}</span>` : ''}<span class="grow"></span><span class="tag gray">L${Math.min(lv, 5)}${lv <= 4 ? ` ${done}/${items.length}` : ''}</span>${lastTag}${nt.level || Number(x.level) ? '' : `<span class="tag gray">${T('추정', 'Est.')}</span>`}<span class="fbtn"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg></span></div>${body}</div>`;
  };
  const group = (title, list) => `<h2 class="msec">${title} <span class="small muted" style="font-weight:600">${list.length}</span></h2>${list.length ? list.map(card).join('') : `<div class="card"><p class="small muted" style="margin:0">${T('없어요.', 'None.')}</p></div>`}`;
  return `${group(T('멤버', 'Members'), all.filter(x => !x.officer))}${group(T('운영진', 'Officers'), all.filter(x => x.officer))}
  <p class="xs muted" style="margin:0 24px 16px">${T('패스웨이는 확정된 모임 기록 기준이에요. 레벨은 운영진이 정한 값, 없으면 본인이 내 정보에 적은 값(“본인”), 그것도 없으면 필수 역할을 아직 다 못 한 첫 레벨(“추정”)을 써요. DCP 화면에도 같은 레벨이 반영돼요.', 'Pathways counts finalized meetings. Level comes from officers, else the member’s own profile (“self”), else the first level with required roles left (“est.”). DCP uses the same level.')}</p>`;
}

/* ================= summary ================= */
const GROWTH = [
  { id: 'conf', ko: '자신감', en: 'Confidence', color: '#8D0801' },
  { id: 'nerve', ko: '침착함', en: 'Composure', color: '#0B3954' },
  { id: 'time', ko: '시간 관리', en: 'Timing', color: '#E3C93F' },
  { id: 'words', ko: '어휘력', en: 'Vocabulary', color: '#A9B2B1' },
];
// lowest option = 1 point, +1 per step up. N/A answers are skipped.
const QSCORE = { nerve: { order: [2, 1, 0] }, conf: { order: [0, 1, 2, 3] }, time: { order: [2, 1, 0], skip: 3 }, words: { order: [2, 1, 0] } };
const QMAX = Object.fromEntries(Object.entries(QSCORE).map(([k, v]) => [k, v.order.length]));
function qScore(a, id) { if (!a) return null; const q = QSCORE[id]; const v = a[id]; if (typeof v !== 'number' || v === q.skip) return null; const i = q.order.indexOf(v); return i < 0 ? null : i + 1; }
function smoothPath(pts) {
  const n = pts.length; if (n < 2) return n ? `M${pts[0][0]},${pts[0][1]}` : '';
  const dx = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx.push(pts[i + 1][0] - pts[i][0]); m.push((pts[i + 1][1] - pts[i][1]) / dx[i]); }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : 3 * (dx[i - 1] + dx[i]) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) { const h = dx[i] / 3; d += ` C${pts[i][0] + h},${pts[i][1] + t[i] * h} ${pts[i + 1][0] - h},${pts[i + 1][1] - t[i + 1] * h} ${pts[i + 1][0]},${pts[i + 1][1]}`; }
  return d;
}
function growthCompare(refl, key, head, seg) {
  const yNow = new Date().getFullYear(), yPrev = yNow - 1; const single = key !== 'all'; const meas = single ? GROWTH.filter(g => g.id === key) : GROWTH;
  const f1 = x => (Math.round(x * 10) / 10).toFixed(1);
  const scoreOf = r => { const vs = meas.map(g => { const v = qScore(r.answers, g.id); return v == null ? null : single ? v : (v - 1) / (QMAX[g.id] - 1) * 100; }).filter(v => v != null); return vs.length ? vs.reduce((x, y) => x + y, 0) / vs.length : null; };
  const nowCol = single ? meas[0].color : '#0B3954'; const prevCol = '#A9B2B1';
  const ser = [[yPrev, prevCol, true], [yNow, nowCol, false]].map(([y, col, dash]) => { const by = {}; for (const r of refl) { if (!(r.date || '').startsWith(String(y))) continue; const v = scoreOf(r); if (v == null) continue; const mo = Number(r.date.slice(5, 7)) - 1; (by[mo] = by[mo] || []).push(v); } return { y, col, dash, by }; });
  if (!ser.some(x => Object.keys(x.by).length)) return `<div class="card">${head}${seg}<div class="empty-state">${T('복기가 쌓이면 작년과 올해를 비교해 보여 줘요.', 'Reflections show a last-year vs this-year comparison here.')}</div></div>`;
  const YMAX = single ? QMAX[key] : 100, lo = single ? 1 : 0;
  const W = 340, H = 170, L = single ? 22 : 34, Rr = 12, Tt = 14, B = 26; const X = i => L + i * (W - L - Rr) / 11; const Y = v => Tt + (1 - (v - lo) / (YMAX - lo)) * (H - Tt - B);
  const ticks = single ? Array.from({ length: YMAX }, (_, i) => i + 1) : [0, 50, 100];
  let g = ''; for (const t of ticks) g += `<line x1="${L}" x2="${W - Rr}" y1="${Y(t)}" y2="${Y(t)}" stroke="#D5DADA" stroke-dasharray="3 3"/><text x="${L - 7}" y="${Y(t) + 4}" font-size="10" fill="#A9B2B1" text-anchor="end">${single ? t : t + '%'}</text>`;
  for (const x of ser) {
    const xy = Array.from({ length: 12 }, (_, mo) => mo).filter(mo => x.by[mo]).map(mo => { const v = x.by[mo].reduce((p, q) => p + q, 0) / x.by[mo].length; return [X(mo), Y(v), v]; });
    if (xy.length > 1) g += `<path d="${smoothPath(xy)}" fill="none" stroke="${x.col}" stroke-width="${x.dash ? 2 : 3}" ${x.dash ? 'stroke-dasharray="5 4"' : ''} stroke-linejoin="round" stroke-linecap="round"/>`;
    xy.forEach((p, i) => { g += `<circle cx="${p[0]}" cy="${p[1]}" r="${i === xy.length - 1 ? 4 : 2.5}" fill="${i === xy.length - 1 ? x.col : '#fff'}" stroke="${x.col}" stroke-width="2"><title>${x.y}, ${MON_EN[Math.round((p[0] - L) / ((W - L - Rr) / 11))]}: ${single ? f1(p[2]) : Math.round(p[2]) + '%'}</title></circle>`; });
  }
  for (let mo = 0; mo < 12; mo += 2) g += `<text x="${X(mo)}" y="${H - 6}" font-size="10.5" fill="#5E5E5E" text-anchor="middle">${T(mo + 1 + '월', MON_EN[mo])}</text>`;
  const legend = `<div class="row wrap xs muted" style="gap:12px;justify-content:flex-end;margin-bottom:4px">${ser.map(x => `<span class="row" style="gap:4px"><i style="width:14px;height:0;border-top:${x.dash ? '2px dashed' : '3px solid'} ${x.col};display:inline-block"></i>${x.y}</span>`).join('')}</div>`;
  return `<div class="card">${head}${seg}${legend}<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${T('작년과 올해 비교', 'Last year vs this year')}">${g}</svg></div>`;
}
function growthCard(refl) {
  const tabs = [{ id: 'all', ko: '전체', en: 'Total' }, ...GROWTH];
  if (!tabs.some(g => g.id === S.growKey)) S.growKey = 'all';
  const key = S.growKey; const f1 = x => (Math.round(x * 10) / 10).toFixed(1);
  const rs = refl.map(r => (r.answers || {}).rating).filter(Boolean);
  const head = `<div class="row between"><h2>${T('오늘의 나', 'Reflections')} <span class="small muted" style="font-weight:400">${T(`${refl.length}회 기록`, `${refl.length} saved`)}</span></h2>${rs.length ? `<b style="color:#8D0801">★ ${(rs.reduce((a, b) => a + b, 0) / rs.length).toFixed(1)}</b>` : ''}</div>`;
  const seg = `<div class="segfade" style="margin:12px 0 10px"><div class="segs">${tabs.map(g => `<button class="${g.id === key ? 'on' : ''}" style="font-size:var(--f12);padding:0 12px" data-act="growkey" data-k="${g.id}">${g.color ? `<i style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${g.color};margin-right:4px;vertical-align:1px"></i>` : ''}${T(g.ko, g.en)}</button>`).join('')}</div></div>`;
  const shown = key === 'all' ? GROWTH : GROWTH.filter(g => g.id === key);
  if (S.year === 'all') return growthCompare(refl, key, head, seg);
  const series = shown.map(g => ({ g, pts: refl.map(r => ({ date: r.date, v: qScore(r.answers, g.id) })).filter(x => x.v != null) }));
  const months = [...new Set(refl.map(r => (r.date || '').slice(0, 7)).filter(Boolean))].sort();
  if (months.length < 2 || !series.some(x => x.pts.length)) return `<div class="card">${head}${seg}<div class="empty-state">${T('두 달 이상 복기가 쌓이면 흐름이 보여요.', 'Reflections from two or more months show your trend here.')}</div></div>`;
  const single = shown.length === 1; const YMAX = single ? QMAX[shown[0].id] : 100;
  // one measure: its own points (1..3 or 1..4). Total: each measure as % of its range so 3- and 4-point questions share one axis.
  const conv = (id, v) => single ? v : (v - 1) / (QMAX[id] - 1) * 100;
  const W = 340, H = 170, L = single ? 22 : 34, Rr = 12, Tt = 14, B = 26; const X = i => L + i * (W - L - Rr) / (months.length - 1); const lo = single ? 1 : 0; const Y = v => Tt + (1 - (v - lo) / (YMAX - lo)) * (H - Tt - B);
  const ticks = single ? Array.from({ length: YMAX }, (_, i) => i + 1) : [0, 50, 100];
  let g = ''; for (const t of ticks) g += `<line x1="${L}" x2="${W - Rr}" y1="${Y(t)}" y2="${Y(t)}" stroke="#D5DADA" stroke-dasharray="3 3"/><text x="${L - 7}" y="${Y(t) + 4}" font-size="10" fill="#A9B2B1" text-anchor="end">${single ? t : t + '%'}</text>`; let defs = '', area = '', lines = '', dots = '';
  for (const { g: gg, pts } of series) {
    const by = {}; for (const p of pts) (by[p.date.slice(0, 7)] = by[p.date.slice(0, 7)] || []).push(p.v);
    const xy = months.map((m, i) => { if (!by[m]) return null; const v = by[m].reduce((a, b) => a + b, 0) / by[m].length; return [X(i), Y(conv(gg.id, v)), v]; }).filter(Boolean);
    const gid = 'gg' + gg.id; const top = single ? 0.42 : 0.16; const line = smoothPath(xy);
    defs += `<linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${gg.color}" stop-opacity="${top}"/><stop offset="1" stop-color="${gg.color}" stop-opacity="0"/></linearGradient>`;
    if (xy.length > 1) area += `<path d="${line} L${xy[xy.length - 1][0]},${Y(1)} L${xy[0][0]},${Y(1)} Z" fill="url(#${gid})"/>`;
    lines += `<path d="${line}" fill="none" stroke="${gg.color}" stroke-width="${single ? 3 : 2.5}" stroke-linejoin="round" stroke-linecap="round"/>`;
    xy.forEach((p, i) => { const last = i === xy.length - 1; if (!last) return; dots += `<circle cx="${p[0]}" cy="${p[1]}" r="${last ? 4.5 : 3.5}" fill="${last ? gg.color : '#fff'}" stroke="${gg.color}" stroke-width="2"><title>${T(gg.ko, gg.en)}: ${f1(p[2])}</title></circle>`; if (single && last) dots += `<text x="${p[0]}" y="${p[1] - 10}" dx="-6" font-size="11" font-weight="600" fill="${gg.color === '#E3C93F' ? '#8A7414' : gg.color === '#A9B2B1' ? '#5E5E5E' : gg.color}" text-anchor="end">${f1(p[2])}</text>`; });
  }
  g = `<defs>${defs}</defs>` + g + area + lines + dots;
  const step = Math.ceil(months.length / 6); months.forEach((m, i) => { if (i % step && i !== months.length - 1) return; const mo = Number(m.slice(5)); g += `<text x="${X(i)}" y="${H - 6}" font-size="10.5" fill="#5E5E5E" text-anchor="middle">${T(mo + '월', MON_EN[mo - 1])}</text>`; });
  const legend = `<div class="row wrap xs muted" style="gap:12px;justify-content:flex-end;margin-bottom:4px">${shown.map(gg => `<span class="row" style="gap:4px"><i style="width:12px;height:3px;border-radius:2px;background:${gg.color};display:inline-block"></i>${T(gg.ko, gg.en)}</span>`).join('')}</div>`;
  return `<div class="card">${head}${seg}<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${T('월별 평균 점수', 'Monthly average scores')}">${g}</svg><p class="xs muted" style="margin:6px 0 0">${single ? '' : T('자신감은 답이 4개, 나머지는 3개라 전체에서는 가장 낮은 답 0%, 가장 좋은 답 100%로 맞춰 그렸어요.', 'Confidence has 4 answers and the others 3, so Total maps the lowest answer to 0% and the best to 100%.')}</p></div>`;
}
function heatmap(yr) {
  if (!yr) return '';
  const wk = {}; // key month-week -> meetings
  const seen = new Set();
  for (const r of myRecords()) { if (!r.date.startsWith(yr)) continue; const d = parseD(r.date); const k = d.getMonth() + '-' + Math.min(4, Math.floor((d.getDate() - 1) / 7)); wk[k] = (wk[k] || 0) + 1; }
  let cells = '';
  for (let w = 0; w < 5; w++) for (let mo = 0; mo < 12; mo++) { const n = wk[mo + '-' + w] || 0; cells += `<span class="${n ? 'l' + Math.min(5, n) : ''}" title="${T(`${mo + 1}월 ${w + 1}주, 역할 ${n}개`, `${MON_EN[mo]} week ${w + 1}, ${n} role${n === 1 ? '' : 's'}`)}"></span>`; }
  for (let mo = 0; mo < 12; mo++) cells += `<span class="ml">${T(mo + 1 + '월', MON_EN[mo])}</span>`;
  return `<div class="hm" style="margin-top:16px" role="img" aria-label="${T('주별 모임 참여 히트맵', 'Weekly meeting heatmap')}">${cells}</div>`;
}
/* ================= year-end share card ================= */
const usd = meetMin => Math.round(meetMin / 60 * 20);
const yrKey = () => S.year === 'all' ? '' : String(S.year);
const yrLabel = () => S.year === 'all' ? T('전체', 'Total') : String(S.year);
function summaryStats(yr) {
  const rec = myRecords().filter(r => r.date.startsWith(yr));
  const attended = new Set(rec.map(r => r.club + r.meeting.id));
  const SPEAK = { tm: 15, ge: 8, ttm: 10, sp: 7, ev: 3, timer: 2, gram: 3, ah: 2, tts: 2 };
  let speakMin = 0; for (const r of rec) { const e = r.meeting.roles && r.meeting.roles[r.key]; speakMin += r.type === 'sp' && e && e.tmax ? Number(e.tmax) : SPEAK[r.type] || 2; }
  let meetMin = 0; for (const id of attended) { const r = rec.find(x => x.club + x.meeting.id === id); const a = r.meeting.start || '19:30', b = r.meeting.end || '21:30'; const mm = (Number(b.slice(0, 2)) * 60 + Number(b.slice(3))) - (Number(a.slice(0, 2)) * 60 + Number(a.slice(3))); meetMin += mm > 0 ? mm : 120; }
  const cnt = {}; for (const r of rec) if (r.type !== 'tts') cnt[r.type] = (cnt[r.type] || 0) + 1;
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0] || null;
  const speeches = rec.filter(r => r.type === 'sp').length;
  const rs = Object.values(S.refl).filter(v => v && v.date && v.date.startsWith(yr)).map(v => (v.answers || {}).rating).filter(Boolean);
  return { roles: rec.length, meetings: attended.size, speakMin, meetMin, won: Math.round(meetMin / 60 * 30000), top, speeches, kinds: Object.keys(cnt).length, rating: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : 0 };
}
const appLogoImg = (() => { const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(logoSvg(240).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')); return im; })();
function drawWrapped(cv) {
  const yr = yrKey(); const st = summaryStats(yr); const ctx = cv.getContext('2d'); const W = 1080, H = 1350;
  const FAM = "'Noto Sans KR', 'Pretendard', sans-serif", MON = "Montserrat, 'Noto Sans KR', sans-serif";
  ctx.fillStyle = '#0B3954'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.beginPath(); ctx.arc(W - 60, 160, 300, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(90, H - 120, 220, 0, Math.PI * 2); ctx.fill();
  if (appLogoImg.complete && appLogoImg.naturalWidth) ctx.drawImage(appLogoImg, 80, 84, 88, 88);
  ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#F2DF74'; ctx.font = `700 30px ${MON}`; ctx.fillText(`TOASTMATE ${S.year === 'all' ? 'TOTAL' : yr}`, 190, 122);
  ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = `500 26px ${FAM}`; ctx.fillText(S.year === 'all' ? T('나의 토스트마스터즈 여정', 'My Toastmasters journey') : T('나의 토스트마스터즈 한 해', 'My Toastmasters year'), 190, 162);
  ctx.fillStyle = '#fff'; ctx.font = `700 92px ${FAM}`; ctx.fillText(S.me.name || '', 80, 320);
  const sub = myClubIds().map(clubName).join(', '); ctx.font = `400 28px ${FAM}`; ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillText(sub, 80, 370);
  const hours = Math.round(st.meetMin / 6) / 10; const speak = st.speakMin < 60 ? [String(st.speakMin), T('분', 'min')] : [String(Math.round(st.speakMin / 6) / 10), T('시간', 'h')];
  const tiles = [[T('역할 수행', 'Roles'), String(st.roles), T('회', '')], [T('역할 맡은 모임', 'Meetings'), String(st.meetings), T('회', '')], [T('모임 참여', 'In meetings'), String(hours), T('시간', 'h')], [T('직접 말한 시간', 'Speaking'), speak[0], speak[1]]];
  tiles.forEach(([lab, val, unit], i) => {
    const x = 80 + (i % 2) * 470, y = 440 + Math.floor(i / 2) * 250; ctx.fillStyle = '#fff'; rrect(ctx, x, y, 450, 226, 36); ctx.fill();
    ctx.fillStyle = '#5E5E5E'; ctx.font = `500 28px ${FAM}`; ctx.fillText(lab, x + 40, y + 66);
    ctx.fillStyle = '#0B3954'; ctx.font = `700 96px ${MON}`; ctx.fillText(val, x + 40, y + 180); const vw = ctx.measureText(val).width;
    ctx.fillStyle = '#5E5E5E'; ctx.font = `500 32px ${FAM}`; ctx.fillText(unit, x + 52 + vw, y + 180);
  });
  ctx.fillStyle = '#8D0801'; rrect(ctx, 80, 960, 920, 150, 36); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = `500 26px ${FAM}`; ctx.fillText(T('가장 많이 맡은 역할', 'Most played role'), 120, 1016);
  ctx.fillStyle = '#fff'; ctx.font = `700 44px ${FAM}`; ctx.fillText(st.top ? `${typeName(st.top[0])} ${T(st.top[1] + '회', st.top[1] + 'x')}` : '—', 120, 1076);
  const won = S.lang === 'en' ? '$' + usd(st.meetMin).toLocaleString('en-US') : st.won >= 10000 ? `${Math.round(st.won / 10000)}만원` : `${st.won}원`;
  ctx.textAlign = 'right'; ctx.fillStyle = '#F2DF74'; ctx.font = `700 40px ${FAM}`; ctx.fillText(won, 960, 1076); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = `500 26px ${FAM}`; ctx.fillText(T('레슨비 환산', 'Lesson value'), 960, 1016); ctx.textAlign = 'left';
  const line = [st.speeches ? T(`연설 ${st.speeches}회`, `${st.speeches} speeches`) : '', T(`역할 ${st.kinds}가지`, `${st.kinds} kinds of roles`), st.rating ? `★ ${st.rating.toFixed(1)}` : ''].filter(Boolean).join('   |   ');
  ctx.fillStyle = '#fff'; ctx.font = `500 32px ${FAM}`; ctx.fillText(line, 80, 1190);
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = `400 24px ${FAM}`; ctx.fillText(T('ToastMate로 기록했어요', 'Recorded with ToastMate'), 80, 1270);
}
function wrappedSheet() {
  return `<h2>${T(`${yrLabel()} 결산 공유`, `Share your ${yrLabel()}`)}</h2><div style="margin:12px auto 0;max-width:320px"><canvas id="wrapcv" width="1080" height="1350" style="width:100%;border-radius:16px;display:block"></canvas></div><div class="two" style="margin-top:14px"><button class="btn sec" data-act="wrapsave">${T('이미지 저장', 'Save image')}</button><button class="btn" data-act="wrapshare">${T('공유하기', 'Share')}</button></div>`;
}
function vSummary() {
  const yr = yrKey(); const rec = myRecords().filter(r => r.date.startsWith(yr));
  const finals = allMyMeetings().filter(m => m.status === 'final' && m.date.startsWith(yr));
  const attended = new Set(rec.map(r => r.club + r.meeting.id));
  const types = new Set(rec.map(r => r.type).filter(t => RADAR_TYPES.includes(t)));
  const goals = goalProgress(rec);
  const pr = pathwaysProgress(); const pAll = Object.values(pr).flat(); const pDone = pAll.filter(x => x.done).length;
  const SPEAK = { tm: 15, ge: 8, ttm: 10, sp: 7, ev: 3, timer: 2, gram: 3, ah: 2, tts: 2 };
  let speakMin = 0; for (const r of rec) { const e = r.meeting.roles && r.meeting.roles[r.key]; speakMin += r.type === 'sp' && e && e.tmax ? Number(e.tmax) : SPEAK[r.type] || 2; }
  let meetMin = 0; for (const id of attended) { const r = rec.find(x => x.club + x.meeting.id === id); const [a, b] = [r.meeting.start || '19:30', r.meeting.end || '21:30']; const mm = (Number(b.slice(0, 2)) * 60 + Number(b.slice(3))) - (Number(a.slice(0, 2)) * 60 + Number(a.slice(3))); meetMin += mm > 0 ? mm : 120; }
  const won = Math.round(meetMin / 60 * 30000);
    const refl = Object.entries(S.refl).filter(([, v]) => v && v.date && v.date.startsWith(yr)).map(([, v]) => v);
  const dist = (q) => { const counts = q.opts.map(() => 0); for (const r of refl) { const a = r.answers && r.answers[q.id]; if (typeof a === 'number' && counts[a] !== undefined) counts[a]++; } return counts; };
  const gauge = (v, max, label, sub, col = '#0B3954') => { const p = Math.max(0, Math.min(1, max ? v / max : 0)); const a = Math.PI * p; const x = 60 - 44 * Math.cos(a), y = 58 - 44 * Math.sin(a); return `<div style="text-align:center"><div class="small" style="font-weight:600">${label}</div><svg viewBox="0 0 120 66" width="120"><path d="M16 58 A44 44 0 0 1 104 58" fill="none" stroke="#EBEBEB" stroke-width="12" stroke-linecap="round"/>${p > 0 ? `<path class="garc" pathLength="1" d="M16 58 A44 44 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="${col}" stroke-width="12" stroke-linecap="round"/>` : ''}</svg><div style="margin-top:-26px"><b style="font-family:Montserrat;font-size:var(--f22);color:${col}">${v}</b><span class="xs muted"> / ${max}</span></div><div class="xs muted">${sub}</div></div>`; };
  const ysegH = cls => `<div class="seg ${cls}" style="width:220px;max-width:62vw;flex:none">${[new Date().getFullYear() - 1, new Date().getFullYear(), 'all'].map(y => `<button class="${S.year === y ? 'on' : ''}" data-act="year" data-y="${y}">${y === 'all' ? T('전체', 'Total') : y}</button>`).join('')}</div>`;
  return `${topbar('', '', false, ysegH('sumtopseg'))}
  ${!rec.length && !S.demo && isAppOwner() ? `<div class="card" style="background:#FBF6D9"><div class="row between" style="gap:12px"><span class="small">${T('아직 확정된 모임 기록이 없어요. 예시 데이터로 결산 화면을 미리 볼 수 있어요.', 'No finalized meetings yet. Preview this page with example data.')}</span><button class="btn sm" style="flex:none" data-act="demo" data-v="1">${T('예시 보기', 'Show example')}</button></div></div>` : ''}
  <div class="sumgrid"><div class="syear">${ysegH('')}</div><div class="sright">
  <div class="card"><div class="row" style="gap:12px">${logoSvg(48)}<div class="grow"><h2>${esc(S.me.name)}${S.me.realName ? ` <span class="small muted" style="font-weight:400">${esc(S.me.realName)}</span>` : ''}</h2><div class="xs muted">${esc([S.me.path, S.me.path ? T('레벨', 'Level') + ' ' + (S.me.level || 1) : ''].filter(Boolean).join(', '))}</div></div><button class="ibtn tool" style="flex:none" data-act="wrapped" aria-label="${T('연말 결산 공유', 'Share year in review')}">${IC.share}</button></div></div>
  ${S.year === 'all' ? '' : `<div class="card"><div class="row between ghead" style="margin-bottom:${goals.length ? 12 : 0}px;gap:12px;flex-wrap:nowrap"><div class="row" style="gap:12px;min-width:0;flex-wrap:nowrap;flex:1"><h2 style="flex:none">${T('올해 목표', 'Goals')}</h2>${goals.length ? '' : `<span class="small muted ell" style="min-width:0"><span class="ghint-l">${T('내 정보에서 올해 목표를 골라 보세요.', 'Pick goals for this year in your profile.')}</span><span class="ghint-s">${T('내 정보에서 골라 보세요.', 'Set them in your profile.')}</span></span>`}</div><button class="ibtn tool" data-act="go" data-v="profile" aria-label="${T('목표 바꾸기', 'Edit goals')}" title="${T('목표 바꾸기', 'Edit goals')}">${IC.pen}</button></div>${goals.length ? goals.map(x => `<div class="goalrow"><div class="row between" style="gap:12px"><span class="small" style="color:#0C0C0C;font-weight:600">${x.label}</span><span class="xs ${x.v >= x.max ? 'blue' : 'muted'}" style="white-space:nowrap">${x.v >= x.max ? T('달성 ✓', 'Done ✓') : esc(x.txt)}</span></div><div class="bar" style="margin-top:8px"><i style="width:${Math.round(Math.min(1, x.max ? x.v / x.max : 0) * 100)}%;${x.v >= x.max ? '' : ''}"></i></div></div>`).join('') : ''}</div>`}
  </div><div class="sleft">
  ${(() => { const seen = S._rmSeen && S._rmSeen.v === S.view + '/' + (S.sub || '') ? S._rmSeen : (S._rmSeen = { v: S.view + '/' + (S.sub || ''), k: new Set() }); const gk = 'gauge:' + (S.year || ''); return `<div class="card ${seen.k.has(gk) ? '' : 'gwait'}" data-rmkey="${gk}">`; })()}<h2 style="margin-bottom:12px">${T('핵심 지표', 'Key metrics')} <span class="small muted" style="font-weight:400">${yrLabel()}</span></h2><div class="two" style="gap:28px 16px;padding:4px 0">${(() => { const prevY = /^\d{4}$/.test(String(yr)) ? String(Number(yr) - 1) : ''; const prev = prevY ? myRecords().filter(r => r.date.startsWith(prevY)).length : 0; return prev ? gauge(rec.length, Math.max(rec.length, prev), T('역할 수행', 'Roles'), T(`작년 ${prev}회`, `${prev} last year`), '#8D0801') : gauge(rec.length, Math.max(rec.length, finals.length), T('역할 수행', 'Roles'), T('완료 모임', 'meetings'), '#8D0801'); })()}${gauge(attended.size, finals.length || 0, T('역할 맡은 모임', 'Meetings w/ role'), T('완료 모임', 'completed'))}${gauge(types.size, 8, T('역할 다양성', 'Variety'), T('', 'types'))}${gauge(pDone, pAll.length, T('패스웨이 역할', 'Pathways roles'), T(`레벨 ${S.me.level || 1}`, `Level ${S.me.level || 1}`), '#8D0801')}</div></div>
  <div class="card"><h2 style="margin-bottom:14px">${T('활동', 'Activity')} <span class="small muted" style="font-weight:400">${T('토스트마스터즈에 투자한 시간', 'Time invested')}</span></h2><div class="grid3" style="gap:12px"><div class="kpi"><div class="xs muted">${T('모임 참여', 'In meetings')}</div><b>${Math.round(meetMin / 6) / 10}</b><span class="xs muted"> ${T('시간', 'h')}</span></div><div class="kpi"><div class="xs muted">${T('직접 말한 시간', 'Speaking')}</div>${speakMin < 60 ? `<b>${speakMin}</b><span class="xs muted"> ${T('분', 'min')}</span>` : `<b>${Math.round(speakMin / 6) / 10}</b><span class="xs muted"> ${T('시간', 'h')}</span>`}</div><div class="kpi"><div class="xs muted">${T('레슨비 환산', 'Lesson value')}</div>${S.lang === 'en' ? `<b>$${usd(meetMin).toLocaleString('en-US')}</b>` : `<b>${won >= 10000 ? Math.round(won / 10000) : won}</b><span class="xs muted"> ${won >= 10000 ? '만원' : '원'}</span>`}</div></div>${heatmap(yr)}
  <p class="xs muted" style="margin:12px 0 0">${T('레슨비는 모임 참여 시간을 스피치 레슨 시간당 3만 원으로 환산했어요. 말한 시간은 역할별 평균 시간으로 추정해요.', 'Lesson value = meeting hours × $20, a typical hourly rate for a group speaking class. Speaking time is estimated per role.')}</p></div>
  ${roleMixCard(false)}
  ${growthCard(refl)}</div></div>`;
}

/* ================= settings ================= */
function vSettings() {
  const ids = myClubIds();
  return `${topbar(T('설정', 'Settings'), '', false)}
  <div class="card"><div class="row between"><h2>${T('언어', 'Language')}</h2><div class="seg" style="width:200px"><button class="${S.lang === 'ko' ? 'on' : ''}" data-act="lang" data-l="ko">한국어</button><button class="${S.lang === 'en' ? 'on' : ''}" data-act="lang" data-l="en">English</button></div></div></div>
  <div class="card mobonly-pc"><div class="row between"><div><div class="row" style="gap:8px"><h2>${esc(S.me.name)}</h2>${adminTag(S.uid)}</div>${S.me.memberNo ? `<div class="xs muted">${esc(S.me.memberNo)}</div>` : ''}</div><button class="ibtn tool" data-act="go" data-v="profile" aria-label="${T('수정', 'Edit')}" title="${T('수정', 'Edit')}">${IC.pen}</button></div></div>
  <div class="card"><h2 style="margin-bottom:6px">${T('내 클럽', 'My clubs')}</h2><div class="list">${ids.map(c => { const cl = S.clubs[c]; const mm = myMember(c); return `<div class="li"><div class="grow row wrap" style="gap:4px 12px;min-width:0;align-items:center"><b>${esc(clubName(c))}</b>${isOfficer(c) && (S.clubReqs[c] || []).length ? `<span class="tag red">${T('가입 요청', 'Requests')} ${(S.clubReqs[c] || []).length}</span>` : ''}<span class="xs muted">${esc([T('디스트릭트', 'District') + ' ' + distOf(c), cl.division && T('디비전', 'Division') + ' ' + cl.division, cl.area && T('에어리어', 'Area') + ' ' + cl.area].filter(Boolean).join(' ') + (mm && mm.position ? ' / ' + mm.position : ''))}</span></div>${isOfficer(c) ? `<button class="ibtn tool" data-act="openclubset" data-c="${c}" aria-label="${T('클럽 설정', 'Club settings')}">${IC.settings}</button>` : ''}<button class="ibtn tool" style="background:#F4E6E6;color:#8D0801" data-act="leaveask" data-c="${c}" aria-label="${T('나가기', 'Leave')}">${IC.exit}</button></div>`; }).join('')}</div><button class="btn tint block" style="margin-top:10px;min-height:44px;font-size:var(--f14)" data-act="go" data-v="clubjoin">${T('+ 클럽 추가', '+ Add a club')}</button></div>
  <div class="card"><div class="row between" style="gap:8px"><h3>${T('데이터', 'Data')}</h3>${S.mode === 'supa' ? `<a class="btn sec sm" href="privacy.html" target="_blank" rel="noopener">${T('개인정보 처리방침', 'Privacy policy')}</a>` : ''}</div>${isAppOwner() ? `<div class="row between" style="margin-top:14px;gap:12px"><span class="small">${T('예시 데이터로 둘러보기', 'Explore with example data')}<span class="xs muted"> (${T('저장되지 않아요', 'nothing is saved')})</span></span><div class="seg" style="width:120px;flex:none"><button class="${S.demo ? '' : 'on'}" data-act="demo" data-v="0">${T('끔', 'Off')}</button><button class="${S.demo ? 'on' : ''}" data-act="demo" data-v="1">${T('켬', 'On')}</button></div></div>` : ''}<p class="small muted" style="margin:14px 0 0">${S.mode === 'supa' ? T('클럽 데이터는 같은 클럽 멤버끼리만 보여요. "오늘의 나" 기록은 나만 볼 수 있어요.', 'Club data is visible only to members of the same club. Reflections are private to you.') : S.mode === 'shared' ? T('claude.ai 계정으로 로그인되어 있고, 클럽 데이터는 이 페이지를 공유받은 사람들과 함께 쓰여요. "오늘의 나" 기록은 나만 볼 수 있어요.', 'Signed in with claude.ai. Club data is shared with people who can open this page. Reflections are private to you.') : T('지금은 이 브라우저에만 저장돼요. 다른 기기나 멤버와는 공유되지 않아요.', 'Saved in this browser only, not shared with other devices or members.')}</p></div>
  ${S.appOwner ? `<div class="card"><div class="row between" style="gap:12px"><div><h3>${T('관리자', 'Admin')}</h3><p class="small muted" style="margin:6px 0 0">${T('가입자에게 관리자 권한을 주거나 해지해요. 관리자는 디스트릭트 행사를 관리할 수 있어요.', 'Give or revoke admin access. Admins manage District events.')}</p></div><button class="btn sec sm" style="flex:none" data-act="openadmins">${T('가입자 명단', 'Members')}</button></div></div>` : ''}
  <div class="card"><div class="row between wrap" style="gap:8px;align-items:center"><h3>${T('앱 정보', 'About')}</h3><div class="row" style="gap:8px;align-items:center"><a class="btn sec sm" href="privacy.html" target="_blank" rel="noopener">${T('개인정보 처리방침', 'Privacy policy')}</a><a class="btn sec sm" href="https://github.com/jiae-min/toastmate" target="_blank" rel="noopener">GitHub</a></div></div><div class="about" style="margin-top:12px"><p>${esc(S.lang === 'en' ? DISCLAIMER.en : DISCLAIMER.ko)}</p><p class="aboutop"><span>${esc(S.lang === 'en' ? OPERATOR.en : OPERATOR.ko)}</span><a class="lnk" href="https://www.linkedin.com/in/jiae-min/" target="_blank" rel="noopener" aria-label="${T('운영자 링크드인', 'Operator on LinkedIn')}" title="LinkedIn"><img src="assets/linkedin.png" width="20" height="20" alt=""></a></p></div></div>
  <div class="card">${S.mode === 'supa' ? `<h3>${T('로그아웃', 'Sign out')}</h3><p class="small muted" style="margin:6px 0 12px">${T('이 기기에서 로그아웃해요. 기록은 그대로 남아요.', 'Sign out on this device. Your records stay.')}</p><button class="btn sec block" data-act="logout">${T('로그아웃', 'Sign out')}</button><div style="height:24px"></div>` : ''}<h3 class="red">${T('탈퇴', 'Delete account')}</h3><p class="small muted" style="margin:6px 0 12px">${T('내 정보와 복기 기록이 지워지고, 모든 클럽에서 나가요. 클럽 모임에 남은 역할 기록은 이름만 남아요. 되돌릴 수 없어요.', 'Your profile and reflections are deleted and you leave every club. Past meeting roles keep only your name. This cannot be undone.')}</p><button class="btn block" style="background:#F4E6E6;color:#8D0801" data-act="deleteask">${T('탈퇴하기', 'Delete my account')}</button></div>`;
}
function vAdmins() {
  const us = S.users;
  const row = u => `<div class="li"><div class="grow" style="min-width:0"><div class="row wrap" style="gap:8px"><b class="small">${u.name ? esc(u.name) : `<span class="muted">${T('이름 미입력', 'No name yet')}</span>`}</b>${u.real_name ? `<span class="xs muted">${esc(u.real_name)}</span>` : ''}${adminTag(u.uid)}</div><div class="xs muted" style="margin-top:2px">${esc([(u.clubs || []).join(', ') || T('클럽 없음', 'No club'), T('가입', 'Joined') + ' ' + shortD(String(u.joined_at || '').slice(0, 10))].join(', '))}</div></div>${adminBtn(u.uid)}</div>`;
  return `${topbar(T('관리자', 'Admin'), us ? T(`가입자 ${us.length}명`, `${us.length} sign-ups`) : '')}
  <div class="card"><p class="xs muted" style="margin:0 0 6px">${T('Manager를 누르면 관리자가 되고, 해지를 누르면 풀려요.', 'Tap Manager to make someone an admin, Revoke to undo.')}</p><div class="list">${us === null || us === undefined ? `<div class="empty-state">${T('불러오는 중…', 'Loading…')}</div>` : us.length ? us.map(row).join('') : `<div class="empty-state">${T('가입자가 없어요.', 'No sign-ups yet.')}</div>`}</div></div>`;
}
function vProfile() {
  const d = S.draft.proles || (S.draft.proles = { confident: [...((S.me && S.me.confident) || [])], unsure: [...((S.me && S.me.unsure) || [])] });
  const chips = (f, cls) => `<div class="row wrap" style="gap:8px">${NOTE_ROLES.map(([k, ko, en]) => { const on = d[f].includes(k); return `<button type="button" class="mchip pchip ${on ? cls : ''}" data-act="proletoggle" data-f="${f}" data-k="${k}" aria-pressed="${on}">${T(ko, en)}</button>`; }).join('')}</div>`;
  const roles = `<div class="card"><h2>${T('역할 성향', 'My roles')}</h2><p class="xs muted" style="margin:4px 0 0">${T('클럽 운영진이 역할을 정할 때 참고해요.', 'Your club officers see this when assigning roles.')}</p>
    <div class="goalopt"><div class="goalttl" style="margin-bottom:10px">${T('자신 있는 역할', 'Roles I’m confident in')}</div>${chips('confident', 'like')}</div>
    <div class="goalopt"><div class="goalttl" style="margin-bottom:10px">${T('자신 없는 역할', 'Roles I’m less sure about')}</div>${chips('unsure', 'avoid')}</div></div>`;
  return `${topbar(T('내 정보', 'My profile'), '')}${(() => { const [basic, pw] = profileFields(S.me, true).split('<!--PW-->'); return `<div class="card pbasic pcard"><h2 class="sech">${T('기본 정보', 'Basics')}</h2>${basic}</div><div class="card pbasic pcard"><h2 class="sech">${T('패스웨이', 'Pathways')}</h2>${pw || ''}</div>`; })()}${roles}${(() => { const g = S.draft.goals || (S.draft.goals = goalsOf(S.me)); const lv = Number(S.me.level || 1);
    const opt = (k, title, desc, vals, fmt) => `<div class="goalopt"><div class="goalttl">${title}</div><div class="xs muted" style="margin:2px 0 10px">${desc}</div><div class="seg goalseg" role="radiogroup" aria-label="${title}">${[0, ...vals].map(v => `<button type="button" role="radio" aria-checked="${Number(g[k] || 0) === v}" class="${Number(g[k] || 0) === v ? 'on' : ''}" data-act="goalset" data-k="${k}" data-v="${v}">${v ? fmt(v) : T('미정', 'Not set')}</button>`).join('')}</div></div>`;
    return `<div class="card" id="p_goals"><h2>${T('올해 목표', 'Goals for this year')}</h2><p class="xs muted" style="margin:4px 0 0">${T('원하는 것만 골라요. 결산 화면에서 진행 상황을 보여 줘요.', 'Pick any. Your summary shows how you are doing.')}</p>
    ${opt('variety', T('역할 골고루 해보기', 'Try many roles'), T('올해 맡아 본 역할이 몇 가지인지 세요.', 'How many kinds of roles you took this year.'), [3, 4, 5, 6, 7, 8], v => `${v}`)}
    ${opt('level', T('패스웨이 레벨 올리기', 'Level up in Pathways'), T('프로필의 현재 레벨로 진행 상황을 봐요.', 'Uses the current level in your profile.'), [1, 2, 3, 4, 5].filter(v => v >= lv), v => T(`레벨 ${v}`, `Level ${v}`))}
    ${opt('stretch', T('자신 없는 역할에 도전하기', 'Stretch with less-sure roles'), T('위에서 고른 자신 없는 역할을 맡을 때마다 세요.', 'Counts each time you take a role you marked as less sure.'), [1, 2, 3, 5, 10], v => T(`${v}번`, `${v}×`))}</div>`; })()}<div class="psave"><button class="btn block" data-act="saveprofile">${T('저장', 'Save')}</button></div>`;
}
function memberGroups(c, ms) {
  const row = mm => `<div class="mrow"><div class="grow row wrap" style="gap:8px;min-width:0"><b class="small">${esc(mm.name)}</b>${mm.officer && mm.position ? `<span class="tag">${esc(posLabel(mm.position))}</span>` : ''}${mm.uid ? `<span class="tag gray">${T('앱 사용', 'In app')}</span>` : ''}${adminTag(mm.uid)}</div><button class="ibtn tool" data-act="memedit" data-c="${c}" data-id="${mm.id}" aria-label="${T('수정', 'Edit')}">${IC.pen}</button></div>`;
  const offs = ms.filter(m => m.officer), mems = ms.filter(m => !m.officer);
  return `<div class="mgroup"><div class="xs muted mhead">${T('운영진', 'Officers')} (${offs.length})</div>${offs.length ? offs.map(row).join('') : `<p class="xs muted" style="margin:4px 0">${T('아직 없어요', 'None yet')}</p>`}</div>
  <div class="mgroup msep"><div class="xs muted mhead">${T('멤버', 'Members')} (${mems.length})</div>${mems.length ? mems.map(row).join('') : `<p class="xs muted" style="margin:4px 0">${T('아직 없어요', 'None yet')}</p>`}</div>`;
}
function joinSettingsCard(c, cl) {
  const reqs = (S.clubReqs[c] || []).map(r => ({ ...r, club: c })); const on = cl.acceptRequests !== false;
  return `<div class="card"><h2 style="margin-bottom:4px">${T('가입 방법', 'How people join')}</h2><p class="xs muted" style="margin:0 0 12px">${T('초대 코드를 받은 사람, 또는 운영진이 가입 요청을 승인한 사람만 클럽에 들어올 수 있어요.', 'Only people with the invite code, or whose request an officer approves, can join.')}</p>
  <div class="row between" style="margin-bottom:6px"><b class="small">${T('초대 코드', 'Invite code')}</b>${S.invite[c] ? `<div class="row" style="gap:8px"><b class="blue" style="font-size:var(--f18);letter-spacing:2px">${esc(S.invite[c])}</b><button class="btn sec sm" data-act="invcopy" data-c="${c}">${T('복사', 'Copy')}</button><button class="btn sec sm" data-act="invreset" data-c="${c}">${T('새 코드', 'New code')}</button></div>` : `<button class="btn sec sm" data-act="invshow" data-c="${c}">${T('코드 보기', 'Show code')}</button>`}</div>
  <div style="height:14px"></div>
  <div class="row between" style="margin-bottom:10px"><b class="small">${T('가입 요청 받기', 'Accept join requests')}</b><div class="seg" style="width:140px;flex:none"><button class="${on ? 'on' : ''}" data-act="reqtoggle" data-c="${c}" data-v="1">${T('켬', 'On')}</button><button class="${on ? '' : 'on'}" data-act="reqtoggle" data-c="${c}" data-v="0">${T('끔', 'Off')}</button></div></div>
  <b class="small">${T('대기 중인 요청', 'Pending requests')} ${reqs.length ? `<span class="tag red" style="margin-left:4px">${reqs.length}</span>` : ''}</b>
  ${reqs.length ? `<div class="list">${reqs.map(reqRow).join('')}</div>` : `<p class="xs muted" style="margin:6px 0 0">${T('대기 중인 요청이 없어요.', 'No pending requests.')}</p>`}</div>`;
}
function vClubSettings() {
  const { c } = S.sub || {}; const cl = S.clubs[c]; if (!cl) return topbar('', '');
  if (!S.draft.langs) S.draft.langs = (cl.langs || ['ko']).slice();
  const fee = S.draft.fee || (S.draft.fee = clone(cl.fee || { on: false, target: 'guest' }));
  const pOrd = m => { const k = posKey(m.position); const n = POSITIONS.findIndex(x => x[0] === k); return n < 0 ? 99 : n; };
  const ms = Object.values(S.members[c] || {}).sort((a, b) => (b.officer ? 1 : 0) - (a.officer ? 1 : 0) || (a.officer ? pOrd(a) - pOrd(b) : 0) || a.name.localeCompare(b.name));
  return `${topbar(T('클럽 설정', 'Club settings'), clubName(c))}
  <div class="card"><h2 style="margin-bottom:12px">${T('클럽 정보', 'Club info')}</h2>${clubInfoFields({ ...cl, langs: S.draft.langs })}
  <div class="row between" style="margin:22px 0 10px"><span class="small muted">${T('회비', 'Fee')}</span><div class="seg" style="width:160px"><button class="${fee.on ? 'on' : ''}" data-act="fee" data-k="on" data-v="1">${T('있음', 'Yes')}</button><button class="${!fee.on ? 'on' : ''}" data-act="fee" data-k="on" data-v="0">${T('없음', 'No')}</button></div></div>
  ${fee.on ? `<div class="row between" style="margin-bottom:10px"><span class="small muted">${T('회비 대상', 'Who pays')}</span><div class="seg" style="width:180px"><button class="${fee.target !== 'all' ? 'on' : ''}" data-act="fee" data-k="target" data-v="guest">${T('게스트만', 'Guests')}</button><button class="${fee.target === 'all' ? 'on' : ''}" data-act="fee" data-k="target" data-v="all">${T('전체', 'Everyone')}</button></div></div><div class="two"><label class="f">${T('은행명', 'Bank')}<input class="inp" id="f_bank" value="${esc(fee.bank || '')}"></label><label class="f">${T('예금주', 'Holder')}<input class="inp" id="f_holder" value="${esc(fee.holder || '')}"></label></div><div class="two"><label class="f">${T('계좌번호', 'Account')}<input class="inp" id="f_acc" value="${esc(fee.account || '')}"></label><label class="f">${T('회비 금액', 'Amount')}<input class="inp" id="f_amt" value="${esc(fee.amount || '')}" placeholder="${T('금액을 입력하세요 (예: 5,000원)', 'Enter amount (e.g. 5,000 KRW)')}"></label></div>` : ''}
  ${(() => { const lg = S.draft.logo !== undefined ? S.draft.logo : (cl.logo || ''); return `<div class="f" style="margin-top:22px"><div style="margin-bottom:6px">${T('아젠다 로고', 'Agenda logo')}</div><div class="row" style="gap:12px">${lg ? `<img src="${esc(lg)}" alt="" width="56" height="56" style="border-radius:12px;object-fit:contain;background:#F8F6F7">` : `<img src="assets/toastmasters-logo.png" alt="" width="56" height="56" style="border-radius:12px;object-fit:contain;background:#F8F6F7"><span class="xs muted grow">${T('기본 로고', 'Default logo')}</span>`}<label class="btn tint sm" style="flex:none;cursor:pointer">${lg ? T('바꾸기', 'Change') : T('올리기', 'Upload')}<input type="file" id="c_logo_file" accept="image/png,image/jpeg,image/webp" style="display:none"></label>${lg ? `<button class="btn sec sm" style="flex:none" data-act="logodel">${T('삭제', 'Remove')}</button>` : ''}</div>${S.draft.logo !== undefined && S.draft.logo !== (cl.logo || '') ? `<p class="xs blue" style="margin:6px 0 0">${T('아래 저장을 눌러야 반영돼요.', 'Press Save below to apply.')}</p>` : ''}<p class="xs muted" style="margin:6px 0 0">${T('로고를 따로 올리지 않으면 토스트마스터즈 로고가 들어가요.', 'Without an upload, the Toastmasters logo is used.')}</p></div>`; })()}
  <p class="xs muted" style="margin:6px 0 16px">${T('클럽 미션은 클럽 언어에 맞춰 아젠다에 자동으로 들어가요.', 'The club mission is added automatically in the club language.')}</p>
  <label class="f">${T('페이지 주소', 'Page address')}<div class="pfx"><span>/settings/</span><input class="inp" id="f_slug" value="${esc(clubSlug(c))}" autocapitalize="off" spellcheck="false"></div><span class="xs muted">${T('영문 소문자, 숫자, 하이픈(-)으로 바뀌어요. 역할 예약 & 아젠다 주소에도 쓰여요.', 'Lowercase letters, numbers and hyphens. Also used in role-signup and agenda links.')}</span></label>
  <div><button class="btn block" data-act="saveclub" data-c="${c}">${T('저장', 'Save')}</button></div></div>
  ${(() => { const tpls = S.draft.tpls || (S.draft.tpls = clone(tplsOf(cl))); const ti = Math.min(S.draft.tplIdx || 0, tpls.length - 1); if (!S.draft.flow) S.draft.flow = clone(tpls[ti].flow); const ed = flowEditor(S.draft.flow, null, cl.start || '19:30', (cl.langs || ['ko'])[0] === 'en' ? 'en' : 'ko'); return `<div class="card"><h2>${T('아젠다 템플릿', 'Agenda template')}</h2><div class="row" style="gap:8px;margin:10px 0 8px"><div class="seg grow">${tpls.map((t, i) => `<button class="${i === ti ? 'on' : ''}" data-act="tplpick" data-v="${i}">${esc(t.name)}</button>`).join('')}</div>${tpls.length < 3 ? `<button class="btn tint sm" style="flex:none" data-act="tpladd">+ ${T('추가', 'Add')}</button>` : ''}</div><div class="row" style="gap:8px;margin-bottom:8px"><label class="f grow" style="margin:0">${T('템플릿 이름', 'Template name')}<input class="inp" id="tpl_name" maxlength="24" value="${esc(tpls[ti].name)}"></label>${tpls.length > 1 ? `<button class="ibtn tool red" style="align-self:flex-end;margin-bottom:4px" data-act="tpldel" aria-label="${T('템플릿 삭제', 'Delete template')}" title="${T('템플릿 삭제', 'Delete template')}">${IC.trash}</button>` : ''}</div><p class="xs muted" style="margin:4px 0 8px">${T('새 모임을 등록할 때 이 순서가 기본으로 들어가요. ≡를 꾹 눌러 위아래로 옮겨요. 연설 & 평가 세션 시간은 모임마다 발표자 수에 맞춰 자동 계산돼요.', 'New meetings start with this order. Press and hold ≡ to move. Speech and evaluation times adjust to each meeting.')} ${T('종료 예정', 'Ends at')} <b class="blue">${ed.end}</b></p>${ed.html}<div style="margin-top:14px"><button class="btn block" data-act="tplsave" data-c="${c}">${T('템플릿 저장', 'Save template')}</button></div></div>`; })()}
  ${Store.supa ? joinSettingsCard(c, cl) : ''}
  <div class="card"><h2 style="margin-bottom:4px">${T('멤버 & 운영진', 'Members & officers')}</h2><p class="xs muted" style="margin:0 0 8px">${T('운영진은 모임 등록, 텍스트 입력, 아젠다 확정을 할 수 있어요. 앱을 쓰지 않는 멤버도 이름을 등록해 두면 역할에 배정할 수 있어요.', 'Officers can add meetings, paste roles and finalize. Add members who do not use the app so you can assign them roles.')}</p>
  ${memberGroups(c, ms)}
  <div class="row" style="margin-top:10px"><input class="inp" id="newmem" placeholder="${T('멤버 이름 (영어 이름)', 'Member name')}"><button class="btn" data-act="addmem" data-c="${c}">${T('추가', 'Add')}</button></div></div>`;
}

/* ================= sheets ================= */
function confirmSheet(title, body, okLabel, okAct, data, red) {
  return () => `<h2>${esc(title)}</h2>${body ? `<p class="small muted">${esc(body)}</p>` : '<div style="height:12px"></div>'}<div class="two"><button class="btn sec" data-act="closesheet">${T('닫기', 'Close')}</button><button class="btn ${red ? 'red' : ''}" data-act="${okAct}" ${Object.entries(data || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}>${esc(okLabel)}</button></div>`;
}
function memberPicker(c, mid, k) {
  return () => {
    const m = getM(c, mid); const cur = m && m.roles && m.roles[k]; const ms = Object.values(S.members[c] || {}).sort((a, b) => a.name.localeCompare(b.name));
    return `<div class="row between"><h2>${esc(roleName(k, m))}</h2><button class="ibtn" style="background:#F8F6F7" data-act="closesheet">✕</button></div><p class="xs muted">${T('이름을 누르면 바로 바뀌어요.', 'Tap a name to assign.')}</p><div class="row wrap" style="margin:10px 0">${ms.map(mm => `<button class="chip ${cur && cur.mid === mm.id ? 'on' : ''}" data-act="setrole" data-c="${c}" data-m="${mid}" data-k="${k}" data-id="${mm.id}">${esc(mm.name)}</button>`).join('')}</div>
    <div class="row"><input class="inp" id="guestname" placeholder="${T('게스트 이름', 'Guest name')}"><button class="btn sec" data-act="setguest" data-c="${c}" data-m="${mid}" data-k="${k}">${T('게스트로', 'As guest')}</button></div>
    ${cur ? `<button class="btn red block" style="margin-top:12px;min-height:44px;font-size:var(--f14)" data-act="setrole" data-c="${c}" data-m="${mid}" data-k="${k}" data-id="">${T('비우기', 'Clear')}</button>` : ''}`;
  };
}
function addMeetingSheet(c, date) {
  return () => {
    const ids = myClubIds().filter(isOfficer); const club = S.draft.amClub || c || ids[0]; const cl = S.clubs[club] || {};
    const maxNo = Math.max(0, ...meetingsOf(club).map(m => parseInt(m.no, 10)).filter(n => n > 0)); const last = maxNo ? { no: maxNo } : null;
    return `<div class="row between"><h2>${T('모임 등록', 'Add meeting')}</h2><button class="ibtn" style="background:#F8F6F7" data-act="closesheet">✕</button></div>
    <div class="row wrap" style="margin:12px 0">${ids.map(id => `<button class="chip ${id === club ? 'on' : ''}" data-act="amclub" data-c="${id}">${esc(clubName(id))}</button>`).join('')}</div>
    <div class="two"><label class="f">${T('날짜', 'Date')}<input class="inp" type="date" id="am_date" value="${esc(date || todayStr())}"></label><label class="f">${T('회차', 'Meeting no.')}<input class="inp" id="am_no" inputmode="numeric" value="${last ? Number(last.no) + 1 : ''}" placeholder="${T('모르면 비워두기', 'Optional')}"></label></div>
    <div class="two"><label class="f">${T('시작', 'Starts')}<input class="inp" type="time" id="am_start" value="${esc(cl.start || '19:30')}"></label><label class="f">${T('종료', 'Ends')}<input class="inp" type="time" id="am_end" value="${esc(cl.end || '21:30')}"></label></div>
    ${tplsOf(cl).length > 1 ? `<div class="f" style="font-size:var(--f13);color:#5E5E5E;margin-bottom:6px">${T('아젠다 템플릿', 'Agenda template')}</div><div class="seg" style="margin-bottom:14px">${tplsOf(cl).map((t, i) => `<button class="${(S.draft.amTpl || 0) === i ? 'on' : ''}" data-act="amtpl" data-v="${i}">${esc(t.name)}</button>`).join('')}</div>` : ''}
    <div class="f" style="font-size:var(--f13);color:#5E5E5E;margin-bottom:6px">${T('반복', 'Repeat')}</div><div class="seg" style="margin-bottom:14px">${[[0, T('안 함', 'Once')], [7, T('매주', 'Weekly')], [14, T('격주', '2 weeks')], [28, T('4주마다', '4 weeks')]].map(([v, l]) => `<button class="${(S.draft.amRep ?? 0) === v ? 'on' : ''}" data-act="amrep" data-v="${v}">${l}</button>`).join('')}</div>
    ${S.draft.amRep ? `<div class="f" style="font-size:var(--f13);color:#5E5E5E;margin-bottom:6px">${T('등록할 모임 수', 'Number of meetings')}</div><div class="seg" style="margin-bottom:14px">${[2, 4, 6, 8, 12].map(v => `<button class="${(S.draft.amCnt || 4) === v ? 'on' : ''}" data-act="amcnt" data-v="${v}">${T(v + '회', String(v))}</button>`).join('')}</div>` : ''}
    <p class="xs muted">${S.draft.amRep ? T('같은 요일로 반복 등록되고 회차가 1씩 늘어나요. ', 'Repeats on the same weekday; numbers go up by one. ') : ''}${T('등록하면 멤버들이 바로 역할을 예약할 수 있어요.', 'Members can book roles right away.')}</p>
    <button class="btn block" data-act="createmeeting" data-c="${club}">${T('등록하기', 'Add')}</button>`;
  };
}

/* ================= event handling ================= */
document.addEventListener('input', e => {
  const t = e.target;
  if (S.view === 'reflect' && (t.id === 'r_note' || t.id === 'r_role')) { reflKeep(); if (S.draft.redit) S.draft.rdirty = true; clearTimeout(rDraftSave.t); rDraftSave.t = setTimeout(rDraftSave, 300); }
  if (t.dataset.actInput === 'paste') { S.draft.paste = t.value; clearTimeout(vPaste.t); vPaste.t = setTimeout(() => { const pos = t.selectionStart; render(); const nb = document.getElementById('pastebox'); if (nb) { nb.focus(); try { nb.setSelectionRange(pos, pos); } catch (x) {} } }, 350); }
  if (t.dataset.actInput === 'clubq') { S.draft.clubq = t.value; clearTimeout(clubJoin.t); clubJoin.t = setTimeout(() => { render(); const nb = document.getElementById('clubq'); if (nb) { nb.focus(); nb.setSelectionRange(nb.value.length, nb.value.length); } }, 250); }
  if (t.dataset.item && S.draft.flow) { const [bi, ii] = t.dataset.item.split(':').map(Number); const it = S.draft.flow[bi] && S.draft.flow[bi].items && S.draft.flow[bi].items[ii]; if (it) it.text = t.value; if (S.view === 'export') { clearTimeout(afterRender.t); afterRender.t = setTimeout(() => { const cv = document.getElementById('agcanvas'); const m = getM(S.sub.c, S.sub.m); if (cv && m) drawAgenda(cv, S.sub.c, m); }, 300); } }
  if (t.dataset.flow && S.draft.flow) { const b = S.draft.flow[Number(t.dataset.i)]; if (t.dataset.flow === 'min') { b.min = Number(t.value) || 0; b.minSet = true; } else if (t.dataset.flow === 'desc') b.desc = t.value; else b.title = t.value; }
});
document.addEventListener('change', e => {
  if (e.target.dataset && e.target.dataset.note) { const t = e.target; saveNote(t.dataset.c, t.dataset.v, { [t.dataset.note]: t.value.trim() }).then(() => toast(T('저장했어요', 'Saved'))).catch(() => {}); return; }
  if (e.target.id === 'c_logo_file') {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    if (f.size > 5 * 1024 * 1024) { toast(T('5MB 이하 이미지를 올려 주세요', 'Use an image under 5 MB')); return; }
    const im = new Image(); const url = URL.createObjectURL(f);
    im.onload = () => { const sc = Math.min(1, 360 / Math.max(im.width, im.height)); const cv = document.createElement('canvas'); cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url); S.draft.logo = cv.toDataURL('image/png'); keepInputs(render); };
    im.onerror = () => { URL.revokeObjectURL(url); toast(T('이미지를 읽지 못했어요', 'Could not read the image')); };
    im.src = url; return;
  }
  if (e.target.dataset.flow === 'min') keepInputs(render); if (e.target.dataset.actChange === 'goalval') { const g = S.draft.goals || (S.draft.goals = goalsOf(S.me)); g[e.target.dataset.k] = Number(e.target.value); return; }
  if (e.target.dataset.actChange === 'nametab') { S.nameTab = e.target.value; document.querySelectorAll('[data-namefield]').forEach(i => { i.style.display = i.dataset.namefield === S.nameTab ? '' : 'none'; }); return; }
  if (e.target.dataset.actChange === 'cdist') { S.draft.cdist = (e.target.value || '93').replace(/\D/g, '') || '93'; keepInputs(render); return; }
  if (e.target.dataset.actChange === 'rdate') reflGo(() => { S.draft.rdate = e.target.value; S.draft.rrole = undefined; }); });
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (el.dataset.act === 'closesheet' && el.classList.contains('overlay') && e.target.closest('[data-stop]')) return;
  const a = el.dataset.act, c = el.dataset.c, mid = el.dataset.m, k = el.dataset.k;
  const mPath = (cc, mm) => `clubs/${cc}/meetings/${mm}`;
  try {
    switch (a) {
      case 'go': S.draft = {}; if (el.dataset.t) S.logTab = el.dataset.t; go(el.dataset.v); break;
      case 'sesstoggle': { const m = getM(c, mid); const t = el.dataset.t; let ses = sessionsOf(m).slice(); const on = ses.some(x => x.type === t); ses = on ? ses.filter(x => x.type !== t) : (t === 'tt' ? [{ id: 'tt', type: 'tt' }, ...ses] : [...ses, { id: t, type: t }]); const patch = { sessions: ses }; if (on) patch.roles = { [sessionKey({ type: t })]: null }; await Store.update(mPath(c, mid), patch); break; }
      case 'sessadd': S.sheet = () => `<h2>${T('세션 추가', 'Add a session')}</h2><label class="f" style="margin-top:12px">${T('세션 이름', 'Session name')}<input class="inp" id="ses_t" placeholder="${T('예: 교육 세션', 'e.g. Education')}"></label><div class="two"><button class="btn sec" data-act="closesheet">${T('닫기', 'Close')}</button><button class="btn" data-act="sesssave" data-c="${c}" data-m="${mid}">${T('추가', 'Add')}</button></div>`; render(); break;
      case 'sesssave': { const t = val('ses_t'); if (!t) return; const m = getM(c, mid); await Store.update(mPath(c, mid), { sessions: [...sessionsOf(m), { id: 'x' + uidGen(), type: 'custom', title: t }] }); S.sheet = null; render(); break; }
      case 'sessdel': { const m = getM(c, mid); const id = el.dataset.id; await Store.update(mPath(c, mid), { sessions: sessionsOf(m).filter(x => x.id !== id), roles: { ['cs' + id]: null } }); break; }
      case 'copyaddr': await copy(S.clubs[c].address || ''); break;
      case 'authmode': S.authMode = el.dataset.v; render(); break;
      case 'login': { try { sessionStorage.setItem('toastmate-auth', S.authMode === 'signup' ? 'signup' : 'signin'); if (location.pathname !== BASE) sessionStorage.setItem('toastmate-route', location.pathname); } catch (x) {} const { error } = await Store.supa.auth.signInWithOAuth({ provider: el.dataset.p, options: { redirectTo: location.origin + BASE } }); if (error) toast(T('로그인을 시작하지 못했어요', 'Could not start sign-in')); break; }
      case 'logout': Store.cclear(); await Store.supa.auth.signOut(); location.replace(location.pathname); break;
      case 'back': if (S.view === 'reflect' && S.draft.refl && !S.draft.rdone && (!S.draft.redit || S.draft.rdirty)) { reflKeep(); rDraftSave(); } S.draft = {}; S.sheet = null; go(S.backTo || 'home'); break;
      case 'absent': { const me = myMember(c); const m = getM(c, mid); if (!me || !m) return; const on = !absentIds(m).includes(me.id); await Store.update(mPath(c, mid), { absent: { [me.id]: on ? true : null } }); toast(on ? T('불참한다고 해놨어요', 'Marked absent') : T('불참을 취소했어요', 'Absence removed')); render(); break; }
      case 'foldcard': { const k = el.dataset.k; S.fold = S.fold || {}; S.fold[k] = !S.fold[k]; const card = el.closest('.card'); if (card) card.classList.toggle('folded', S.fold[k]); el.setAttribute('aria-expanded', String(!S.fold[k])); el.setAttribute('aria-label', S.fold[k] ? T('펼치기', 'Expand') : T('접기', 'Collapse')); break; }
      case 'goalset': { const g = S.draft.goals || (S.draft.goals = goalsOf(S.me)); g[el.dataset.k] = Number(el.dataset.v) || null; keepInputs(render); break; }
      case 'goaltoggle': { const g = S.draft.goals || (S.draft.goals = goalsOf(S.me)); const k = el.dataset.k; const def = { variety: 8, level: Math.min(5, Number(S.me.level || 1) + 1), stretch: 3 }; g[k] = g[k] ? null : def[k]; keepInputs(render); break; }
      case 'proletoggle': { const d = S.draft.proles; if (!d) return; const f = el.dataset.f, k = el.dataset.k, o = f === 'confident' ? 'unsure' : 'confident'; if (d[f].includes(k)) d[f] = d[f].filter(x => x !== k); else { d[f].push(k); d[o] = d[o].filter(x => x !== k); } keepInputs(render); break; }
      case 'closesheet': S.sheet = null; S.draft.sp = null; render(); break;
      case 'club': S.curClub = c; render(); break;
      case 'lang': keepInputs(); { const keep = {}; $app.querySelectorAll('input[id],select[id]').forEach(i => keep[i.id] = i.value); S._keep = keep; } S.lang = el.dataset.l; try { localStorage.setItem('toastmate-lang', S.lang); } catch (x) {} document.documentElement.lang = S.lang; if (S.me && S.me.name) Store.update('people/' + S.uid, { lang: S.lang }); render(); break;
      case 'spswap': { const m = getM(c, mid); if (!m) return; const A = el.dataset.a, B = el.dataset.b, r = m.roles || {}; const pick = k => r[k] ? JSON.parse(JSON.stringify(r[k])) : null; const nx = { ['sp' + A]: pick('sp' + B), ['sp' + B]: pick('sp' + A), ['ev' + A]: pick('ev' + B), ['ev' + B]: pick('ev' + A) };
        await Store.update(mPath(c, mid), { roles: { ['sp' + A]: null, ['sp' + B]: null, ['ev' + A]: null, ['ev' + B]: null } }); await Store.update(mPath(c, mid), { roles: nx }); toast(T('연설 순서를 바꿨어요', 'Speech order changed')); render(); break; }
      case 'caltoday': { const t = new Date(Date.now() + 9 * 3600e3); S.calMonth = [t.getUTCFullYear(), t.getUTCMonth()]; render(); break; }
      case 'cal': { let [y, m] = S.calMonth; m += Number(el.dataset.d); if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } S.calMonth = [y, m]; render(); break; }
      case 'year': S.year = el.dataset.y === 'all' ? 'all' : Number(el.dataset.y); render(); break;
      case 'saveprofile': {
        const names = {}; for (const [k] of NAME_LANGS) { const v = val('p_name_' + k).trim(); if (v) names[k] = v; }
        const name = names.en || names.ko || names.ja || names.zh || names.nan || ''; if (!name) { toast(T('이름을 하나 이상 입력해 주세요', 'Please enter your name')); return; }
        const district = S.draft.pdist !== undefined ? S.draft.pdist : String((S.me && S.me.district) || (myClubIds()[0] ? distOf(myClubIds()[0]) : '')); if (!district) { toast(T('소속 디스트릭트를 골라 주세요', 'Please pick your home district')); return; }
        const data = { name, names, ...(document.getElementById('p_no') ? { memberNo: val('p_no').replace(/\D/g, '') ? 'PN-' + val('p_no').replace(/\D/g, '') : '' } : {}), path: val('p_path'), level: Number(val('p_level')) || 1, lang: S.lang, district, donePaths: readDonePaths().filter(x => x.path) };
        if (document.getElementById('p_goals') && S.draft.goals) data.goals = { ...S.draft.goals };
        if (S.view === 'profile' && S.draft.proles) { data.confident = S.draft.proles.confident.slice(); data.unsure = S.draft.proles.unsure.slice(); }
        if (S.me) await Store.update('people/' + S.uid, data); else await Store.set('people/' + S.uid, { ...data, clubs: [], manual: {} });
        S.me = { ...(S.me || { clubs: [], manual: {} }), ...data };
        for (const cid of myClubIds()) { const mm = myMember(cid); const nm = nameFor(data, cid); if (!mm) continue; const patch = {}; if (mm.name !== nm || JSON.stringify(mm.names || {}) !== JSON.stringify(names)) Object.assign(patch, { name: nm, names }); if (mm.level !== data.level || (mm.path || '') !== (data.path || '')) Object.assign(patch, { level: data.level, path: data.path || '' }); if (data.confident && (JSON.stringify(mm.confident || []) !== JSON.stringify(data.confident) || JSON.stringify(mm.unsure || []) !== JSON.stringify(data.unsure))) Object.assign(patch, { confident: data.confident, unsure: data.unsure }); if (Object.keys(patch).length) Store.update(`clubs/${cid}/members/${mm.id}`, patch); }
        delete S.draft.pdist; delete S.draft.done; toast(T('저장했어요', 'Saved')); if (!el.dataset.next) go('settings'); else render(); break;
      }
      case 'joinclub': await joinClub(c); toast(T('클럽을 연결했어요', 'Club joined')); S.curClub = c; go('home'); break;
      case 'togglelang': { const L = el.dataset.l; const cur = S.draft.langs || (S.sub && S.clubs[S.sub.c] ? (S.clubs[S.sub.c].langs || ['ko']).slice() : ['ko']); const i = cur.indexOf(L); if (i >= 0) { if (cur.length > 1) cur.splice(i, 1); } else cur.push(L); S.draft.langs = cur; keepInputs(render); break; }
      case 'createclub': {
        const data = readClubFields({}); if (!data.official) { toast(T('공식 모임명을 입력해 주세요', 'Enter the official name')); return; }
        const id = 'c' + uidGen(); await Store.set('clubs/' + id, { ...data, flow: DEFAULT_FLOW(), fee: { on: false, target: 'guest' }, createdBy: S.uid, createdAt: Date.now() });
        const mid2 = 'm' + uidGen(); await Store.set(`clubs/${id}/members/${mid2}`, { name: S.me.name, names: namesOf(S.me), uid: S.uid, officer: true, position: '' });
        const nl = [...new Set([...(S.me.clubs || []), id])]; await Store.update('people/' + S.uid, { clubs: nl }); S.me.clubs = nl; S.curClub = id; S.draft = {}; toast(T('클럽을 등록했어요', 'Club created')); go('home'); break;
      }
      case 'book': {
        const m = getM(c, mid); if (!m) return; const me = myMember(c); if (!me) { toast(T('이 클럽 멤버로 연결되어 있지 않아요', 'You are not a member of this club')); return; }
        if (m.roles && m.roles[k] && !isMine(c, m.roles[k]) && !(isOfficer(c) && roleType(k) === 'sp')) { toast(T('이미 다른 분이 예약했어요', 'Already taken')); return; }
        if (roleType(k) === 'sp') { S.draft.sp = null; S.sheet = speechSheet(c, mid, k); render(); return; }
        await Store.update(mPath(c, mid), { roles: { [k]: { mid: me.id } } }); toast(T(`${roleName(k, m)} 예약했어요`, `Booked ${roleName(k, m)}`)); break;
      }
      case 'splv': { keepSpeech(); S.draft.sp[el.dataset.f] = Number(el.dataset.v) || ''; keepInputs(render); break; }
      case 'sptime': { const d = S.draft.sp; keepSpeech(); if (el.dataset.a === '0') d.custom = true; else { d.custom = false; d.tmin = Number(el.dataset.a); d.tmax = Number(el.dataset.b); } render(); break; }
      case 'savespeech': {
        keepSpeech(); const d = S.draft.sp; const me = myMember(c); const m = getM(c, mid); const wasBooked = !!(m.roles && m.roles[k]);
        if (m.roles && m.roles[k] && !isMine(c, m.roles[k]) && !isOfficer(c)) { toast(T('이미 다른 분이 예약했어요', 'Already taken')); return; }
        const cur = (m.roles && m.roles[k] && !isMine(c, m.roles[k])) ? m.roles[k] : { mid: me.id };
        await Store.update(mPath(c, mid), { roles: { [k]: { ...cur, title: d.title, path: d.path, level: Number(d.level) || '', sub: Number(d.sub) || '', project: d.project, tmin: Number(d.tmin), tmax: Number(d.tmax) } } });
        S.sheet = null; S.draft.sp = null; toast(wasBooked ? T('연설 정보를 저장했어요', 'Speech info saved') : T('연설을 예약했어요', 'Speech booked')); break;
      }
      case 'cancelask': S.sheet = confirmSheet(T(`${roleName(k, getM(c, mid))} 예약을 취소할까요?`, `Cancel ${roleName(k, getM(c, mid))}?`), T('다른 멤버가 바로 예약할 수 있게 돼요.', 'Others can book it right away.'), T('예약 취소', 'Cancel booking'), 'cancel', { c, m: mid, k }, true); render(); break;
      case 'cancel': await Store.update(mPath(c, mid), { roles: { [k]: null } }); S.sheet = null; toast(T('취소했어요', 'Cancelled')); break;
      case 'rtab': { const v = el.dataset.v === 'g' ? 'g' : 'm'; if (S.rtab === v && S.rosterOpen !== false && window.innerWidth < 900) S.rosterOpen = false; else { S.rtab = v; S.rosterOpen = true; } render(); break; }
      case 'rfold': S.rosterOpen = S.rosterOpen === false; render(); break;
      case 'addguest': { const n = val('rg_new'); if (!n) return; const list = guestsOf(c); if (list.some(x => norm(x) === norm(n))) { toast(T('이미 목록에 있어요', 'Already on the list')); return; } await Store.update('clubs/' + c, { guests: [...list, n] }); const i = document.getElementById('rg_new'); if (i) { i.value = ''; i.blur(); } S.rtab = 'g'; toast(T('게스트를 추가했어요', 'Guest added')); render(); break; }
      case 'delguest': { e.stopPropagation(); const n = el.dataset.v; await Store.update('clubs/' + c, { guests: guestsOf(c).filter(x => x !== n) }); if (S.pick && S.pick.key === n) S.pick = null; render(); break; }
      case 'assign': S.sheet = memberPicker(c, mid, k); render(); break;
      case 'setrole': { const id = el.dataset.id; const m = getM(c, mid); const prev = (m.roles && m.roles[k]) || {}; const keep = roleType(k) === 'sp' ? { title: prev.title || '', path: prev.path || '', level: prev.level || '', sub: prev.sub || '', project: prev.project || '', tmin: prev.tmin || 5, tmax: prev.tmax || 7 } : {}; await Store.update(mPath(c, mid), { roles: { [k]: id ? { mid: id, ...keep } : null } }); S.sheet = null; render(); break; }
      case 'setguest': { const n = val('guestname'); if (!n) return; await Store.update(mPath(c, mid), { roles: { [k]: { mid: '', name: n } } }); rememberGuest(c, n).catch(() => {}); S.sheet = null; render(); break; }
      case 'ttsme': { const m = getM(c, mid); const me = myMember(c); let list = (m.tts || []).filter(x => x.mid !== me.id); if (el.dataset.on === '1') list.push({ mid: me.id }); await Store.update(mPath(c, mid), { tts: list }); break; }
      case 'ttsdel': { const m = getM(c, mid); const list = (m.tts || []).slice(); list.splice(Number(el.dataset.i), 1); await Store.update(mPath(c, mid), { tts: list }); break; }
      case 'ttsadd': S.sheet = () => { const m = getM(c, mid); const have = new Set((m.tts || []).map(x => x.mid)); return `<h2>${T('주제 질문 발표자 추가', 'Add TT speakers')}</h2><div class="row wrap" style="margin-top:12px">${Object.values(S.members[c] || {}).map(mm => `<button class="chip ${have.has(mm.id) ? 'on' : ''}" data-act="ttstoggle" data-c="${c}" data-m="${mid}" data-id="${mm.id}">${esc(mm.name)}</button>`).join('')}</div><button class="btn block" style="margin-top:14px" data-act="closesheet">${T('완료', 'Done')}</button>`; }; render(); break;
      case 'ttstoggle': { const m = getM(c, mid); const id = el.dataset.id; let list = (m.tts || []).slice(); if (list.some(x => x.mid === id)) list = list.filter(x => x.mid !== id); else list.push({ mid: id }); await Store.update(mPath(c, mid), { tts: list }); break; }
      case 'editfield': {
        const f = el.dataset.f; const m = getM(c, mid); const labels = { themeq: T('테마 & 테마 질문', 'Theme & Theme Question'), theme: T('테마', 'Theme'), tq: T('테마 질문', 'Theme Question'), wod: T('오늘의 단어', 'Word of the Day'), dsTopic: T('토론 주제', 'Discussion topic'), dbTopic: T('디베이트 주제', 'Debate topic') };
        S.sheet = () => f === 'themeq' ? `<h2>${labels[f]}</h2><label class="f" style="margin-top:12px">${T('테마', 'Theme')}<input class="inp" id="ef_v" value="${esc(m.theme || '')}"></label><label class="f">${T('테마 질문', 'Theme Question')}<input class="inp" id="ef_q" value="${esc(m.tq || '')}"></label><div class="two"><button class="btn sec" data-act="closesheet">${T('닫기', 'Close')}</button><button class="btn" data-act="savefield" data-c="${c}" data-m="${mid}" data-f="${f}">${T('저장', 'Save')}</button></div>` : `<h2>${labels[f]}</h2>${f === 'wod' ? `<label class="f" style="margin-top:12px">${T('단어', 'Word')}<input class="inp" id="ef_v" value="${esc(m[f] || '')}"></label>` : `<input class="inp" id="ef_v" style="margin:12px 0" aria-label="${esc(labels[f])}" placeholder="${f === 'dsTopic' || f === 'dbTopic' ? T('당일 다룰 주제를 적어 주세요', 'What will you discuss today?') : ''}" value="${esc(m[f] || '')}">`}${f === 'wod' ? `<label class="f">${T('뜻', 'Meaning')}<input class="inp" id="ef_m" value="${esc(m.wodMeaning || '')}"></label><label class="f">${T('예문 (선택)', 'Example sentence (optional)')}<input class="inp" id="ef_x" value="${esc(m.wodExample || '')}"></label>` : ''}<div class="two"><button class="btn sec" data-act="closesheet">${T('닫기', 'Close')}</button><button class="btn" data-act="savefield" data-c="${c}" data-m="${mid}" data-f="${f}">${T('저장', 'Save')}</button></div>`;
        if (S.view !== 'reserve') { S.backTo = S.view; S.view = 'reserve'; S.sub = { c, m: mid }; }
        render(); break;
      }
      case 'savefield': { const f = el.dataset.f; const data = f === 'themeq' ? { theme: val('ef_v'), tq: val('ef_q') } : { [f]: val('ef_v') }; if (f === 'wod') { data.wodMeaning = val('ef_m'); data.wodExample = val('ef_x'); } await Store.update(mPath(c, mid), data); S.sheet = null; toast(T('저장했어요', 'Saved')); break; }
      case 'meetingsheet': e.stopPropagation(); S.sheet = meetingSheet(c, mid); render(); break;
      case 'eventsheet': e.stopPropagation(); { const ev = S.events[el.dataset.e]; S.sheet = () => { const dd = Math.round((parseD(ev.date) - parseD(todayStr())) / 864e5); return `<div class="row between"><span class="tag red">${dd === 0 ? 'D-DAY' : dd > 0 ? 'D-' + dd : T('지난 행사', 'Past')}</span><button class="ibtn" style="background:#F8F6F7" data-act="closesheet">✕</button></div><div class="xs blue" style="font-weight:600;margin-top:8px">${T('디스트릭트', 'District')} ${esc(String(ev.district || '93'))}</div><h1 style="font-size:var(--f22);margin:2px 0 12px">${esc(ev.title)}</h1><div class="sgroup" style="margin-bottom:4px"><div class="kv"><span>${T('날짜', 'Date')}</span><b>${esc(fmtDate(ev.date, true))}${ev.endDate ? ' – ' + esc(fmtDate(ev.endDate, true)) : ''}</b></div>${ev.time || ev.endTime ? `<div class="kv"><span>${T('시간', 'Time')}</span><b>${esc(ev.time || '')}${ev.endTime ? '–' + esc(ev.endTime) : ''}</b></div>` : ''}</div>${ev.desc ? `<p class="small" style="white-space:pre-wrap;line-height:1.6;margin:12px 0 4px">${esc(ev.desc)}</p>` : ''}${(ev.venue || ev.place || ev.address || mapsHtml(ev)) ? `<div style="margin-top:16px"><div class="xs blue" style="font-weight:600;margin-bottom:4px">${T('장소', 'Venue')}</div>${ev.venue || ev.place ? `<b>${esc(ev.venue || ev.place)}</b>` : ''}${ev.address ? `<div class="small muted">${esc(ev.address)}</div>` : ''}${mapsHtml(ev)}</div>` : ''}<div class="row end" style="margin-top:14px;gap:8px">${canDistrict() || (ev.by && ev.by === S.uid) ? `<button class="btn sec sm" data-act="delevent" data-e="${ev.id}">${T('삭제', 'Delete')}</button>` : ''}${ev.link ? `<a class="btn" href="${esc(ev.link)}" target="_blank" rel="noopener">${T('신청하기', 'Sign up')}</a>` : ''}</div>`; }; render(); break; }
      case 'daytap': { if (!myClubIds().some(isOfficer)) return; S.draft.amClub = null; S.draft.amRep = 0; S.draft.amCnt = 4; S.sheet = addMeetingSheet(S.curClub && isOfficer(S.curClub) ? S.curClub : myClubIds().find(isOfficer), el.dataset.d); render(); break; }
      case 'mfopen': S._mfOpen = null; S.sheet = meetingFilterSheet; render(); break;
      case 'mfmine': { const f = mfOf(); if (f.mine) { f.mine = false; render(); } else { S.mf = { mine: true, d: [], v: [], r: [], a: [] }; S._mfOpen = null; S._mfFocus = null; S.sheet = null; render(); } break; }
      case 'mftoggle': { const f = mfOf(), k = el.dataset.k, v = el.dataset.v; const on = f[k].includes(v); f[k] = on ? f[k].filter(x => x !== v) : [...f[k], v]; if (k === 'd') S._mfFocus = on ? null : v; mfPrune(); render(); break; }
      case 'dpadd': { S.draft.done = [...readDonePaths(), { path: '', start: '', end: '' }]; keepInputs(() => render()); applyDone(); break; }
      case 'dpdel': { const cur = readDonePaths(); cur.splice(Number(el.dataset.i), 1); S.draft.done = cur; keepInputs(() => render()); applyDone(); break; }
      case 'pdist': keepInputs(() => { S.draft.pdist = el.dataset.v; render(); }); break;
      case 'mffold': { const fd = S._mfFold || (S._mfFold = {}); fd[el.dataset.v] = !fd[el.dataset.v]; render(); break; }
      case 'mfdrow': { const f = mfOf(), v = el.dataset.v; if (!f.d.includes(v)) { f.d.push(v); S._mfFocus = v; } else if (S._mfFocus !== v) S._mfFocus = v; else { f.d = f.d.filter(x => x !== v); S._mfFocus = null; mfPrune(); } render(); break; }
      case 'mfdd': S._mfOpen = S._mfOpen === el.dataset.k ? null : el.dataset.k; render(); break;
      case 'mfreset': S.mf = { mine: true, d: [], v: [], r: [], a: [] }; S._mfOpen = null; S._mfFocus = null; render(); break;
      case 'evdd': S.evDD = !S.evDD; render(); break;
      case 'evscope': S.evScope = el.dataset.v; S.evDD = false; render(); break;
      case 'fmtpick': S.draft.cfmt = el.dataset.v; keepInputs(render); break;
      case 'divpick': { S.draft.cdiv = el.dataset.v; const h = document.getElementById('c_div'); if (h) h.value = el.dataset.v; document.querySelectorAll('#divseg button').forEach(b => b.classList.toggle('on', b.dataset.v === el.dataset.v)); break; }
      case 'amtpl': S.draft.amTpl = Number(el.dataset.v); render(); break;
      case 'addmeeting': S.draft.amTpl = 0; S.draft.amClub = null; S.draft.amRep = 0; S.draft.amCnt = 4; S.sheet = addMeetingSheet(c && isOfficer(c) ? c : myClubIds().find(isOfficer)); render(); break;
      case 'amclub': S.draft.amClub = c; keepInputs(render); break;
      case 'amrep': S.draft.amRep = Number(el.dataset.v); keepInputs(render); break;
      case 'amcnt': S.draft.amCnt = Number(el.dataset.v); keepInputs(render); break;
      case 'createmeeting': {
        const date = val('am_date'); if (!date) return; const rep = Number(S.draft.amRep || 0); const cnt = rep ? (S.draft.amCnt || 4) : 1; let no = val('am_no');
        const cl = S.clubs[c];
        for (let i = 0; i < (rep ? cnt : 1); i++) { const d = parseD(date); d.setDate(d.getDate() + i * rep); await Store.set(`clubs/${c}/meetings/mt${uidGen()}`, { no: no ? String(Number(no) + i) : '', date: ymd(d), start: val('am_start') || cl.start, end: val('am_end') || cl.end, roles: {}, tts: [], status: 'open', flow: clone((tplsOf(cl)[S.draft.amTpl || 0] || tplsOf(cl)[0]).flow), tpl: tplsOf(cl)[S.draft.amTpl || 0] ? (S.draft.amTpl || 0) : 0, sessions: sessionsForFlow({}, (tplsOf(cl)[S.draft.amTpl || 0] || tplsOf(cl)[0]).flow), createdAt: Date.now() }); }
        S.sheet = null; toast(T('모임을 등록했어요', 'Meeting added')); break;
      }
      case 'editmeeting': { const m = getM(c, mid); S.sheet = () => `<h2>${T('날짜 & 회차 수정', 'Edit meeting')}</h2><div class="two" style="margin-top:12px"><label class="f">${T('날짜', 'Date')}<input class="inp" type="date" id="em_date" value="${esc(m.date)}"></label><label class="f">${T('회차', 'No.')}<input class="inp" id="em_no" value="${esc(m.no || '')}"></label></div><div class="two"><label class="f">${T('시작', 'Starts')}<input class="inp" type="time" id="em_start" value="${esc(m.start)}"></label><label class="f">${T('종료', 'Ends')}<input class="inp" type="time" id="em_end" value="${esc(m.end)}"></label></div><div class="two"><button class="btn red" data-act="delmeetingask" data-c="${c}" data-m="${mid}">${T('모임 삭제', 'Delete')}</button><button class="btn" data-act="savemeeting" data-c="${c}" data-m="${mid}">${T('저장', 'Save')}</button></div>`; render(); break; }
      case 'savemeeting': await Store.update(mPath(c, mid), { date: val('em_date'), no: val('em_no'), start: val('em_start'), end: val('em_end') }); S.sheet = null; toast(T('저장했어요', 'Saved')); break;
      case 'delmeetingask': S.sheet = confirmSheet(T('이 모임을 삭제할까요?', 'Delete this meeting?'), T('예약된 역할도 함께 사라져요.', 'Booked roles are removed too.'), T('삭제', 'Delete'), 'delmeeting', { c, m: mid }, true); render(); break;
      case 'delmeeting': await Store.del(mPath(c, mid)); S.sheet = null; if (S.view !== 'meetings') go('meetings'); else render(); toast(T('삭제했어요', 'Deleted')); break;
      case 'addevent': S.sheet = () => { const d0 = distOf(S.curClub || myClubIds()[0]); return `<div class="row between" style="gap:8px"><h2>${T('행사 추가', 'Add event')}</h2><button class="ibtn" style="background:#F8F6F7;width:36px;height:36px" data-act="closesheet" aria-label="${T('닫기', 'Close')}">✕</button></div>
  <div class="evgrp" style="margin-top:16px"><div class="ddarow ev3"><label class="f">${T('디스트릭트', 'District')}<input class="inp" id="ev_dist" inputmode="numeric" value="${esc(d0)}" placeholder="93"></label><label class="f">${T('디비전', 'Division')}<input class="inp" id="ev_div" maxlength="2" style="text-transform:uppercase" placeholder="${T('선택', 'Optional')}"></label><label class="f">${T('에어리어', 'Area')}<input class="inp" id="ev_area" inputmode="numeric" placeholder="${T('선택', 'Optional')}"></label></div><label class="f">${T('행사명', 'Title')}<input class="inp" id="ev_t"></label></div>
  <div class="evgrp"><div class="two"><label class="f">${T('시작 날짜', 'Start date')}<input class="inp" type="date" id="ev_d"></label><label class="f">${T('시작 시간', 'Start time')}<input class="inp" type="time" id="ev_time"></label></div><div class="two"><label class="f">${T('종료 날짜', 'End date')}<input class="inp" type="date" id="ev_d2"></label><label class="f">${T('종료 시간', 'End time')}<input class="inp" type="time" id="ev_time2"></label></div></div>
  <div class="evgrp"><label class="f">${T('홍보글', 'Description')}<textarea class="inp" id="ev_desc" rows="5" style="min-height:120px" placeholder="${T('어떤 행사인지 소개해 주세요', 'What is this event about?')}"></textarea></label><label class="f">${T('신청 링크', 'Sign-up link')}<input class="inp" id="ev_l" placeholder="https://"></label></div>
  <div class="evgrp"><div class="evhead">${T('장소', 'Venue')}</div><label class="f">${T('이름', 'Name')}<input class="inp" id="ev_p"></label><label class="f">${T('주소', 'Address')}<input class="inp" id="ev_addr"></label></div>
  <div class="evgrp">${d0 === '93' ? `<label class="f"><span class="row"><img src="assets/naver-map.png" width="18" height="18" alt="">${T('네이버 지도 링크', 'Naver Map link')}</span><input class="inp" id="ev_naver"></label>
  <label class="f"><span class="row"><img src="assets/kakao-map.png" width="18" height="18" alt="">${T('카카오맵 링크', 'Kakao Map link')}</span><input class="inp" id="ev_kakao"></label>` : ''}
  <label class="f"><span class="row"><img src="assets/google-maps.png" width="18" height="18" alt="">${T('Google 지도 링크', 'Google Maps link')}</span><input class="inp" id="ev_google"></label></div>
  <button class="btn block" data-act="saveevent">${T('추가', 'Add')}</button>`; }; render(); break;
      case 'saveevent': { const t = val('ev_t'), d = val('ev_d'); if (!t || !d) { toast(T('행사명과 날짜를 입력해 주세요', 'Enter a title and date')); return; } const link = val('ev_l'); const url = v => /^https?:\/\//.test(v) ? v : ''; const d2 = val('ev_d2'); if (d2 && d2 < d) { toast(T('종료 날짜가 시작 날짜보다 빨라요', 'End date is before the start date')); return; }
        await Store.set('events/e' + uidGen(), { district: (val('ev_dist') || '93').replace(/\D/g, '') || '93', division: val('ev_div').toUpperCase(), area: val('ev_area').replace(/\D/g, ''), title: t, date: d, time: val('ev_time'), endDate: d2 && d2 !== d ? d2 : '', endTime: val('ev_time2'), desc: val('ev_desc'), venue: val('ev_p'), address: val('ev_addr'), maps: { naver: url(val('ev_naver') || ''), kakao: url(val('ev_kakao') || ''), google: url(val('ev_google')) }, link: url(link), by: S.uid }); S.sheet = null; toast(T('행사를 추가했어요', 'Event added')); break; }
      case 'delevent': await Store.del('events/' + el.dataset.e); S.sheet = null; render(); break;
      case 'openreserve': S.backTo = S.view === 'reserve' ? S.backTo : (['home', 'meetings'].includes(S.view) ? S.view : 'meetings'); S.view = 'reserve'; S.sub = { c, m: mid }; S.sheet = null; render(); break;
      case 'openreflect': S.backTo = 'meetings'; S.draft = {}; S.view = 'reflect'; S.sub = { c, m: mid, key: c + '_' + mid }; S.sheet = null; render(); break;
      case 'openpaste': S.backTo = S.view === 'home' ? 'home' : 'meetings'; S.draft.paste = ''; S.view = 'paste'; S.sub = { c, m: mid }; S.sheet = null; render(); break;
      case 'openflow': S.backTo = 'meetings'; S.draft.flow = null; S.view = 'flow'; S.sub = { c, m: mid }; render(); break;
      case 'openflowtpl': S.backTo = 'settings'; S.draft.flow = null; S.view = 'flow'; S.sub = { c, template: true }; render(); break;
      case 'openexport': S.backTo = S.view === 'home' ? 'home' : 'meetings'; S.view = 'export'; S.sub = { c, m: mid }; S.sheet = null; render(); break;
      case 'openclubset': S.backTo = 'settings'; S.draft = {}; S.view = 'clubset'; S.sub = { c }; render(); break;
      case 'rq': {
        const q = REFLECT_Q.find(x => x.id === el.dataset.q); const i = Number(el.dataset.i); const d = S.draft.refl;
        if (q.multi) { reflGo(() => { const st = new Set(d[q.id] || []); st.has(i) ? st.delete(i) : st.add(i); d[q.id] = [...st]; }); break; }
        reflGo(() => { d[q.id] = i; });
        clearTimeout(vReflect.t); vReflect.t = setTimeout(() => { if (S.view !== 'reflect') return; reflGo(() => { if (S.draft.rfield) S.draft.rfield = null; else S.draft.rstep = Math.min((S.draft.rstep || 0) + 1, reflSteps().length - 1); }); }, 250);
        break;
      }
      case 'rnext': reflGo(() => { if (S.draft.rfield) S.draft.rfield = null; else S.draft.rstep = Math.min((S.draft.rstep || 0) + 1, reflSteps().length - 1); }); break;
      case 'rprev': clearTimeout(vReflect.t); reflGo(() => { S.draft.rstep = Math.max((S.draft.rstep || 0) - 1, 0); }); break;
      case 'rskip': clearTimeout(vReflect.t); reflGo(() => { S.draft.rstep = Math.min((S.draft.rstep || 0) + 1, reflSteps().length - 1); }); break;
      case 'rjump': clearTimeout(vReflect.t); reflGo(() => { S.draft.rstep = Number(el.dataset.i); }); break;
      case 'rfield': reflKeep(); S.draft.rfield = el.dataset.f; render(); { const h = document.getElementById('rqh'); if (h) h.focus({ preventScroll: true }); } break;
      case 'rdiscard': rDraftClear(S.sub.key); S.draft.refl = null; render(); break;
      case 'rdoneclose': S.draft = {}; S.logTab = 'refl'; go('log'); break;
      case 'savereflect': {
        reflKeep(); const d = S.draft.refl; const key = el.dataset.id; const rc = S.draft.rclub; const date = S.draft.rdate || todayStr(); const m = rc ? meetingsOf(rc).find(x => x.date === date) : null; const wasNew = !S.draft.redit;
        const doc = { answers: JSON.parse(JSON.stringify(d)), savedAt: Date.now(), date };
        if (m) Object.assign(doc, { club: rc, meeting: m.id, roles: myRolesIn(rc, m) });
        else Object.assign(doc, { club: rc || '', roleText: S.draft.rrole !== undefined ? S.draft.rrole : ((S.refl[key] || {}).roleText || '') });
        await Store.set(`data/users/${S.uid}/${key}`, doc); rDraftClear(key);
        if (wasNew) { S.draft.rdone = reflTrend(key, doc); render(); break; }
        toast(T('기록했어요', 'Saved')); S.draft = {}; S.logTab = 'refl'; go('log'); break;
      }
      case 'delreflask': { if (!confirm(T('이 복기를 삭제할까요? 되돌릴 수 없어요.', 'Delete this reflection? This cannot be undone.'))) return; await Store.del(`data/users/${S.uid}/${el.dataset.id}`); toast(T('삭제했어요', 'Deleted')); render(); break; }
      case 'delrefl': if (!confirm(T('이 복기를 삭제할까요? 되돌릴 수 없어요.', 'Delete this reflection? This cannot be undone.'))) return; await Store.del(`data/users/${S.uid}/${el.dataset.id}`); rDraftClear(el.dataset.id); S.draft = {}; S.logTab = 'refl'; toast(T('삭제했어요', 'Deleted')); go('log'); break;
      case 'dlfmt': S.dlFmt = el.dataset.f; render(); break;
      case 'chairdd': S._chairDD = !S._chairDD; render(); break;
      case 'chair': S._chairDD = false; await Store.update(mPath(c, mid), { chair: el.dataset.id }); toast(T('의장을 바꿨어요', 'Chair updated')); break;
      case 'wrapped': S.sheet = wrappedSheet; render(); break;
      case 'wrapsave': case 'wrapshare': {
        const cv = document.getElementById('wrapcv'); if (!cv) return; const blob = await canvasBlob(cv, 'image/png'); const name = `ToastMate_${S.year === 'all' ? 'Total' : S.year}.png`;
        if (a === 'wrapshare') { try { const f = new File([blob], name, { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: `ToastMate ${S.year}` }); break; } } catch (e) { if (e && e.name === 'AbortError') break; } toast(T('이 브라우저는 바로 공유가 안 돼서 이미지로 저장해요', 'Sharing is not available here, so the image is saved instead')); }
        await saveFile(name, blob); break;
      }
      case 'growkey': S.growKey = el.dataset.k; render(); break;
      case 'reqjoin': {
        el.disabled = true;
        const { data, error } = await Store.supa.rpc('tm_request_join', { p_club: c, p_name: nameFor(S.me, c) });
        if (error) { el.disabled = false; return writeFail(error); }
        if (data === 'joined') { await afterJoined(c, T('클럽을 연결했어요', 'Club joined')); break; }
        S.myReqs[c] = 'pending'; toast(T('가입 요청을 보냈어요. 운영진이 승인하면 연결돼요.', 'Request sent. You will be in once an officer approves.')); render(); break;
      }
      case 'joincode': {
        const code = val('invcode'); S.draft.invcode = code; if (!code) { toast(T('초대 코드를 입력해 주세요', 'Please enter the invite code')); return; }
        el.disabled = true;
        const { data, error } = await Store.supa.rpc('tm_join_with_code', { p_code: code, p_name: nameFor(S.me, null) });
        if (error) { el.disabled = false; return writeFail(error); }
        if (!S.clubs[data]) await new Promise(r => setTimeout(r, 600));
        await afterJoined(data, T('초대 코드로 클럽에 가입했어요', 'Joined with the invite code')); break;
      }
      case 'reqdecide': {
        const ok = el.dataset.v === '1'; const u = el.dataset.u;
        el.closest('.li').querySelectorAll('button').forEach(b => b.disabled = true);
        const { error } = await Store.supa.rpc('tm_decide_request', { p_club: c, p_uid: u, p_approve: ok });
        if (error) { el.closest('.li').querySelectorAll('button').forEach(b => b.disabled = false); return writeFail(error); }
        S.clubReqs[c] = (S.clubReqs[c] || []).filter(r => r.uid !== u);
        toast(ok ? T('승인했어요', 'Approved') : T('거부했어요', 'Declined')); render(); break;
      }
      case 'reqtoggle': await Store.update('clubs/' + c, { acceptRequests: el.dataset.v === '1' }); toast(T('저장했어요', 'Saved')); break;
      case 'invshow': case 'invreset': {
        if (a === 'invreset' && !confirm(T('새 코드를 만들면 지금 코드는 더 이상 쓸 수 없어요. 계속할까요?', 'The current code will stop working. Continue?'))) return;
        const { data, error } = await Store.supa.rpc('tm_invite_code', { p_club: c, p_reset: a === 'invreset' });
        if (error) return writeFail(error);
        S.invite[c] = data; if (a === 'invreset') toast(T('새 초대 코드를 만들었어요', 'New invite code made')); render(); break;
      }
      case 'invcopy': { try { await navigator.clipboard.writeText(S.invite[c] || ''); toast(T('복사했어요', 'Copied')); } catch (x) { toast(S.invite[c] || ''); } break; }
      case 'plevel': { S.draft.plevel = Number(el.dataset.v); const h = document.getElementById('p_level'); if (h) h.value = S.draft.plevel; document.querySelectorAll('#lvltabs button').forEach(b => { const on = Number(b.dataset.v) === S.draft.plevel; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); break; }
      case 'nametab': { S.nameTab = el.dataset.l; document.querySelectorAll('#nametabs button').forEach(b => b.classList.toggle('on', b.dataset.l === S.nameTab)); document.querySelectorAll('[data-namefield]').forEach(i => { i.style.display = i.dataset.namefield === S.nameTab ? '' : 'none'; }); const f = document.getElementById('p_name_' + S.nameTab); if (f) f.focus(); break; }
      case 'logyear': S.logYear = Number(el.dataset.y); render(); break;
      case 'reflclub': S.reflClub = c; S.logDD = false; render(); break;
      case 'offtab': S.offTab = el.dataset.t; render(); break;
      case 'memopen': { const o = S.memOpen || (S.memOpen = {}); o[el.dataset.v] = !o[el.dataset.v]; render(); break; }
      case 'notelevel': { await saveNote(c, el.dataset.v, { level: Number(el.dataset.l) }); render(); break; }
      case 'notetoggle': { const id = el.dataset.v, f = el.dataset.f, k = el.dataset.k; const nt = noteOf(c, id); const cur = nt[f] || []; const other = f === 'likes' ? 'avoids' : 'likes'; const patch = { [f]: cur.includes(k) ? cur.filter(x => x !== k) : [...cur, k] }; if (!cur.includes(k) && (nt[other] || []).includes(k)) patch[other] = nt[other].filter(x => x !== k); await saveNote(c, id, patch); render(); break; }
      case 'logtab': S.logTab = el.dataset.t; S.logDD = false; render(); break;
      case 'logdd': S.logDD = !S.logDD; render(); break;
      case 'dcpclub': S.dcpClub = c; S.offDD = false; render(); break;
      case 'offdd': S.offDD = !S.offDD; render(); break;
      case 'dcpstep': { const cc = S.dcpClub, py = progYear(); const cur = (((S.clubs[cc] || {}).dcp || {})[py] || {})[el.dataset.f] || 0; const v = Math.max(0, Number(cur) + Number(el.dataset.d)); await Store.update('clubs/' + cc, { dcp: { [py]: { [el.dataset.f]: v } } }); break; }
      case 'dcptog': { const cc = S.dcpClub, py = progYear(); const cur = (((S.clubs[cc] || {}).dcp || {})[py] || {})[el.dataset.f]; await Store.update('clubs/' + cc, { dcp: { [py]: { [el.dataset.f]: !cur } } }); break; }
      case 'rstar': { const d = S.draft.refl; const v = Number(el.dataset.v); reflGo(() => { d.rating = d.rating === v ? 0 : v; }); break; }
      case 'rclub': reflGo(() => { S.draft.rclub = c || ''; S.draft.rrole = undefined; }); break;
      case 'newrefl': S.backTo = 'log'; S.draft = {}; S.view = 'reflect'; S.sub = { key: rOpenNewDraftKey() || ('r' + uidGen()) }; render(); break;
      case 'openrefl': { const r = S.refl[el.dataset.id] || {}; S.backTo = 'log'; S.draft = {}; S.view = 'reflect'; S.sub = { key: el.dataset.id, c: r.club, m: r.meeting }; render(); break; }
      case 'addscs': { const title = val('scs_title'); if (!title) { toast(T('발표 제목을 입력해 주세요', 'Enter a title')); return; } const list = [...((S.me && S.me.scs) || []), { id: 's' + uidGen(), title, date: val('scs_date') || todayStr(), club: val('scs_club') }]; await Store.update('people/' + S.uid, { scs: list }); S.me.scs = list; toast(T('기록했어요', 'Saved')); render(); break; }
      case 'delscs': { const list = ((S.me && S.me.scs) || []).filter(x => x.id !== el.dataset.id); await Store.update('people/' + S.uid, { scs: list }); S.me.scs = list; render(); break; }
      case 'applypaste': {
        const p = parsePaste(c, S.draft.paste || ''); let target = mid;
        const data = { ...p.fields }; if (p.no) data.no = p.no;
        const roles = {}; for (const kk in p.roles) roles[kk] = p.roles[kk];
        if (!target) { const cl = S.clubs[c]; let date = todayStr(); if (p.md) { const now = new Date(); const d = new Date(now.getFullYear(), p.md[0] - 1, p.md[1]); if (d < new Date(now.getFullYear(), now.getMonth() - 2, 1)) d.setFullYear(now.getFullYear() + 1); date = ymd(d); } target = 'mt' + uidGen(); await Store.set(mPath(c, target), { no: p.no || '', date, start: cl.start, end: cl.end, roles: {}, tts: [], status: 'open', flow: clone((tplsOf(cl)[S.draft.amTpl || 0] || tplsOf(cl)[0]).flow), tpl: tplsOf(cl)[S.draft.amTpl || 0] ? (S.draft.amTpl || 0) : 0, sessions: sessionsForFlow({}, (tplsOf(cl)[S.draft.amTpl || 0] || tplsOf(cl)[0]).flow), createdAt: Date.now() }); }
        const m = getM(c, target) || {}; const merged = {};
        for (const kk in roles) { const prev = (m.roles || {})[kk] || {}; const r = roles[kk]; merged[kk] = r ? (roleType(kk) === 'sp' ? { ...(prev.mid === r.mid || (!r.mid && prev.name === r.name) ? prev : {}), ...r } : r) : null; }
        { let ses = sessionsOf(m); for (const [rk, ty] of [['dsm', 'ds'], ['dbm', 'db']]) if (roles[rk] && !ses.some(x => x.type === ty)) ses = [...ses, { id: ty, type: ty }]; if (ses !== sessionsOf(m)) data.sessions = ses; }
        await Store.update(mPath(c, target), { ...data, roles: merged, ...(p.tts.length ? { tts: p.tts } : {}) });
        toast(T('역할을 반영했어요', 'Roles applied')); S.backTo = 'meetings'; S.view = 'reserve'; S.sub = { c, m: target }; S.draft = {}; render(); break;
      }
      case 'flowmv': { const f = S.draft.flow; const i = Number(el.dataset.i), j = i + Number(el.dataset.d); if (j < 0 || j >= f.length) return; [f[i], f[j]] = [f[j], f[i]]; render(); break; }
      case 'demo': { try { if (el.dataset.v === '1') sessionStorage.setItem('toastmate-demo', '1'); else sessionStorage.removeItem('toastmate-demo'); } catch (e) {} location.hash = el.dataset.v === '1' ? 'summary' : ''; location.reload(); break; }
      case 'itemadd': { const b = S.draft.flow[Number(el.dataset.b)]; b.items = b.items || []; b.items.push({ text: '' }); keepInputs(render); const ins = document.querySelectorAll(`[data-item^="${el.dataset.b}:"]`); if (ins.length) ins[ins.length - 1].focus(); break; }
      case 'itemdel': { const b = S.draft.flow[Number(el.dataset.b)]; b.items.splice(Number(el.dataset.j), 1); keepInputs(render); break; }
      case 'flowreset': { const cl = S.clubs[c] || {}; const m = mid ? getM(c, mid) : null; const tpls = tplsOf(cl); const ti = m ? (S.draft.tplSel !== undefined ? S.draft.tplSel : tplIndexOf(c, m)) : -1; S.draft.flow = clone(ti >= 0 && tpls[ti] ? tpls[ti].flow : (cl.flow && cl.flow.length ? cl.flow : DEFAULT_FLOW())); render(); break; }
      case 'flowtpl': {
        const m = getM(c, mid); const tpls = tplsOf(S.clubs[c] || {}); const i = Number(el.dataset.v); const t = tpls[i]; if (!t) break;
        const L = agLang(c); const saved = flowOf(c, m); const sv = flowNorm(saved, L); const custom = !tpls.some(x => flowNorm(x.flow, L) === sv);
        const edited = S.draft.flow && flowNorm(S.draft.flow, L) !== sv;
        if ((custom || edited) && !confirm(T(`지금 순서를 '${t.name}' 템플릿으로 바꿀까요? 이 모임에서 직접 고친 순서는 사라져요.`, `Replace this program with the '${t.name}' template? Your edits to this meeting's program will be lost.`))) break;
        const f = clone(t.flow); const ses = sessionsForFlow(m, f);
        await Store.update(mPath(c, mid), { flow: f, tpl: i, sessions: ses }); S.draft.flow = clone(f); S.draft.tplSel = i;
        toast(T(`'${t.name}' 템플릿을 적용했어요`, `Applied '${t.name}'`)); render(); break;
      }
      case 'flowdel': S.draft.flow.splice(Number(el.dataset.i), 1); keepInputs(render); break;
      case 'flowadd': { const ty = el.dataset.t; S.draft.flow.push({ id: uidGen(), type: ty, min: ty === 'break' ? 10 : ty === 'tt' ? 20 : 10, title: '' }); keepInputs(render); break; }
      case 'tplpick': case 'tpladd': case 'tpldel': {
        const tpls = S.draft.tpls; if (!tpls) break; const ti = Math.min(S.draft.tplIdx || 0, tpls.length - 1);
        tpls[ti].flow = clone(S.draft.flow); const nm = val('tpl_name'); if (nm) tpls[ti].name = nm;
        if (a === 'tplpick') S.draft.tplIdx = Number(el.dataset.v);
        if (a === 'tpladd' && tpls.length < 3) { tpls.push({ name: T('템플릿', 'Template') + ' ' + (tpls.length + 1), flow: clone(tpls[ti].flow) }); S.draft.tplIdx = tpls.length - 1; }
        if (a === 'tpldel') { if (tpls.length < 2 || !confirm(T(`'${tpls[ti].name}' 템플릿을 삭제할까요? 저장을 눌러야 반영돼요.`, `Delete '${tpls[ti].name}'? Press Save to apply.`))) break; tpls.splice(ti, 1); S.draft.tplIdx = 0; }
        const ni = Math.min(S.draft.tplIdx || 0, tpls.length - 1); S.draft.flow = clone(tpls[ni].flow); keepInputs(render); { const tn = document.getElementById('tpl_name'); if (tn) tn.value = tpls[ni].name; } break;
      }
      case 'tplsave': {
        const tpls = S.draft.tpls; if (!tpls) break; const ti = Math.min(S.draft.tplIdx || 0, tpls.length - 1);
        tpls[ti].flow = clone(S.draft.flow); const nm = val('tpl_name'); if (nm) tpls[ti].name = nm.slice(0, 24);
        await Store.update('clubs/' + c, { templates: clone(tpls), flow: clone(tpls[0].flow) });
        toast(T('아젠다 템플릿을 저장했어요', 'Agenda template saved')); S.draft.flow = null; S.draft.tpls = null; render(); break;
      }
      case 'flowsave': {
        const f = clone(S.draft.flow);
        if (el.dataset.template) { await Store.update('clubs/' + c, { flow: f }); toast(T('아젠다 템플릿을 저장했어요', 'Agenda template saved')); S.draft.flow = null; render(); break; }
        if (el.dataset.asdefault) { await Store.update('clubs/' + c, { flow: f }); }
        { const m = getM(c, mid); const patch = { flow: f, sessions: sessionsForFlow(m, f) }; if (S.draft.tplSel !== undefined) patch.tpl = S.draft.tplSel; await Store.update(mPath(c, mid), patch); } toast(T('저장했어요', 'Saved')); S.draft = {}; S.view = 'export'; S.sub = { c, m: mid }; render(); break;
      }
      case 'dl': {
        const cv = document.getElementById('agcanvas'); const m = getM(c, mid); const f = el.dataset.f; const base = `${clubName(c)}${m.no ? '_' + m.no : ''}_${m.date}_agenda`.replace(/[^\w가-힣.-]+/g, '_');
        if (f === 'pdf') await saveFile(base + '.pdf', await jpegToPdf(cv));
        else await saveFile(`${base}.${f}`, await canvasBlob(cv, f === 'png' ? 'image/png' : 'image/jpeg', 0.92));
        break;
      }
      case 'copytext': { const m = getM(c, mid); const ok = await copy(chatText(c, m)); if (ok && isOfficer(c)) { const snap = {}; for (const kk of ROLE_ORDER) snap[kk] = memberName(c, m.roles && m.roles[kk]) || ''; await Store.update(mPath(c, mid), { exported: snap }); } break; }
      case 'copydiff': { const m = getM(c, mid); const t = diffText(c, m); if (!t) { toast(T('바뀐 역할이 없어요', 'No changes')); return; } const ok = await copy(t); if (ok && isOfficer(c)) { const snap = {}; for (const kk of ROLE_ORDER) snap[kk] = memberName(c, m.roles && m.roles[kk]) || ''; await Store.update(mPath(c, mid), { exported: snap }); } break; }
      case 'final': await Store.update(mPath(c, mid), { status: 'final', finalizedAt: Date.now() }); toast(T('완료했어요. 참석자 기록에 반영됐어요.', 'Completed and recorded.')); break;
      case 'unfinal': await Store.update(mPath(c, mid), { status: 'open' }); toast(T('완료를 취소했어요', 'Reopened')); break;
      case 'manual': { const key = el.dataset.k; const cur = (S.me.manual || {})[key]; await Store.update('people/' + S.uid, { manual: { [key]: cur ? '' : todayStr() } }); break; }
      case 'logodel': S.draft.logo = ''; keepInputs(render); break;
      case 'fee': { keepInputs(); const fee = S.draft.fee; if (el.dataset.k === 'on') fee.on = el.dataset.v === '1'; else fee.target = el.dataset.v; keepInputs(render); break; }
      case 'saveclub': {
        const data = readClubFields(S.clubs[c]); const fee = S.draft.fee || {}; const g = id => document.getElementById(id);
        if (g('f_bank')) Object.assign(fee, { bank: val('f_bank'), holder: val('f_holder'), account: val('f_acc'), amount: val('f_amt') });
        const extra = {}; if (S.draft.logo !== undefined) extra.logo = S.draft.logo;
        if (Store.supa && extra.logo && extra.logo.startsWith('data:')) { // logos live in file storage (cached by the CDN), not inside the club row
          try { const blob = await (await fetch(extra.logo)).blob(); const name = `${c}/logo-${Date.now()}.png`; const up = await Store.supa.storage.from('club-logos').upload(name, blob, { contentType: 'image/png', cacheControl: '31536000', upsert: false }); if (up.error) throw up.error; extra.logo = Store.supa.storage.from('club-logos').getPublicUrl(name).data.publicUrl; }
          catch (x) { console.warn('logo upload', x); toast(T('로고를 올리지 못했어요', 'Could not upload the logo')); return; }
        }
        { const old = (S.clubs[c] || {}).logo || ''; const mk = '/club-logos/'; if (Store.supa && extra.logo !== undefined && old.includes(mk) && old !== extra.logo) Store.supa.storage.from('club-logos').remove([old.split(mk)[1]]).catch(() => {}); }
        if (g('f_slug')) { const sl = slugify(val('f_slug')); if (sl && Object.keys(S.clubs).some(x => x !== c && clubSlug(x) === sl)) { toast(T('다른 클럽이 쓰는 주소예요', 'Another club uses this address')); return; } if (sl) extra.slug = sl; }
        await Store.update('clubs/' + c, { ...data, fee, ...extra }); S.draft.logo = undefined; toast(T('저장했어요', 'Saved')); break;
      }
      case 'addmem': { const n = val('newmem'); if (!n) return; await Store.set(`clubs/${c}/members/m${uidGen()}`, { name: n, uid: '', officer: false, position: '' }); document.getElementById('newmem').value = ''; break; }
      case 'memedit': { const mm = S.members[c][el.dataset.id]; S.sheet = () => `<h2>${esc(mm.name)}</h2><label class="f" style="margin-top:12px">${T('이름', 'Name')}<input class="inp" id="me_name" value="${esc(mm.name)}"></label><div class="row between" style="margin-bottom:14px"><span class="small muted">${T('운영진 권한', 'Officer access')}</span><div class="seg" style="width:160px"><button class="${S.draft.memoff ? 'on' : ''}" data-act="memoff" data-v="1">${T('운영진', 'Officer')}</button><button class="${!S.draft.memoff ? 'on' : ''}" data-act="memoff" data-v="0">${T('멤버', 'Member')}</button></div></div><div id="me_posbox" style="${S.draft.memoff ? '' : 'display:none'};margin-bottom:14px"><div class="small muted" style="margin-bottom:8px">${T('직책', 'Position')}</div><div class="posgrid">${POSITIONS.map(([k, ko, en]) => `<button type="button" class="poschip ${S.draft.mempos === k ? 'on' : ''}" data-act="mempos" data-v="${k}"><b>${esc(T(ko, k))}</b>${S.lang === 'en' && en !== k ? `<span>${esc(en)}</span>` : ''}</button>`).join('')}</div>${S.draft.mempos && !posInfo(S.draft.mempos) ? `<div class="xs muted" style="margin-top:6px">${T('지금 직책', 'Current')}: ${esc(S.draft.mempos)}</div>` : ''}</div>${S.appOwner && mm.uid && mm.uid !== S.uid && adminRole(mm.uid) !== 'owner' ? `<div class="row between" style="margin-bottom:14px;gap:12px"><span class="small muted">${T('관리자 권한', 'Admin access')}<span class="xs"> (${T('디스트릭트 행사 관리', 'manage District events')})</span> ${adminTag(mm.uid)}</span>${adminBtn(mm.uid)}</div>` : ''}<div class="two"><button class="btn red" data-act="memdel" data-c="${c}" data-id="${mm.id}">${T('명단에서 삭제', 'Remove')}</button><button class="btn" data-act="memsave" data-c="${c}" data-id="${mm.id}">${T('저장', 'Save')}</button></div>`; S.draft.memoff = !!mm.officer; S.draft.mempos = posKey(mm.position); render(); break; }
      case 'openadmins': { S.backTo = 'settings'; S.users = null; S.view = 'admins'; S.sub = null; render(); const { data, error } = await SUPA.client.rpc('tm_list_users'); if (error) { toast(T('명단을 불러오지 못했어요', 'Could not load the list')); S.users = []; } else S.users = data || []; render(); break; }
      case 'setadmin': { const u = el.dataset.u, on = el.dataset.v === '1'; if (!!adminRole(u) === on) break; const { error } = await SUPA.client.rpc('tm_set_admin', { p_uid: u, p_on: on }); if (error) { toast(T('권한을 바꾸지 못했어요', 'Could not change access')); break; } await loadAdmins(); if (S.users) S.users = S.users.map(x => x.uid === u ? { ...x, role: on ? 'admin' : '' } : x); toast(on ? T('관리자로 지정했어요', 'Now an admin') : T('관리자를 해지했어요', 'Admin revoked')); render(); break; }
      case 'memoff': { S.draft.memoff = el.dataset.v === '1'; el.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === el)); const pb = document.getElementById('me_posbox'); if (pb) pb.style.display = S.draft.memoff ? '' : 'none'; break; }
      case 'mempos': { S.draft.mempos = S.draft.mempos === el.dataset.v ? '' : el.dataset.v; document.querySelectorAll('.poschip').forEach(b => b.classList.toggle('on', b.dataset.v === S.draft.mempos)); break; }
      case 'memsave': { await Store.update(`clubs/${c}/members/${el.dataset.id}`, { name: val('me_name'), position: S.draft.memoff ? (S.draft.mempos || '') : '', officer: !!S.draft.memoff }); S.sheet = null; render(); break; }
      case 'memdel': { const mm = S.members[c][el.dataset.id]; if (mm.uid === S.uid) { toast(T('내 이름은 [나가기]로 빼 주세요', 'Use Leave to remove yourself')); return; } await Store.del(`clubs/${c}/members/${el.dataset.id}`); S.sheet = null; render(); break; }
      case 'deleteask': S.sheet = confirmSheet(T('정말 탈퇴할까요?', 'Delete your account?'), T('내 정보와 복기 기록이 모두 지워지고 되돌릴 수 없어요.', 'Your profile and reflections are deleted for good.'), T('탈퇴', 'Delete'), 'deleteme', {}, true); render(); break;
      case 'deleteme': {
        if (S.demo) { toast(T('예시 화면에서는 탈퇴할 수 없어요', 'Not available with example data')); S.sheet = null; render(); return; }
        try {
          if (Store.supa) { const { error } = await Store.supa.rpc('tm_delete_me'); if (error) throw error; await Store.supa.auth.signOut(); }
          else {
            for (const id of Object.keys(S.refl)) await Store.del(`data/users/${S.uid}/${id}`);
            for (const c of myClubIds()) { const mm = myMember(c); if (mm) await Store.update(`clubs/${c}/members/${mm.id}`, { uid: '' }); }
            await Store.del('people/' + S.uid);
          }
          try { localStorage.removeItem('toastmate-uid'); } catch (e) {}
          location.replace(location.pathname);
        } catch (e) { console.warn(e); toast(T('탈퇴하지 못했어요. 다시 시도해 주세요.', 'Could not delete your account. Try again.')); }
        break;
      }
      case 'leaveask': S.sheet = confirmSheet(T(`${clubName(c)}에서 나갈까요?`, `Leave ${clubName(c)}?`), T('이 클럽의 모임이 내 화면에서 사라져요. 기록은 클럽에 남아요.', 'Its meetings disappear from your view. Records stay with the club.'), T('나가기', 'Leave'), 'leave', { c }, true); render(); break;
      case 'leave': { const mm = myMember(c); if (mm) await Store.update(`clubs/${c}/members/${mm.id}`, { uid: '' }); const list = (S.me.clubs || []).filter(x => x !== c); await Store.update('people/' + S.uid, { clubs: list }); S.me.clubs = list; S.sheet = null; render(); break; }
    }
  } catch (err) { console.warn(err); }
});
document.addEventListener('click', e => { const ov = e.target.classList && e.target.classList.contains('overlay'); if (ov) { S.sheet = null; S.draft.sp = null; render(); } }, true);
function reflFill() { if (document.activeElement) document.activeElement.blur(); render(); }
(function initCalDrag() {
  let st = null;
  const off = () => { if (!st) return; clearTimeout(st.timer); if (st.ghost) st.ghost.remove(); if (st.over) st.over.classList.remove('dropok'); st.blk.style.opacity = ''; };
  const dayAt = (x, y) => { const el = document.elementFromPoint(x, y); return el && el.closest ? el.closest('.cal .d[data-d]') : null; };
  document.addEventListener('pointerdown', e => {
    const blk = e.target.closest && e.target.closest('.blk.mv'); if (!blk || e.button > 0) return;
    st = { blk, x0: e.clientX, y0: e.clientY, active: false, over: null, ghost: null, pid: e.pointerId };
    st.start = () => {
      if (!st || st.active) return; st.active = true; try { blk.setPointerCapture(st.pid); } catch (x) {}
      const g = blk.cloneNode(true); g.classList.add('blkghost'); g.style.width = blk.offsetWidth + 'px'; g.style.left = st.x0 + 'px'; g.style.top = st.y0 + 'px'; document.body.appendChild(g); st.ghost = g;
      blk.style.opacity = '.35'; if (navigator.vibrate) try { navigator.vibrate(15); } catch (x) {}
    };
    st.timer = setTimeout(() => st && st.start(), 300);
  });
  document.addEventListener('pointermove', e => {
    if (!st) return;
    if (!st.active) { if (Math.hypot(e.clientX - st.x0, e.clientY - st.y0) > 6) { if (e.pointerType === 'mouse') { clearTimeout(st.timer); st.start(); } else { off(); st = null; return; } } else return; }
    e.preventDefault(); st.ghost.style.left = e.clientX + 'px'; st.ghost.style.top = e.clientY + 'px';
    const d = dayAt(e.clientX, e.clientY); if (d !== st.over) { if (st.over) st.over.classList.remove('dropok'); st.over = d; if (d) d.classList.add('dropok'); }
  }, { passive: false });
  const end = async e => {
    if (!st) return; const cur = st; off(); st = null;
    if (!cur.active) return;
    S._skipClick = Date.now();
    const d = e && e.type === 'pointerup' ? dayAt(e.clientX, e.clientY) : null; if (!d) return;
    const c = cur.blk.dataset.c, mid = cur.blk.dataset.m, m = getM(c, mid), to = d.dataset.d;
    if (!m || to === m.date) return;
    try { await Store.update(`clubs/${c}/meetings/${mid}`, { date: to }); toast(T(`${shortD(to)}로 옮겼어요`, `Moved to ${shortD(to)}`)); } catch (x) {}
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('click', e => { if (S._skipClick && Date.now() - S._skipClick < 400) { e.stopPropagation(); e.preventDefault(); S._skipClick = 0; } }, true);
  document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('.blk.mv')) e.preventDefault(); });
})();
(function initDrag() {
  let st = null;
  const clear = () => { if (st && st.timer) clearTimeout(st.timer); };
  document.addEventListener('pointerdown', e => {
    const h = e.target.closest('.drag-h, .drag-i'); if (!h) return;
    const rowSel = h.classList.contains('drag-i') ? '.irow' : '.frow';
    const row = h.closest(rowSel); const list = row && row.parentElement; if (!row || !list) return;
    e.preventDefault();
    try { h.setPointerCapture(e.pointerId); } catch (x) {}
    st = { row, list, h, rowSel, y0: e.clientY, grab: e.clientY - row.getBoundingClientRect().top, active: false, timer: null, from: Number(row.dataset.i) };
    st.timer = setTimeout(() => { if (!st) return; st.active = true; row.classList.add('dragging'); if (navigator.vibrate) try { navigator.vibrate(15); } catch (x) {} }, 280);
  });
  document.addEventListener('pointermove', e => {
    if (!st) return;
    if (!st.active) { if (Math.abs(e.clientY - st.y0) < 4) return; clear(); st.active = true; st.row.classList.add('dragging'); }
    e.preventDefault();
    st.row.style.transform = '';
    const others = [...st.list.children].filter(r => r !== st.row && r.matches(st.rowSel));
    let target = null;
    for (const r of others) { const bb = r.getBoundingClientRect(); if (e.clientY < bb.top + bb.height / 2) { target = r; break; } }
    if (target) { if (target !== st.row.nextElementSibling) st.list.insertBefore(st.row, target); } else if (st.list.lastElementChild !== st.row) st.list.appendChild(st.row);
    const nat = st.row.getBoundingClientRect().top;
    st.row.style.transform = `translateY(${e.clientY - st.grab - nat}px)`;
  }, { passive: false });
  const end = () => {
    if (!st) return; clear();
    if (st.active && S.draft.flow) {
      const order = [...st.list.children].filter(r => r.matches(st.rowSel)).map(r => Number(r.dataset.i));
      const key = st.list.dataset.list || 'flow';
      if (key === 'flow') S.draft.flow = order.map(i => S.draft.flow[i]);
      else { const bi = Number(key.split(':')[1]); const b = S.draft.flow[bi]; b.items = order.map(i => b.items[i]); }
      st.row.classList.remove('dragging'); st.row.style.transform = '';
      st = null; keepInputs(render); return;
    }
    st = null;
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('.drag-h, .drag-i')) e.preventDefault(); });
})();
/* roster panel: drag (mouse: move; touch: press and hold), or tap a name then a role row */
(function initRosterDrag() {
  let st = null, ghost = null, over = null, raf = 0, lastY = 0, suppressClick = 0;
  const target = (x, y) => { const el = document.elementFromPoint(x, y); return el && el.closest ? el.closest('[data-drop]') : null; };
  const setOver = t => { if (over === t) return; if (over) over.classList.remove('dropon'); over = t; if (over) over.classList.add('dropon'); };
  const stopScroll = () => { cancelAnimationFrame(raf); raf = 0; };
  const autoScroll = () => {
    if (!st || !st.active) return stopScroll();
    const panel = document.querySelector('.roster'); const bottom = panel && window.innerWidth < 900 ? panel.getBoundingClientRect().top : window.innerHeight;
    let dy = 0; if (lastY < 90) dy = -Math.ceil((90 - lastY) / 6); else if (lastY > bottom - 40 && lastY < bottom + 4) dy = Math.ceil((lastY - (bottom - 40)) / 5); // just above the panel, not inside it
    // scroll only after the finger rests at an edge for a moment, so passing through doesn't move the page
    if (dy) { if (!st.edge) st.edge = Date.now(); if (Date.now() - st.edge > 350) { window.scrollBy(0, dy); setOver(target(st.x, lastY)); } } else st.edge = 0;
    raf = requestAnimationFrame(autoScroll);
  };
  const move = (x, y) => { st.x = x; lastY = y; if (ghost) ghost.style.transform = `translate(${x}px, ${y}px) translate(-50%, -130%)`; setOver(target(x, y)); };
  const begin = () => {
    st.active = true; st.chip.classList.add('lift');
    ghost = st.chip.cloneNode(true); ghost.classList.add('rghost'); ghost.classList.remove('lift', 'used', 'on'); ghost.querySelectorAll('.rx').forEach(x => x.remove()); document.body.appendChild(ghost);
    document.body.classList.add('rdragging'); move(st.x, st.y);
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (x) {}
    raf = requestAnimationFrame(autoScroll);
  };
  document.addEventListener('pointerdown', e => {
    const chip = e.target.closest && e.target.closest('.rchip'); if (!chip || e.target.closest('.rx') || e.button > 0) return;
    st = { chip, id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, touch: e.pointerType !== 'mouse', active: false, timer: 0 };
    if (st.touch) st.timer = setTimeout(() => { if (st && !st.active) begin(); }, 260);
    else e.preventDefault();
  });
  document.addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.id) return;
    if (!st.active) {
      const d = Math.hypot(e.clientX - st.x0, e.clientY - st.y0);
      if (st.touch) { if (d > 8) { clearTimeout(st.timer); st = null; } return; } // finger moved before the hold: let the list scroll
      if (d < 5) return; st.x = e.clientX; st.y = e.clientY; begin();
    }
    e.preventDefault(); move(e.clientX, e.clientY);
  }, { passive: false });
  document.addEventListener('touchmove', e => { if (st && st.active) e.preventDefault(); }, { passive: false });
  const finish = async (e, cancel) => {
    if (!st || (e && e.pointerId !== st.id)) return;
    const s0 = st; st = null; clearTimeout(s0.timer); stopScroll();
    if (!s0.active) return; // a tap: the click handler below picks the name
    s0.chip.classList.remove('lift'); if (ghost) ghost.remove(); ghost = null; document.body.classList.remove('rdragging');
    const t = cancel ? null : over; setOver(null); suppressClick = Date.now();
    if (!t) return;
    S.pick = null;
    const who = s0.chip.dataset.rkind === 'm' ? { id: s0.chip.dataset.rkey } : { name: s0.chip.dataset.rkey };
    try { await assignRole(t.dataset.c, t.dataset.m, t.dataset.drop, who); } catch (x) {}
  };
  document.addEventListener('pointerup', e => finish(e, false)); document.addEventListener('pointercancel', e => finish(e, true));
  document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('.rchip')) e.preventDefault(); });
  document.addEventListener('click', e => { if (Date.now() - suppressClick < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('click', async e => {
    const chip = e.target.closest && e.target.closest('.rchip');
    if (chip) { if (e.target.closest('.rx')) return; const k = { kind: chip.dataset.rkind, key: chip.dataset.rkey }; S.pick = S.pick && S.pick.kind === k.kind && S.pick.key === k.key ? null : k; render(); return; }
    if (!S.pick || S.view !== 'reserve') return;
    const row = e.target.closest && e.target.closest('[data-drop]');
    if (row && !e.target.closest('button,a,input,select')) { const p = S.pick; S.pick = null; try { await assignRole(row.dataset.c, row.dataset.m, row.dataset.drop, p.kind === 'm' ? { id: p.key } : { name: p.key }); } catch (x) {} render(); }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.id === 'rg_new' && !e.isComposing) { e.preventDefault(); const b = document.querySelector('[data-act="addguest"]'); if (b) b.click(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('rchip')) { e.preventDefault(); e.target.click(); }
  });
})();
function keepSpeech() { const d = S.draft.sp; if (!d) return; const g = id => document.getElementById(id); if (g('sp_title')) { d.title = val('sp_title'); d.path = val('sp_path');  d.project = val('sp_proj'); } if (g('sp_tmin')) { d.tmin = Number(val('sp_tmin')) || d.tmin; d.tmax = Number(val('sp_tmax')) || d.tmax; } }
function keepInputs(after) { const vals = {}; $app.querySelectorAll('input[id]:not([type=file]),select[id],textarea[id]').forEach(i => vals[i.id] = i.value); if (after) { if (document.activeElement) document.activeElement.blur(); after(); for (const id in vals) { const i = document.getElementById(id); if (i && i.value !== vals[id]) i.value = vals[id]; } } }
async function joinClub(c) {
  const ms = Object.values(S.members[c] || {}); let mine = ms.find(m => m.uid === S.uid);
  if (Store.supa) {
    const { error } = await Store.supa.rpc('tm_join_club', { p_club: c, p_name: nameFor(S.me, c) });
    if (error) return writeFail(error);
    mine = true;
  }
  if (!mine) {
    if (!S.members[c]) { await new Promise(res => { const un = Store.onCol(`clubs/${c}/members`, docs => { S.members[c] = Object.fromEntries(docs.map(d => [d.id, d])); un(); res(); }); setTimeout(res, 4000); }); }
    const mine2 = new Set([S.me.name, ...Object.values(namesOf(S.me))].filter(Boolean).map(norm));
    const free = Object.values(S.members[c] || {}).find(m => !m.uid && mine2.has(norm(m.name)));
    if (free) await Store.update(`clubs/${c}/members/${free.id}`, { uid: S.uid, name: nameFor(S.me, c), names: namesOf(S.me) });
    else await Store.set(`clubs/${c}/members/m${uidGen()}`, { name: nameFor(S.me, c), names: namesOf(S.me), uid: S.uid, officer: false, position: '' });
  }
  const list = [...new Set([...(S.me.clubs || []), c])]; await Store.update('people/' + S.uid, { clubs: list }); S.me.clubs = list; subscribeClubs();
  if (Store.supa && S.me.names) setTimeout(() => { const mm = myMember(c); if (mm) Store.update(`clubs/${c}/members/${mm.id}`, { names: namesOf(S.me) }).catch(() => {}); }, 1500);
}
function afterRender() {
  { const ro = document.querySelector('.roster'), hd = document.querySelector('.rsvtop'); if (ro && hd && window.scrollY < 1) { const d = Math.round(ro.getBoundingClientRect().top - hd.getBoundingClientRect().top); if (d > 0) S._rosterTop = d; } if (ro && S._rosterTop) ro.style.top = S._rosterTop + 'px'; } // roster keeps its place under the sticky header
  { const h = document.querySelector('.calttl'); if (h) { const fit = () => { if (!h.isConnected) return; const m = document.createElement('span'); m.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:' + getComputedStyle(h).font; document.body.appendChild(m); let w = 0; for (let y = 2020; y <= 2039; y++) for (let i = 0; i < 12; i++) { m.textContent = S.lang === 'en' ? `${MON_EN[i]} ${y}` : `${y}년 ${i + 1}월`; w = Math.max(w, m.getBoundingClientRect().width); } m.remove(); h.style.width = Math.ceil(w) + 'px'; }; fit(); if (document.fonts) document.fonts.ready.then(fit); } } // month title as wide as the widest month, no wider: arrows stay put without extra space
  if (S.view === 'clubset' || S.view === 'profile') {
    const fold = S.fold || (S.fold = {});
    document.querySelectorAll('.main .card').forEach(card => {
      const h = card.firstElementChild; if (!h || h.tagName !== 'H2' || card.parentElement.closest('.card')) return;
      const key = h.textContent.trim(); const head = document.createElement('div'); head.className = 'fhead';
      card.insertBefore(head, h); head.appendChild(h);
      head.insertAdjacentHTML('beforeend', `<button class="ibtn fbtn" data-act="foldcard" data-k="${esc(key)}" aria-expanded="${!fold[key]}" aria-label="${fold[key] ? T('펼치기', 'Expand') : T('접기', 'Collapse')}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg></button>`);
      const body = document.createElement('div'); body.className = 'fbody'; while (head.nextSibling) body.appendChild(head.nextSibling);
      card.appendChild(body); card.classList.add('foldable'); card.classList.toggle('folded', !!fold[key]);
    });
  }
  document.querySelectorAll('.segfade').forEach(w => { const sc = w.querySelector('.segs'); if (!sc) return; const upd = () => w.classList.toggle('end', sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 2); const on = sc.querySelector('.on'); if (on && on.offsetLeft + on.offsetWidth > sc.clientWidth) sc.scrollLeft = on.offsetLeft - 40; upd(); sc.addEventListener('scroll', upd, { passive: true }); });
  { const wc = document.getElementById('wrapcv'); if (wc) { drawWrapped(wc); (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { if (document.getElementById('wrapcv') === wc) drawWrapped(wc); }); if (!appLogoImg.complete) appLogoImg.onload = () => drawWrapped(wc); } }
  if (S._keep) { for (const id in S._keep) { const i = document.getElementById(id); if (i) i.value = S._keep[id]; } S._keep = null; }
  if (S.view === 'export' && S.sub) { const cv = document.getElementById('agcanvas'); const m = getM(S.sub.c, S.sub.m); if (cv && m) { const draw = () => drawAgenda(cv, S.sub.c, m); draw(); (document.fonts ? document.fonts.ready : Promise.resolve()).then(draw); const lg = clubLogo(S.sub.c); if (lg && !lg.complete) lg.onload = draw; } }
}

/* ================= subscriptions ================= */
const clubSubs = {};
function subscribeClubs() {
  for (const c of (S.me && S.me.clubs) || []) {
    watchClubReqs(c);
    if (clubSubs[c]) continue;
    clubSubs[c] = [
      Store.onCol(`clubs/${c}/members`, docs => { S.members[c] = Object.fromEntries(docs.map(d => [d.id, d])); scheduleRender(); }),
      Store.onCol(`clubs/${c}/meetings`, docs => { S.meetings[c] = Object.fromEntries(docs.map(d => [d.id, d])); scheduleRender(); }),
    ];
  }
}

/* role mix tooltip: hover on desktop, tap on mobile */
(() => {
  const show = g => { const wrap = g.closest('svg').parentElement; const box = wrap.querySelector('.tipbox'); if (!box) return; const [a, b, c] = g.dataset.tip.split('|'); const qs = (c || '').split(',').map(x => x.split(' ')); box.innerHTML = `<div class="tiprow"><b>${esc(a)}</b><span>${esc(b)}</span></div><div class="tipq">${qs.map(([q, v]) => `<span>${esc(q || '')}</span><span>${esc(v || '')}</span>`).join('')}</div>`; const r = g.getBoundingClientRect(), w = wrap.getBoundingClientRect(); box.style.left = Math.max(70, Math.min(w.width - 70, r.left + r.width / 2 - w.left)) + 'px'; box.style.top = (r.top + r.height / 2 - w.top) + 'px'; box.hidden = false; box.dataset.on = g.dataset.tip; };
  const hideAll = () => document.querySelectorAll('.tipbox').forEach(b => { b.hidden = true; b.dataset.on = ''; });
  document.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const g = e.target.closest && e.target.closest('.rtip'); if (g) show(g); });
  document.addEventListener('pointerout', e => { if (e.pointerType !== 'mouse') return; const g = e.target.closest && e.target.closest('.rtip'); if (g && !(e.relatedTarget && g.contains(e.relatedTarget))) hideAll(); });
  document.addEventListener('click', e => { const g = e.target.closest && e.target.closest('.rtip'); if (!g) { hideAll(); return; } const box = g.closest('svg').parentElement.querySelector('.tipbox'); if (box && !box.hidden && box.dataset.on === g.dataset.tip) hideAll(); else { hideAll(); show(g); } });
})();
async function boot() {
  try { const l = localStorage.getItem('toastmate-lang'); if (l) S.lang = l; } catch (e) {}
  render();
  await Store.init();
  if (S.needLogin) { S.loading = false; render(); return; }
  { let saved = null; try { saved = sessionStorage.getItem('toastmate-route'); sessionStorage.removeItem('toastmate-route'); } catch (e) {} if (saved && saved.startsWith(BASE) && location.pathname === BASE && !location.hash) try { history.replaceState(null, '', saved); } catch (e) {} }
  S._routeReplace = true; applyRoute(parseRoute());
  const loadTimer = setTimeout(() => { S.loading = false; S.offline = S.mode === 'shared'; render(); }, 10000);
  let gotMe = false, gotClubs = false;
  const done = () => { if (gotMe && gotClubs) { clearTimeout(loadTimer); S.loading = false; scheduleRender(); } };
  Store.onDoc('people/' + S.uid, d => { S.me = d; if (d && d.lang && !gotMe) { S.lang = d.lang; }
    if (!gotMe && Store.supa) { let it = null; try { it = sessionStorage.getItem('toastmate-auth'); sessionStorage.removeItem('toastmate-auth'); } catch (x) {} if (it === 'signin' && !(d && d.name)) S.authNote = 'noacct'; if (it === 'signup' && d && d.name) setTimeout(() => toast(T('이미 가입된 계정이에요. 로그인했어요.', 'You already have an account, so you are signed in.')), 600); } gotMe = true; subscribeClubs(); done(); scheduleRender(); });
  Store.onCol('clubs', docs => { S.clubs = Object.fromEntries(docs.map(d => [d.id, d])); gotClubs = true; done(); scheduleRender(); });
  watchMyReqs();
  Store.onCol('events', docs => { S.events = Object.fromEntries(docs.map(d => [d.id, d])); scheduleRender(); });
  Store.onCol('data/users/' + S.uid, docs => { S.refl = Object.fromEntries(docs.map(d => [d.id, d])); scheduleRender(); });
  window.addEventListener('popstate', () => { S._routeReplace = true; applyRoute(parseRoute()); render(); });
  window.addEventListener('hashchange', () => { const h2 = (location.hash || '').slice(1); if (['home', 'meetings', 'log', 'summary', 'settings'].includes(h2) && h2 !== S.view) go(h2); });
}
boot();
