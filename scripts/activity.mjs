// Read the same anonymous calendar a visitor sees, without access to private repositories.
import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const owner = "afzalrehman";
const day = 86400000;
const dateLabel = iso => new Date(iso).toLocaleDateString("en-GB", {
  timeZone: "UTC", day: "numeric", month: "short", year: "numeric"
});

function measure(counts) {
  let run = 0, longest = 0, total = 0, active = 0;
  for (const n of counts) {
    total += n;
    if (n) active++;
    run = n ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return { total, active, longest, current: run };
}

function calendar(html) {
  const tips = new Map();
  for (const [, id, n] of html.matchAll(/<tool-tip\b[^>]*\bfor="(contribution-day-component-[\d-]+)"[^>]*>\s*(No|[\d,]+) contributions? on /g)) {
    tips.set(id, n === "No" ? 0 : Number(n.replaceAll(",", "")));
  }
  const days = [];
  for (const [tag] of html.matchAll(/<td\b[^>]*data-date="\d{4}-\d{2}-\d{2}"[^>]*>/g)) {
    const date = tag.match(/data-date="([\d-]+)"/)[1];
    const id = tag.match(/\bid="([^"]+)"/)?.[1];
    const count = tips.get(id);
    assert(Number.isSafeInteger(count) && count >= 0, "Unknown day format");
    days.push({ date, count });
  }
  days.sort((a,b) => a.date.localeCompare(b.date));
  assert(days.length >= 365 && days.length <= 372, "Incomplete calendar");
  for (let i = 1; i < days.length; i++) {
    assert.equal(Date.parse(days[i].date) - Date.parse(days[i-1].date), day);
  }
  const expected = html.match(/([\d,]+)\s+contributions?\s+in the last year/i)?.[1];
  if (expected) assert.equal(measure(days.map(d=>d.count)).total, Number(expected.replaceAll(",","")));
  return days;
}

function render(days) {
  const {total, active, longest, current} = measure(days.map(d=>d.count));
  const recent = days.slice(-14);
  const max = Math.max(1, ...recent.map(d=>d.count));
  const stats = [["Contributions",total],["Active days",active],["Current streak",current],["Longest streak",longest]];
  const summary = stats.map(([label,n])=>label+" "+n).join(", ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="332" viewBox="0 0 1000 332" role="img">
  <title>${summary}</title>
  <defs><linearGradient id="bg" x2="1" y2=".3"><stop stop-color="#091226"/><stop offset="1" stop-color="#172449"/></linearGradient></defs>
  <rect width="1000" height="332" fill="url(#bg)" rx="20"/>
  <g font-family="Segoe UI, Arial, sans-serif" fill="#f1f5ff">
    <text x="32" y="43" font-size="22" font-weight="700">GitHub activity</text>
    <text x="968" y="43" font-size="19" fill="#beccef" text-anchor="end">${dateLabel(days[0].date)} – ${dateLabel(days.at(-1).date)}</text>
    ${stats.map(([label,n],i)=>`<g transform="translate(${32+i*239} 0)">
      <text y="94" font-size="21" fill="#c5d0ff">${label}</text>
      <text y="145" font-size="43" font-weight="700" fill="${i===2?"#66f2d6":"#f6f8ff"}">${n.toLocaleString("en-US")}${i>1?`<tspan font-size="21"> ${n===1?"day":"days"}</tspan>`:""}</text>
    </g>`).join("\n    ")}
    <path d="M32 170H968" stroke="#34476c"/>
    <text x="32" y="210" font-size="20" font-weight="600">Last 14 days</text>
    <text x="967" y="210" text-anchor="end" font-size="19" fill="#beccef">${recent.reduce((a,d)=>a+d.count,0)} contributions</text>
    ${recent.map(({date,count},i)=>`<g transform="translate(${32+i*67} 0)">
      <title>${date}: ${count}</title>
      <rect y="231" width="60" height="42" rx="8" fill="${count===0?"#253659":count===max?"#66f2d6":"#a9b6ff"}"/>
      <text x="30" y="259" font-size="21" text-anchor="middle" fill="${count?"#091226":"#97a7ce"}" font-weight="600">${count}</text>
      <text x="30" y="305" font-size="18" text-anchor="middle" fill="#c5d0ff">${date.slice(-2)}</text>
    </g>`).join("\n    ")}
  </g>
</svg>\n`;
}

assert.deepEqual(measure([2,1,0,3]), {total:6,active:3,longest:2,current:1});
assert.equal(measure([1,2,0]).current,0);
const response = await fetch("https://github.com/users/"+owner+"/contributions", {
  headers: {"Accept-Language":"en-US", "User-Agent":"afzalrehman-profile-stats"},
  signal: AbortSignal.timeout(30000)
});
assert(response.ok, "GitHub calendar unavailable: "+response.status);
const days = calendar(await response.text());
console.log(days[0].date,days.at(-1).date,measure(days.map(d=>d.count)));
await writeFile("activity.svg", render(days));
