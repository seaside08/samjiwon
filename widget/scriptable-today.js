// 삼중일기 · 오늘 할 일 위젯 (iPhone · iPad, Scriptable 앱용)
// 처음 한 번은 Scriptable 앱 안에서 ▶︎ 실행해서 로그인하세요.

const SB_URL = 'https://svursbeeuavwjhhlphqj.supabase.co';
const SB_KEY = 'sb_publishable_1K0Lv-tZWvz7udxxETYq0g_x7ETFShv';
const SITE = 'https://seaside08.github.io/samjiwon/#today';
const K = 'samjung_refresh';

const INK = new Color('#141414'), PAPER = new Color('#fbfbf8'), RED = new Color('#e0352b');

const pad = (n) => String(n).padStart(2, '0');
const now = new Date();
const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const WD = ['日', '月', '火', '水', '木', '金', '土'];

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

async function get(path, tk, again) {
  const r = new Request(`${SB_URL}/rest/v1/${path}`);
  r.headers = { apikey: SB_KEY, Authorization: `Bearer ${tk}` };
  const j = await r.loadJSON();
  if (Array.isArray(j)) return j;
  // 열쇠가 낡았으면 한 번 새로 받아서 다시
  if (!again) {
    if (Keychain.contains(K + '_at')) Keychain.remove(K + '_at');
    return get(path, await token(), true);
  }
  throw new Error((j && (j.message || j.msg)) || '할 일을 불러오지 못했어요');
}
const todos = (tk) => get(`todos?select=text,tag,done&day=eq.${today}&order=done.asc,pos.asc`, tk);

// 아침 브리핑: 앱 오늘 탭과 같은 규칙 (오늘 작업이 잡힌 프로젝트 → 이름 · 시간 · 단계, 없으면 제안 글)
const hh = (m) => String(Math.floor(m / 60)) + (m % 60 ? ':' + pad(m % 60) : '');
async function briefing(tk) {
  const [ev, dy] = await Promise.all([
    get(`events?select=project_id,start_min,end_min&day=eq.${today}&kind=eq.task&project_id=not.is.null&order=start_min.asc`, tk),
    get(`days?select=brief&day=eq.${today}`, tk),
  ]);
  const notes = (dy[0] && dy[0].brief) || {};
  const ids = [...new Set(ev.map((e) => e.project_id))];
  const names = ids.length ? await get(`projects?select=id,name&id=in.(${ids.join(',')})`, tk) : [];
  const projs = ids.filter((id) => names.some((n) => n.id === id)).map((id) => ({
    name: names.find((n) => n.id === id).name,
    time: ev.filter((e) => e.project_id === id).map((e) => (e.start_min != null ? hh(e.start_min) + (e.end_min != null ? '~' + hh(e.end_min) : '') : '시간 미정')).join(', '),
    steps: Array.isArray(notes[id]) ? notes[id] : [],
  }));
  if (projs.length) return { projs };
  if (notes.idea) return { idea: notes.idea };
  return null;
}
// 지금 시각에 맞는 단계 하나 ('10~11 …'처럼 시간으로 시작하면 그 시간을 봄)
function nowStep(steps) {
  const h = now.getHours() + now.getMinutes() / 60;
  for (const s of steps) {
    const m = s.match(/^(\d{1,2})(?::(\d\d))?\s*~\s*(\d{1,2})(?::(\d\d))?/);
    if (!m || h < +m[3] + (+m[4] || 0) / 60) return s;
  }
  return steps[steps.length - 1];
}

// 체크 칸: 검은 테두리 네모, 완료면 안을 꽉 채우는 빨간 X
function box(done) {
  const n = 32, b = 5, c = new DrawContext();
  c.size = new Size(n, n); c.opaque = false; c.respectScreenScale = true;
  c.setFillColor(Color.white()); c.fillRect(new Rect(0, 0, n, n));
  if (done) {
    c.setStrokeColor(RED); c.setLineWidth(4.4);
    const p = new Path(); p.move(new Point(b, b)); p.addLine(new Point(n - b, n - b));
    p.move(new Point(n - b, b)); p.addLine(new Point(b, n - b));
    c.addPath(p); c.strokePath();
  }
  c.setFillColor(INK);
  c.fillRect(new Rect(0, 0, n, b)); c.fillRect(new Rect(0, n - b, n, b));
  c.fillRect(new Rect(0, 0, b, n)); c.fillRect(new Rect(n - b, 0, b, n));
  return c.getImage();
}
const BOX = [box(false), box(true)];

