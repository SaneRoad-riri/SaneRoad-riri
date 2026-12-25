// Draws the pastel stats cards for the profile README.
// Runs in GitHub Actions (see .github/workflows/profile.yml) with Node's built-in fetch.
import { mkdirSync, writeFileSync } from 'node:fs';

const login = process.env.GH_LOGIN || 'SaneRoad-riri';
const token = process.env.GITHUB_TOKEN;
const out = process.argv[2] || 'dist';

const FONT = "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Inter, Helvetica, Arial, sans-serif";
const INK = '#2A1D4D', SUB = '#5E4D86';
const BAR_COLORS = ['#B79CFF', '#F7A8D0', '#8EC5FF', '#7ED8AA', '#F5C451'];

const query = `query($login: String!) {
  user(login: $login) {
    contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { contributionCount } } } }
    repositories(ownerAffiliations: OWNER, isFork: false, first: 100, privacy: PUBLIC) {
      totalCount
      nodes { stargazerCount languages(first: 10, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name } } } }
    }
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

function card(w, h, body, label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
<style>
text{font-family:${FONT}}
.blob{animation:drift 15s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
@keyframes drift{50%{transform:translate(30px,16px) scale(1.12)}}
.ring{animation:ring 1.8s .3s cubic-bezier(.2,.8,.2,1) both}
.bar{animation:grow 1.4s .5s cubic-bezier(.2,.8,.2,1) both;transform-box:fill-box;transform-origin:left}
@keyframes grow{from{transform:scaleX(0)}}
@media (prefers-reduced-motion: reduce){*{animation:none!important}}
</style>
<defs><clipPath id="c"><rect width="${w}" height="${h}" rx="30"/></clipPath><filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="40"/></filter></defs>
<g clip-path="url(#c)"><rect width="${w}" height="${h}" fill="#F4F0FF"/>
<g filter="url(#blur)"><circle class="blob" cx="${w * .15}" cy="${h * .2}" r="${w * .4}" fill="#D9C8FF"/><circle class="blob" cx="${w * .9}" cy="${h * .9}" r="${w * .38}" fill="#FFD6EC" style="animation-delay:-5s"/></g>
<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="29" fill="#fff" fill-opacity=".5" stroke="#fff" stroke-opacity=".9" stroke-width="2"/>
${body}</g></svg>`;
}

function statsCard(u) {
  const cal = u.contributionsCollection.contributionCalendar;
  const days = cal.weeks.flatMap(w => w.contributionDays);
  // Ring: how many of the last 30 days had activity. Lines: longest streak and best day.
  const recent = days.slice(-30);
  const pct = recent.filter(d => d.contributionCount > 0).length / Math.max(1, recent.length);
  let streak = 0, run = 0;
  for (const d of days) { run = d.contributionCount > 0 ? run + 1 : 0; streak = Math.max(streak, run); }
  const bestDay = days.reduce((m, d) => Math.max(m, d.contributionCount), 0);
  const C = 2 * Math.PI * 52;
  const off = (C * (1 - pct)).toFixed(1);
  const body = `
<style>@keyframes ring{from{stroke-dashoffset:${C.toFixed(1)}}}</style>
<g transform="translate(96 85) rotate(-90)"><circle r="52" fill="none" stroke="#E0D3FF" stroke-width="14"/>
<circle class="ring" r="52" fill="none" stroke="#B79CFF" stroke-width="14" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off}"/></g>
<text x="96" y="83" text-anchor="middle" font-size="26" font-weight="800" fill="${INK}">${cal.totalContributions}</text>
<text x="96" y="103" text-anchor="middle" font-size="12" font-weight="600" fill="${SUB}">this year</text>
<text x="180" y="50" font-size="19" font-weight="700" fill="${INK}">GitHub stats</text>
<text x="180" y="82" font-size="15" fill="#3D2E66">Longest streak: ${streak} day${streak === 1 ? '' : 's'}</text>
<text x="180" y="108" font-size="15" fill="#3D2E66">${u.repositories.totalCount} public repositories</text>
<text x="180" y="134" font-size="15" fill="#3D2E66">Best day: ${bestDay} contribution${bestDay === 1 ? '' : 's'}</text>`;
  return card(440, 170, body, `GitHub stats: ${cal.totalContributions} contributions this year, longest streak ${streak} days, ring shows activity in the last 30 days, ${u.repositories.totalCount} public repositories, best day ${bestDay} contributions`);
}

