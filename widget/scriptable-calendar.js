// 삼중일기 · 달력 위젯 (큰 크기 권장, Scriptable 앱용)
// '삼중일기' 오늘 위젯에서 로그인했다면 따로 로그인하지 않아도 됩니다.

const SB_URL = 'https://svursbeeuavwjhhlphqj.supabase.co';
const SB_KEY = 'sb_publishable_1K0Lv-tZWvz7udxxETYq0g_x7ETFShv';
const SITE = 'https://seaside08.github.io/samjiwon/#cal';
const TEX = 'https://seaside08.github.io/samjiwon/tex.jpg';
const K = 'samjung_refresh';

const INK = new Color('#141414'), PAPER = new Color('#fbfbf8'), RED = new Color('#e0352b'), GREEN = new Color('#5fd97c');
// 줄임말은 사이트의 names.json 한 곳에서 고침 (못 받으면 지난번에 받은 것, 그것도 없으면 풀네임)
let SHORT = {}, PROJ_SHORT = {};
async function loadNames() {
  let j = null;
  try { const r = new Request('https://seaside08.github.io/samjiwon/names.json'); r.timeoutInterval = 8; j = await r.loadJSON(); Keychain.set('samjung_names', JSON.stringify(j)); }
  catch (e) { try { if (Keychain.contains('samjung_names')) j = JSON.parse(Keychain.get('samjung_names')); } catch (e2) {} }
  SHORT = (j && j.places) || {}; PROJ_SHORT = (j && j.projects) || {};
}
const shortName = (t) => PROJ_SHORT[String(t || '').trim()] || PROJ_SHORT[String(t || '').trim().toLowerCase()] || t;
// 출근 시각 줄여 쓰기: 15:00→15, 16:30→163, 8:00→08, 9:20→920
function workCode(min) {
  if (min == null) return '';
  const h = Math.floor(min / 60) % 24, m = min % 60;
  if (h >= 10) return m ? `${h}${Math.floor(m / 10)}` : `${h}`;
  return m ? `${h}${String(m).padStart(2, '0')}` : `0${h}`;
}

const pad = (n) => String(n).padStart(2, '0');
const dur = (m) => { const h = Math.floor(m / 60), r = m % 60; return r ? `${h}H ${r}M` : `${h}H`; };
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const now = new Date();
const today = ymd(now);
const WD = ['日', '月', '火', '水', '木', '金', '土'];

// ───────── 로그인 (오늘 위젯과 같은 열쇠를 씀)
async function auth(body, grant) {
  const r = new Request(`${SB_URL}/auth/v1/token?grant_type=${grant}`);
  r.method = 'POST';
  r.headers = { apikey: SB_KEY, 'Content-Type': 'application/json' };
  r.body = JSON.stringify(body);
  const j = await r.loadJSON();
  if (!j.access_token) throw new Error(j.error_description || j.msg || '로그인 실패');
  Keychain.set(K, j.refresh_token);
  Keychain.set(K + '_at', JSON.stringify({ t: j.access_token, exp: Date.now() + (j.expires_in - 120) * 1000 }));
  return j.access_token;
}
async function login() {
  const a = new Alert();
  a.title = '삼중일기 로그인';
  a.addTextField('이메일');
  a.addSecureTextField('비밀번호');
  a.addAction('들어가기');
  a.addCancelAction('취소');
  if ((await a.present()) === -1) throw new Error('로그인 취소');
  return auth({ email: a.textFieldValue(0).trim(), password: a.textFieldValue(1) }, 'password');
}
async function token() {
  if (Keychain.contains(K + '_at')) {
    try { const a = JSON.parse(Keychain.get(K + '_at')); if (a.exp > Date.now()) return a.t; } catch (e) { /* 새로 받기 */ }
  }
  if (Keychain.contains(K)) {
    try { return await auth({ refresh_token: Keychain.get(K) }, 'refresh_token'); } catch (e) { /* 다시 로그인 */ }
  }
  if (config.runsInWidget) throw new Error('Scriptable 앱에서 한 번 실행해 로그인해 주세요');
  return login();
}
async function get(tk, path) {
  const r = new Request(`${SB_URL}/rest/v1/${path}`);
  r.headers = { apikey: SB_KEY, Authorization: `Bearer ${tk}` };
  const j = await r.loadJSON();
  if (!Array.isArray(j)) throw new Error(j.message || '불러오지 못했어요');
  return j;
}

// 리소 텍스처 (한 번 받아 두고 다시 씀)
async function texture() {
  const fm = FileManager.local(), p = fm.joinPath(fm.cacheDirectory(), 'samjung-tex.jpg');
  if (fm.fileExists(p)) return fm.readImage(p);
  try { const img = await new Request(TEX).loadImage(); fm.writeImage(p, img); return img; } catch (e) { return null; }
}

