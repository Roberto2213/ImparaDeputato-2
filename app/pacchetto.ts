/** Prepara per il sito il pacchetto che le app Android scaricano da sole: `dist/app/versione.json` e lo zip che indica. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [source = 'dist-app', target = 'dist/app'] = process.argv.slice(2);
const local = JSON.parse(readFileSync(`${source}/versione.json`, 'utf8')) as { versione: string; guscio: number };
const zip = `${local.versione}.zip`;
mkdirSync(target, { recursive: true });
execFileSync('zip', ['-qrX', resolve(target, zip), '.'], { cwd: source });
const sha256 = createHash('sha256').update(readFileSync(`${target}/${zip}`)).digest('hex');
writeFileSync(`${target}/versione.json`, JSON.stringify({ ...local, zip, sha256 }));
console.log(`${zip}: ${Math.round(statSync(`${target}/${zip}`).size / 1024)} KB`);
