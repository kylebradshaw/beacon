import 'dotenv/config';
import { execSync } from 'child_process';

const key = process.env['REVEAL_KEY'];
if (!key) {
  console.error('REVEAL_KEY not set. Add it to .env (generate with: openssl rand -hex 32).');
  process.exit(1);
}

const args = process.argv.slice(2);
const copyFlag = args.includes('--copy');

const url = `https://beacon.sdir.cc/api/reveal?key=${key}`;

console.log(url);
console.log('\nBookmark this on your phone. Opening it shows today’s access code.');

if (copyFlag) {
  try {
    execSync('pbcopy', { input: url });
    console.log('(URL copied to clipboard)');
  } catch {
    console.error('(clipboard copy failed — pbcopy not available)');
  }
}
