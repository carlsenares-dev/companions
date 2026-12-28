// Several counts side by side: node tools/own-shares-all.mjs single:200:two god:200:two ...
import { spawn } from 'node:child_process';
const jobs = process.argv.slice(2).map(job => job.split(':'));
const one = async () => { for (let job; (job = jobs.shift());) await new Promise(done => spawn(process.execPath, ['tools/own-shares.mjs', ...job], { stdio: 'inherit' }).on('close', done)); };
await Promise.all([one(), one(), one(), one()]);
