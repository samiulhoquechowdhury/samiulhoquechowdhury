// Draws assets/activity.svg and assets/activity-mobile.svg from your GitHub contributions.
// No dependencies. Run by .github/workflows/activity.yml.
import { readFileSync, writeFileSync } from "node:fs";

const font = JSON.parse(readFileSync(new URL("./glyphs.json", import.meta.url)));
const out = (name) => new URL(`../assets/${name}`, import.meta.url);
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

async function load() {
  if (process.argv[2]) return JSON.parse(readFileSync(process.argv[2])); // local test data
  const { GITHUB_TOKEN, GITHUB_REPOSITORY_OWNER: login } = process.env;
  const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{
    totalContributions weeks{contributionDays{date contributionCount weekday}}}}}}`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, "User-Agent": login },
    body: JSON.stringify({ query, variables: { login } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
  return json.data.user.contributionsCollection.contributionCalendar;
}

function text(str, x, y, size, fill, anchor = "start") {
  const k = size / font.upm;
  const glyphs = [...str].map((c) => font.g[c]);
  const width = glyphs.reduce((w, g) => w + g[0], 0);
  let pen = anchor === "end" ? -width : 0;
  const body = glyphs
    .map(([adv, d]) => {
      const p = d ? `<path transform="translate(${pen})" d="${d}"/>` : "";
      pen += adv;
      return p;
    })
    .join("");
  return `<g fill="${fill}" transform="translate(${x} ${y}) scale(${k} ${-k})">${body}</g>`;
}

function streaks(days) {
  let run = 0, longest = 0;
  for (const d of days) longest = Math.max(longest, (run = d.contributionCount ? run + 1 : 0));
  // Today may still be empty, so an unfinished day does not end the streak.
  let i = days.length - 1, current = 0;
  if (days[i] && !days[i].contributionCount) i--;
  while (i >= 0 && days[i--].contributionCount) current++;
  return { longest, current };
}

const plural = (n) => `${n} ${n === 1 ? "day" : "days"}`;

function draw(cal, { W, weeks: count, size }) {
  const weeks = cal.weeks.slice(-count);
  const days = cal.weeks.flatMap((w) => w.contributionDays);
  const counts = days.map((d) => d.contributionCount).filter(Boolean).sort((a, b) => a - b);
  const level = (n) => {
    if (!n) return 0;
    const rank = counts.filter((c) => c < n).length / counts.length;
    return rank > 0.93 ? 4 : rank > 0.65 ? 3 : rank > 0.3 ? 2 : 1;
  };
  const R = [1.4, 3.2, 4.8, 6.2, 7.4];
  const C = ["#26436E", "#1F63C4", "#3E93FF", "#A9D3FF", "#FFD29C"];
  const pad = 40, step = (W - pad * 2) / (weeks.length - 1), top = size * 4.6, row = 21;
  const H = Math.round(top + row * 6 + 34);
  const { longest, current } = streaks(days);

  let dots = "", labels = "", last = -1, lastX = -99;
  weeks.forEach((w, i) => {
    const x = +(pad + i * step).toFixed(1);
    const m = +w.contributionDays[0].date.slice(5, 7) - 1;
    if (m !== last) {
      if (i && x - lastX > size * 2.4 && x < W - pad - size * 1.5) {
        labels += text(MONTHS[m], x - 5, top - 24, size * 0.72, "#7F9CC4");
        lastX = x;
      }
      last = m;
    }
    dots += `<g class="w" style="animation-delay:${(i * 0.11 - 12).toFixed(2)}s">`;
    for (const d of w.contributionDays) {
      const l = level(d.contributionCount);
      dots += `<circle cx="${x}" cy="${top + d.weekday * row}" r="${R[l]}" fill="${C[l]}"/>`;
    }
    dots += "</g>";
  });

  const total = cal.pending ? "Waiting for the first update" : `${cal.totalContributions.toLocaleString("en-US")} contributions in the last year`;
  const side = cal.pending ? "" : W > 800 ? `Current streak ${plural(current)}, longest ${plural(longest)}` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" fill="none" role="img" aria-label="${side ? `${total}. ${side}` : total}">
<style>.w{opacity:.7;animation:w 12s ease-out infinite}@keyframes w{0%,24%,100%{opacity:.7}4%{opacity:1}}@media (prefers-reduced-motion:reduce){.w{animation:none;opacity:1}}</style>
<defs><radialGradient id="b" cx=".5" cy="1.2" r="1.1"><stop stop-color="#06183A"/><stop offset="1" stop-color="#02050D"/></radialGradient></defs>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="13.5" fill="url(#b)" stroke="#6FB2FF" stroke-opacity=".16"/>
${text(total, pad - 6, size * 2.1, size, "#FFFFFF")}${text(side, W - pad + 6, size * 2.1, size * 0.85, "#A9BFDD", "end")}${labels}${dots}</svg>`;
}

const cal = await load();
writeFileSync(out("activity.svg"), draw(cal, { W: 1200, weeks: 53, size: 23 }));
writeFileSync(out("activity-mobile.svg"), draw(cal, { W: 600, weeks: 26, size: 24 }));
