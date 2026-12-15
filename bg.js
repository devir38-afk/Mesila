/* רקעים מצוירים (SVG) לפי ההקשר — בלי קבצי תמונה ובלי אינטרנט.
   path   — המסילה העולה (בית). צבע השמיים לפי המידה: מלילה (זהירות) לאור זהב (קדושה).
   night  — לילה, ירח וכוכבים (חשבון הנפש: "תשת חשך ויהי לילה", פרק ג).
   garden — גן המבוכה והאכסדרה שבאמצעו (משל פרק ג).
   ladder — הר ומדרגות (סולם המידות).
   parchment — קלף (קריאה בספר). */
window.BG = (function () {
  const SKIES = [ // [top, middle, horizon] לכל מדרגה 1..9
    ['#0b1430', '#1c2b5e', '#3a3f78'], ['#121d47', '#33397a', '#7a5a92'], ['#1f3170', '#5a5a9c', '#d08f9e'],
    ['#2f4f8f', '#8a7fb0', '#f2b27e'], ['#3f72b0', '#9db3d6', '#f6d2a0'], ['#4f8fcb', '#a9cbe8', '#fbe4bc'],
    ['#5b9ed6', '#bcdaf0', '#eef3dc'], ['#4d8fcf', '#c6def0', '#fff1cc'], ['#d99b45', '#f3cd7a', '#fff4d6']
  ];
  function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  function stars(n, w, h, seed, op) {
    const r = rng(seed); let o = '';
    for (let i = 0; i < n; i++) o += `<circle cx="${(r() * w).toFixed(1)}" cy="${(r() * h).toFixed(1)}" r="${(r() * 1.4 + .3).toFixed(2)}" fill="#fff" opacity="${(op * (r() * .7 + .3)).toFixed(2)}"/>`;
    return o;
  }
  function hills(base, amp, color, seed, op = 1) {
    const r = rng(seed); let d = `M0 ${base}`;
    for (let x = 0; x <= 400; x += 50) d += ` Q${x + 25} ${base - amp * (r() * .9 + .2)} ${x + 50} ${base - amp * r() * .5}`;
    return `<path d="${d} L400 800 L0 800Z" fill="${color}" opacity="${op}"/>`;
  }
  function wrap(inner, defs = '') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${inner}</svg>`;
  }
  function sky(c, id = 's') {
    return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset=".55" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient>`;
  }

  function path(level) {
    const L = Math.min(9, Math.max(1, level || 1)), c = SKIES[L - 1], night = L <= 3;
    const sunY = 520 - L * 45, glow = L >= 4 ? '#fff3c4' : '#f6e7b0';
    const defs = sky(c) + `<radialGradient id="g"><stop offset="0" stop-color="${glow}" stop-opacity=".95"/><stop offset=".25" stop-color="${glow}" stop-opacity=".35"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
      <linearGradient id="road" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#e9d9b0" stop-opacity=".85"/><stop offset="1" stop-color="#fff6d8" stop-opacity=".25"/></linearGradient>`;
    const dark = (k) => `hsl(${230 - L * 8}, ${30 + L * 2}%, ${(night ? 10 : 22) + k * 6 + L * 2}%)`;
    return wrap(`<rect width="400" height="800" fill="url(#s)"/>${night ? stars(90, 400, 420, 7, 1 - L * .2) : ''}
      <circle cx="200" cy="${sunY}" r="${night ? 160 : 230}" fill="url(#g)"/>
      ${night ? `<path d="M300 110a34 34 0 1 0 22 62a28 28 0 1 1 -22 -62z" fill="#f8efcf" opacity=".9"/>` : `<circle cx="200" cy="${sunY}" r="26" fill="#fff8e0" opacity=".95"/>`}
      ${hills(470, 90, dark(3), 3, .55)}${hills(540, 80, dark(2), 11, .8)}${hills(630, 70, dark(1), 19)}
      <path d="M150 800 C 190 720, 330 700, 250 640 S 150 590, 205 560 S 215 ${sunY + 40}, 200 ${sunY + 22} L 204 ${sunY + 22} C 222 ${sunY + 40}, 230 545, 214 562 S 175 600, 272 642 S 240 740, 260 800Z" fill="url(#road)"/>
      ${hills(720, 40, dark(0), 29)}`, defs);
  }

  function night() {
    const defs = sky(['#070b1f', '#141c45', '#2c2c5e']) + `<radialGradient id="m"><stop offset="0" stop-color="#fff4d0" stop-opacity=".5"/><stop offset="1" stop-color="#fff4d0" stop-opacity="0"/></radialGradient>`;
    return wrap(`<rect width="400" height="800" fill="url(#s)"/>${stars(160, 400, 560, 41, 1)}
      <circle cx="290" cy="150" r="110" fill="url(#m)"/><path d="M290 112a40 40 0 1 0 26 72a33 33 0 1 1 -26 -72z" fill="#fbf1d2"/>
      ${hills(600, 70, '#11173a', 5)}${hills(670, 50, '#0b0f28', 13)}
      <g transform="translate(92 612)"><rect x="0" y="0" width="36" height="30" fill="#0b0f28"/><path d="M-4 2 L18 -16 L40 2Z" fill="#0b0f28"/><rect x="12" y="10" width="11" height="11" fill="#f7d98b" opacity=".95"/></g>
      ${hills(740, 30, '#070a1c', 23)}`, defs);
  }

  function garden() { // גן המבוכה במבט מלמעלה, האכסדרה באמצע
    const defs = sky(['#d9e8c6', '#b9d39c', '#8fb877'], 's') + `<radialGradient id="l"><stop offset="0" stop-color="#fff7d6"/><stop offset="1" stop-color="#fff7d6" stop-opacity="0"/></radialGradient>`;
    let rings = '';
    [300, 240, 180, 120, 64].forEach((r, i) => {
      const gap = (i * 73 + 30) % 360, circ = 2 * Math.PI * r, g = 26;
      rings += `<circle cx="200" cy="400" r="${r}" fill="none" stroke="#3f6b39" stroke-width="15" stroke-linecap="round"
        stroke-dasharray="${circ - g} ${g}" transform="rotate(${gap} 200 400)" opacity=".9"/>
        <circle cx="200" cy="400" r="${r}" fill="none" stroke="#5c8c4e" stroke-width="7" stroke-dasharray="${circ - g} ${g}" transform="rotate(${gap} 200 400)" opacity=".7"/>`;
    });
    return wrap(`<rect width="400" height="800" fill="url(#s)"/>${rings}
      <circle cx="200" cy="400" r="60" fill="url(#l)"/>
      <polygon points="200,372 226,387 226,413 200,428 174,413 174,387" fill="#f4ead0" stroke="#b69a5c" stroke-width="3"/>
      <circle cx="200" cy="400" r="9" fill="#d8b860"/>`, defs);
  }

  function ladder(level) {
    const L = Math.min(9, Math.max(1, level || 1)), c = SKIES[Math.min(8, L + 2)];
    let steps = '';
    for (let i = 0; i < 9; i++) {
      const y = 700 - i * 62, w = 220 - i * 16, on = i < L;
      steps += `<rect x="${200 - w / 2}" y="${y}" width="${w}" height="16" rx="4" fill="${on ? '#f6e3a8' : '#ffffff'}" opacity="${on ? .55 : .18}"/>`;
    }
    const defs = sky(c) + `<radialGradient id="g"><stop offset="0" stop-color="#fff6d0" stop-opacity=".9"/><stop offset="1" stop-color="#fff6d0" stop-opacity="0"/></radialGradient>`;
    return wrap(`<rect width="400" height="800" fill="url(#s)"/><circle cx="200" cy="120" r="170" fill="url(#g)"/>
      <path d="M-20 800 L200 90 L420 800Z" fill="#2c3a5c" opacity=".35"/><path d="M40 800 L200 170 L360 800Z" fill="#1f2a47" opacity=".35"/>${steps}`, defs);
  }

  function parchment() {
    const defs = `<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .33  0 0 0 0 .18  0 0 0 .09 0"/></filter>
      <radialGradient id="p" cx=".5" cy=".45" r=".8"><stop offset="0" stop-color="#fbf3df"/><stop offset=".75" stop-color="#f0e0bb"/><stop offset="1" stop-color="#d9bf8c"/></radialGradient>`;
    return wrap(`<rect width="400" height="800" fill="url(#p)"/><rect width="400" height="800" filter="url(#n)"/>`, defs);
  }

  const MAP = { path, night, garden, ladder, parchment };
  function css(kind, level) {
    const svg = (MAP[kind] || path)(level);
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }
  return { css, isDark: (kind, level) => kind === 'night' || (kind === 'path' && (level || 1) <= 3) };
})();
