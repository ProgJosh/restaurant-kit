// Applies the migrations to the local database. Uses the database id in cloudflare.config.ts,
// so the local copy always matches the binding that `npm run dev` uses.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const id = readFileSync('cloudflare.config.ts', 'utf8').match(/id: '([^']+)'/)[1];
// Run the cf CLI with Node directly: spawning `npx` fails on Windows (it is npx.cmd).
const cf = fileURLToPath(new URL('../node_modules/cf/bin/cf', import.meta.url));
const run = spawnSync(process.execPath, [cf, 'd1', 'migrations', 'apply', id, '--local'], { stdio: 'inherit' });
if (run.error) console.error(run.error);
process.exit(run.status ?? 1);
