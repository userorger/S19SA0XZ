import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const run = (args) => {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Node command failed: ${args.join(' ')}`);
};

for (const dir of ['js', 'server']) {
  for (const name of readdirSync(join(root, dir))) {
    if (/\.(js|mjs)$/.test(name)) run(['--check', join(dir, name)]);
  }
}
const models = ['arkin', 'bailey', 'davud', 'rohan', 'sanjay', 'shorn_upright', 'vincent',
  'worker_ellie', 'worker_kai', 'worker_priya', 'worker_tom'];
for (const name of models) {
  const data = readFileSync(resolve(root, 'assets/staged-models', name + '.glb'));
  assert.equal(data.toString('ascii', 0, 4), 'glTF', name);
  assert.equal(data.readUInt32LE(4), 2, name);
  assert.equal(data.readUInt32LE(8), data.length, name);
}
for (const file of ['index.html', 'css/style.css', 'js/main.js', 'server/package-lock.json']) {
  assert.ok(existsSync(join(root, file)), file);
}
run(['scripts/test-office.mjs']);
run(['server/test_server_logic.mjs']);
console.log('Release checks passed.');
