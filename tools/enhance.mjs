// Idempotent SEO post-processor for the static pages in site/_pages.
// Run from repo root: node tools/enhance.mjs
// Adds: JSON-LD, Open Graph / Twitter, breadcrumbs, related-material blocks,
// /materials hub, calculator page, noindex for stub pages, sitemap refresh.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { EXTRA } from './content.mjs';
import { toolPageMain } from './tool.mjs';

const BASE = 'https://prophotopro.ru';
const SITE = 'Про фото PRO';
const TOOL_URL = '/instrumenty/kalkulyator-ekspozicii';
const MAT_URL = '/materials';
const CSS_V = '20261119-seo';

let conf = fs.readFileSync('nginx.conf', 'utf8');
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = s => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const strip = h => h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- load pages ----------
const reLoc = /^location = "([^"]+)" \{ try_files (\/_pages\/[0-9a-f]+\.html) =404; \}$/gm;
let pages = [...conf.matchAll(reLoc)].map(([, url, file]) => ({ url, file }));

function addPage(url, html) {
  const hash = crypto.createHash('sha256').update('prophotopro:' + url).digest('hex');
  const file = `/_pages/${hash}.html`;
  fs.writeFileSync('site' + file, html);
  const line = `location = "${url}" { try_files ${file} =404; }`;
  if (!conf.includes(`location = "${url}" {`)) {
    const anchor = conf.match(/^location = "\/" \{[^\n]*\n/m)[0];
    conf = conf.replace(anchor, anchor + line + '\n');
    pages.push({ url, file });
  }
}

// ---------- resolvable image set ----------
const imgLocs = new Set([...conf.matchAll(/^location = "([^"]+\.(?:jpe?g|png|gif|webp|svg))" \{/gm)].map(m => m[1]));
const imgOk = src => {
  if (!src || /loading\.gif|wp-postratings/.test(src)) return false;
  if (src.startsWith('/assets/')) return fs.existsSync('site' + src);
  if (src.startsWith('/')) return imgLocs.has(decodeURI(src)) || imgLocs.has(src) || fs.existsSync('site' + src);
  return false;
};

// ---------- template pieces from the home page ----------
const homeP = pages.find(p => p.url === '/');
const homeHtml = fs.readFileSync('site' + homeP.file, 'utf8');
const shellHead = homeHtml.slice(0, homeHtml.indexOf('<main id="main">'));
const shellTail = homeHtml.slice(homeHtml.indexOf('</main>') + 7);

const setMeta = (html, { title, desc, canon }) => {
  if (title) html = html.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(title)}</title>`);
  if (desc) html = html.replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${esc(desc)}">`);
  if (canon) html = html.replace(/<link rel="canonical" href="[^"]*">/, () => `<link rel="canonical" href="${BASE}${canon}">`);
  return html;
};

// ---------- create new pages (calculator, materials hub) ----------
{
  const t = toolPageMain({ TOOL_URL });
  let html = shellHead + `<main id="main">${t.main}</main>` + shellTail;
  html = setMeta(html, { title: t.title, desc: t.desc, canon: TOOL_URL });
  addPage(TOOL_URL, html);
  let h2 = shellHead + `<main id="main" data-pagefind-ignore><h1>Все материалы сайта</h1><!--MATERIALS--></main>` + shellTail;
  h2 = setMeta(h2, { title: 'Все материалы — каталог статей и уроков по фотографии', desc: 'Полный каталог материалов сайта «Про фото PRO»: уроки фотографии и Photoshop, идеи фотосессий, советы по съёмке и технике, разбор приёмов.', canon: MAT_URL });
  addPage(MAT_URL, h2);
}

// ---------- parse all pages ----------
const clean = html => html
  .replace(/<div>\s*Вы можете поддержать наш проект[\s\S]*?уроками!\s*<\/div>/g, '')
  .replace(/<div id="post-ratings-\d+-loading">[\s\S]*?<\/div>/g, '')
  .replace(/<img src="\/wp-content\/plugins\/wp-postratings\/images\/loading\.gif"[^>]*>\s*Загрузка\.\.\./g, '')
  .replace(/<!--seo-->[\s\S]*?<!--\/seo-->/g, '')
  .replace(/<!--rel-->[\s\S]*?<!--\/rel-->/g, '')
  .replace(/<!--ext-->[\s\S]*?<!--\/ext-->/g, '')
  .replace(/<!--lead-->[\s\S]*?<!--\/lead-->/g, '')
  .replace(/<div class="breadcrumbs"[\s\S]*?<\/div>/g, '');

