// Отложенные публикации. Запускается при сборке образа (Dockerfile, этап search) до индекса Pagefind:
// node tools/scheduled.mjs [nginx.conf] [site] [scheduled]
// Каждая папка scheduled/<дата>-<имя>/ содержит page.html и ops.json {publishAt, url, page, edits[]}.
// Если publishAt наступил: страница кладётся в site/_pages/<sha256>.html, в nginx.conf добавляется
// location, а правки edits (find → replace: карточка в рубрике, /materials, sitemap.xml, llms-full.txt)
// применяются к копии сайта в образе. Пока дата не наступила — ничего: адрес отдаёт 404, в списках пусто.
// Выход в срок обеспечивает пересборка после даты (одноразовый cron на мастере Coolify).
// Проверка без даты: PUBLISH_NOW=2027-01-06 node tools/scheduled.mjs nginx.conf site scheduled
import fs from 'node:fs';
import crypto from 'node:crypto';

const [, , confPath = 'nginx.conf', siteDir = 'site', schedDir = 'scheduled'] = process.argv;
const now = process.env.PUBLISH_NOW ? Date.parse(process.env.PUBLISH_NOW) : Date.now();
if (!fs.existsSync(schedDir)) process.exit(0);
let conf = fs.readFileSync(confPath, 'utf8');
let live = 0, waiting = 0;
for (const dir of fs.readdirSync(schedDir).sort()) {
  const opsFile = `${schedDir}/${dir}/ops.json`;
  if (!fs.existsSync(opsFile)) continue;
  const ops = JSON.parse(fs.readFileSync(opsFile, 'utf8'));
  if (Date.parse(ops.publishAt) > now) { waiting++; continue; }
  const hash = crypto.createHash('sha256').update('prophotopro:' + ops.url).digest('hex');
  fs.copyFileSync(`${schedDir}/${dir}/${ops.page}`, `${siteDir}/_pages/${hash}.html`);
  if (!conf.includes(`location = "${ops.url}" {`)) {
    const anchor = conf.match(/^location = "\/" \{[^\n]*\n/m)[0];
    conf = conf.replace(anchor, anchor + `location = "${ops.url}" { try_files /_pages/${hash}.html =404; }\n`);
  }
  for (const e of ops.edits) {
    const file = e.file.replace(/^site\//, siteDir + '/');
    const text = fs.readFileSync(file, 'utf8');
    if (text.includes(`${ops.url}"`) || text.includes(`${ops.url}<`) || text.includes(`${ops.url})`)) continue; // уже есть
    if (!text.includes(e.find)) { console.warn(`scheduled: ${dir}: anchor not found in ${e.file}, skipped`); continue; }
    fs.writeFileSync(file, text.replace(e.find, e.replace));
  }
  live++;
}
fs.writeFileSync(confPath, conf);
console.log(`scheduled: ${live} published, ${waiting} waiting`);
