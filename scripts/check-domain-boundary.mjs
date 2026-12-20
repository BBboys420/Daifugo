import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const forbidden = [
  /from ['"]react/,
  /from ['"]react-dom/,
  /from ['"]socket\.io/,
  /from ['"]express/,
  /from ['"]\.\.\/server/,
  /from ['"]\.\.\/client/,
  /from ['"]\.\.\/\.\.\/server/,
  /from ['"]\.\.\/\.\.\/client/,
];

function walk(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files.push(...walk(path));
    else if (path.endsWith('.ts')) files.push(path);
  }
  return files;
}

const roots = ['src/domain', 'src/cpu', 'src/room', 'src/orchestration'];
let failed = false;
for (const root of roots) {
  for (const file of walk(root)) {
    const text = readFileSync(file, 'utf8');
    for (const pattern of forbidden) {
      if (pattern.test(text)) {
        console.error(`${file} imports a forbidden module matching ${pattern}`);
        failed = true;
      }
    }
  }
}

if (failed) process.exit(1);
console.log('domain boundary ok');
