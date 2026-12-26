const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), zlib = require('node:zlib');
const { spawnSync } = require('node:child_process');
const repo = path.resolve(__dirname, '..');
const installer = path.join(repo, 'scripts/refine-charging-map.cjs');
const source = fs.readFileSync(installer, 'utf8');
const encoded = source.match(/const encodedPayload = "([A-Za-z0-9+/=]+)";/)[1];
const payload = JSON.parse(zlib.gunzipSync(Buffer.from(encoded, 'base64')).toString('utf8'));
function fixture(crlf = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ev-compact-test-'));
  const put = (rel, content) => { const file = path.join(root, rel); fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file, content); };
  for (const rel of ['package.json', 'frontend/package.json']) put(rel, '{}');
  for (const row of payload.files) if (row.before) {
    const result = spawnSync('git', ['cat-file', 'blob', row.before], {cwd: repo, encoding: 'utf8', maxBuffer: 5000000});
    assert.equal(result.status, 0, 'Fetch repository history for installer fixtures.');
    put(row.path, crlf ? result.stdout.replace(/\r?\n/g, '\r\n') : result.stdout);
  }
  put('backend/.env', 'KEEP_SECRET=local-only\n');
  put('rag-service/rag_chain.py', '# preserve my local RAG implementation\n');
  return {root, put, run: (...args) => spawnSync(process.execPath, [installer, ...args], {cwd: root, encoding: 'utf8'}), clean: () => fs.rmSync(root, {recursive: true, force: true})};
}
test('compact updater applies, repeats and rolls back without touching credentials or RAG', () => {
  const f = fixture();
  try {
    assert.equal(f.run('--check').status, 0);
    assert.equal(fs.existsSync(path.join(f.root, '.ev-update-backups')), false);
    const result = f.run('--apply-only'); assert.equal(result.status, 0, result.stderr);
    for (const row of payload.files) assert.equal(fs.readFileSync(path.join(f.root, row.path), 'utf8'), row.content);
    assert.equal(fs.readFileSync(path.join(f.root, 'backend/.env'), 'utf8'), 'KEEP_SECRET=local-only\n');
    assert.equal(fs.readFileSync(path.join(f.root, 'rag-service/rag_chain.py'), 'utf8'), '# preserve my local RAG implementation\n');
    assert.match(f.run('--apply-only').stdout, /already applied/);
    const rollback = f.run('--rollback', 'latest'); assert.equal(rollback.status, 0, rollback.stderr);
    assert.equal(fs.existsSync(path.join(f.root, 'backend/data/charging-directory.json')), false);
  } finally { f.clean(); }
});
test('compact updater accepts Windows CRLF source', () => {
  const f = fixture(true); try { const result = f.run('--apply-only'); assert.equal(result.status, 0, result.stderr); } finally { f.clean(); }
});
test('compact updater stops all writes for unknown local edits', () => {
  const f = fixture();
  try {
    f.put('frontend/src/components/Charging/ChargingStations.jsx', '// custom local work');
    const result = f.run('--apply-only'); assert.equal(result.status, 1); assert.match(result.stderr, /No files changed/);
    assert.equal(fs.existsSync(path.join(f.root, 'backend/data/charging-directory.json')), false);
    assert.equal(fs.existsSync(path.join(f.root, '.ev-update-backups')), false);
  } finally { f.clean(); }
});
test('compact rollback protects edits made after update', () => {
  const f = fixture();
  try {
    assert.equal(f.run('--apply-only').status, 0);
    f.put('backend/data/charging-directory.json', '{"my":"later edit"}');
    const result = f.run('--rollback', 'latest'); assert.equal(result.status, 1); assert.match(result.stderr, /Rollback stopped/);
    assert.equal(fs.readFileSync(path.join(f.root, 'backend/data/charging-directory.json'), 'utf8'), '{"my":"later edit"}');
  } finally { f.clean(); }
});
