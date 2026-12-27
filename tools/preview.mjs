import fs from 'node:fs';

for (const file of fs.readdirSync('site/_pages')) {
  if (!file.endsWith('.html')) continue;
  const path = 'site/_pages/' + file;
  const html = fs.readFileSync(path, 'utf8');
  if (/<meta[^>]+name=["'](?:robots|googlebot)["']/i.test(html)) continue;
  fs.writeFileSync(path, html.replace('</head>', '<meta name="robots" content="max-image-preview:large"></head>'));
}
