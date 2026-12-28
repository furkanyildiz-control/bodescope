import * as esbuild from 'esbuild';
import fs from 'fs';
const r = await esbuild.build({ entryPoints: ['src/app.jsx'], bundle: true, format: 'iife', write: false, jsx: 'transform', jsxFactory: 'React.createElement', jsxFragment: 'React.Fragment', target: 'es2019', charset: 'utf8' });
let js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = fs.readFileSync('src/shell.html', 'utf8').replace('/*__APP__*/', () => js);
fs.writeFileSync('index.html', html);
console.log('ok', html.length);
