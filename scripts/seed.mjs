// Loads the sample menu into the local database. Never run this against the live one.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const id = readFileSync('cloudflare.config.ts', 'utf8').match(/id: '([^']+)'/)[1];
const sql = readFileSync('src/db/seed.sql', 'utf8');
// Run the cf CLI with Node directly: spawning `npx` fails on Windows (it is npx.cmd), and a shell would mangle the SQL.
const cf = fileURLToPath(new URL('../node_modules/cf/bin/cf', import.meta.url));
const run = spawnSync(process.execPath, [cf, 'd1', 'raw', id, '--local', '--quiet', '--sql', sql], { stdio: ['ignore', 'ignore', 'inherit'] });
if (run.error) console.error(run.error);
console.log(run.status === 0 ? 'Sample menu loaded' : 'Seeding failed');
process.exit(run.status ?? 1);
