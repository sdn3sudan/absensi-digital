import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const entry = require.resolve('qrcode/lib/browser.js');
const modules = new Map();

function collect(filePath) {
  const resolved = require.resolve(filePath);
  if (modules.has(resolved)) return resolved;

  const code = fs.readFileSync(resolved, 'utf8');
  const reqMap = {};
  modules.set(resolved, { code, reqMap });

  const reqRegex = /require\(['"]([^'"]+)['"]\)/g;
  let match;
  while ((match = reqRegex.exec(code)) !== null) {
    const spec = match[1];
    const childReq = createRequire(resolved);
    const depResolved = childReq.resolve(spec);
    reqMap[spec] = collect(depResolved);
  }
  return resolved;
}

const entryId = collect(entry);
const idList = [...modules.keys()];
const idToIndex = new Map(idList.map((k, i) => [k, i]));

const bundleEntries = idList.map((filePath, idx) => {
  const { code, reqMap } = modules.get(filePath);
  const mappedReqs = Object.fromEntries(
    Object.entries(reqMap).map(([spec, depPath]) => [spec, idToIndex.get(depPath)])
  );
  return `${idx}: [function(require, module, exports) {\n${code}\n}, ${JSON.stringify(mappedReqs)}]`;
});

const outBundle = `(function(global) {
  var modules = {\n${bundleEntries.join(',\n')}\n  };
  var cache = {};
  function req(id) {
    if (cache[id]) return cache[id].exports;
    var entry = modules[id];
    var module = { exports: {} };
    cache[id] = module;
    entry[0](function(spec) { return req(entry[1][spec]); }, module, module.exports);
    return module.exports;
  }
  global.QRCode = req(${idToIndex.get(entryId)});
})(typeof window !== 'undefined' ? window : globalThis);
`;

const outPath = path.join(ROOT, 'public', 'vendor', 'qrcode.browser.js');
fs.writeFileSync(outPath, outBundle, 'utf8');
console.log(`Bundled ${idList.length} modules into ${outPath} (${outBundle.length} bytes)`);