const M = new Map();
for (const p of pages) {
  p.html = clean(fs.readFileSync('site' + p.file, 'utf8'));
  const main = (p.html.match(/<main[^>]*>([\s\S]*?)<\/main>/) || [])[1] || '';
  p.main = main;
  p.h1 = unesc(strip((main.match(/<h1>([\s\S]*?)<\/h1>/) || [])[1] || ''));
  p.words = strip(main).split(' ').filter(Boolean).length;
  p.isCards = main.includes('class="cards"');
  p.isArticle = /<article(?: class="entry")?>/.test(main) && !p.isCards;
  p.isPost = /^\/archives\/\d+$/.test(p.url) && p.isArticle;
  p.isAction = /^\/actions\/\d+$/.test(p.url) && p.isArticle;
  const imgs = [...main.matchAll(/<img[^>]+src="([^"]+)"/g)].map(m => m[1]).filter(imgOk);
  p.img = imgs[0] || null;
  M.set(p.url, p);
}

// ---------- rubric model from listing pages ----------
const cats = [];
for (const p of pages) {
  if (!p.isCards) continue;
  if (!/^\/archives\/category\//.test(p.url) || /\/page\/\d+$/.test(p.url)) continue;
  const items = [...p.main.matchAll(/<h2><a href="(\/archives\/\d+)"/g)].map(m => m[1]);
  // follow pagination pages
  for (const q of pages) if (q.url.startsWith(p.url + '/page/')) for (const m of q.main.matchAll(/<h2><a href="(\/archives\/\d+)"/g)) items.push(m[1]);
  cats.push({ url: p.url, name: p.h1, items: [...new Set(items)] });
}
const GENERIC = new Set(['/archives/category/11', '/archives/category/9', '/archives/category/14', '/archives/category/uroki', '/archives/category/uroki-3', '/archives/category/10', '/archives/category/15']);
const catsOf = new Map();
for (const c of cats) for (const u of c.items) { if (!catsOf.has(u)) catsOf.set(u, []); catsOf.get(u).push(c); }
const primary = u => {
  const cs = (catsOf.get(u) || []).filter(c => c.items.length >= 3);
  if (!cs.length) return null;
  const spec = cs.filter(c => !GENERIC.has(c.url));
  const pool = spec.length ? spec : cs;
  return pool.sort((a, b) => a.items.length - b.items.length || b.url.length - a.url.length)[0];
};

// ---------- indexability ----------
for (const p of pages) {
  p.noindex = (p.isPost || p.isAction) && p.words < 60 && !EXTRA[p.url];
}
const posts = pages.filter(p => p.isPost && !p.noindex && p.url !== '/archives/1964');

// ---------- related ----------
const stem = s => s.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9 ]/g, ' ').split(/\s+/).filter(w => w.length >= 4).map(w => w.slice(0, 5));
const STOP = new Set(['как', 'что', 'фото', 'фотог', 'снимк', 'съемк', 'своих']);
const tw = new Map(posts.map(p => [p.url, new Set(stem(p.h1).filter(w => !STOP.has(w)))]));
const POPULAR = ['/archives/1915', '/archives/2209', '/archives/1385', '/archives/3787', '/archives/4008', '/archives/9805'];
function relatedFor(p) {
  const mine = new Set((catsOf.get(p.url) || []).map(c => c.url));
  const scored = [];
  for (const q of posts) {
    if (q.url === p.url) continue;
    let s = 0;
    for (const c of catsOf.get(q.url) || []) if (mine.has(c.url)) s += 1 / Math.log(c.items.length + 2);
    for (const w of tw.get(p.url) || []) if (tw.get(q.url).has(w)) s += 1.5;
    if (s > 0) scored.push([s, q]);
  }
  scored.sort((a, b) => b[0] - a[0] || a[1].url.localeCompare(b[1].url));
  const out = scored.slice(0, 5).map(x => x[1]);
  for (const u of POPULAR) { if (out.length >= 5) break; const q = M.get(u); if (q && q.url !== p.url && !out.includes(q) && !q.noindex) out.push(q); }
  return out;
}