// 글자 폭 어림 (굵은 시스템 글꼴 기준, 글자 크기 1 당)
function textW(str, size) {
  let w = 0;
  for (const ch of str) {
    if (/[\uAC00-\uD7A3\u3130-\u318F]/.test(ch)) w += 0.93;
    else if (/[0-9]/.test(ch)) w += 0.6;
    else if (/[A-Z]/.test(ch)) w += 0.68;
    else if (/[a-z]/.test(ch)) w += 0.56;
    else if (ch === ' ') w += 0.26;
    else if (/[.,:;'!|]/.test(ch)) w += 0.28;
    else w += 0.6;
  }
  return w * size;
}
// 칸 너비에 맞춰 줄 나누기 (띄어쓰기에서 먼저 끊고, 안 되면 글자 단위)
function wrap(str, size, maxW) {
  const lines = []; let cur = '';
  for (const word of str.split(/(\s+)/)) {
    if (textW(cur + word, size) <= maxW) { cur += word; continue; }
    if (cur.trim()) { lines.push(cur.trimEnd()); cur = word.trimStart(); }
    while (textW(cur, size) > maxW) {   // 한 낱말이 칸보다 길면 글자 단위로
      let k = cur.length; while (k > 1 && textW(cur.slice(0, k), size) > maxW) k--;
      lines.push(cur.slice(0, k)); cur = cur.slice(k);
    }
  }
  if (cur.trim()) lines.push(cur.trimEnd());
  return lines.length ? lines : [''];
}
// 완료한 일: 글자를 그림으로 그리고 줄마다 X와 같은 굵기의 빨간 줄
function doneText(str, size, maxW) {
  const lines = wrap(str, size, maxW), lh = Math.ceil(size * 1.3);
  const w = Math.ceil(Math.max(...lines.map((l) => textW(l, size)))) + 2, h = lh * lines.length;
  const c = new DrawContext();
  c.size = new Size(w, h); c.opaque = false; c.respectScreenScale = true;
  c.setFont(Font.boldSystemFont(size)); c.setTextColor(INK);
  const lw = 4.4 * size / 32;                      // 체크 칸 X 획과 같은 굵기
  lines.forEach((l, i) => {
    const y = i * lh;
    c.drawTextInRect(l, new Rect(0, y + (lh - size * 1.2) / 2, w + size * 2, size * 1.2));
    c.setFillColor(RED); c.fillRect(new Rect(0, y + lh / 2 - lw / 2 + size * 0.04, Math.ceil(textW(l, size)) + 2, lw));
  });
  return { img: c.getImage(), w, h };
}

function item(stack, t, size, maxW) {
  const row = stack.addStack();
  row.topAlignContent();                           // 여러 줄이면 체크 칸은 첫 줄에
  const ic = row.addImage(BOX[t.done ? 1 : 0]);
  ic.imageSize = new Size(size, size);
  row.addSpacer(9);
  if (t.done) {
    const d = doneText(t.text, size, maxW);
    const im = row.addImage(d.img);
    im.imageSize = new Size(d.w, d.h);
    return;
  }
  const tx = row.addText(t.text);
  tx.font = Font.boldSystemFont(size);
  tx.textColor = INK;
  tx.lineLimit = 0;                                // 길면 아래 줄로
}

function header(stack, list, fam, br) {
  const top = stack.addStack();
  top.centerAlignContent();
  const box = top.addStack();
  box.backgroundColor = INK;
  box.setPadding(4, 10, 4, 10);
  const left = list ? list.filter((t) => !t.done).length : null;
  const lb = box.addText(left == null ? 'TODAY' : `TODAY ${left}`);
  lb.font = Font.boldMonospacedSystemFont(17);
  lb.textColor = PAPER;
  if (br && br.projs && fam !== 'small') {          // 머리 줄 옆에 오늘 프로젝트 이름과 시간
    top.addSpacer(10);
    const p = br.projs[0];
    const nm = top.addText(p.name); nm.font = Font.boldSystemFont(15); nm.textColor = INK; nm.lineLimit = 1;
    top.addSpacer(8);
    const tm = top.addText(p.time); tm.font = Font.boldMonospacedSystemFont(13); tm.textColor = RED; tm.lineLimit = 1;
    if (br.projs.length > 1) { top.addSpacer(6); const mo = top.addText(`+${br.projs.length - 1}`); mo.font = Font.boldMonospacedSystemFont(13); mo.textColor = INK; }
  }
  top.addSpacer();
}

// 브리핑 줄: 중간 크기는 지금 할 단계 한 줄(제안 글은 두 줄), 큰 크기는 단계 전부
function briefLines(stack, br, fam) {
  const line = (str, lim, size) => { const t = stack.addText(str); t.font = Font.systemFont(size); t.textColor = INK; t.lineLimit = lim; return t; };
  if (fam === 'small') {
    if (br.projs) { const p = br.projs[0]; const t = stack.addText(`${p.name} ${p.time}`); t.font = Font.boldSystemFont(12); t.textColor = RED; t.lineLimit = 1; }
    return;
  }
  if (br.idea) { line(br.idea, fam === 'large' ? 4 : 2, 13); return; }
  if (fam === 'large') {
    br.projs.forEach((p, i) => {
      if (i) { const t = stack.addText(`${p.name}  ${p.time}`); t.font = Font.boldSystemFont(14); t.textColor = INK; t.lineLimit = 1; }
      p.steps.forEach((s, k) => line(`${k + 1}. ${s}`, 1, 13));
    });
    return;
  }
  const s = br.projs[0].steps.length ? nowStep(br.projs[0].steps) : '';
  if (s) line(s, 1, 13);
}

// 한 열: 위에서부터 고른 간격으로
function column(stack, rows, width, gap) {
  const col = stack.addStack();
  col.layoutVertically();
  col.spacing = gap;
  if (width) col.size = new Size(width, 0);
  rows.forEach((fn) => fn(col));
  return col;
}

function build(list, err, br) {
  const w = new ListWidget();
  w.backgroundColor = PAPER;
  w.url = URLScheme.forRunningScript() + '?tap=1';   // 누르면 사이트 대신 Scriptable이 잠깐 열려 다시 그리기만 함
  w.refreshAfterDate = new Date(Date.now() + 5 * 60 * 1000);   // 5분 뒤 새로 고침 요청 (실제 시각은 iOS가 정함)
  const fam = config.widgetFamily || 'medium';
  w.setPadding(16, 18, 16, 18);

  if (err || !list) {
    header(w, null, fam);
    w.addSpacer(10);
    const t = w.addText(err || '');
    t.font = Font.boldSystemFont(12); t.textColor = RED;
    w.addSpacer();
    return w;
  }

  const size = fam === 'small' ? 13 : 15;
  const cols = fam === 'small' ? 1 : 2;
  const colW = cols > 1 ? 138 : 0;
  const maxW = (cols > 1 ? 138 : 130) - size - 9;
  const fit = (n) => {                            // 칸 수에 맞게 자르고 남은 개수는 '+ n'
    const items = list.slice(0, list.length > n ? n - 1 : n);
    return { items, more: list.length - items.length };
  };
  const moreCell = (more) => (c) => { const m = c.addText(`+ ${more}`); m.font = Font.boldMonospacedSystemFont(size); m.textColor = INK; };
  const fill = (cells, perCol, gap) => {
    const body = w.addStack();
    for (let k = 0; k < cols; k++) {
      const part = cells.slice(k * perCol, (k + 1) * perCol);
      if (!part.length) break;
      if (k) body.addSpacer(14);
      column(body, part, colW, gap);
    }
    body.addSpacer();
  };

  if (!br) {                                      // 브리핑이 없으면 예전 그대로: 머리 줄이 왼쪽 첫 칸
    const perCol = fam === 'large' ? 10 : 4;
    const { items, more } = fit(perCol * cols - 1);
    const cells = [(c) => header(c, list, fam), ...items.map((t) => (c) => item(c, t, size, maxW))];
    if (more) cells.push(moreCell(more));
    fill(cells, perCol, fam === 'large' ? 12 : 13);
    return w;
  }

  // 브리핑이 있으면: 머리 줄(+ 프로젝트 · 시간) → 브리핑 → 할 일
  header(w, list, fam, br);
  w.addSpacer(fam === 'large' ? 6 : 3);
  const bl = w.addStack(); bl.layoutVertically(); bl.spacing = 3;
  briefLines(bl, br, fam);
  w.addSpacer(fam === 'large' ? 10 : 6);
  const steps = br.projs ? br.projs.reduce((a, p, i) => a + p.steps.length + (i ? 1 : 0), 0) : 3;
  const perCol = fam === 'large' ? Math.max(3, 9 - steps) : fam === 'small' ? 3 : 2;
  const { items, more } = fit(perCol * cols);
  const cells = items.map((t) => (c) => item(c, t, size, maxW));
  if (more) cells.push(moreCell(more));
  fill(cells, perCol, fam === 'large' ? 12 : 8);
  w.addSpacer();
  return w;
}

async function main() {
  if ((args.queryParameters || {}).tap) return;   // 위젯을 눌러서 열린 경우: 미리보기 창 없이 바로 끝
  let widget;
  try {
    const tk = await token();
    const list = await todos(tk);
    let br = null;
    try { br = await briefing(tk); } catch (e) { /* 브리핑을 못 읽어도 할 일은 보여 줌 */ }
    widget = build(list, null, br);
  } catch (e) {
    widget = build(null, e.message);
  }
  if (config.runsInWidget) Script.setWidget(widget);
  else await widget.presentMedium();
}

main().then(() => Script.complete(), (e) => { console.error(e); Script.complete(); });