function langCard(u) {
  const sizes = {};
  for (const r of u.repositories.nodes) for (const e of r.languages.edges) sizes[e.node.name] = (sizes[e.node.name] || 0) + e.size;
  const total = Object.values(sizes).reduce((a, b) => a + b, 0) || 1;
  const top = Object.entries(sizes).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const rows = top.map(([name, size], i) => {
    const p = size / total, y = 68 + i * 21;
    return `<text x="32" y="${y + 5}" font-size="13" font-weight="600" fill="${INK}">${esc(name)}</text>
<rect x="132" y="${y - 6}" width="230" height="10" rx="5" fill="#E0D3FF"/>
<rect class="bar" x="132" y="${y - 6}" width="${Math.max(10, 230 * p).toFixed(1)}" height="10" rx="5" fill="${BAR_COLORS[i]}" style="animation-delay:${(.5 + i * .1).toFixed(1)}s"/>
<text x="408" y="${y + 5}" text-anchor="end" font-size="12" font-weight="600" fill="${SUB}">${(p * 100).toFixed(0)}%</text>`;
  }).join('');
  const body = `<text x="32" y="42" font-size="19" font-weight="700" fill="${INK}">Top languages</text>${rows || `<text x="32" y="80" font-size="14" fill="${SUB}">No public code yet</text>`}`;
  return card(440, 170, body, 'Top languages: ' + top.map(([n, s]) => `${n} ${(s / total * 100).toFixed(0)}%`).join(', '));
}

