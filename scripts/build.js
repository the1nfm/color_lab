// npm run build: копирует файлы сайта в dist/ (папку можно перетащить на Netlify Drop)
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
for (const f of ['index.html', 'style.css']) fs.copyFileSync(path.join(root, f), path.join(dist, f));
fs.cpSync(path.join(root, 'src'), path.join(dist, 'src'), { recursive: true });
fs.cpSync(path.join(root, 'data'), path.join(dist, 'data'), { recursive: true });
console.log('Готово: dist/ (index.html, style.css, src/, data/)');
