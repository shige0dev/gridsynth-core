// scripts/bump-version.mjs
// Usage: node scripts/bump-version.mjs [new_build_number]
// Updates all version strings & cache-busters atomically, validates sw.js PRECACHE_URLS, and runs node --check.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const root = process.cwd();
const mainPath = path.join(root, 'src/main.js');
const mainSrc = fs.readFileSync(mainPath, 'utf8');
const curMatch = mainSrc.match(/APP_VERSION = 'v1\.0\.0(\d+)'/);
if (!curMatch) {
    console.error('Could not detect current APP_VERSION in src/main.js');
    process.exit(1);
}

const curNum = Number(curMatch[1]);
const nextNum = process.argv[2] ? Number(process.argv[2]) : curNum + 1;
if (!Number.isInteger(nextNum) || nextNum <= 0) {
    console.error('Invalid version number:', process.argv[2]);
    process.exit(1);
}

const pad = (n) => String(n).padStart(4, '0');
const prevVer = `v1.0.${pad(curNum)}`;
const nextVer = `v1.0.${pad(nextNum)}`;

const targets = [
    { file: 'src/main.js', rules: [[`APP_VERSION = '${prevVer}'`, `APP_VERSION = '${nextVer}'`], [`?v=${curNum}`, `?v=${nextNum}`]] },
    { file: 'index.html', rules: [[`?v=${curNum}`, `?v=${nextNum}`]] },
    { file: 'src/audio/engine.js', rules: [[`?v=${curNum}`, `?v=${nextNum}`]] },
    { file: 'src/dsp/worklet-processors.js', rules: [[`// ${prevVer}`, `// ${nextVer}`], [`?v=${curNum}`, `?v=${nextNum}`]] },
    { file: 'src/dsp/processors/vm.js', rules: [[`?v=${curNum}`, `?v=${nextNum}`]] },
    { file: 'sw.js', rules: [[`CACHE_NAME = 'gridsynth-${prevVer}'`, `CACHE_NAME = 'gridsynth-${nextVer}'`]] }
];

for (const t of targets) {
    const p = path.join(root, t.file);
    let content = fs.readFileSync(p, 'utf8');
    for (const [from, to] of t.rules) {
        if (!content.includes(from)) {
            console.error(`Missing expected token "${from}" in ${t.file}`);
            process.exit(1);
        }
        content = content.split(from).join(to);
    }
    fs.writeFileSync(p, content, 'utf8');
}

// Validate sw.js PRECACHE_URLS existence
const swSrc = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const urlMatches = [...swSrc.matchAll(/^\s*'\.\/([^']+)'/gm)].map(m => m[1]);
const missing = urlMatches.filter(u => !fs.existsSync(path.join(root, u)));
if (missing.length > 0) {
    console.error('Missing files in sw.js PRECACHE_URLS:', missing);
    process.exit(1);
}

// Syntax check modified JS files
for (const t of targets) {
    if (!t.file.endsWith('.js')) continue;
    execFileSync(process.execPath, ['--check', path.join(root, t.file)], { stdio: 'inherit' });
}

console.log(`Updated ${prevVer} -> ${nextVer} (${targets.length} files), verified ${urlMatches.length} sw.js URLs.`);