// ---------- helpers ----------
const jsonld = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const abs = u => (u.startsWith('http') ? u : BASE + u);
const trimDesc = (t, n = 165) => {
  t = t.replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n - 5);
  return cut.replace(/\s+\S*$/, '').replace(/[\s,.;:–—-]+$/, '') + '…';
};
const fixTitle = t => {
  t = unesc(t);
  return t.length > 70 ? t.replace(new RegExp(`\\s+[—-]\\s+${SITE}$`), '') : t;
};
const faqLd = faq => ({ '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });

const stats = { desc: 0, title: 0, noindex: 0, related: 0, cardsImg: 0 };

// ---------- per-page rewrite ----------
for (const p of pages) {
  let h = p.html;
  const isHome = p.url === '/';
  const isTool = p.url === TOOL_URL;
  const isMat = p.url === MAT_URL;
  const ex = EXTRA[p.url];

  // junk from the old WordPress theme
  h = h.replace(/<div>\s*Вы можете поддержать наш проект[\s\S]*?уроками!\s*<\/div>/g, '');
  h = h.replace(/<div id="post-ratings-\d+-loading">[\s\S]*?<\/div>/g, '');
  h = h.replace(/<img src="\/wp-content\/plugins\/wp-postratings\/images\/loading\.gif"[^>]*>\s*Загрузка\.\.\./g, '');

  // card thumbnails: replace the loading spinner with the article's first image
  h = h.replace(/<article class="card"><a href="([^"]+)" tabindex="-1" aria-hidden="true"><img src="\/wp-content\/plugins\/wp-postratings\/images\/loading\.gif" alt="" loading="lazy" decoding="async"><\/a>/g, (m, href) => {
    const q = M.get(href);
    if (q && q.img) { stats.cardsImg++; return `<article class="card"><a href="${href}" tabindex="-1" aria-hidden="true"><img src="${q.img}" alt="" width="392" height="180" loading="lazy" decoding="async"></a>`; }
    return '<article class="card">';
  });

  // navigation / footer
  const toolLinks = `<a href="${TOOL_URL}">Калькулятор экспозиции</a><a href="${MAT_URL}">Все материалы</a>`;
  h = h.split(toolLinks).join('');
  h = h.split('<a href="/fotoredaktory">Фоторедакторы</a>').join('<a href="/fotoredaktory">Фоторедакторы</a>' + toolLinks);
  h = h.replace(/<footer>[\s\S]*?<\/footer>/, `<footer>Про фото PRO · <a href="${MAT_URL}">Все материалы</a> · <a href="${TOOL_URL}">Калькулятор экспозиции</a> · <a href="/sitemap.xml">Карта сайта</a></footer>`);
  h = h.replace(/restore\.css\?v=[\w-]+/, `restore.css?v=${CSS_V}`);

  // lead + extra block for thin pages
  if (ex) {
    h = h.replace(/(<p class="date">[\s\S]*?<\/p>)/, m => `${m}<!--lead--><p class="lead">${ex.lead}</p><!--/lead-->`);
    const faqHtml = `<section class="faq"><h2>Вопросы и ответы</h2>${ex.faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</section>`;
    h = h.replace(/<\/article><\/main>/, () => `<!--ext--><div class="extra">${ex.ext}${faqHtml}<p class="date">Материал актуален на ноябрь 2026 года.</p></div><!--/ext--></article></main>`);
  }

  // breadcrumbs
  const crumbs = [['Главная', '/']];
  if (p.isPost || p.isAction) {
    if (p.isAction) crumbs.push(['Экшены и текстуры', '/actions/']);
    else { const c = primary(p.url); if (c) crumbs.push([c.name, c.url]); }
    crumbs.push([p.h1, p.url]);
  } else if (!isHome && p.h1) crumbs.push([p.h1, p.url]);
  if (!isHome && p.url !== '/') {
    const bc = `<div class="breadcrumbs" role="navigation" aria-label="Хлебные крошки">${crumbs.map(([n, u], i) => i === crumbs.length - 1 ? `<span aria-current="page">${esc(n)}</span>` : `<a href="${u}">${esc(n)}</a>`).join(' › ')}</div>`;
    h = h.replace(/<main id="main"([^>]*)>/, m => m + bc);
  }

  // related materials
  let rel = [];
  if (p.isPost && !p.noindex && p.url !== '/archives/1964') {
    rel = relatedFor(p);
    if (rel.length) {
      stats.related++;
      const li = rel.map(q => `<li><a href="${q.url}">${esc(q.h1)}</a></li>`).join('');
      const c = primary(p.url);
      const more = c ? `<p>Все материалы рубрики: <a href="${c.url}">${esc(c.name)}</a> · <a href="${MAT_URL}">весь каталог</a></p>` : `<p><a href="${MAT_URL}">Весь каталог материалов</a></p>`;
      h = h.replace(/<\/article><\/main>/, () => `</article><!--rel--><section class="related"><h2>Похожие материалы</h2><ul>${li}</ul>${more}</section><!--/rel--></main>`);
    }
  }

  // materials hub body
  if (isMat) {
    const groups = new Map();
    for (const q of posts) {
      const c = primary(q.url);
      const k = c ? c.url : '';
      if (!groups.has(k)) groups.set(k, { name: c ? c.name : 'Прочее', url: k, list: [] });
      groups.get(k).list.push(q);
    }
    const body = [...groups.values()].sort((a, b) => b.list.length - a.list.length).map(g =>
      `<section><h2>${g.url ? `<a href="${g.url}">${esc(g.name)}</a>` : esc(g.name)} <small>(${g.list.length})</small></h2><ul>${g.list.sort((a, b) => a.h1.localeCompare(b.h1, 'ru')).map(q => `<li><a href="${q.url}">${esc(q.h1)}</a></li>`).join('')}</ul></section>`).join('');
    const intro = `<p>Каталог всех статей и уроков сайта: ${posts.length} материалов по рубрикам. Начните с <a href="/archives/category/uroki">уроков</a>, <a href="/archives/category/idei-fotosessiy">идей фотосессий</a> или <a href="/archives/category/9/texnika-i-oborudovanie">техники и оборудования</a>, а рассчитать экспозицию поможет <a href="${TOOL_URL}">калькулятор</a>.</p>`;
    h = h.replace('<!--MATERIALS-->', () => intro + body);
    h = h.replace(/<!--MATERIALS-->/, '');
  }

  // ----- meta -----
  const titleRaw = (h.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
  let title = fixTitle(titleRaw);
  if (title !== unesc(titleRaw)) stats.title++;
  let desc = unesc((h.match(/<meta name="description" content="([^"]*)">/) || [])[1] || '');
  let newDesc = desc;
  if (isHome) newDesc = 'Бесплатные уроки фотографии и Photoshop, идеи фотосессий, советы по съёмке, технике и обработке снимков, экшены и калькулятор экспозиции.';
  else if (ex) { const t = ex.lead.replace(/^Коротко:\s*/, ''); newDesc = trimDesc(t[0].toUpperCase() + t.slice(1)); }
  else if (desc.length < 70 || desc.length > 170 || (desc.length >= 150 && !/[.!?…]$/.test(desc))) {
    let body = (h.match(/<h1>[\s\S]*?<\/h1>([\s\S]*?)<\/main>/) || [])[1] || '';
    body = body.replace(/<div class="breadcrumbs"[\s\S]*?<\/div>/, '').replace(/<p class="date">[\s\S]*?<\/p>/, '');
    let t = unesc(strip(body)).replace(/Автор урока [А-ЯЁA-Z][\p{L}. ]{2,30}?(?=[А-ЯЁ])/u, '').replace(/Оценка: [\d,]+ \(голосов: \d+\)/, '');
    if (t.length >= 70) newDesc = trimDesc(t);
    else if (desc.length > 170) newDesc = trimDesc(desc);
  }
  if (newDesc.length > 170) newDesc = trimDesc(newDesc);
  if (newDesc !== desc) stats.desc++;
  h = setMeta(h, { title, desc: newDesc });
  if (!/<meta name="description"/.test(h)) h = h.replace('<link rel="canonical"', () => `<meta name="description" content="${esc(newDesc)}"><link rel="canonical"`);

  // ----- seo block -----
  const url = BASE + p.url;
  const img = p.img ? abs(p.img) : `${BASE}/og-default.jpg`;
  const ogType = (p.isPost || p.isAction) ? 'article' : 'website';
  const og = [
    `<meta property="og:locale" content="ru_RU">`,
    `<meta property="og:site_name" content="${SITE}">`,
    `<meta property="og:type" content="${ogType}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(newDesc)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${img}">`,
    p.img ? '' : `<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(newDesc)}">`,
    `<meta name="twitter:image" content="${img}">`
  ].join('');
  const ORG = { '@type': 'Organization', '@id': BASE + '/#org', name: SITE, url: BASE + '/', logo: { '@type': 'ImageObject', url: BASE + '/wp-content/uploads/2016/03/ghj.png' } };
  const graph = [];
  if (isHome) {
    graph.push(ORG, { '@type': 'WebSite', '@id': BASE + '/#site', url: BASE + '/', name: SITE, inLanguage: 'ru', publisher: { '@id': BASE + '/#org' }, potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: BASE + '/?s={search_term_string}' }, 'query-input': 'required name=search_term_string' } });
  } else {
    graph.push({ '@type': 'BreadcrumbList', itemListElement: crumbs.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: abs(u) })) });
    if (isTool) graph.push({ '@type': 'WebApplication', name: 'Калькулятор экспозиции', url, applicationCategory: 'MultimediaApplication', operatingSystem: 'Any', inLanguage: 'ru', offers: { '@type': 'Offer', price: '0', priceCurrency: 'RUB' }, publisher: ORG });
    else if (p.isPost || p.isAction) graph.push({ '@type': 'Article', headline: p.h1.slice(0, 110), image: [img], dateModified: (p.html.match(/<time datetime="(\d{4}-\d{2}-\d{2})"/) || [])[1] || '2026-11-14', mainEntityOfPage: url, inLanguage: 'ru', author: { '@type': 'Organization', name: SITE, url: BASE + '/' }, publisher: ORG });
    else graph.push({ '@type': 'CollectionPage', name: p.h1 || title, url, inLanguage: 'ru', isPartOf: { '@type': 'WebSite', url: BASE + '/', name: SITE } });
  }
  if (ex) graph.push(faqLd(ex.faq));
  if (isTool) graph.push(faqLd(toolPageMain({ TOOL_URL }).faq));
  const robots = p.noindex ? '<meta name="robots" content="noindex,follow">' : '';
  if (p.noindex) stats.noindex++;
  const seo = `<!--seo-->${robots}${og}${jsonld({ '@context': 'https://schema.org', '@graph': graph })}<!--/seo-->`;
  h = h.replace('</head>', () => seo + '</head>');

  p.out = h;
}