// 위젯 크기 (pt) — 기기 화면 폭에 따라
function widgetSize(fam) {
  const w = Device.screenSize().width;
  const t = w >= 428 ? [364, 382, 170] : w >= 390 ? [338, 354, 158] : w >= 375 ? [329, 345, 155] : [292, 311, 141];
  return fam === 'medium' ? new Size(t[0], t[2]) : new Size(t[0], t[1]);
}

// ───────── 달력 그리기
function draw(size, data, tex, fam) {
  const { events } = data;
  const W = size.width, H = size.height, P = 14;
  const c = new DrawContext();
  c.size = size; c.opaque = true; c.respectScreenScale = true;
  c.setFillColor(PAPER); c.fillRect(new Rect(0, 0, W, H));

  const text = (s, x, y, w, h, font, color = INK, align = 'left') => {
    c.setFont(font); c.setTextColor(color);
    if (align === 'right') c.setTextAlignedRight(); else if (align === 'center') c.setTextAlignedCenter(); else c.setTextAlignedLeft();
    c.drawTextInRect(s, new Rect(x, y, w, h));
  };
  const line = (x, y, w, h) => { c.setFillColor(INK); c.fillRect(new Rect(x, y, w, h)); };

  const y0 = now.getFullYear(), m0 = now.getMonth();
  const first = new Date(y0, m0, 1), last = new Date(y0, m0 + 1, 0).getDate();
  const gs = new Date(y0, m0, 1 - first.getDay());
  const rows = Math.ceil((first.getDay() + last) / 7);

  // 머리
  text(`${y0}. ${pad(m0 + 1)}`, P, P - 3, 160, 22, Font.boldMonospacedSystemFont(17));
  const workDays = new Set(events.filter((e) => e.kind === 'work' && e.day.startsWith(`${y0}-${pad(m0 + 1)}`)).map((e) => e.day)).size;
  const mPrefix = `${y0}-${pad(m0 + 1)}`;
  // 작업한 날만 셈: 시간을 정한 작업 중 이미 시작한 것 (앞으로 할 작업은 빼기, 앱과 같은 기준)
  const tdy = ymd(new Date()), nowM = new Date().getHours() * 60 + new Date().getMinutes();
  const started = (e) => e.start_min != null && (e.day < tdy || (e.day === tdy && e.start_min <= nowM));
  const taskDays = new Set([...events.filter((e) => e.kind === 'task' && e.day.startsWith(mPrefix) && started(e)).map((e) => e.day), ...(data.sessions || []).filter((x) => x.day.startsWith(mPrefix)).map((x) => x.day)]).size;
  text(`작업 ${taskDays}일`, W - P - 120, P - 6, 120, 13, Font.boldMonospacedSystemFont(9), INK, 'right');
  text(`근무 ${workDays}일`, W - P - 120, P + 6, 120, 13, Font.boldMonospacedSystemFont(9), INK, 'right');

  // 요일 (달력은 위젯 가장자리까지 꽉 차게)
  const G = 8, top = P + 24, cw = (W - G * 2) / 7;
  WD.forEach((d, i) => text(d, G + i * cw, top, cw, 13, Font.heavySystemFont(9.5), INK, 'center'));

  const gy = top + 14, LW = 0.8;
  const ch = (H - G - 3 - gy) / rows;
  const byDay = {};
  for (const e of events) (byDay[e.day] ||= []).push(e);

  for (let r = 0; r < rows; r++) {
    const ry = gy + r * ch;
    line(G, ry, W - G * 2, LW);
    for (let k = 0; k < 7; k++) {
      const d = new Date(gs.getFullYear(), gs.getMonth(), gs.getDate() + r * 7 + k);
      const ds = ymd(d), x = G + k * cw, inM = d.getMonth() === m0;
      if (k) line(x - LW / 2, ry, LW, ch);
      // 날짜
      const num = String(d.getDate());
      if (ds === today) {
        // 오늘: 칸 너비로 꽉 찬 검은 띠
        c.setFillColor(INK); c.fillRect(new Rect(x + (k ? LW / 2 : 0), ry, cw - (k ? LW / 2 : 0), 18));
        text(num, x + 4, ry + 3, cw, 14, Font.boldMonospacedSystemFont(11), PAPER);
      } else {
        text(num, x + 4, ry + 3, cw, 14, inM ? Font.boldMonospacedSystemFont(11) : Font.regularMonospacedSystemFont(11));
      }
      // 내용
      const lh = 11.2, maxL = Math.floor((ch - 21) / lh);
      const evs = (byDay[ds] || []).sort((a, b) => (a.kind === 'work' ? -1 : 0) - (b.kind === 'work' ? -1 : 0) || (a.start_min ?? -1) - (b.start_min ?? -1));
      // 작업 기록: 프로젝트별로 묶어 시간 합계
      const sm = {}, so = {};
      for (const x of (data.sessions || []).filter((x) => x.day === ds)) {
        const P = (data.projects || {})[x.project_id];
        const k = shortName((P && P.name) || x.title || '작업');
        if (isOut(P)) so[k] = true;
        sm[k] = (sm[k] || 0) + Math.max(0, Math.round(((x.end_at ? Date.parse(x.end_at) : Date.now()) - Date.parse(x.start_at)) / 60000));
      }
      const lines = [...evs.map((e) => ({ e })), ...Object.entries(sm).map(([k, v]) => ({ e: { kind: 'task', title: `${k} ${dur(v)}` }, ow: so[k] }))];
      let ly = ry + 20.5;
      const f = Font.boldSystemFont(9.3);
      for (let i = 0; i < Math.min(maxL, lines.length); i++) {
        const L = lines[i];
        if (i === maxL - 1 && lines.length > maxL) { text(`+${lines.length - i}`, x + 4, ly, cw - 5, lh, Font.boldMonospacedSystemFont(9)); break; }
        if (L.e.kind === 'work') {
          text(`${workCode(L.e.start_min)} ${SHORT[L.e.place] || L.e.title}`, x + 3.5, ly, cw - 4, lh, f);
        } else if (L.e.kind === 'task') {
          const br = new Rect(x + LW, ly, cw - LW * 1.5, lh);
          if (tex) c.drawImageInRect(tex, br); else { c.setFillColor(GREEN); c.fillRect(br); }
          text(shortName(L.e.title), x + 3.5, ly, cw - 4, lh, f);
        } else {
          text(shortName(L.e.title), x + 3.5, ly, cw - 4, lh, f);
        }
        ly += lh;
      }
    }
  }
  line(G, gy + rows * ch - LW, W - G * 2, LW);
  return c.getImage();
}

