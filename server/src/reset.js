// Deletes the local database so the next `npm start` re-seeds fresh demo data.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
for (const f of ['arogyamitra.db', 'arogyamitra.db-wal', 'arogyamitra.db-shm']) {
  fs.rmSync(path.join(dir, f), { force: true });
}
console.log('Local database removed. Run `npm start` to re-seed demo data.');
