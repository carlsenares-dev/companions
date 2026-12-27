import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
for(const args of [[],['--check']]) {
  const r=spawnSync(process.execPath,['tools/stills.mjs','--only','athena',...args],{stdio:'inherit'});
  if(r.status!==0)process.exit(r.status||1);
}
for(const name of ['stills.png','stills.json']) {
  console.log('PICTURE '+name);
  for(const line of readFileSync('companions/athena/'+name).toString('base64').match(/.{1,2000}/g)) console.log('P:'+line);
}
