// Has the displays of a Mac changed (displays.swift, compiled here), and tells what there is: for the checks that need that (displays.mjs,
// own-space.mjs). Only on a Mac that GitHub lends out.
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { NotTested } from './driving.mjs';

export function openDisplays(tmp) {
  const program = path.join(tmp, 'live-test-displays');
  execFileSync('xcrun', ['swiftc', '-O', '-swift-version', '5', '-suppress-warnings', '-o', program, path.join(import.meta.dirname, 'displays.swift')], { stdio: 'inherit' });
  return {
    look: pid => JSON.parse(execFileSync(program, ['list', String(pid)], { encoding: 'utf8', timeout: 20000 })),
    // Answers what puts it back. (What was changed lasts as long as the program that did it.)
    async change(...how) {
      const child = spawn(program, how, { stdio: ['pipe', 'pipe', 'inherit'] }), gone = new Promise(resolve => child.once('close', resolve));
      child.stdin.on('error', () => {});
      const line = await Promise.race([new Promise(resolve => createInterface({ input: child.stdout }).once('line', resolve)), gone.then(() => null), sleep(20000, null, { ref: false })]);
      const { error = null } = line ? JSON.parse(line) : { error: 'its helper said nothing' };
      if (error) { child.kill('SIGKILL'); throw new NotTested(error); }
      return async () => { child.stdin.end(); await Promise.race([gone, sleep(5000, null, { ref: false })]); child.kill('SIGKILL'); };
    },
  };
}
