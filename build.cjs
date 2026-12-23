const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');

function loadLucideIcons() {
  const packageRoot = path.resolve(path.dirname(require.resolve('lucide-static')), '../..');
  const iconDirectory = path.join(packageRoot, 'icons');
  const icons = {};
  for (const file of fs.readdirSync(iconDirectory).sort()) {
    if (!/^[a-z0-9][a-z0-9-]*\.svg$/.test(file)) continue;
    const source = fs.readFileSync(path.join(iconDirectory, file), 'utf8');
    const body = /<svg\b[^>]*>([\s\S]*?)<\/svg>/i.exec(source);
    if (!body) throw new Error(`Invalid Lucide SVG: ${file}`);
    icons[path.basename(file, '.svg')] = body[1].trim().replace(/>\s+</g, '><');
  }
  const iconLicense = fs.readFileSync(path.join(packageRoot, 'LICENSE'), 'utf8').trim();
  return { icons, iconLicense };
}

async function build() {
  const { icons, iconLicense } = loadLucideIcons();
  const target = ['chrome110', 'safari16.4'];
  const frame = await esbuild.build({ entryPoints: ['src/frame-entry.js'], bundle: true, write: false, format: 'iife', target, minify: false, legalComments: 'inline' });
  const katexRoot = path.dirname(require.resolve('katex/package.json'));
  let css = fs.readFileSync(path.join(katexRoot, 'dist/katex.min.css'), 'utf8');
  css = css.replace(/url\((fonts\/[^)]+)\)/g, (_, file) => `url(data:font/${path.extname(file).slice(1)};base64,${fs.readFileSync(path.join(katexRoot, 'dist', file)).toString('base64')})`);
  // Scale DIL typography independently of the diagram's geometry and KaTeX's own relative font sizes.
  const dilCss = fs.readFileSync('vendor/dil.css', 'utf8').replace(/(font-size:\s*)([\d.]+px)/g,
    (_, property, size) => property + 'calc(' + size + ' * var(--dil-font-scale, 1))');
  css = dilCss + css + '\nhtml,body{margin:0;padding:0;background:transparent;color:#202124;font:16px/1.55 -apple-system,BlinkMacSystemFont,sans-serif}body{padding:4px;box-sizing:border-box}#root{width:100%;box-sizing:border-box;font-size:calc(16px * var(--dil-font-scale, 1))}#error{background:#fff2ee;color:#a22;padding:10px;border-radius:8px;white-space:pre-wrap}.dil-box,.dil-grid{min-width:0}.dil-chart-svg,[data-d-component=svg]{max-width:100%}button,input,select{font:inherit}'
    +'\n.local-widget{border:1px solid #dce1e8;border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box}.local-widget p{margin:0;color:#5e6673}.local-plot{width:100%;height:auto;display:block;touch-action:pan-y pinch-zoom;user-select:none}.local-widget input[type=range]{width:100%;accent-color:#367fc6}.local-value{font-size:16px;font-variant-numeric:tabular-nums;background:#f3f5f8;padding:10px;border-radius:8px;display:block}.local-widget small{color:#767e89;font-size:12px}.local-toolbar,.local-legend{display:flex;gap:12px;flex-wrap:wrap}.local-toolbar button{background:#f2f4f7;border:1px solid #dce1e8;border-radius:7px;padding:5px 12px;cursor:pointer}.local-legend label{display:flex;gap:5px;align-items:center}.local-widget strong{font-size:18px}';
  css += '\n.dil-formula{position:relative;display:inline-block;box-sizing:border-box;max-inline-size:100%;min-inline-size:0}.dil-formula-display{display:block;text-align:center}.dil-formula-content{display:inline-block;inline-size:max-content;white-space:nowrap;font-size:calc(1em * var(--dil-formula-scale, 1))}.dil-formula-scroll{overflow-x:auto;overflow-y:hidden;text-align:start}';
  fs.writeFileSync('frame-bundle.json', JSON.stringify({ js: frame.outputFiles[0].text, css, worker: fs.readFileSync('vendor/worker.js', 'utf8'), icons, iconLicense }));
  await esbuild.build({entryPoints:['src/main.js'],outfile:'main.js',bundle:true,platform:'browser',format:'cjs',target,external:['obsidian','@electron/remote','node:*'],minify:false,legalComments:'inline'});
  fs.mkdirSync('dist', {recursive:true});
  for (const name of ['main.js','manifest.json','styles.css','LICENSE']) fs.copyFileSync(name, 'dist/' + name);
  const notices = fs.readFileSync('THIRD_PARTY_NOTICES.md', 'utf8');
  const acornLicense = fs.readFileSync(path.join(path.dirname(require.resolve('acorn/package.json')), 'LICENSE'), 'utf8').trim();
  const hashesLicense = fs.readFileSync(path.join(path.dirname(require.resolve('@noble/hashes/sha2')), 'LICENSE'), 'utf8').trim();
  const licenses = [
    notices.trimEnd(), `## Lucide license text\n\n${iconLicense}`,
    `## Acorn license text\n\n${acornLicense}`, `## noble-hashes license text\n\n${hashesLicense}`,
  ];
  fs.writeFileSync('dist/THIRD_PARTY_NOTICES.md', licenses.join('\n\n') + '\n');
  fs.copyFileSync(path.join(katexRoot, 'LICENSE'), 'dist/KATEX-LICENSE');
  console.log('Built Obsidian plugin in dist/');
}
build().catch(e => { console.error(e); process.exitCode=1; });
