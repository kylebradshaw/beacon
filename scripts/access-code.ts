import 'dotenv/config';
import { execSync } from 'child_process';
import { deriveCodeForDate } from '../api/authenticate/lib/code-derivation';

const seed = process.env['AUTH_SEED'];
if (!seed) {
  console.error('AUTH_SEED not set. Add it to .env or export it.');
  process.exit(1);
}

const args = process.argv.slice(2);
const copyFlag = args.includes('--copy');
const dateIdx = args.indexOf('--date');
const dateArg = dateIdx !== -1 ? args[dateIdx + 1] : undefined;

let date: Date;
if (dateArg) {
  date = new Date(dateArg + 'T12:00:00-04:00');
  if (isNaN(date.getTime())) {
    console.error(`Invalid date: ${dateArg}. Use YYYY-MM-DD format.`);
    process.exit(1);
  }
} else {
  date = new Date();
}

const code = deriveCodeForDate(seed, date);
const url = `https://beacon.sdir.cc/?access=${code}`;

console.log(code);
console.log(url);

if (copyFlag) {
  try {
    execSync('pbcopy', { input: url });
    console.log('(URL copied to clipboard)');
  } catch {
    console.error('(clipboard copy failed — pbcopy not available)');
  }
}