// ---------- write ----------
for (const p of pages) fs.writeFileSync('site' + p.file, p.out);
fs.writeFileSync('nginx.conf', conf);

// sitemap
const urls = pages.filter(p => !p.noindex && p.url !== '/archives/1964').map(p => p.url);
const sm = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` + urls.map(u => `<url><loc>${BASE}${u}</loc></url>`).join('') + `</urlset>\n`;
fs.writeFileSync('site/sitemap.xml', sm);

// llms.txt
let llms = fs.readFileSync('site/llms.txt', 'utf8').replace(/\n## Разделы[\s\S]*$/, '').trimEnd();
llms += `\n\n## Разделы\n\n- [Все материалы](${BASE}${MAT_URL}): каталог статей и уроков\n- [Калькулятор экспозиции](${BASE}${TOOL_URL}): подбор эквивалентных пар выдержки, диафрагмы и ISO\n- [Уроки](${BASE}/archives/category/uroki)\n- [Идеи фотосессий](${BASE}/archives/category/idei-fotosessiy)\n- [Техника и оборудование](${BASE}/archives/category/9/texnika-i-oborudovanie)\n`;
fs.writeFileSync('site/llms.txt', llms);

// css
let css = fs.readFileSync('site/restore.css', 'utf8').replace(/\/\*seo\*\/[\s\S]*$/, '');
css += `/*seo*/
.breadcrumbs{font-size:14px;color:#666;margin:0 0 12px}.breadcrumbs a{text-decoration:none}.breadcrumbs span{color:#333}
.lead{font-size:18px;line-height:1.55;background:#f6f3ee;border-left:4px solid #be280e;padding:.7rem 1rem;margin:1rem 0}
.related{margin-top:2rem;padding:1rem 1.2rem;background:#f6f3ee;border-radius:4px}.related h2{margin-top:0}.related ul{margin:.4rem 0 .8rem;padding-left:1.2rem}.related li{margin:.3rem 0}
.extra table,.tool table{width:100%;border-collapse:collapse;display:block;overflow:auto;margin:1rem 0}.extra th,.extra td,.tool th,.tool td{border:1px solid #ddd;padding:.45rem .6rem;text-align:left;vertical-align:top}.extra th,.tool th{background:#f1f1f1}
.faq h3{font-size:17px;margin:1.1rem 0 .3rem}.faq p{margin:.2rem 0}
.tool-box{background:#f6f3ee;border:1px solid #e3dccf;border-radius:6px;padding:1rem;margin:1rem 0}.tool-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}.tool-grid label{display:block;font-weight:bold;font-size:14px}.tool-grid select{display:block;width:100%;margin-top:4px;padding:.45rem;font-size:16px}
.tool-res{margin-top:1rem;font-size:17px}.tool-res strong{color:#be280e}
footer a{color:#fff}
#materials-list small{color:#777}
`;
fs.writeFileSync('site/restore.css', css);

console.log('pages', pages.length, 'posts', posts.length, JSON.stringify(stats));
