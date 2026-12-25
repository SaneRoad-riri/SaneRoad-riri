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

// Contribution grid: the classic GitHub squares in copper and gold, easy to read on a phone.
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
    ? { bg: ['#0F1C2E', '#132339'], edge: '#FFFFFF', edgeOp: '.10', ink: '#F3F6FB', sub: '#C9B79C', lvl: ['#1A2A40', '#5E3B1C', '#9A6130', '#D08A4C', '#F2C98A'] }
    : { bg: ['#FFFCF7', '#F8F1E6'], edge: '#EBDCC6', edgeOp: '1', ink: '#1B2A41', sub: '#5B6B82', lvl: ['#F2EADF', '#EBCB9A', '#DDA25C', '#C07A36', '#8E4F1E'] };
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
  // Little ginger cat mascot.
  const cloud = `<g transform="translate(40 ${H - 43}) scale(.6)"><g transform="translate(48 30) scale(.95)"><g class="cattilt"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F7B267"/><stop offset="1" stop-color="#EE9548"/></linearGradient></defs><g class="catearl"><path d="M-26 -2Q-28 -26 -20 -30Q-14 -30 -4 -18Z" fill="url(#cg)"/><path d="M-21 -8Q-22 -22 -18 -24Q-14 -24 -9 -17Z" fill="#FFC7B8"/></g><g class="catearr"><path d="M26 -2Q28 -26 20 -30Q14 -30 4 -18Z" fill="url(#cg)"/><path d="M21 -8Q22 -22 18 -24Q14 -24 9 -17Z" fill="#FFC7B8"/></g><path d="M-30 6C-30 -14 -16 -20 0 -20C16 -20 30 -14 30 6C30 22 17 30 0 30C-17 30 -30 22 -30 6Z" fill="url(#cg)"/><path d="M-5 -19Q-4 -13 -3 -10M5 -19Q4 -13 3 -10" stroke="#E07F33" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M-13 14C-13 8 -7 7 0 9C7 7 13 8 13 14C13 21 7 24 0 24C-7 24 -13 21 -13 14Z" fill="#FFF3E4"/><g class="blink"><ellipse cx="-11" cy="4" rx="3.6" ry="4.6" fill="#2B2230"/><ellipse cx="11" cy="4" rx="3.6" ry="4.6" fill="#2B2230"/><circle cx="-9.8" cy="2.4" r="1.3" fill="#fff"/><circle cx="12.2" cy="2.4" r="1.3" fill="#fff"/></g><path d="M-2.2 12h4.4l-2.2 2.4z" fill="#FF8FA3"/><path d="M-4 16q2 2.2 4 0q2 2.2 4 0" stroke="#2B2230" stroke-width="1.5" fill="none" stroke-linecap="round"/><ellipse cx="-19" cy="12" rx="4.5" ry="2.8" fill="#FF8FA3" opacity=".45"/><ellipse cx="19" cy="12" rx="4.5" ry="2.8" fill="#FF8FA3" opacity=".45"/></g><g class="catspark"><g transform="translate(24 -36) scale(.55)"><path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="#E9B872"/></g></g></g></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
<style>
text{font-family:${FONT}}
.on{animation:pop .6s cubic-bezier(.2,.8,.2,1.4) both;transform-box:fill-box;transform-origin:center}
@keyframes pop{from{transform:scale(0)}}
.blink{animation:blink 4.5s infinite;transform-box:fill-box;transform-origin:center}
@keyframes blink{0%,46%,52%,100%{transform:none}49%{transform:scaleY(.1)}}
@media (prefers-reduced-motion: reduce){*{animation:none!important}}
.cattilt{animation:cattilt 6s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 90%}@keyframes cattilt{0%,40%,100%{transform:none}50%{transform:rotate(-8deg)}60%{transform:rotate(-8deg)}70%{transform:none}}.catearl{animation:earl 5s ease-in-out infinite;transform-box:fill-box;transform-origin:80% 100%}@keyframes earl{0%,20%,100%{transform:none}23%{transform:rotate(-14deg)}26%{transform:none}29%{transform:rotate(-10deg)}32%{transform:none}}.catearr{animation:earr 7s ease-in-out infinite;transform-box:fill-box;transform-origin:20% 100%}@keyframes earr{0%,75%,100%{transform:none}78%{transform:rotate(14deg)}81%{transform:none}}.catspark{animation:spark 1.8s ease-in-out infinite;transform-box:fill-box;transform-origin:center}@keyframes spark{0%,100%{opacity:1;transform:none}50%{opacity:.35;transform:scale(.7) rotate(-12deg)}}.blink{animation:blink 4.5s infinite;transform-box:fill-box;transform-origin:center}@keyframes blink{0%,46%,52%,100%{transform:none}49%{transform:scaleY(.1)}}@media (prefers-reduced-motion: reduce){.cattilt,.catearl,.catearr,.catspark{animation:none!important}}
</style>
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P.bg[0]}"/><stop offset="1" stop-color="${P.bg[1]}"/></linearGradient>
<filter id="cs" x="-30%" y="-30%" width="160%" height="180%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#8E4F1E" flood-opacity=".3"/></filter></defs>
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