// Starry night sky: one star per day, brighter and bigger on busier days.
const SPARK = 'M12 0l3 9 9 3-9 3-3 9-3-9-9-3 9-3z';
function skyCard(u, dark) {
  const cal = u.contributionsCollection.contributionCalendar;
  const weeks = cal.weeks;
  const all = weeks.flatMap(w => w.contributionDays.map(d => d.contributionCount));
  // Levels by rank among the active days, so a quiet year still sparkles.
  const active = all.filter(c => c > 0).sort((a, b) => a - b);
  const q = f => active[Math.floor((active.length - 1) * f)] ?? 0;
  const [q1, q2, q3] = [q(.25), q(.5), q(.75)];
  const lv = c => (c === 0 ? 0 : c <= q1 ? 1 : c <= q2 ? 2 : c <= q3 ? 3 : 4);
  const W = 900, H = 230, x0 = 44, dx = (W - 120) / Math.max(1, weeks.length - 1), y0 = 66, dy = 18;
  const sky = dark ? ['#140E2B', '#2A1B52', '#3A2260'] : ['#9F86E6', '#C9A3E8', '#F2B8D6'];
  const ink = dark ? '#F4EEFF' : '#FFFFFF', sub = dark ? '#C9B8F0' : '#FFF6FB';
  const colors = ['#FFFFFF', '#FFFFFF', '#FFD6EC', '#FFF1C9', '#FFE38A'];
  let stars = '', best = null, n = 0, streak = 0, run = 0;
  for (const c of all) { run = c > 0 ? run + 1 : 0; streak = Math.max(streak, run); }
  weeks.forEach((w, wi) => w.contributionDays.forEach((d, di) => {
    const x = x0 + wi * dx, y = y0 + di * dy, l = lv(d.contributionCount);
    const delay = ((wi * 7 + di) * 0.37 % 4).toFixed(2);
    if (l === 0) stars += `<circle cx="${x.toFixed(1)}" cy="${y}" r="1.3" fill="${ink}" opacity=".3"/>`;
    else {
      const s = [0, 10, 12, 15, 19][l];
      stars += `<g transform="translate(${(x - s / 2).toFixed(1)} ${y - s / 2})"><g class="tw" style="animation-delay:${delay}s"><path transform="scale(${(s / 24).toFixed(3)})" d="${SPARK}" fill="${colors[l]}"/></g></g>`;
      n++;
    }
    if (!best || d.contributionCount > best.c) best = { c: d.contributionCount, x, y };
  }));
  const label = `Contributions as a starry sky: ${cal.totalContributions} contributions this year, longest streak ${streak} days, ${n} starry days`;
  const body = `
<defs><linearGradient id="sky" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset=".55" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[2]}"/></linearGradient>
<radialGradient id="moon"><stop offset="0" stop-color="#FFF6D8"/><stop offset="1" stop-color="#FFE7A8"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<circle cx="${W - 60}" cy="38" r="16" fill="url(#moon)"/><circle cx="${W - 52}" cy="33" r="14" fill="${sky[1]}"/>
<text x="44" y="42" font-size="19" font-weight="700" fill="${ink}">Contributions</text>
<text x="190" y="42" font-size="14" fill="${sub}">${cal.totalContributions} this year · longest streak ${streak} day${streak === 1 ? '' : 's'} · every star is a day I coded</text>
${stars}
<g transform="translate(${best ? best.x : 0} ${best ? best.y : 0})"><g class="shoot"><line x1="-60" y1="-20" x2="0" y2="0" stroke="#FFE38A" stroke-width="2.4" stroke-linecap="round"/></g></g>
<g class="glide"><g transform="translate(0 ${H - 38}) scale(.5)"><ellipse cx="48" cy="38" rx="44" ry="19" fill="#fff"/><circle cx="32" cy="27" r="19" fill="#fff"/><circle cx="58" cy="22" r="22" fill="#fff"/><g class="blink"><circle cx="39" cy="36" r="3" fill="#2A1D4E"/><circle cx="57" cy="36" r="3" fill="#2A1D4E"/></g><path d="M44 42q4 4 8 0" stroke="#2A1D4E" stroke-width="2.4" fill="none" stroke-linecap="round"/><ellipse cx="31" cy="42" rx="5" ry="3" fill="#FFC2DF"/><ellipse cx="65" cy="42" rx="5" ry="3" fill="#FFC2DF"/></g></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
<style>
text{font-family:${FONT}}
.tw{animation:tw 3.2s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
@keyframes tw{50%{opacity:.35;transform:scale(.6) rotate(45deg)}}
.shoot{animation:shoot 6s ease-in infinite;opacity:0}
@keyframes shoot{0%{opacity:0;transform:translate(-200px,-70px)}4%{opacity:1}16%{opacity:0;transform:translate(0,0)}100%{opacity:0}}
.glide{animation:glide 26s linear infinite}
@keyframes glide{from{transform:translateX(-80px)}to{transform:translateX(${W + 20}px)}}
.blink{animation:blink 4.5s infinite;transform-box:fill-box;transform-origin:center}
@keyframes blink{0%,46%,52%,100%{transform:none}49%{transform:scaleY(.1)}}
@media (prefers-reduced-motion: reduce){*{animation:none!important}.shoot{opacity:0}}
</style>
<defs><clipPath id="c"><rect width="${W}" height="${H}" rx="30"/></clipPath></defs>
<g clip-path="url(#c)">${body}</g></svg>`;
}

// Dark versions for GitHub's dark theme: same cards with a night palette.
const DARK = [['#F4F0FF', '#17122B'], ['fill="#fff" fill-opacity=".5"', 'fill="#2A2147" fill-opacity=".6"'],
  ['stroke-opacity=".9"', 'stroke-opacity=".14"'], ['#2A1D4D', '#F4EEFF'], ['#5E4D86', '#C9B8F0'], ['#3D2E66', '#DCD0FF'],
  ['#E0D3FF', '#3B2D6B'], ['#D9C8FF', '#5B3FA8'], ['#FFD6EC', '#8A3E7A'], ['<g filter="url(#blur)">', '<g filter="url(#blur)" opacity=".5">']];
const toDark = svg => DARK.reduce((s, [a, b]) => s.split(a).join(b), svg);

const user = await load();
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
writeFileSync(`${out}/contributions.svg`, combine(skyCard(user, false), skyCard(user, true)));

console.log('Wrote sky, stats and languages cards, light and dark');
