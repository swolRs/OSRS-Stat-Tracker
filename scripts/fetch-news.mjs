// Saves the latest Old School RuneScape news posts, with a summary from each
// post's OSRS Wiki update page, into data/news.json.
//   Posts:    Jagex's news RSS feed (secure.runescape.com)
//   Summary:  the wiki page "Update:<post title>": its sections and first bullet points
// Usage: node scripts/fetch-news.mjs   (failures never break the update)

import { readFile, writeFile } from 'node:fs/promises';
import { DATA_DIR } from './store.mjs';

const RSS = 'https://secure.runescape.com/m=news/latest_news.rss?oldschool=true';
const WIKI = 'https://oldschool.runescape.wiki';
const USER_AGENT = 'osrs-stat-tracker (personal stats dashboard; github.com/swolRs/OSRS-Stat-Tracker)';
const KEEP = 40;
const RECHECK_DAYS = 21; // keep looking for a wiki page this long after a post

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function decode(s = '') {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// RSS XML -> [{ id, title, link, date, category, description, image }]
export function parseRss(xml) {
  const tag = (block, name) => {
    const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
    return m ? decode(m[1]) : '';
  };
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].map(([, b]) => {
    const link = tag(b, 'link');
    const date = Date.parse(tag(b, 'pubDate'));
    const img = b.match(/<enclosure[^>]*url="([^"]+)"/i)?.[1] || null;
    return {
      id: (tag(b, 'guid') || link).replace(/\?.*$/, ''),
      title: tag(b, 'title'),
      link,
      date: Number.isFinite(date) ? new Date(date).toISOString() : null,
      category: tag(b, 'category') || null,
      description: tag(b, 'description'),
      image: img ? decode(img) : null,
    };
  }).filter((x) => x.title && x.link);
}

// Wiki markup -> plain text.
export function plain(w = '') {
  let s = w;
  for (let i = 0; i < 4; i++) s = s.replace(/\{\{[^{}]*\}\}/g, ''); // templates, innermost first
  return decode(s
    .replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/\[\[(?:File|Image|Category):[^\]]*\]\]/gi, '')
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1')
    .replace(/\[\[([^\]]*)\]\]/g, '$1')
    .replace(/\[https?:\S+ ([^\]]*)\]/g, '$1')
    .replace(/\[https?:\S+\]/g, '')
    .replace(/'{2,}/g, ''));
}

// Summary from an update page: its section titles, opening paragraph and first bullet points.
export function summariseWikitext(text, { bullets = 6 } = {}) {
  const sections = [...text.matchAll(/^==\s*([^=].*?)\s*==\s*$/gm)].map((m) => plain(m[1]))
    .filter((h) => h && !/^(changes|references|gallery|trivia|update|poll|see also|developer.?s? note)/i.test(h));
  const notice = /\b(delayed|being extended|downtime|countdown|will begin|servers? (will|are)|maintenance|launching at)\b/i;
  const intro = text.split(/^==/m)[0].split(/\n\s*\n/).map(plain).find((p) => p.length > 40 && !notice.test(p)) || '';
  const points = [];
  for (const line of text.split('\n')) {
    if (!/^\*(?!\*)/.test(line)) continue;
    const p = plain(line.replace(/^\*+\s*/, ''));
    const lead = /:$/.test(p) || /^\d{1,2}:\d{2}\b/.test(p); // "including:" or a video timestamp
    if (!lead && p.length >= 25 && p.length <= 260 && !points.includes(p)) points.push(p);
    if (points.length >= bullets) break;
  }
  return { sections: sections.slice(0, 10), intro: intro.length > 400 ? intro.slice(0, 397).replace(/\s+\S*$/, '') + '…' : intro, points };
}

async function get(url, accept) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: accept } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
}

// Looks up "Update:<title>" for each post, 20 at a time.
async function wikiPages(titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 20) {
    const batch = titles.slice(i, i + 20);
    const q = new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', redirects: '1', prop: 'revisions',
      rvprop: 'content', rvslots: 'main', titles: batch.map((t) => `Update:${t}`).join('|'),
    });
    const j = await (await get(`${WIKI}/api.php?${q}`, 'application/json')).json();
    const back = new Map();
    for (const n of j.query?.normalized || []) back.set(n.to, n.from);
    for (const r of j.query?.redirects || []) back.set(r.to, back.get(r.from) || r.from);
    for (const p of j.query?.pages || []) {
      if (p.missing) continue;
      const asked = back.get(p.title) || p.title;
      const content = p.revisions?.[0]?.slots?.main?.content;
      if (content) out.set(asked.replace(/^Update:/, ''), { title: p.title, content });
    }
  }
  return out;
}

async function main() {
  const file = `${DATA_DIR}/news.json`;
  let old = { items: [] };
  try { old = JSON.parse(await readFile(file, 'utf8')); } catch { /* first run */ }
  const prev = new Map(old.items.map((x) => [x.id, x]));

  const posts = parseRss(await (await get(RSS, 'application/rss+xml, application/xml')).text()).slice(0, KEEP);
  const items = posts.map((p) => ({ ...prev.get(p.id), ...p }));

  // Look up wiki pages for recent posts every time (the wiki keeps editing them
  // for a while), and for older posts only until one is found.
  const recent = Date.now() - RECHECK_DAYS * 86_400_000;
  const want = items.filter((x) => !x.wiki || !x.date || Date.parse(x.date) > recent).map((x) => x.title);
  if (want.length) {
    try {
      const pages = await wikiPages(want);
      for (const x of items) {
        const pg = pages.get(x.title);
        if (pg) x.wiki = { title: pg.title, url: `${WIKI}/w/${encodeURIComponent(pg.title.replace(/ /g, '_'))}`, ...summariseWikitext(pg.content) };
      }
    } catch (err) {
      console.log(`Wiki lookup skipped: ${err.message}`);
    }
  }

  await writeFile(file, JSON.stringify({ fetched: new Date().toISOString(), source: RSS, items }, null, 1) + '\n');
  console.log(`News: ${items.length} posts, ${items.filter((x) => x.wiki).length} with a wiki summary`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => console.error('News fetch failed (site still works without it):', e.message));
}
