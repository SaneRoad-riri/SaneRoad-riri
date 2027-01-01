// Draws the moonlit contribution grid for the profile README.
// Runs in GitHub Actions (see .github/workflows/profile.yml) with Node's built-in fetch.
import { mkdirSync, writeFileSync } from 'node:fs';

const login = process.env.GH_LOGIN || 'SaneRoad-riri';
const token = process.env.GITHUB_TOKEN;
const out = process.argv[2] || 'dist';

const FONT = "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Inter, Helvetica, Arial, sans-serif";

const query = `query($login: String!) {
  user(login: $login) {
    contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } } }
  }
}`;

async function load() {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-stats' },
    body: JSON.stringify({ query, variables: { login } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors || json));
  return json.data.user;
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Contribution grid: the classic GitHub squares in moonlit and gold, easy to read on a phone.
// Petals that keep falling from the header into the cards below: same shape, colours, drift and pace as the header's.
const PETAL = 'M0 -8.5C4.5 -7 6 1.5 2.2 7.5C1.2 6.2 -.6 6.4 -1.2 8C-5.8 3 -4.8 -6.5 0 -8.5Z';
let PET = ['#FFF0F5', '#F7A8C6', '#E27AA6'];
function fallingPetals(W, H) {
  const list = [[470, .7, 19, 2, .5], [585, .9, 17, 9, .55], [660, .6, 21, 14, .45], [745, 1.0, 16, 5, .55], [815, .75, 20, 11, .5], [880, .85, 18, 0, .5], [300, .6, 22, 16, .4]];
  return list.map(([x, s, d, b, op], i) => {
    const dx = (i % 2 ? -1 : 1) * (40 + i * 7);
    return `<g opacity="0"><animateMotion path="M${x} -14 C${x + dx * .6} ${H * .3} ${x - dx * .4} ${H * .65} ${x + dx} ${H + 14}" dur="${d}s" begin="-${b}s" repeatCount="indefinite"/>`
      + `<animate attributeName="opacity" values="0;${op};${op};0" keyTimes="0;.05;.9;1" dur="${d}s" begin="-${b}s" repeatCount="indefinite"/>`
      + `<g><animateTransform attributeName="transform" type="rotate" values="0;${i % 2 ? -230 : 240}" dur="${d}s" begin="-${b}s" repeatCount="indefinite"/><path d="${PETAL}" transform="scale(${s})" fill="url(#pet)"/></g></g>`;
  }).join('');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function gridCard(u, dark) {
  const cal = u.contributionsCollection.contributionCalendar;
  const weeks = cal.weeks;
  const all = weeks.flatMap(w => w.contributionDays.map(d => d.contributionCount));
  // Levels by rank among the active days, like GitHub's own graph.
  const active = all.filter(c => c > 0).sort((a, b) => a - b);
  const q = f => active[Math.floor((active.length - 1) * f)] ?? 0;
  const [q1, q2, q3] = [q(.25), q(.5), q(.75)];
  const lv = c => (c === 0 ? 0 : c <= q1 ? 1 : c <= q2 ? 2 : c <= q3 ? 3 : 4);
  const days = active.length;
  const W = 900, x0 = 80, pitch = 15, size = 12, y0 = 66;
  const H = y0 + 7 * pitch + 42;
  const P = dark
    ? { bg: ['#0C1433', '#16204A'], edge: '#FFFFFF', edgeOp: '.10', ink: '#F4F3FF', sub: '#B8BEDF', lvl: ['#1C2552', '#4B3F7E', '#8A5C9E', '#D98BB5', '#FFD6E7'] }
    : { bg: ['#FBFAFF', '#F1F0FA'], edge: '#DEDCF0', edgeOp: '1', ink: '#252B5C', sub: '#6A6F99', lvl: ['#ECEBF6', '#F6CADB', '#EE9DBE', '#C770A0', '#7E5BA8'] };
  PET = dark ? ['#FFE3EE', '#F49AC0', '#D9709F'] : ['#FFF0F5', '#F7A8C6', '#E27AA6'];
  let cells = '', months = '', lastMonth = -1;
  weeks.forEach((w, wi) => {
    const x = x0 + wi * pitch;
    const first = w.contributionDays[0];
    if (first && first.date) {
      const m = Number(first.date.slice(5, 7)) - 1;
      if (m !== lastMonth && wi < weeks.length - 2) { if (lastMonth !== -1 || first.date.slice(8) <= '07') months += `<text x="${x}" y="${y0 - 9}" font-size="12" fill="${P.sub}">${MONTHS[m]}</text>`; lastMonth = m; }
    }
    // The first week can start mid-week, so place each day by its weekday.
    const startRow = first && first.date ? new Date(first.date + 'T00:00:00Z').getUTCDay() : 0;
    w.contributionDays.forEach((d, i) => {
      const row = d.date ? new Date(d.date + 'T00:00:00Z').getUTCDay() : startRow + i;
      const l = lv(d.contributionCount);
      // A soft shimmer that sweeps left to right every 7 seconds (opacity only, so Safari keeps it sharp).
      const begin = (wi * 0.05 + row * 0.02).toFixed(2);
      cells += `<rect x="${x}" y="${y0 + row * pitch}" width="${size}" height="${size}" rx="3" fill="${P.lvl[l]}"><animate attributeName="opacity" values="1;1;${l ? '.55' : '.4'};1;1" keyTimes="0;.42;.5;.58;1" dur="7s" begin="${begin}s" repeatCount="indefinite"/><title>${esc(d.date || '')}: ${d.contributionCount} contribution${d.contributionCount === 1 ? '' : 's'}</title></rect>`;
    });
  });
  const dayLabels = [[1, 'Mon'], [3, 'Wed'], [5, 'Fri']].map(([r, t]) => `<text x="${x0 - 10}" y="${y0 + r * pitch + 10}" text-anchor="end" font-size="12" fill="${P.sub}">${t}</text>`).join('');
  const lx = W - 92 - 5 * pitch;
  const legend = `<text x="${lx - 10}" y="${H - 23}" text-anchor="end" font-size="12" fill="${P.sub}">Less</text>`
    + P.lvl.map((c, i) => `<rect x="${lx + i * pitch}" y="${H - 34}" width="${size}" height="${size}" rx="3" fill="${c}"/>`).join('')
    + `<text x="${lx + 5 * pitch + 6}" y="${H - 23}" font-size="12" fill="${P.sub}">More</text>`;
  const label = `Contribution graph: ${cal.totalContributions} contributions this year, ${days} active days`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
<style>
text{font-family:${FONT}}
@media (prefers-reduced-motion: reduce){*{animation:none!important}}
</style>
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P.bg[0]}"/><stop offset="1" stop-color="${P.bg[1]}"/></linearGradient><radialGradient id="pet" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="${PET[0]}"/><stop offset=".6" stop-color="${PET[1]}"/><stop offset="1" stop-color="${PET[2]}"/></radialGradient><clipPath id="cl"><rect width="${W}" height="${H}" rx="23"/></clipPath></defs>
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="23" fill="url(#bg)" stroke="${P.edge}" stroke-opacity="${P.edgeOp}" stroke-width="2"/>
<text x="32" y="36"><tspan font-size="15" font-weight="700" fill="${P.ink}">Contributions</tspan><tspan dx="10" font-size="13" fill="${P.sub}">${cal.totalContributions} this year · ${days} active days</tspan></text>
${months}${dayLabels}${cells}${legend}
<g clip-path="url(#cl)">${fallingPetals(W, H)}</g>
</svg>`;
}

// Streak card: a moon that waxes from new to full as the current streak grows (full at 14 days).
const FULL_AT = 14;
const fmt = d => { const [y, m, dd] = d.split('-').map(Number); return `${MONTHS[m - 1]} ${dd}`; };
function streakStats(u) {
  const days = u.contributionsCollection.contributionCalendar.weeks.flatMap(w => w.contributionDays).filter(d => d.date);
  // Current streak: today counts if it has contributions; an empty today doesn't break it yet.
  let i = days.length - 1;
  if (i >= 0 && days[i].contributionCount === 0) i--;
  let cur = 0; const curEnd = i;
  while (i >= 0 && days[i].contributionCount > 0) { cur++; i--; }
  const curStart = cur ? days[curEnd - cur + 1].date : null;
  let best = 0, bestEnd = -1, run = 0;
  days.forEach((d, k) => { run = d.contributionCount > 0 ? run + 1 : 0; if (run > best) { best = run; bestEnd = k; } });
  const top = days.reduce((a, d) => (d.contributionCount > a.contributionCount ? d : a), { contributionCount: 0, date: null });
  return { cur, curStart, best, bestStart: best ? days[bestEnd - best + 1].date : null, bestEndDate: best ? days[bestEnd].date : null, top };
}
function litPath(cx, cy, r, f) {
  const rx = (r * Math.abs(1 - 2 * f)).toFixed(2);
  return `M${cx} ${cy - r}A${r} ${r} 0 0 1 ${cx} ${cy + r}A${rx} ${r} 0 0 ${f < .5 ? 0 : 1} ${cx} ${cy - r}Z`;
}
function streakCard(u, dark) {
  const S = streakStats(u);
  const f = Math.min(S.cur, FULL_AT) / FULL_AT;
  const phase = S.cur === 0 ? 'New moon' : f >= 1 ? 'Full moon' : f < .45 ? 'Waxing crescent' : f < .58 ? 'First quarter' : 'Waxing gibbous';
  const P = dark
    ? { bg: ['#0C1433', '#16204A'], edge: '#FFFFFF', edgeOp: '.10', ink: '#F4F3FF', sub: '#B8BEDF', acc: '#F6A9C8', dim: '#1F2A5C', rim: '#8C95D6', moon: ['#FFFFFF', '#E9ECFA', '#B9C0DE'], glow: '#C9D2FF', pet: ['#FFE3EE', '#F49AC0', '#D9709F'], line: '#FFFFFF', lineOp: '.08' }
    : { bg: ['#FBFAFF', '#F1F0FA'], edge: '#DEDCF0', edgeOp: '1', ink: '#252B5C', sub: '#6A6F99', acc: '#C2588F', dim: '#4B4F8F', rim: '#8C86C4', moon: ['#FFFFFF', '#FBF6FF', '#D8D2EE'], glow: '#B9A8E6', pet: ['#FFF0F5', '#F7A8C6', '#E27AA6'], line: '#DEDCF0', lineOp: '1' };
  const W = 900, H = 118, cx = 74, cy = 59, r = 30;
  const steps = 14;
  const vals = Array.from({ length: steps + 1 }, (_, k) => litPath(cx, cy, r, f * k / steps)).join(';');
  const curLine = S.cur === 0 ? 'Your next contribution starts a new one' : `${phase} · since ${fmt(S.curStart)}`;
  const petal = 'M0 -8.5C4.5 -7 6 1.5 2.2 7.5C1.2 6.2 -.6 6.4 -1.2 8C-5.8 3 -4.8 -6.5 0 -8.5Z';
  const petals = [[240, 13, 0, .8], [560, 17, 6, .6], [820, 15, 11, .7]].map(([x, d, b, s]) =>
    `<g opacity=".75"><animateMotion path="M${x} -12 C${x + 40} 40 ${x - 30} 80 ${x + 50} ${H + 12}" dur="${d}s" begin="-${b}s" repeatCount="indefinite"/><g><animateTransform attributeName="transform" type="rotate" values="0;240" dur="${d}s" begin="-${b}s" repeatCount="indefinite"/><path d="${petal}" transform="scale(${s})" fill="url(#pet)"/></g></g>`).join('');
  const stars = [[28, 22, 3.1, 0], [122, 26, 4.2, 1.3], [118, 94, 3.6, 2.2], [30, 92, 4.8, .7]].map(([x, y, d, b]) =>
    `<circle cx="${x}" cy="${y}" r="1" fill="${P.glow}"><animate attributeName="opacity" values=".9;.15;.9" dur="${d}s" begin="-${b}s" repeatCount="indefinite"/></circle>`).join('');
  const block = (x, label, big, small, accent) => `<text x="${x}" y="38" font-size="12" font-weight="600" letter-spacing=".4" fill="${P.sub}">${label}</text>`
    + `<text x="${x}" y="70" font-size="28" font-weight="800" letter-spacing="-.6" fill="${accent ? P.acc : P.ink}">${big}</text>`
    + `<text x="${x}" y="92" font-size="12.5" fill="${P.sub}">${small}</text>`;
  const days = n => `${n} day${n === 1 ? '' : 's'}`;
  const label = `Current streak ${days(S.cur)} (${phase}). Longest streak ${days(S.best)}. Best day ${S.top.contributionCount} contributions.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
<style>text{font-family:${FONT}}</style>
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P.bg[0]}"/><stop offset="1" stop-color="${P.bg[1]}"/></linearGradient>
<radialGradient id="mn" cx=".38" cy=".34" r=".75"><stop offset="0" stop-color="${P.moon[0]}"/><stop offset=".55" stop-color="${P.moon[1]}"/><stop offset="1" stop-color="${P.moon[2]}"/></radialGradient>
<radialGradient id="gl"><stop offset="0" stop-color="${P.glow}" stop-opacity=".55"/><stop offset=".4" stop-color="#F3C6E0" stop-opacity=".16"/><stop offset="1" stop-color="#F3C6E0" stop-opacity="0"/></radialGradient>
<radialGradient id="pet" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="${P.pet[0]}"/><stop offset=".6" stop-color="${P.pet[1]}"/><stop offset="1" stop-color="${P.pet[2]}"/></radialGradient>
<clipPath id="cl"><rect width="${W}" height="${H}" rx="23"/></clipPath></defs>
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="23" fill="url(#bg)" stroke="${P.edge}" stroke-opacity="${P.edgeOp}" stroke-width="2"/>
<g clip-path="url(#cl)">${petals}</g>
<circle cx="${cx}" cy="${cy}" r="${r * (2 + f * 1.6)}" fill="url(#gl)" opacity="${(.35 + f * .65).toFixed(2)}"><animate attributeName="opacity" values="${(.35 + f * .65).toFixed(2)};${(.2 + f * .45).toFixed(2)};${(.35 + f * .65).toFixed(2)}" dur="6s" repeatCount="indefinite"/></circle>
${stars}
<circle cx="${cx}" cy="${cy}" r="${r}" fill="${P.dim}" stroke="${P.rim}" stroke-opacity=".6" stroke-width="1.2"/>
<path d="${litPath(cx, cy, r, f)}" fill="url(#mn)">${f > 0 ? `<animate attributeName="d" values="${vals}" dur="2.4s" calcMode="spline" keySplines="${Array(steps).fill('.4 0 .6 1').join(';')}" fill="freeze"/>` : ''}</path>
${block(134, 'CURRENT STREAK', days(S.cur), curLine, true)}
<rect x="452" y="28" width="1" height="64" fill="${P.line}" fill-opacity="${P.lineOp}"/>
${block(480, 'LONGEST STREAK', days(S.best), S.best ? (S.best === 1 ? fmt(S.bestStart) : `${fmt(S.bestStart)} – ${fmt(S.bestEndDate)}`) : 'Still to come', false)}
<rect x="676" y="28" width="1" height="64" fill="${P.line}" fill-opacity="${P.lineOp}"/>
${block(704, 'BEST DAY', `${S.top.contributionCount}`, S.top.date ? `contributions on ${fmt(S.top.date)}` : 'Still to come', false)}
</svg>`;
}

const user = process.env.STATS_MOCK ? JSON.parse((await import('node:fs')).readFileSync(process.env.STATS_MOCK, 'utf8')) : await load();
mkdirSync(out, { recursive: true });
// One image that follows the viewer's light or dark setting by itself.
// (The GitHub mobile app mis-sizes <picture> elements, so the README uses plain <img>.)
function combine(light, dark) {
  const head = light.slice(0, light.indexOf('>', light.indexOf('<svg')) + 1);
  const inner = svg => svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>'));
  const [, W, H] = head.match(/width="(\d+)" height="(\d+)"/);
  const d = inner(dark).replace(/id="([^"]+)"/g, 'id="dk-$1"').replace(/url\(#([^)]+)\)/g, 'url(#dk-$1)');
  return `${head}<style>.dk{display:none}@media (prefers-color-scheme: dark){.lt{display:none}.dk{display:inline}}</style>`
    + `<svg class="lt" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${inner(light)}</svg>`
    + `<svg class="dk" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${d}</svg></svg>`;
}
// New file names make GitHub's image cache fetch them fresh; bump the suffix whenever a card's design changes.
const grid = combine(gridCard(user, false), gridCard(user, true));
const streak = combine(streakCard(user, false), streakCard(user, true));
for (const [name, svg] of [['contributions', grid], ['contributions-v2', grid], ['contributions-v3', grid], ['contributions-v4', grid], ['streak', streak], ['streak-v2', streak]]) writeFileSync(`${out}/${name}.svg`, svg);

console.log('Wrote the moonlit contribution grid and streak card, light and dark');
