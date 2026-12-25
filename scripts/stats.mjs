// Draws the pastel contribution grid for the profile README.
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

// Pastel contribution grid: the classic GitHub squares in soft purples, easy to read on a phone.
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
  let streak = 0, run = 0;
  for (const c of all) { run = c > 0 ? run + 1 : 0; streak = Math.max(streak, run); }
  const days = active.length;
  const W = 900, x0 = 80, pitch = 15, size = 12, y0 = 92;
  const H = y0 + 7 * pitch + 50;
  const P = dark
    ? { bg: ['#211938', '#2B1F4A'], edge: '#FFFFFF', edgeOp: '.10', ink: '#F4EEFF', sub: '#C9B8F0', lvl: ['#2F2654', '#4B3889', '#6E4FC4', '#9A78F2', '#D2B8FF'] }
    : { bg: ['#FBF8FF', '#FFF5FB'], edge: '#E6DAFF', edgeOp: '1', ink: '#2A1D4D', sub: '#6A5A92', lvl: ['#EEE8FA', '#DCC9FF', '#BE9CF7', '#9C73EC', '#7445D2'] };
  let cells = '', months = '', lastMonth = -1;
  weeks.forEach((w, wi) => {
    const x = x0 + wi * pitch;
    const first = w.contributionDays[0];
    if (first && first.date) {
      const m = Number(first.date.slice(5, 7)) - 1;
      if (m !== lastMonth && wi < weeks.length - 2) { if (lastMonth !== -1 || first.date.slice(8) <= '07') months += `<text x="${x}" y="${y0 - 10}" font-size="15" fill="${P.sub}">${MONTHS[m]}</text>`; lastMonth = m; }
    }
    // The first week can start mid-week, so place each day by its weekday.
    const startRow = first && first.date ? new Date(first.date + 'T00:00:00Z').getUTCDay() : 0;
    w.contributionDays.forEach((d, i) => {
      const row = d.date ? new Date(d.date + 'T00:00:00Z').getUTCDay() : startRow + i;
      const l = lv(d.contributionCount);
      const delay = (wi * 0.018).toFixed(2);
      cells += `<rect class="${l ? 'c on' : 'c'}" style="animation-delay:${delay}s" x="${x}" y="${y0 + row * pitch}" width="${size}" height="${size}" rx="3" fill="${P.lvl[l]}"><title>${esc(d.date || '')}: ${d.contributionCount} contribution${d.contributionCount === 1 ? '' : 's'}</title></rect>`;
    });
  });
  const dayLabels = [[1, 'Mon'], [3, 'Wed'], [5, 'Fri']].map(([r, t]) => `<text x="${x0 - 10}" y="${y0 + r * pitch + 10}" text-anchor="end" font-size="14" fill="${P.sub}">${t}</text>`).join('');
  const lx = W - 92 - 5 * pitch;
  const legend = `<text x="${lx - 10}" y="${H - 23}" text-anchor="end" font-size="14" fill="${P.sub}">Less</text>`
    + P.lvl.map((c, i) => `<rect x="${lx + i * pitch}" y="${H - 34}" width="${size}" height="${size}" rx="3" fill="${c}"/>`).join('')
    + `<text x="${lx + 5 * pitch + 6}" y="${H - 23}" font-size="14" fill="${P.sub}">More</text>`;
  const label = `Contribution graph: ${cal.totalContributions} contributions this year, ${days} active days, longest streak ${streak} day${streak === 1 ? '' : 's'}`;
  const cloud = `<g class="peek"><g transform="translate(40 ${H - 46}) scale(.42)"><ellipse cx="48" cy="38" rx="44" ry="19" fill="#fff"/><circle cx="32" cy="27" r="19" fill="#fff"/><circle cx="58" cy="22" r="22" fill="#fff"/><g class="blink"><circle cx="39" cy="36" r="3" fill="#2A1D4E"/><circle cx="57" cy="36" r="3" fill="#2A1D4E"/></g><path d="M44 42q4 4 8 0" stroke="#2A1D4E" stroke-width="2.4" fill="none" stroke-linecap="round"/><ellipse cx="31" cy="42" rx="5" ry="3" fill="#FFC2DF"/><ellipse cx="65" cy="42" rx="5" ry="3" fill="#FFC2DF"/></g></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
<style>
text{font-family:${FONT}}
.on{animation:pop .6s cubic-bezier(.2,.8,.2,1.4) both;transform-box:fill-box;transform-origin:center}
@keyframes pop{from{transform:scale(0)}}
.blink{animation:blink 4.5s infinite;transform-box:fill-box;transform-origin:center}
@keyframes blink{0%,46%,52%,100%{transform:none}49%{transform:scaleY(.1)}}
.peek{animation:bob 5s ease-in-out infinite}
@keyframes bob{50%{transform:translateY(-3px)}}
@media (prefers-reduced-motion: reduce){*{animation:none!important}}
</style>
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P.bg[0]}"/><stop offset="1" stop-color="${P.bg[1]}"/></linearGradient>
<filter id="cs" x="-30%" y="-30%" width="160%" height="180%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#7C5CC4" flood-opacity=".35"/></filter></defs>
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="28" fill="url(#bg)" stroke="${P.edge}" stroke-opacity="${P.edgeOp}" stroke-width="2"/>
<text x="44" y="48" font-size="22" font-weight="700" fill="${P.ink}">Contributions</text>
<text x="202" y="48" font-size="16" fill="${P.sub}">${cal.totalContributions} this year · ${days} active days · longest streak ${streak} day${streak === 1 ? '' : 's'}</text>
${months}${dayLabels}${cells}${legend}
<g filter="url(#cs)">${cloud}</g></svg>`;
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
writeFileSync(`${out}/contributions.svg`, combine(gridCard(user, false), gridCard(user, true)));

console.log('Wrote the pastel contribution grid, light and dark');