// 외주 작업: 프로젝트 '분류'에 외주. 프로젝트가 안 붙은 일정은 이름으로 찾기
function isOut(p) { return !!p && /외주/.test(p.category || ''); }
function evProj(e, projects) {
  const ps = Object.values(projects || {});
  if (e.project_id && projects && projects[e.project_id]) return projects[e.project_id];
  if (!e.title) return null;
  const t = String(shortName(e.title)).toLowerCase();
  return ps.find((p) => { const n = String(shortName(p.name)).toLowerCase(); return t === n || t.startsWith(n + ' ') || e.title.toLowerCase() === p.name.toLowerCase(); }) || null;
}

async function main() {
  if ((args.queryParameters || {}).tap) return;   // 위젯을 눌러서 열린 경우: 미리보기 창 없이 바로 끝
  await loadNames();
  const fam = config.widgetFamily || 'large';
  const w = new ListWidget();
  w.url = URLScheme.forRunningScript() + '?tap=1';   // 누르면 사이트 대신 Scriptable이 잠깐 열려 다시 그리기만 함
  w.setPadding(0, 0, 0, 0);
  w.backgroundColor = PAPER;
  w.refreshAfterDate = new Date(Date.now() + 5 * 60 * 1000);   // 5분 뒤 새로 고침 요청 (실제 시각은 iOS가 정함)
  try {
    const tk = await token();
    const y = now.getFullYear(), m = now.getMonth();
    const from = ymd(new Date(y, m, 1 - new Date(y, m, 1).getDay())), to = ymd(new Date(y, m + 1, 14));
    const [events, sessions, projs, tex] = await Promise.all([
      get(tk, `events?select=day,start_min,title,kind,place,project_id&day=gte.${from}&day=lte.${to}`),
      get(tk, `sessions?select=day,project_id,title,start_at,end_at&day=gte.${from}&day=lte.${to}`).catch(() => []),
      get(tk, 'projects?select=id,name,category').catch(() => get(tk, 'projects?select=id,name')).catch(() => []),
      texture(),
    ]);
    w.backgroundImage = draw(widgetSize(fam), { events, sessions, projects: Object.fromEntries(projs.map((p) => [p.id, p])) }, tex, fam);
  } catch (e) {
    const t = w.addText(e.message);
    t.font = Font.boldSystemFont(12); t.textColor = RED;
  }
  if (config.runsInWidget) Script.setWidget(w);
  else await w.presentLarge();
}

main().then(() => Script.complete(), (e) => { console.error(e); Script.complete(); });
