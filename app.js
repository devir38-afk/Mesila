/* מסילה — חשבון נפש לפי מסילת ישרים. כל הנתונים נשמרים בטלפון בלבד (localStorage). */
(function () {
  'use strict';
  const C = window.CONTENT, SEFER = window.SEFER, BG = window.BG;
  const KEY = 'mesila.v1';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NATIVE = window.Android || null; // גשר לאפליקציית האנדרואיד (תזכורות, שמירת קבצים)

  // ---------- מצב ושמירה ----------
  const DEFAULT = () => ({
    v: 1,
    settings: { remindOn: true, remindH: 21, remindM: 30, portion: 4, niqqud: true, font: 1, onboarded: false, showLower: false },
    focus: 'zehirut', focusLog: [], entries: {}, captures: [], readPos: { ch: 0, p: 0 }, lastNotified: ''
  });
  let S;
  try { S = Object.assign(DEFAULT(), JSON.parse(localStorage.getItem(KEY) || '{}')); S.settings = Object.assign(DEFAULT().settings, S.settings); }
  catch (e) { S = DEFAULT(); }
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));

  // ---------- תאריכים ----------
  const GEM = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
  const pad = (n) => String(n).padStart(2, '0');
  const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
  // חשבון שנעשה אחרי חצות (עד 4 לפנות בוקר) שייך ליום הקודם
  const cheshbonDay = () => { const d = new Date(); if (d.getHours() < 4) d.setDate(d.getDate() - 1); return keyOf(d); };
  const today = () => keyOf(new Date());
  let hebFmt, dayFmt;
  try { hebFmt = new Intl.DateTimeFormat('he-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { hebFmt = null; }
  try { dayFmt = new Intl.DateTimeFormat('he', { weekday: 'long' }); } catch (e) { dayFmt = null; }
  // גימטריה: 6 → ו׳, 15 → ט״ו, 5787 → תשפ״ז
  function gem(n) {
    n = n % 1000; let out = '';
    const H = ['', 'ק', 'ר', 'ש', 'ת'];
    while (n >= 400) { out += 'ת'; n -= 400; }
    if (n >= 100) { out += H[Math.floor(n / 100)]; n %= 100; }
    if (n === 15) out += 'טו'; else if (n === 16) out += 'טז'; else { out += ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'][Math.floor(n / 10)] + GEM[n % 10]; }
    return out.length === 1 ? out + '׳' : out.slice(0, -1) + '״' + out.slice(-1);
  }
  const hebDate = (k) => {
    if (!hebFmt) return k;
    try {
      const parts = hebFmt.formatToParts(parseKey(k)), get = (t) => (parts.find((x) => x.type === t) || {}).value || '';
      const d = parseInt(get('day'), 10), y = parseInt(get('year'), 10), m = get('month');
      if (isNaN(d) || isNaN(y)) return hebFmt.format(parseKey(k));
      return `${gem(d)} ${m.startsWith('ב') ? m : 'ב' + m} ${gem(y)}`;
    } catch (e) { return hebFmt.format(parseKey(k)); }
  };
  const weekday = (k) => dayFmt ? dayFmt.format(parseKey(k)) : '';
  const gregShort = (k) => { const d = parseKey(k); return `${d.getDate()}.${d.getMonth() + 1}`; };

  const TENS = ['', 'י', 'כ', 'ל'];
  const heNum = (n) => n === 15 ? 'טו' : n === 16 ? 'טז' : TENS[Math.floor(n / 10)] + GEM[n % 10];
  const chName = (n) => n === 0 ? 'הקדמה' : `פרק ${heNum(n)}`;
  const strip = (s) => s.replace(/[֑-ׇ]/g, '');

  // ---------- עזרי תוכן ----------
  const middah = (id) => C.MIDDOT.find((m) => m.id === id) || C.MIDDOT[0];
  const focusM = () => middah(S.focus);
  const allQuestions = () => {
    const map = {}; C.GENERAL.forEach((q) => (map[q.id] = q));
    C.MIDDOT.forEach((m) => m.questions.forEach((q) => (map[q.id] = Object.assign({ middah: m.name }, q))));
    return map;
  };
  const QMAP = allQuestions();
  const entryKeys = () => Object.keys(S.entries).sort();
  const prevEntry = (k) => { const ks = entryKeys().filter((x) => x < k); return ks.length ? S.entries[ks[ks.length - 1]] : null; };
  const nextEntry = (k) => { const ks = entryKeys().filter((x) => x > k); return ks.length ? S.entries[ks[0]] : null; };
  const doneDays = (n) => { let c = 0; for (let i = 0; i < n; i++) { const e = S.entries[addDays(today(), -i)]; if (e && e.done) c++; } return c; };
  const newEntry = (k) => ({ date: k, focus: S.focus, answers: {}, notes: {}, fails: [], goods: [], olam: {}, kabala: { text: '', tachbula: '' }, prevKabala: null, journal: '', chesed: '', read: null, done: false });
  const getEntry = (k) => (S.entries[k] = S.entries[k] || newEntry(k));

  // סטטיסטיקה לשאלה: [✓, ✗] ב-n הימים האחרונים
  function qStats(qid, n = 30) {
    let ok = 0, bad = 0; const strip14 = [];
    for (let i = n - 1; i >= 0; i--) {
      const e = S.entries[addDays(today(), -i)], a = e ? e.answers[qid] : undefined;
      if (a === 1) ok++; if (a === -1) bad++;
      if (i < 14) strip14.push(a === 1 ? 'ok' : a === -1 ? 'bad' : a === 0 ? 'na' : '');
    }
    return { ok, bad, rate: ok + bad ? Math.round((100 * ok) / (ok + bad)) : null, strip14 };
  }

  // ---------- רקע וניווט ----------
  function setBg(kind, level) {
    $('#bg').style.backgroundImage = BG.css(kind, level);
    document.body.classList.toggle('dark-bg', BG.isDark(kind, level));
  }
  const ROUTES = {};
  function go(h) { if (location.hash === h) render(); else location.hash = h; }
  window.addEventListener('hashchange', render);
  function render() {
    const h = location.hash.replace(/^#\/?/, '') || (S.settings.onboarded ? 'home' : 'guide');
    const [name, ...args] = h.split('/');
    const fn = ROUTES[name] || ROUTES.home;
    document.querySelectorAll('nav.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.r === name || (name === 'middah' && a.dataset.r === 'middot') || (name === 'read' && a.dataset.r === 'sefer') || (name === 'entry' && a.dataset.r === 'progress')));
    $('#view').innerHTML = '';
    fn(...args.map(decodeURIComponent));
    window.scrollTo(0, 0);
  }
  const view = (html) => { $('#view').innerHTML = html; };
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600);
  }
  // מאזין לפעולות: data-act="name" data-arg="..."
  const ACT = {};
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]'); if (!el) return;
    const f = ACT[el.dataset.act]; if (f) { ev.preventDefault(); f(el.dataset.arg, el, ev); }
  });

  // ---------- בית ----------
  ROUTES.home = function () {
    const m = focusM(), k = cheshbonDay(), e = S.entries[k];
    setBg('path', m.level);
    const qi = Math.floor(parseKey(today()).getTime() / 864e5) % C.QUOTES.length, q = C.QUOTES[qi];
    const hr = new Date().getHours();
    const hello = hr < 5 ? 'לילה טוב' : hr < 12 ? 'בוקר טוב' : hr < 17 ? 'צהריים טובים' : hr < 21 ? 'ערב טוב' : 'לילה טוב';
    const lastKab = (() => { const ks = entryKeys().filter((x) => x < k); for (let i = ks.length - 1; i >= 0; i--) { const en = S.entries[ks[i]]; if (en.kabala && en.kabala.text) return en; } return null; })();
    const caps = S.captures.filter((c) => c.day === k);
    const btn = !e || (!e.done && !Object.keys(e.answers).length) ? ['לחשבון הנפש של היום', 'פשפוש, משמוש וקבלה — כ-10 דקות']
      : !e.done ? ['להמשיך את החשבון', 'התחלת ולא סיימת'] : ['✓ החשבון של היום הושלם', 'אפשר לפתוח ולהוסיף'];
    view(`
      <header class="hero">
        <div class="hello">${hello}</div>
        <div class="date">${esc(weekday(today()))}, ${esc(hebDate(today()))}</div>
      </header>
      <section class="card quote">
        <p class="q">"${esc(q.q)}"</p><div class="ref">${esc(q.ref)}</div>
      </section>
      <a class="cta ${e && e.done ? 'done' : ''}" href="#/cheshbon"><b>${btn[0]}</b><span>${btn[1]}</span></a>
      <section class="card focus" data-act="nav" data-arg="#/middah/${m.id}">
        <div class="row"><div><div class="label">המידה שאני עובד עליה</div><div class="big">${esc(m.name)}</div></div>
        <div class="lvl">מדרגה ${m.level} מתוך 9</div></div>
        <div class="tag">${esc(m.tagline)}</div>
        <div class="ladder-mini">${C.MIDDOT.map((x) => `<i class="${x.level < m.level ? 'past' : x.level === m.level ? 'now' : ''}"></i>`).join('')}</div>
      </section>
      ${lastKab ? `<section class="card kab"><div class="label">הקבלה שלי מ${lastKab.date === addDays(cheshbonDay(), -1) ? 'אתמול' : 'החשבון האחרון'}</div>
        <div class="big2">${esc(lastKab.kabala.text)}</div>${lastKab.kabala.tachbula ? `<div class="sub">התחבולה: ${esc(lastKab.kabala.tachbula)}</div>` : ''}</section>` : ''}
      <section class="card">
        <div class="row"><div><div class="label">רגע של מעשה</div><div class="sub">רשום עכשיו, כדי שיעלה לפניך בחשבון של הערב</div></div>
        <button class="round" data-act="capture">+</button></div>
        ${caps.length ? `<ul class="caps">${caps.map((c) => `<li class="${c.type}"><span>${capIcon(c.type)}</span>${esc(c.text)}<small>${c.time}</small></li>`).join('')}</ul>` : ''}
      </section>
      <section class="card mini-stats">
        <div><b>${doneDays(30)}</b><span>ימי חשבון ב-30 הימים האחרונים</span></div>
        <div data-act="nav" data-arg="#/settings"><b>${S.settings.remindOn ? `${pad(S.settings.remindH)}:${pad(S.settings.remindM)}` : 'כבויה'}</b><span>תזכורת יומית</span></div>
      </section>
      <a class="link-card" href="#/guide">איך עושים חשבון נפש לפי הרמח"ל? ›</a>
    `);
  };
  const capIcon = (t) => (t === 'fall' ? '✗' : t === 'good' ? '✓' : '?');
  ACT.nav = (h) => go(h);

  // רגע של מעשה — רישום מהיר
  ACT.capture = () => {
    modal(`<h3>רגע של מעשה</h3>
      <p class="sub">"בשעת מעשה" — מה קרה עכשיו?</p>
      <div class="seg" id="capType"><button data-t="fall" class="on">נפילה</button><button data-t="good">הצלחה</button><button data-t="doubt">התלבטות</button></div>
      <textarea id="capText" rows="3" placeholder="במילים ספורות..."></textarea>
      <div class="modal-actions"><button class="btn" data-act="capSave">שמור</button><button class="btn ghost" data-act="closeModal">ביטול</button></div>`);
    $('#capType').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; [...$('#capType').children].forEach((x) => x.classList.toggle('on', x === b)); });
    setTimeout(() => $('#capText').focus(), 50);
  };
  ACT.capSave = () => {
    const text = $('#capText').value.trim(); if (!text) return toast('כתוב משהו קצר');
    const type = $('#capType .on').dataset.t, d = new Date();
    S.captures.push({ id: Date.now(), day: cheshbonDay(), time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, type, text });
    save(); closeModal(); toast('נרשם. יעלה בחשבון הערב'); render();
  };
  function modal(html) { $('#modal .box').innerHTML = html; $('#modal').classList.add('show'); }
  function closeModal() { $('#modal').classList.remove('show'); }
  ACT.closeModal = closeModal;
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });

  // ---------- חשבון הנפש (אשף) ----------
  const STEPS = [
    { id: 'open', title: 'שימו לבבכם', scene: 'night' },
    { id: 'kabala', title: 'הקבלה הקודמת', scene: 'night' },
    { id: 'pishpush', title: 'פשפוש', scene: 'night' },
    { id: 'mishmush', title: 'משמוש', scene: 'night' },
    { id: 'olam', title: 'חשבונו של עולם', scene: 'garden' },
    { id: 'tomorrow', title: 'קבלה ותחבולה', scene: 'path' },
    { id: 'sum', title: 'סיכום', scene: 'path' }
  ];
  let W = { k: null, step: 0 };
  ROUTES.cheshbon = function (k) {
    k = k || cheshbonDay();
    if (W.k !== k) W = { k, step: 0 };
    const e = getEntry(k);
    if (!e.prevKabala) { const p = prevEntry(k); if (p && p.kabala && p.kabala.text) e.prevKabala = { from: p.date, text: p.kabala.text, tachbula: p.kabala.tachbula, status: null }; }
    save();
    const steps = STEPS.filter((s) => s.id !== 'kabala' || e.prevKabala);
    if (W.step >= steps.length) W.step = steps.length - 1;
    const st = steps[W.step];
    setBg(st.scene === 'path' ? 'path' : st.scene, focusM().level);
    const body = STEP_R[st.id](e, k);
    view(`<div class="wiz">
      <div class="wiz-top"><a href="#/home" class="x">✕</a><div class="dots">${steps.map((s, i) => `<i class="${i < W.step ? 'past' : i === W.step ? 'now' : ''}"></i>`).join('')}</div>
      <div class="wday">${k === cheshbonDay() ? 'היום' : esc(weekday(k))} · ${esc(hebDate(k))}</div></div>
      <h2 class="step-title">${esc(st.title)}</h2>
      ${body}
      <div class="wiz-nav">
        ${W.step > 0 ? '<button class="btn ghost" data-act="wizPrev">הקודם</button>' : '<span></span>'}
        ${st.id === 'sum' ? `<button class="btn" data-act="wizFinish">${e.done ? 'עדכן וסגור' : 'סיים את החשבון'}</button>` : '<button class="btn" data-act="wizNext">המשך</button>'}
      </div></div>`);
    bindInputs(e);
  };
  ACT.wizNext = () => { W.step++; render(); };
  ACT.wizPrev = () => { W.step = Math.max(0, W.step - 1); render(); };
  ACT.wizFinish = () => {
    const e = getEntry(W.k); e.done = true; e.savedAt = Date.now(); save();
    toast('החשבון נשמר. "כל השם ארחותיו... זוכה ורואה בישועתו"');
    W = { k: null, step: 0 }; go('#/home');
  };

  // שדות טקסט ובחירות נשמרים מיד (data-bind="path.to.field")
  function bindInputs(e) {
    document.querySelectorAll('[data-bind]').forEach((el) => {
      el.addEventListener('input', () => { setPath(e, el.dataset.bind, el.type === 'checkbox' ? el.checked : el.value); save(); });
    });
  }
  function setPath(o, p, v) { const ks = p.split('.'); let x = o; ks.slice(0, -1).forEach((k) => (x = x[k] = x[k] ?? (isNaN(+ks[ks.indexOf(k) + 1]) ? {} : []))); x[ks[ks.length - 1]] = v; }
  const val = (v) => esc(v || '');

  const STEP_R = {
    open(e) {
      const pos = e.read ? e.read.from : S.readPos;
      const paras = readingPortion(pos, S.settings.portion);
      const already = !!e.read;
      return `<section class="card glass">
          <p>עצור רגע. שב בשקט, הנח את הטלפון על השולחן לכמה נשימות, והעלה לפניך את היום שעבר — מהבוקר ועד עכשיו.</p>
          <p class="q small">"ושלא בשעת מעשה שיעלה לפניו זכרון כלל מעשיו וישקל אותם"<span class="ref"> — פרק ג</span></p>
        </section>
        <section class="card reading">
          <div class="label">ההשקפה הראשונה: לדעת מהו הטוב האמתי — קריאה קצרה</div>
          <div class="rd-head">${chName(paras[0].ch)} · ${esc(SEFER[paras[0].ch].title)}</div>
          ${paras.map((x) => `<p class="sefer ${S.settings.niqqud ? '' : 'plain'}">${esc(S.settings.niqqud ? x.t : strip(x.t))}</p>`).join('')}
          <div class="row gap">${already ? '<span class="ok-note">✓ נקרא</span>' : '<button class="btn small" data-act="markRead">קראתי</button>'}
          <a class="btn small ghost" href="#/read/${paras[0].ch}/${paras[0].p}">לפתוח בספר</a></div>
        </section>`;
    },
    kabala(e) {
      const pk = e.prevKabala, opts = [['kept', 'קיימתי'], ['partial', 'חלקית'], ['missed', 'לא קיימתי']];
      return `<section class="card glass">
          <div class="label">קיבלת על עצמך ב${esc(hebDate(pk.from))}:</div>
          <div class="big2">${esc(pk.text)}</div>${pk.tachbula ? `<div class="sub">התחבולה: ${esc(pk.tachbula)}</div>` : ''}
          <div class="seg wide">${opts.map(([v, l]) => `<button class="${pk.status === v ? 'on' : ''}" data-act="pkStatus" data-arg="${v}">${l}</button>`).join('')}</div>
          <textarea rows="2" data-bind="prevKabala.note" placeholder="מה עזר? מה הפריע?">${val(pk.note)}</textarea>
        </section>`;
    },
    pishpush(e, k) {
      const m = middah(e.focus || S.focus);
      const caps = S.captures.filter((c) => c.day === k);
      const lower = S.settings.showLower ? C.MIDDOT.filter((x) => x.level < m.level) : [];
      let groupsHtml = qBlock('כללי — בכל יום', C.GENERAL, e) + qBlock(`${m.name}`, m.questions, e, true);
      lower.forEach((x) => (groupsHtml += qBlock(`חזרה: ${x.name}`, x.questions, e)));
      return `<section class="card glass">
          <p>"הפשפוש במעשים הוא לחקר על כלל המעשים ולהתבונן בו, הנמצא בהם מעשים אשר לא יעשו" <span class="ref">— פרק ג</span></p>
          <p class="sub">סמן ✓ אם נשמרת, ✗ אם נכשלת, ו־— אם לא היה רלוונטי היום. בכל ✗ אפשר לרשום מה קרה ואיזו תחבולה תעזור.</p>
        </section>
        ${caps.length ? `<section class="card"><div class="label">רשמת היום בשעת מעשה:</div><ul class="caps">${caps.map((c) => `<li class="${c.type}"><span>${capIcon(c.type)}</span>${esc(c.text)}<small>${c.time}</small></li>`).join('')}</ul></section>` : ''}
        ${groupsHtml}
        <label class="check"><input type="checkbox" data-act="toggleLower" ${S.settings.showLower ? 'checked' : ''} ${m.level === 1 ? 'disabled' : ''}> לבדוק גם את המידות שלפני ${esc(m.name)}</label>
        <section class="card">
          <div class="label">עוד דברים שמצאתי (שאינם ברשימה)</div>
          ${e.fails.map((f, i) => `<div class="fail"><textarea rows="2" data-bind="fails.${i}.text" placeholder="מה קרה">${val(f.text)}</textarea>
             <textarea rows="2" data-bind="fails.${i}.tachbula" placeholder="תחבולה: מה אעשה כדי שלא יחזור">${val(f.tachbula)}</textarea>
             <button class="mini-x" data-act="delFail" data-arg="${i}">הסר</button></div>`).join('')}
          <button class="btn small ghost" data-act="addFail">+ הוסף</button>
        </section>`;
    },
    mishmush(e, k) {
      const caps = S.captures.filter((c) => c.day === k && c.type === 'good' && !e.goods.some((g) => g.text === c.text));
      return `<section class="card glass">
          <p>"המשמוש היא החקירה אפלו במעשים הטובים עצמם, לחקר ולראות היש בענינם איזה פניה אשר לא טובה" <span class="ref">— פרק ג</span></p>
          <p class="sub">בחר מעשה טוב אחד או יותר מהיום, ו"משמש" אותו כמו בגד: האם נעשה בזריזות? עד הסוף? לשם שמים?</p>
        </section>
        ${caps.length ? `<section class="card"><div class="label">הצלחות שרשמת היום — הקש להוסיף:</div>${caps.map((c) => `<button class="chip" data-act="addGood" data-arg="${esc(c.text)}">${esc(c.text)}</button>`).join('')}</section>` : ''}
        ${e.goods.map((g, i) => `<section class="card good">
          <textarea rows="2" data-bind="goods.${i}.text" placeholder="המעשה הטוב">${val(g.text)}</textarea>
          ${tri(`goods.${i}.zriz`, g.zriz, 'בזריזות?', ['כן', 'חלקית', 'לא'])}
          ${tri(`goods.${i}.shlemut`, g.shlemut, 'גמרתי בשלמות?', ['כן', 'חלקית', 'לא'])}
          ${tri(`goods.${i}.kavana`, g.kavana, 'הכוונה', ['לשם שמים', 'מעורבת', 'בעיקר פניה'])}
          <textarea rows="2" data-bind="goods.${i}.pnia" placeholder="איזו פניה התערבה? (כבוד, הרגל, מה יגידו...)">${val(g.pnia)}</textarea>
          <textarea rows="2" data-bind="goods.${i}.improve" placeholder="מה אפשר לשפר בפעם הבאה?">${val(g.improve)}</textarea>
          <label class="check"><input type="checkbox" data-bind="goods.${i}.keep" ${g.keep ? 'checked' : ''}> "להתמיד בו ולהתחזק בו" — להוסיף לרשימת הטוב שלי</label>
          <button class="mini-x" data-act="delGood" data-arg="${i}">הסר</button>
        </section>`).join('')}
        <button class="btn ghost wide" data-act="addGood">+ מעשה טוב</button>
        <section class="card"><div class="label">חסד שראיתי היום מהקב"ה</div>
          <p class="sub">"ובהתבוננו על רוב חסדיו עמנו" — פרק כא</p>
          <textarea rows="2" data-bind="chesed" placeholder="דבר אחד טוב שקיבלתי היום">${val(e.chesed)}</textarea></section>`;
    },
    olam(e) {
      const o = e.olam || {};
      return `<section class="card glass">
          <p>"בואו ונחשב חשבונו של עולם, הפסד מצוה כנגד שכרה ושכר עברה כנגד הפסדה" <span class="ref">— פרק ג (בבא בתרא עח)</span></p>
          <p class="sub">שלב רשות. קח מאבק אחד של היום — משהו שקשה לך — ושקול אותו "כסוחר הגדול":</p>
        </section>
        <section class="card scale">
          <textarea rows="2" data-bind="olam.struggle" placeholder="המאבק: למשל, לקום לתפילה / לא להגיב בכעס">${val(o.struggle)}</textarea>
          <div class="pans">
            <div><div class="label">המצוה</div>
              <textarea rows="3" data-bind="olam.mLoss" placeholder="ההפסד (מה זה עולה לי עכשיו)">${val(o.mLoss)}</textarea>
              <textarea rows="3" data-bind="olam.mGain" placeholder="השכר (מה אני מרוויח באמת)">${val(o.mGain)}</textarea></div>
            <div><div class="label">העבירה</div>
              <textarea rows="3" data-bind="olam.aGain" placeholder="השכר (ההנאה הרגעית)">${val(o.aGain)}</textarea>
              <textarea rows="3" data-bind="olam.aLoss" placeholder="ההפסד (המחיר האמיתי)">${val(o.aLoss)}</textarea></div>
          </div>
          <textarea rows="2" data-bind="olam.verdict" placeholder="המסקנה שלי">${val(o.verdict)}</textarea>
        </section>`;
    },
    tomorrow(e) {
      const fails = Object.entries(e.answers).filter(([, v]) => v === -1).map(([q]) => QMAP[q]).filter(Boolean);
      return `<section class="card glass">
          <p>"ואם ימצא בהם מן הרע, אז יתבונן ויחקר בשכלו איזה תחבולה יעשה לסור מן הרע ההוא ולטהר ממנו" <span class="ref">— פרק ג</span></p>
          <p class="sub">קבלה אחת, קטנה ומעשית, למחר. עדיף צעד קטן שמקיימים מקבלה גדולה שנשכחת.</p>
        </section>
        ${fails.length ? `<section class="card"><div class="label">מתוך מה שנכשלת בו היום:</div>${fails.map((q) => `<button class="chip" data-act="pickKab" data-arg="${esc(q.text)}">${esc(q.text)}</button>`).join('')}</section>` : ''}
        <section class="card">
          <div class="label">הקבלה למחר</div><textarea id="kabText" rows="2" data-bind="kabala.text" placeholder="למשל: לא לדבר על אף אחד שאינו נוכח">${val(e.kabala.text)}</textarea>
          <div class="label">התחבולה — איך אצליח</div><textarea rows="2" data-bind="kabala.tachbula" placeholder="למשל: כשהשיחה פונה לאדם אחר — לשנות נושא">${val(e.kabala.tachbula)}</textarea>
        </section>
        <section class="card"><div class="label">מה עוד בלב (יומן חופשי)</div>
          <textarea rows="5" data-bind="journal" placeholder="מחשבות, תובנות, שאלות לרב...">${val(e.journal)}</textarea></section>`;
    },
    sum(e) {
      const v = Object.values(e.answers), ok = v.filter((x) => x === 1).length, bad = v.filter((x) => x === -1).length;
      const fails = Object.entries(e.answers).filter(([, x]) => x === -1);
      return `<section class="card glass sum">
          <div class="nums"><div><b>${ok}</b><span>נשמרתי</span></div><div><b>${bad + e.fails.filter((f) => f.text).length}</b><span>לתיקון</span></div><div><b>${e.goods.filter((g) => g.text).length}</b><span>מעשים טובים</span></div></div>
          ${fails.length ? `<div class="label">לתיקון:</div><ul class="plain">${fails.map(([q]) => `<li>${esc(QMAP[q] ? QMAP[q].text : q)}${e.notes[q] && e.notes[q].tachbula ? `<small> — תחבולה: ${esc(e.notes[q].tachbula)}</small>` : ''}</li>`).join('')}</ul>` : ''}
          ${e.kabala.text ? `<div class="label">הקבלה למחר:</div><div class="big2">${esc(e.kabala.text)}</div>` : '<p class="sub">לא נרשמה קבלה למחר. אפשר לחזור צעד אחורה.</p>'}
          <p class="q small">"אך אם האדם מפקח על עצמו, אז הקדוש ברוך הוא עוזרו ונצול מן היצר הרע" <span class="ref">— פרק ב</span></p>
        </section>`;
    }
  };

  function qBlock(title, qs, e, main) {
    let lastGroup = '';
    return `<section class="card qs ${main ? 'main' : ''}"><div class="label">${esc(title)}</div>${qs.map((q) => {
      const a = e.answers[q.id], n = e.notes[q.id] || {};
      const gh = q.group && q.group !== lastGroup ? `<div class="grp">${esc((lastGroup = q.group))}</div>` : '';
      return `${gh}<div class="qrow ${a === 1 ? 'ok' : a === -1 ? 'bad' : a === 0 ? 'na' : ''}">
        <div class="qt">${esc(q.text)}<small>${esc(q.ref)}</small></div>
        <div class="tri3"><button data-act="ans" data-arg="${q.id}|1" class="${a === 1 ? 'on' : ''}">✓</button><button data-act="ans" data-arg="${q.id}|-1" class="${a === -1 ? 'on' : ''}">✗</button><button data-act="ans" data-arg="${q.id}|0" class="${a === 0 ? 'on' : ''}">—</button></div>
        ${a === -1 ? `<div class="why"><textarea rows="2" data-bind="notes.${q.id}.note" placeholder="מה קרה?">${val(n.note)}</textarea>
          <textarea rows="2" data-bind="notes.${q.id}.tachbula" placeholder="${lastTachbula(q.id, e.date) ? 'התחבולה הקודמת: ' + esc(lastTachbula(q.id, e.date)) : 'תחבולה: מה יעזור לי בפעם הבאה?'}">${val(n.tachbula)}</textarea></div>` : ''}
      </div>`;
    }).join('')}</section>`;
  }
  // הצעת התחבולה האחרונה שנרשמה לאותה שאלה
  function lastTachbula(qid, before) {
    const ks = entryKeys().filter((x) => x < before).reverse();
    for (const k of ks) { const n = S.entries[k].notes[qid]; if (n && n.tachbula) return n.tachbula; }
    return '';
  }
  function tri(path, cur, label, opts) {
    return `<div class="tri-l"><span>${label}</span><div class="seg">${opts.map((o, i) => `<button class="${cur === i ? 'on' : ''}" data-act="setTri" data-arg="${path}|${i}">${o}</button>`).join('')}</div></div>`;
  }
  const keepScroll = (f) => { const y = window.scrollY; f(); const fn = ROUTES.cheshbon; $('#view').innerHTML = ''; fn(W.k); window.scrollTo(0, y); };
  ACT.ans = (arg) => keepScroll(() => { const [q, v] = arg.split('|'), e = getEntry(W.k); e.answers[q] = e.answers[q] === +v ? undefined : +v; if (e.answers[q] === undefined) delete e.answers[q]; save(); });
  ACT.setTri = (arg) => keepScroll(() => { const [p, v] = arg.split('|'); setPath(getEntry(W.k), p, +v); save(); });
  ACT.pkStatus = (v) => keepScroll(() => { getEntry(W.k).prevKabala.status = v; save(); });
  ACT.addFail = () => keepScroll(() => { getEntry(W.k).fails.push({ text: '', tachbula: '' }); save(); });
  ACT.delFail = (i) => keepScroll(() => { getEntry(W.k).fails.splice(+i, 1); save(); });
  ACT.addGood = (t) => keepScroll(() => { getEntry(W.k).goods.push({ text: t || '', zriz: null, shlemut: null, kavana: null, pnia: '', improve: '', keep: false }); save(); });
  ACT.delGood = (i) => keepScroll(() => { getEntry(W.k).goods.splice(+i, 1); save(); });
  ACT.toggleLower = () => keepScroll(() => { S.settings.showLower = !S.settings.showLower; save(); });
  ACT.pickKab = (t) => { const e = getEntry(W.k); e.kabala.text = `בעניין "${t}": `; save(); const ta = $('#kabText'); ta.value = e.kabala.text; ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); toast('השלם: מה בדיוק תעשה מחר?'); };
  ACT.markRead = () => {
    const e = getEntry(W.k); const from = { ...S.readPos };
    const ps = readingPortion(from, S.settings.portion), last = ps[ps.length - 1];
    e.read = { from, to: { ch: last.ch, p: last.p } };
    S.readPos = advancePos(last); save(); keepScroll(() => {});
  };

  // ---------- קריאה בספר ----------
  function advancePos(pos) {
    let { ch, p } = pos; p++;
    if (p >= SEFER[ch].paras.length) { ch = (ch + 1) % SEFER.length; p = 0; }
    return { ch, p };
  }
  function readingPortion(pos, n) {
    const out = []; let cur = { ch: pos.ch, p: pos.p };
    if (!SEFER[cur.ch] || !SEFER[cur.ch].paras[cur.p]) cur = { ch: 0, p: 0 };
    for (let i = 0; i < n; i++) {
      out.push({ ch: cur.ch, p: cur.p, t: SEFER[cur.ch].paras[cur.p] });
      const nx = advancePos(cur); if (nx.ch !== cur.ch) break; cur = nx;
    }
    return out;
  }
  ROUTES.sefer = function () {
    setBg('parchment');
    const rp = S.readPos, total = SEFER.reduce((a, c) => a + c.paras.length, 0);
    const done = SEFER.slice(0, rp.ch).reduce((a, c) => a + c.paras.length, 0) + rp.p;
    const chMiddah = (n) => C.MIDDOT.find((m) => m.chapters.includes(n));
    view(`<header class="page-h"><h1>מסילת ישרים</h1><div class="sub">לרבנו משה חיים לוצאטו — הרמח"ל</div></header>
      <a class="cta" href="#/read/${rp.ch}/${rp.p}"><b>להמשיך מהמקום שעצרתי</b><span>${chName(rp.ch)} · התקדמות במחזור: ${Math.round((100 * done) / total)}%</span></a>
      <section class="card"><input id="q" type="search" placeholder="חיפוש בספר (למשל: זריזות, לשון הרע)"><div id="qres"></div></section>
      <section class="card chapters">${SEFER.map((c) => { const m = chMiddah(c.n); return `<a href="#/read/${c.n}/0" class="chap ${rp.ch === c.n ? 'here' : ''}"><span class="n">${c.n ? heNum(c.n) : '✦'}</span><span class="t">${esc(strip(c.title))}</span>${m ? `<span class="m">${m.name}</span>` : ''}</a>`; }).join('')}</section>
      <p class="fine">הטקסט המנוקד: מהדורת ספריא (Sefaria), ברישיון CC0.</p>`);
    $('#q').addEventListener('input', (ev) => {
      const w = strip(ev.target.value.trim()); const box = $('#qres');
      if (w.length < 2) { box.innerHTML = ''; return; }
      const res = [];
      SEFER.forEach((c) => c.paras.forEach((p, i) => { const s = strip(p), j = s.indexOf(w); if (j >= 0 && res.length < 40) res.push({ ch: c.n, p: i, s: s.slice(Math.max(0, j - 40), j + 70), j: Math.min(40, j) }); }));
      box.innerHTML = res.length ? res.map((r) => `<a class="hit" href="#/read/${r.ch}/${r.p}"><b>${chName(r.ch)}</b> …${esc(r.s.slice(0, r.j))}<mark>${esc(r.s.slice(r.j, r.j + w.length))}</mark>${esc(r.s.slice(r.j + w.length))}…</a>`).join('') : '<p class="sub">לא נמצא</p>';
    });
  };
  ROUTES.read = function (ch, p) {
    ch = Math.min(SEFER.length - 1, Math.max(0, +ch || 0)); p = +p || 0;
    setBg('parchment');
    const c = SEFER[ch], f = S.settings.font, nq = S.settings.niqqud;
    view(`<div class="reader f${f}">
      <div class="rtools"><a href="#/sefer" class="x">›</a><span class="rt">${chName(ch)}</span>
        <button data-act="font" data-arg="-1">א-</button><button data-act="font" data-arg="1">א+</button>
        <button data-act="niq">${nq ? 'בלי ניקוד' : 'עם ניקוד'}</button></div>
      <h2 class="ch-title">${esc(nq ? c.title : strip(c.title))}</h2>
      ${c.paras.map((t, i) => `<p id="p${i}" class="sefer ${S.readPos.ch === ch && S.readPos.p === i ? 'mark' : ''}" data-act="bm" data-arg="${ch}|${i}">${esc(nq ? t : strip(t))}</p>`).join('')}
      <div class="row gap">${ch > 0 ? `<a class="btn ghost" href="#/read/${ch - 1}/0">${chName(ch - 1)}</a>` : '<span></span>'}${ch < SEFER.length - 1 ? `<a class="btn" href="#/read/${ch + 1}/0">${chName(ch + 1)}</a>` : ''}</div>
      <p class="fine">הקש על פסקה כדי לסמן ממנה את המשך הקריאה היומית.</p></div>`);
    if (p) setTimeout(() => { const el = $('#p' + p); if (el) el.scrollIntoView({ block: 'center' }); }, 30);
  };
  ACT.font = (d) => { S.settings.font = Math.min(3, Math.max(0, S.settings.font + +d)); save(); const y = scrollY; render(); scrollTo(0, y); };
  ACT.niq = () => { S.settings.niqqud = !S.settings.niqqud; save(); const y = scrollY; render(); scrollTo(0, y); };
  ACT.bm = (arg) => {
    const [ch, p] = arg.split('|').map(Number);
    if (S.readPos.ch === ch && S.readPos.p === p) return;
    S.readPos = { ch, p }; save();
    document.querySelectorAll('p.sefer.mark').forEach((x) => x.classList.remove('mark')); $('#p' + p).classList.add('mark');
    toast('הקריאה היומית תמשיך מכאן');
  };

  // ---------- המידות ----------
  ROUTES.middot = function () {
    const m = focusM(); setBg('ladder', m.level);
    view(`<header class="page-h light"><h1>סולם המידות</h1><div class="sub">"${esc(C.BARAITA[0])}" — ברייתא דרבי פנחס בן יאיר</div></header>
      <section class="ladder">${C.MIDDOT.slice().reverse().map((x) => {
        const st = x.questions.map((q) => qStats(q.id)).filter((s) => s.rate !== null);
        const avg = st.length ? Math.round(st.reduce((a, s) => a + s.rate, 0) / st.length) : null;
        return `<a class="rung ${x.id === m.id ? 'now' : x.level < m.level ? 'past' : ''}" href="#/middah/${x.id}">
          <span class="n">${x.level}</span><span class="nm">${esc(x.name)}<small>${esc(x.tagline)}</small></span>
          ${x.id === m.id ? '<span class="here">אני כאן</span>' : avg !== null ? `<span class="pct">${avg}%</span>` : ''}</a>`;
      }).join('')}
      <div class="rung base"><span class="n">✦</span><span class="nm">תורה<small>היסוד — "תורה מביאה לידי זהירות"</small></span></div></section>`);
  };
  ROUTES.middah = function (id) {
    const m = middah(id), cur = focusM(); setBg('ladder', m.level);
    const stats = m.questions.map((q) => ({ q, s: qStats(q.id) }));
    view(`<header class="page-h light"><a href="#/middot" class="back">› סולם המידות</a><h1>${esc(m.name)}</h1><div class="sub">מדרגה ${m.level} · ${esc(m.tagline)}</div></header>
      <section class="card quote"><p class="q">"${esc(m.def.q)}"</p><div class="ref">${esc(m.def.ref)}</div></section>
      <section class="card"><p>${esc(m.explain)}</p></section>
      <section class="card"><div class="label">דרך קנייתה</div><ul class="plain">${m.means.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${m.meansRef ? `<div class="ref">${esc(m.meansRef)}</div>` : ''}
        <div class="label">מה מפסיד אותה</div><ul class="plain">${m.obstacles.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><div class="ref">${esc(m.obstaclesRef || '')}</div>
        ${m.caution ? `<div class="caution">${esc(m.caution)}</div>` : ''}</section>
      <section class="card"><div class="label">ללמוד בספר</div><div class="chips">${m.chapters.map((n) => `<a class="chip" href="#/read/${n}/0">${chName(n)} — ${esc(m.chLabels[n])}</a>`).join('')}</div></section>
      <section class="card"><div class="label">שאלות הבדיקה היומית · 30 הימים האחרונים</div>
        ${stats.map(({ q, s }) => `<div class="stat"><div class="qt">${esc(q.text)}</div>${stripHtml(s)}<span class="pct">${s.rate === null ? '—' : s.rate + '%'}</span></div>`).join('')}
        <p class="fine">השאלות הן ניסוח שלנו על פי הפרקים שמצוינים בהן, לא לשון הספר.</p></section>
      ${m.id === cur.id ? `<section class="card glass"><div class="label">מתי לעלות למדרגה הבאה?</div>
          <p class="sub">הצעה שלנו, לא מהספר: כשרוב השאלות כאן מסומנות ✓ ברוב הימים במשך כמה שבועות. גם אחרי העלייה אפשר להמשיך לבדוק אותן ("לבדוק גם את המידות שלפני" בחשבון).</p></section>`
        : `<button class="btn wide" data-act="setFocus" data-arg="${m.id}">לעבוד על ${esc(m.name)}</button>`}`);
  };
  const stripHtml = (s) => `<div class="strip">${s.strip14.map((c) => `<i class="${c}"></i>`).join('')}</div>`;
  ACT.setFocus = (id) => {
    const m = middah(id), cur = focusM();
    const doIt = () => { S.focus = id; S.focusLog.push({ id, from: today() }); save(); closeModal(); toast(`המידה הנוכחית: ${m.name}`); go('#/home'); };
    if (m.level > cur.level + 1 || m.level < cur.level) {
      modal(`<h3>לעבור ל${esc(m.name)}?</h3><p>הרמח"ל בנה את הספר כסולם — כל מידה נקנית אחרי שלפניה ("${esc(C.BARAITA[Math.max(0, m.level - 1)])}"). ${m.level < cur.level ? 'חזרה למידה קודמת היא דבר טוב כשמרגישים שהיסוד צריך חיזוק.' : 'דילוג מעל מדרגות אינו הדרך שהספר מציע.'}</p>
        <div class="modal-actions"><button class="btn" data-act="confirmFocus" data-arg="${id}">כן, לעבור</button><button class="btn ghost" data-act="closeModal">ביטול</button></div>`);
      ACT.confirmFocus = doIt;
    } else doIt();
  };

  // ---------- מעקב ----------
  ROUTES.progress = function () {
    const m = focusM(); setBg('path', Math.min(9, m.level + 3));
    // לוח 35 ימים
    const days = [], start = addDays(today(), -28 - parseKey(today()).getDay()); for (let k = start; k <= today(); k = addDays(k, 1)) days.push(k);
    const cal = days.map((k) => { const e = S.entries[k]; return `<a class="${e ? (e.done ? 'done' : 'part') : ''} ${k === today() ? 'today' : ''}" ${e ? `href="#/entry/${k}"` : ''} title="${k}">${parseKey(k).getDate()}</a>`; }).join('');
    // נפילות חוזרות
    const cnt = {}; entryKeys().forEach((k) => Object.entries(S.entries[k].answers).forEach(([q, v]) => { if (v === -1) cnt[q] = (cnt[q] || 0) + 1; }));
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 5);
    // קבלות
    const kabs = entryKeys().reverse().map((k) => S.entries[k]).filter((e) => e.kabala && e.kabala.text).slice(0, 8)
      .map((e) => { const n = nextEntry(e.date), st = n && n.prevKabala && n.prevKabala.from === e.date ? n.prevKabala.status : null; return { e, st }; });
    const judged = kabs.filter((x) => x.st), kept = judged.filter((x) => x.st === 'kept').length;
    const keeps = []; entryKeys().forEach((k) => S.entries[k].goods.forEach((g) => { if (g.keep && g.text) keeps.push(g.text); }));
    const qs = [...C.GENERAL, ...m.questions];
    view(`<header class="page-h"><h1>מעקב</h1><div class="sub">"כסוחרים הגדולים אשר יפלסו תמיד כל עסקיהם" — פרק ג</div></header>
      <section class="card"><div class="label">5 השבועות האחרונים · ${doneDays(30)} ימי חשבון בחודש</div><div class="cal">${['א','ב','ג','ד','ה','ו','ש'].map((d) => `<b>${d}</b>`).join('')}${cal}</div>
        <div class="legend"><i class="done"></i>הושלם <i class="part"></i>התחלתי</div></section>
      <section class="card"><div class="label">${esc(m.name)} + כללי · 14 ימים אחרונים</div>
        ${qs.map((q) => { const s = qStats(q.id); return `<div class="stat"><div class="qt">${esc(q.text)}</div>${stripHtml(s)}<span class="pct">${s.rate === null ? '—' : s.rate + '%'}</span></div>`; }).join('')}
        <div class="legend"><i class="ok"></i>נשמרתי <i class="bad"></i>נכשלתי <i class="na"></i>לא רלוונטי</div></section>
      <section class="card"><div class="label">מה חוזר אצלי (מכל הזמנים)</div>
        ${top.length ? top.map(([q, n]) => `<div class="stat"><div class="qt">${esc(QMAP[q] ? QMAP[q].text : q)}${lastTachbula(q, '9999') ? `<small>התחבולה האחרונה: ${esc(lastTachbula(q, '9999'))}</small>` : '<small>עדיין אין תחבולה — כדאי לחשוב על אחת</small>'}</div><span class="pct bad">${n}×</span></div>`).join('') : '<p class="sub">עוד אין נתונים. אחרי כמה ימי חשבון יופיע כאן מה חוזר, כדי לבחור עליו תחבולה.</p>'}</section>
      <section class="card"><div class="label">הקבלות שלי${judged.length ? ` · קוימו ${kept} מתוך ${judged.length}` : ''}</div>
        ${kabs.length ? kabs.map(({ e, st }) => `<div class="kabrow"><span class="st ${st || ''}">${st === 'kept' ? '✓' : st === 'partial' ? '½' : st === 'missed' ? '✗' : '·'}</span><div>${esc(e.kabala.text)}<small>${esc(hebDate(e.date))}</small></div></div>`).join('') : '<p class="sub">אין עדיין קבלות.</p>'}</section>
      ${keeps.length ? `<section class="card"><div class="label">הטוב שאני מתמיד בו</div><ul class="plain">${[...new Set(keeps)].slice(-10).map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>` : ''}
      <section class="card"><div class="label">היומן</div>
        ${entryKeys().reverse().slice(0, 60).map((k) => { const e = S.entries[k], v = Object.values(e.answers); return `<a class="jrow" href="#/entry/${k}"><span class="d">${esc(weekday(k))}<small>${esc(hebDate(k))} · ${gregShort(k)}</small></span><span class="c"><b class="okc">${v.filter((x) => x === 1).length}✓</b> <b class="badc">${v.filter((x) => x === -1).length}✗</b>${e.done ? '' : ' · לא הושלם'}</span></a>`; }).join('') || '<p class="sub">היומן ריק. החשבון הראשון מחכה בדף הבית.</p>'}</section>`);
  };
  ROUTES.entry = function (k) {
    const e = S.entries[k]; if (!e) return go('#/progress');
    setBg('night');
    const sec = (t, h) => (h ? `<section class="card"><div class="label">${t}</div>${h}</section>` : '');
    const ans = Object.entries(e.answers).map(([q, v]) => `<li class="${v === 1 ? 'okc' : v === -1 ? 'badc' : ''}">${v === 1 ? '✓' : v === -1 ? '✗' : '—'} ${esc(QMAP[q] ? QMAP[q].text : q)}${e.notes[q] && v === -1 ? `<small>${esc(e.notes[q].note || '')}${e.notes[q].tachbula ? ' · תחבולה: ' + esc(e.notes[q].tachbula) : ''}</small>` : ''}</li>`).join('');
    const o = e.olam || {};
    view(`<header class="page-h light"><a href="#/progress" class="back">› מעקב</a><h1>${esc(weekday(k))}</h1><div class="sub">${esc(hebDate(k))} · ${gregShort(k)} · מידה: ${esc(middah(e.focus).name)}</div></header>
      ${e.prevKabala ? sec('הקבלה הקודמת', `<div>${esc(e.prevKabala.text)}</div><small class="sub">${{ kept: 'קיימתי', partial: 'חלקית', missed: 'לא קיימתי' }[e.prevKabala.status] || 'לא סומן'}${e.prevKabala.note ? ' · ' + esc(e.prevKabala.note) : ''}</small>`) : ''}
      ${sec('פשפוש', ans ? `<ul class="plain ans">${ans}</ul>` : '')}
      ${sec('עוד דברים שמצאתי', e.fails.filter((f) => f.text).map((f) => `<div>✗ ${esc(f.text)}${f.tachbula ? `<small class="sub"> · תחבולה: ${esc(f.tachbula)}</small>` : ''}</div>`).join(''))}
      ${sec('משמוש — מעשים טובים', e.goods.filter((g) => g.text).map((g) => `<div class="gd">✓ ${esc(g.text)}<small class="sub">${[g.zriz != null ? 'זריזות: ' + ['כן', 'חלקית', 'לא'][g.zriz] : '', g.shlemut != null ? 'שלמות: ' + ['כן', 'חלקית', 'לא'][g.shlemut] : '', g.kavana != null ? 'כוונה: ' + ['לשם שמים', 'מעורבת', 'בעיקר פניה'][g.kavana] : ''].filter(Boolean).join(' · ')}${g.pnia ? ' · פניה: ' + esc(g.pnia) : ''}${g.improve ? ' · לשפר: ' + esc(g.improve) : ''}</small></div>`).join(''))}
      ${sec('חסד שראיתי', esc(e.chesed))}
      ${sec('חשבונו של עולם', o.struggle ? `<div><b>${esc(o.struggle)}</b></div><small class="sub">מצוה — הפסד: ${esc(o.mLoss || '—')} · שכר: ${esc(o.mGain || '—')}<br>עבירה — שכר: ${esc(o.aGain || '—')} · הפסד: ${esc(o.aLoss || '—')}</small>${o.verdict ? `<div>${esc(o.verdict)}</div>` : ''}` : '')}
      ${sec('הקבלה', e.kabala.text ? `<div class="big2">${esc(e.kabala.text)}</div>${e.kabala.tachbula ? `<small class="sub">תחבולה: ${esc(e.kabala.tachbula)}</small>` : ''}` : '')}
      ${sec('יומן', e.journal ? `<p class="pre">${esc(e.journal)}</p>` : '')}
      <div class="row gap"><a class="btn" href="#/cheshbon/${k}">ערוך</a><button class="btn ghost" data-act="delEntry" data-arg="${k}">מחק יום זה</button></div>`);
  };
  ACT.delEntry = (k) => modal(`<h3>למחוק את החשבון של ${esc(hebDate(k))}?</h3><p>אי אפשר לשחזר (אלא מגיבוי).</p><div class="modal-actions"><button class="btn danger" data-act="delEntryOk" data-arg="${k}">מחק</button><button class="btn ghost" data-act="closeModal">ביטול</button></div>`);
  ACT.delEntryOk = (k) => { delete S.entries[k]; save(); closeModal(); go('#/progress'); };

  // ---------- מדריך ופתיחה ----------
  let G = 0;
  ROUTES.guide = function () {
    const g = C.GUIDE[G], last = G === C.GUIDE.length - 1;
    setBg(g.scene, g.scene === 'path' ? 4 : g.scene === 'ladder' ? 3 : 1);
    view(`<div class="guide">
      <div class="dots">${C.GUIDE.map((_, i) => `<i class="${i < G ? 'past' : i === G ? 'now' : ''}"></i>`).join('')}</div>
      <div class="gtitle">איך עושים חשבון נפש · ${G + 1}/${C.GUIDE.length}</div>
      <h2 class="step-title">${esc(g.title)}</h2>
      <section class="card glass"><p>${esc(g.body)}</p>
        <p class="q">"${esc(g.quote.q)}"<span class="ref"> — ${esc(g.quote.ref)}</span></p>
        ${g.tail ? `<p class="sub">${esc(g.tail)}</p>` : ''}</section>
      ${last ? `<section class="card"><div class="label">באיזו שעה לעשות את החשבון בכל יום?</div>
          <input type="time" id="gTime" value="${pad(S.settings.remindH)}:${pad(S.settings.remindM)}"></section>` : ''}
      <div class="wiz-nav">${G > 0 ? '<button class="btn ghost" data-act="gPrev">הקודם</button>' : (S.settings.onboarded ? '<a class="btn ghost" href="#/home">סגור</a>' : '<span></span>')}
        ${last ? `<button class="btn" data-act="gDone">${S.settings.onboarded ? 'שמור' : 'בוא נתחיל'}</button>` : '<button class="btn" data-act="gNext">הבא</button>'}</div></div>`);
  };
  ACT.gNext = () => { G++; render(); };
  ACT.gPrev = () => { G--; render(); };
  ACT.gDone = () => {
    const [h, m] = $('#gTime').value.split(':').map(Number);
    if (!isNaN(h)) { S.settings.remindH = h; S.settings.remindM = m; }
    S.settings.onboarded = true; S.settings.remindOn = true; save(); applyReminder(); G = 0;
    toast('נקבע. מתחילים במדרגה הראשונה: זהירות'); go('#/home');
  };

  // ---------- הגדרות ----------
  ROUTES.settings = function () {
    setBg('path', focusM().level);
    const s = S.settings;
    view(`<header class="page-h"><a href="#/home" class="back">› בית</a><h1>הגדרות</h1></header>
      <section class="card"><div class="label">תזכורת יומית</div>
        <div class="row"><input type="time" id="sTime" value="${pad(s.remindH)}:${pad(s.remindM)}"><label class="check"><input type="checkbox" id="sOn" ${s.remindOn ? 'checked' : ''}> פעילה</label></div>
        <p class="sub">${NATIVE ? 'התזכורת מגיעה כהתראה בטלפון גם כשהאפליקציה סגורה, בלי אינטרנט.' : 'בגרסת הדפדפן התזכורת מופיעה רק כשהאפליקציה פתוחה. לתזכורת אמיתית גם כשהיא סגורה: התקן את קובץ ה-APK, או הוסף אירוע חוזר ליומן הטלפון:'}</p>
        ${NATIVE ? '<button class="btn small ghost" data-act="testNotif">שלח התראת בדיקה</button>' : '<button class="btn small ghost" data-act="ics">הוסף תזכורת ליומן הטלפון (.ics)</button>'}
      </section>
      <section class="card"><div class="label">קריאה יומית בספר</div>
        <div class="row"><span>פסקאות בכל חשבון</span><select id="sPortion">${[2, 3, 4, 6, 8, 10].map((n) => `<option ${n === s.portion ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <p class="sub">"התועלת יצא מן החזרה עליו" (הקדמה). 4 פסקאות ביום — מחזור שלם של הספר בכ-8 חודשים.</p></section>
      <section class="card"><div class="label">גיבוי</div>
        <p class="sub">הכל שמור רק בטלפון הזה. מומלץ לגבות מדי פעם.</p>
        <div class="row gap"><button class="btn small" data-act="exportData">ייצוא גיבוי</button><label class="btn small ghost">ייבוא גיבוי<input type="file" id="imp" accept=".json,application/json" hidden></label></div></section>
      <section class="card"><div class="label">אודות</div>
        <p class="sub">שיטת העבודה: מסילת ישרים, פרקים ב–ג. הספר כולו: מהדורת ספריא המנוקדת (CC0). השאלות היומיות הן ניסוח שלנו על פי הפרקים, ואינן תחליף לרב או למורה דרך.</p>
        <a class="btn small ghost" href="#/guide">המדריך: איך עושים חשבון נפש</a></section>
      <button class="btn danger wide" data-act="wipe">מחיקת כל הנתונים</button>`);
    const upd = () => { const [h, m] = $('#sTime').value.split(':').map(Number); if (!isNaN(h)) { s.remindH = h; s.remindM = m; } s.remindOn = $('#sOn').checked; save(); applyReminder(); toast(s.remindOn ? `תזכורת ב-${pad(s.remindH)}:${pad(s.remindM)}` : 'התזכורת כבויה'); };
    $('#sTime').addEventListener('change', upd); $('#sOn').addEventListener('change', upd);
    $('#sPortion').addEventListener('change', (e) => { s.portion = +e.target.value; save(); });
    $('#imp').addEventListener('change', importData);
  };
  ACT.wipe = () => modal(`<h3>למחוק את כל הנתונים?</h3><p>כל החשבונות, הקבלות וההגדרות יימחקו. אי אפשר לשחזר בלי קובץ גיבוי.</p><div class="modal-actions"><button class="btn danger" data-act="wipeOk">מחק הכל</button><button class="btn ghost" data-act="closeModal">ביטול</button></div>`);
  ACT.wipeOk = () => { localStorage.removeItem(KEY); location.hash = ''; location.reload(); };
  ACT.exportData = () => {
    const name = `mesila-backup-${today()}.json`, text = JSON.stringify(S, null, 1);
    if (NATIVE && NATIVE.saveFile) { NATIVE.saveFile(name, text); return; }
    downloadText(name, text, 'application/json');
  };
  function downloadText(name, text, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function importData(ev) {
    const f = ev.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try { const d = JSON.parse(r.result); if (!d.entries || !d.settings) throw 0; S = Object.assign(DEFAULT(), d); save(); applyReminder(); toast('הגיבוי שוחזר'); go('#/home'); }
      catch (e) { toast('הקובץ אינו גיבוי תקין'); }
    };
    r.readAsText(f);
  }
  ACT.ics = () => {
    const s = S.settings, d = new Date(), st = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(s.remindH)}${pad(s.remindM)}00`;
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//mesila//he', 'BEGIN:VEVENT', `UID:mesila-${Date.now()}@local`, `DTSTAMP:${st}`, `DTSTART:${st}`, 'DURATION:PT10M', 'RRULE:FREQ=DAILY', 'SUMMARY:חשבון נפש — מסילה', 'DESCRIPTION:שימו לבבכם על דרכיכם', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:חשבון נפש', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    downloadText('cheshbon-nefesh.ics', ics, 'text/calendar');
  };
  ACT.testNotif = () => { if (NATIVE && NATIVE.testNotification) NATIVE.testNotification(); };

  // ---------- תזכורת ----------
  function applyReminder() {
    const s = S.settings;
    if (NATIVE && NATIVE.setReminder) { NATIVE.setReminder(s.remindOn, s.remindH, s.remindM); return; }
    if (s.remindOn && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
  }
  // גיבוי לדפדפן: כשהאפליקציה פתוחה והגיע הזמן ולא נעשה חשבון
  function webTick() {
    if (NATIVE) return; const s = S.settings; if (!s.remindOn) return;
    const d = new Date(), k = cheshbonDay();
    if (d.getHours() * 60 + d.getMinutes() < s.remindH * 60 + s.remindM && d.getHours() >= 4) return;
    if (S.lastNotified === k || (S.entries[k] && S.entries[k].done)) return;
    S.lastNotified = k; save();
    const body = 'הגיע הזמן לחשבון הנפש — "שימו לבבכם על דרכיכם"';
    if ('Notification' in window && Notification.permission === 'granted') {
      if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then((r) => r.showNotification('מסילה', { body, icon: 'icon.svg', dir: 'rtl', lang: 'he' }));
      else new Notification('מסילה', { body, dir: 'rtl', lang: 'he' });
    } else toast(body);
  }

  // ---------- הפעלה ----------
  window.mesilaOpen = (h) => go(h || '#/cheshbon'); // נקרא מההתראה באנדרואיד
  // כפתור "חזור" באנדרואיד
  window.mesilaBack = () => { if ($('#modal').classList.contains('show')) { closeModal(); return true; } if (location.hash && location.hash !== '#/home') { history.back(); return true; } return false; };
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  applyReminder(); setInterval(webTick, 30000); setTimeout(webTick, 3000);
  render();
})();
