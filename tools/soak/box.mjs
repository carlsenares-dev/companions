// A trial, once: a message box on a Windows machine, then the script that makes the screen ready. Is it named and gone?
import { spawn, spawnSync } from 'node:child_process';
const shell = (...args) => spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', ...args], { encoding: 'utf8' });
const box = spawn('powershell', ['-NoProfile', '-Command', "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.MessageBox]::Show('Something of the system', 'A box in the way')"], { stdio: 'ignore' });
let ended = false;
box.on('exit', () => { ended = true; });
await new Promise(done => setTimeout(done, 8000));
console.log(`before: the box is ${ended ? 'gone already' : 'there'}`);
const got = shell('-File', 'desktop/tests/live/windows-screen.ps1');
console.log(got.stdout, got.stderr, `exit ${got.status}`);
await new Promise(done => setTimeout(done, 2000));
console.log(`after: the box is ${ended ? 'gone' : 'still there'}`);
box.kill();
process.exit(ended && got.status === 0 && /Closed a message box: A box in the way/.test(got.stdout) ? 0 : 1);
