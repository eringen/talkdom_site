// Keep direct entry URLs and talkDOM navigation in sync.
const fs = require('node:fs');
const crypto = require('node:crypto');
const versions = {};
for (const name of ['site.js', 'animation.js', 'dist/tailwind.css']) {
  versions[name] = crypto.createHash('sha256').update(fs.readFileSync(name)).digest('hex').slice(0, 12);
}
for (const page of ['index', 'docs', 'examples', 'browser']) {
  const file = page + '.html';
  const part = page === 'index' ? 'home' : page;
  const content = fs.readFileSync('partials/' + part + '-content.html', 'utf8').trimEnd();
  const html = fs.readFileSync(file, 'utf8');
  const main = /(<main id="content"[^>]*>)[\s\S]*?<\/main>/;
  if (!main.test(html)) throw Error('Missing #content in ' + file);
  const result = html.replace(main, (_, start) => start + '\n' + content + '\n  </main>')
    .replace(/"\/(site\.js|animation\.js|dist\/tailwind\.css)(?:\?v=[\da-f]+)?"/g,
      (_, name) => '"/' + name + '?v=' + versions[name] + '"');
  if (result !== html) fs.writeFileSync(file, result);
}
