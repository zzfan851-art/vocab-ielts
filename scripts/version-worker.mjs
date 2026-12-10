import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
const index=await readFile(new URL('../dist/index.html',import.meta.url));
const file=new URL('../dist/sw.js',import.meta.url);
const worker=await readFile(file,'utf8');
const id=createHash('sha256').update(index).update(worker).digest('hex').slice(0,16);
await writeFile(file,worker.replace('v0.24.0-app',`v0.24.0-${id}-app`));
