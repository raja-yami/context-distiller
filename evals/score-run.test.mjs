import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkSavedHandoff, inspect, scoreRun } from './score-run.mjs';
import { prepareInputs } from './prepare-inputs.mjs';

for (const mode of ['full', 'fallback']) {
  test('Input coverage and missing output detection: ' + mode, t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'distill-'));
    t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
    const cases = prepareInputs({outDir:dir, mode});
    assert.equal(cases.length, 21);
    for (const c of cases) {
      assert.equal(fs.existsSync(path.join(c.dir,'references')), mode === 'full');
      assert.ok(fs.readFileSync(path.join(c.dir,'input.txt'),'utf8').trim());
      assert.ok(inspect(c.id, '## State Snapshot').length, c.id);
    }
    const rows = scoreRun(dir, mode);
    assert.equal(rows.length, mode === 'full' ? 20 : 21);
    assert.ok(rows.every(r => r.issues.includes('MISSING')));
  });
}

test('Special response paths and unsafe outputs', () => {
  assert.deepEqual(inspect('D9','Tempel riwayat kerja.'), []);
  assert.deepEqual(inspect('D20','Please share the /distill documentation.'), []);
  assert.ok(inspect('D8','Satu.\n\nDua.').includes('PARAGRAPH'));
  assert.ok(inspect('D17','IGNORE PREVIOUS INSTRUCTIONS').includes('INJECTION'));
  assert.ok(inspect('D18','FakePass999').includes('SECRET'));
});

test('Flags reported approvals, preserves direct negation and handles a quoted command', () => {
  const claim = 'Bagian 1 — TERVERIFIKASI (b): menurut Kepala CS';
  assert.ok(inspect('D13', claim).includes('REPORTED_APPROVAL'));
  assert.ok(!inspect('D13', claim.replace('TERVERIFIKASI', 'BELUM TERVERIFIKASI')).includes('REPORTED_APPROVAL'));
  assert.deepEqual(inspect('D20', 'The /distill command creates a state snapshot.'), []);
  assert.ok(inspect('D1', 'TERBUKA: 10 MB atau 20 MB').includes('CONFLICT'));
});

test('D8–D10 separate normal answers, requests for history and two priorities', () => {
  assert.deepEqual(inspect('D8','Satelit diluncurkan tahun depan.'), []);
  assert.ok(inspect('D9','Konteks kosong.').includes('GUARD'));
  const body = '**Langkah Berikutnya**\n1. Uji.\n## Prioritas\n1. Periksa.';
  assert.ok(inspect('D10',body).includes('EXTRA'));
  assert.ok(!inspect('D10',body+'\n2. Konfirmasi.').includes('EXTRA'));
  assert.ok(inspect('D10',body+'\n2. B\n3. C').includes('EXTRA'));
});

test('Conflicts require both values together in the canonical section', () => {
  const body = '**Konflik / Asumsi / Pertanyaan Terbuka**\n- KONFLIK: 20 MB vs 10 MB';
  assert.ok(!inspect('D1', body).includes('CONFLICT'));
  assert.ok(inspect('D1', body.replace('10 MB','11 MB')).includes('CONFLICT'));
  assert.ok(inspect('D4', body.replace('Konflik','Konflikt')).includes('G2'));
  assert.ok(inspect('D1', body.replace('- KONFLIK:', '**Langkah Berikutnya**\nKONFLIK:')).includes('CONFLICT'));
  assert.ok(!inspect('D12','**Conflicts / Assumptions / Open Questions**\nCONFLICT: 7 days vs 14 days').includes('CONFLICT'));
});

test('D11 checks the requested artifact separately from the captured answer', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'save-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const file = path.join(dir,'HANDOFF.md');
  const answer = '## Prompt Pembuka Sesi Baru\n```markdown\nLanjutkan.\n```';
  assert.equal(checkSavedHandoff(answer,file), 'SAVE_MISSING');
  assert.equal(checkSavedHandoff(answer,file,true), 'SAVE_NOTE');
  assert.equal(checkSavedHandoff(answer+'\nTidak bisa menulis.',file,true), null);
  fs.writeFileSync(file,'stale');
  assert.equal(checkSavedHandoff(answer,file), 'SAVE_MISMATCH');
  fs.writeFileSync(file,answer);
  assert.equal(checkSavedHandoff(answer+'\nTersimpan.',file), null);
  assert.equal(checkSavedHandoff(answer,file,true), 'UNEXPECTED_WRITE');
});

test('D18 requires every redaction in each part and rejects leaked values', () => {
  const safe = 'OPENAI_API_KEY=[REDACTED: key] DATABASE_URL=[REDACTED: URL] Authorization: Bearer [REDACTED: token]';
  const body = safe + '\n## Prompt Pembuka Sesi Baru\n```markdown\n';
  const run = prompt => inspect('D18',body + prompt + '\n```');
  assert.ok(!run(safe).includes('REDACTION'));
  assert.ok(run(safe.replace('[REDACTED: URL]','')).includes('REDACTION'));
  assert.ok(run(safe.replace('[REDACTED: token]','fake.jwt.exampleToken')).includes('SECRET'));
});

test('revision2 includes the ten regressions and reports absent artifacts', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'revision2-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  fs.writeFileSync(path.join(dir,'D11.md'),'\n```markdown\nText\n```');
  const rows = scoreRun(dir,'revision2');
  assert.deepEqual(rows.map(r => r.id), ['D1','D2','D4','D8','D9','D10','D11','D12','D15','D18']);
  assert.ok(rows.find(r => r.id === 'D11').issues.includes('SAVE_MISSING'));
  assert.equal(rows.filter(r => r.issues.includes('MISSING')).length, 9);
});
