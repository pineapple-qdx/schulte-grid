/* 将静态资源内联到一个文件中。无需安装依赖，直接运行 node build.mjs。 */
import { readFile, writeFile } from 'node:fs/promises';

const read = (name) => readFile(new URL('./src/' + name, import.meta.url), 'utf8');
const sources = [
  'style.css',
  'winter.css',
  'icons.svg',
  'sky.svg',
  'bird.svg',
  'frost.svg',
  'core.js',
  'ui.js',
];
let page = await read('template.html');
for (const file of sources) {
  const slot = '<!-- ' + file + ' -->';
  if (!page.includes(slot)) throw new Error('Missing template slot for ' + file);
  const data = await read(file);
  // 使用函数替换，保留脚本和图形中的美元符号。
  page = page.replace(slot, () => data.trim());
}
const favicon = (await read('logo.svg')).trim();
page = page
  .replaceAll('<!-- logo.svg -->', () => favicon)
  .replace('__ICON_URL__', () => 'data:image/svg+xml,' + encodeURIComponent(favicon));
await writeFile(new URL('./index.html', import.meta.url), page);
console.log('Built index.html (' + Buffer.byteLength(page) + ' bytes)');
