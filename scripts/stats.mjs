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
  const active = days.filter(d => d.contributionCount > 0).length;
  const pct = days.length ? active / days.length : 0;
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
<text x="180" y="82" font-size="15" fill="#3D2E66">Active on ${active} of the last ${days.length} days</text>
<text x="180" y="108" font-size="15" fill="#3D2E66">${u.repositories.totalCount} public repositories</text>
<text x="180" y="134" font-size="15" fill="#3D2E66">Best day: ${bestDay} contribution${bestDay === 1 ? '' : 's'}</text>`;
  return card(440, 170, body, `GitHub stats: ${cal.totalContributions} contributions this year, active on ${active} days, ${u.repositories.totalCount} public repositories, best day ${bestDay} contributions`);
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

// Dark versions for GitHub's dark theme: same cards with a night palette.
const DARK = [['#F4F0FF', '#17122B'], ['fill="#fff" fill-opacity=".5"', 'fill="#2A2147" fill-opacity=".6"'],
  ['stroke-opacity=".9"', 'stroke-opacity=".14"'], ['#2A1D4D', '#F4EEFF'], ['#5E4D86', '#C9B8F0'], ['#3D2E66', '#DCD0FF'],
  ['#E0D3FF', '#3B2D6B'], ['#D9C8FF', '#5B3FA8'], ['#FFD6EC', '#8A3E7A'], ['<g filter="url(#blur)">', '<g filter="url(#blur)" opacity=".5">']];
const toDark = svg => DARK.reduce((s, [a, b]) => s.split(a).join(b), svg);

const user = await load();
mkdirSync(out, { recursive: true });
for (const [name, svg] of [['stats', statsCard(user)], ['languages', langCard(user)]]) {
  writeFileSync(`${out}/${name}.svg`, svg);
  writeFileSync(`${out}/${name}-dark.svg`, toDark(svg));
}
console.log('Wrote stats and languages cards, light and dark');
