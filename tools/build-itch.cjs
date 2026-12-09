// Builds a static copy of the game for itch.io (solo vs bots; online rooms need the Node server).
//   node tools/build-itch.cjs   ->  dist/itch/ (then zipped to dist/neon-arena-itch.zip)
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'dist', 'itch');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'public'), out, { recursive: true });
const three = path.join(root, 'node_modules', 'three');
const vendor = path.join(out, 'vendor', 'three');
fs.cpSync(path.join(three, 'build', 'three.module.js'), path.join(vendor, 'build', 'three.module.js'));
for (const d of ['postprocessing', 'shaders', 'environments', 'geometries', 'loaders', 'utils']) {
  fs.cpSync(path.join(three, 'examples', 'jsm', d), path.join(vendor, 'examples', 'jsm', d), { recursive: true });
}
fs.cpSync(path.join(three, 'examples', 'jsm', 'libs', 'draco', 'gltf'), path.join(vendor, 'examples', 'jsm', 'libs', 'draco', 'gltf'), { recursive: true }); // decodes the compressed Blender guns
fs.cpSync(path.join(three, 'LICENSE'), path.join(vendor, 'LICENSE'));
const file = path.join(out, 'index.html');
let html = fs.readFileSync(file, 'utf8');
const rep = (a, b) => { if (!html.includes(a)) throw new Error('missing ' + a); html = html.split(a).join(b); };
rep('"/three/', '"./vendor/three/');
rep('src="/game.js"', 'src="./game.js"');
// Online play needs the server, so hide that section here.
rep('</head>', '<style>#online, label:has(+ #online) { display: none !important; }</style>\n</head>');
fs.writeFileSync(file, html);
console.log('built', out);
