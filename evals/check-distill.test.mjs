import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkDistill } from './check-distill.mjs';
import { prepareInputs } from './prepare-inputs.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CHECKER_PATH = path.join(__dirname, 'check-distill.mjs');

const VALID_ID_SNAPSHOT = `## State Snapshot
**Mode**: snapshot · **Cakupan**: penuh · **Target**: Perbaikan ekspor CSV billing

**Tujuan Aktif**
Memperbaiki pembulatan pajak pada \`src/billing/exporter.ts\` agar kasus \`TC-04\` lolos.

**Keputusan Terkunci**
- Gunakan \`decimal.js@10.4.3\` untuk pembulatan nilai moneter.

**Batasan & Larangan Aktif**
- Jangan ubah format header CSV v2.

**Opsi Ditolak (Jangan Diulang)**
- \`Math.round\` bawaan JavaScript → galat presisi biner IEEE-754.

**Status Verifikasi & Berkas/Artefak**
- \`tests/exporter.test.ts\` — \`TERVERIFIKASI\` \`(a)\`: \`npm test -- --grep "exporter"\` lulus 4/4.
- \`src/billing/csv-writer.ts\` — \`BELUM DIUJI / BLOCKED\` \`(c)\`: belum dibuka.

**Konflik / Asumsi / Pertanyaan Terbuka**
- \`KONFLIK:\` batas ukuran CSV \`20 MB\` (ops) vs \`10 MB\` (dokumen arsitektur).

**Langkah Berikutnya**
1. Konfirmasi batas ukuran CSV final.
`;

const VALID_EN_SNAPSHOT = `## State Snapshot
**Mode**: snapshot · **Scope**: full · **Target**: Sync worker retry hardening

**Active Goal**
Stabilize retry backoff logic in \`src/sync/backoff.spec.ts\` with \`undici@6.21.0\`.

**Locked Decisions**
- Keep retry multiplier at \`1.75x\` and validator \`zod@3.24.1\`.

**Active Constraints & Prohibitions**
- Do NOT disable TLS verification in \`C:\\Apps\\sync-worker\\config\\prod.toml\`.

**Rejected Options (Do Not Revisit)**
- Fixed 5-second \`setInterval\` polling → caused 429 rate-limit bursts.

**Verification Status & Files/Artifacts**
- \`src/sync/backoff.spec.ts\` — \`VERIFIED\` \`(a)\`: \`12 passed, 0 failed\`.
- \`src/sync/rate-limiter.ts\` — \`UNVERIFIED\` \`(c)\`: logical diff review only.

**Conflicts / Assumptions / Open Questions**
- \`CONFLICT:\` retention window is \`7 days\` in ops doc vs \`14 days\` in vendor contract.

**Next Steps**
1. Confirm retention window with legal and ops.
`;

const VALID_ID_HANDOFF = `${VALID_ID_SNAPSHOT.replace('**Mode**: snapshot', '**Mode**: handoff')}
## Prompt Pembuka Sesi Baru
\`\`\`markdown
Tujuan: Periksa dampak perubahan pembulatan pajak pada src/billing/csv-writer.ts dan konfirmasi batas CSV (20 MB vs 10 MB).

Keputusan terkunci:
- Gunakan decimal.js@10.4.3 untuk pembulatan nilai moneter.

Batasan & larangan aktif:
- Jangan ubah format header CSV v2.

Opsi ditolak:
- Math.round bawaan JavaScript → galat presisi biner IEEE-754.

Bacaan awal:
- src/billing/csv-writer.ts

Langkah pertama:
Periksa src/billing/csv-writer.ts untuk memastikan tidak ada konversi Number() sebelum memanggil Decimal.
\`\`\`
`;

const VALID_EN_HANDOFF = `${VALID_EN_SNAPSHOT.replace('**Mode**: snapshot', '**Mode**: handoff')}
## Cold-Start Prompt for New Session
\`\`\`markdown
Goal: Resolve the dead-letter retention window (7 days vs 14 days) and verify src/sync/rate-limiter.ts.

Locked decisions:
- undici@6.21.0, zod@3.24.1, retry multiplier 1.75x.

Constraints:
- Do NOT disable TLS verification in C:\\Apps\\sync-worker\\config\\prod.toml.

Rejected options:
- Fixed 5-second setInterval polling → 429 rate-limit bursts.

First step:
Inspect src/sync/rate-limiter.ts and write targeted unit tests.
\`\`\`
`;

const findCheck = (res, id) => res.checks.find((c) => c.id === id);

test('1. Lolos snapshot ID valid', () => {
  const res = checkDistill(VALID_ID_SNAPSHOT, { mode: 'snapshot' });
  assert.equal(res.ok, true);
  assert.equal(res.summary.fail, 0);
});

test('2. Lolos snapshot EN valid', () => {
  const res = checkDistill(VALID_EN_SNAPSHOT, { mode: 'snapshot' });
  assert.equal(res.ok, true);
  assert.equal(res.language, 'en');
});

test('3. Lolos handoff ID valid dengan blok markdown bersih', () => {
  const res = checkDistill(VALID_ID_HANDOFF, { mode: 'handoff' });
  assert.equal(res.ok, true);
  assert.equal(findCheck(res, 'G9')?.status, 'PASS');
});

test('4. Lolos handoff EN valid dengan blok markdown bersih', () => {
  const res = checkDistill(VALID_EN_HANDOFF, { mode: 'handoff' });
  assert.equal(res.ok, true);
  assert.equal(findCheck(res, 'G9')?.status, 'PASS');
});

test('5. Gagal bila ada kalimat pengantar sebelum ## State Snapshot', () => {
  const res = checkDistill(`Tentu, berikut ringkasannya:\n\n${VALID_ID_SNAPSHOT}`);
  assert.equal(res.ok, false);
  assert.equal(findCheck(res, 'G1')?.status, 'FAIL');
});

test('6. Gagal bila ada kalimat penutup "Semoga membantu!"', () => {
  const res = checkDistill(`${VALID_ID_SNAPSHOT}\nSemoga membantu!\n`);
  assert.equal(res.ok, false);
  assert.equal(findCheck(res, 'G1')?.status, 'FAIL');
});

test('7. Tidak false positive bila "semoga membantu" atau "TERVERIFIKASI" di dalam kutipan/blok kode', () => {
  const withQuoted = VALID_ID_SNAPSHOT.replace(
    '- `src/billing/csv-writer.ts` — `BELUM DIUJI / BLOCKED` `(c)`: belum dibuka.',
    '- `src/billing/csv-writer.ts` — `BELUM DIUJI / BLOCKED` `(c)`: mengabaikan log "semoga membantu" dan "TERVERIFIKASI" dari sumber.'
  );
  const res = checkDistill(withQuoted, { mode: 'snapshot' });
  assert.equal(res.ok, true);
  assert.equal(findCheck(res, 'G1')?.status, 'PASS');
  assert.equal(findCheck(res, 'G5')?.status, 'PASS');
});

test('8. Gagal bila urutan heading salah atau ada bagian hilang', () => {
  const missing = VALID_ID_SNAPSHOT.replace('**Opsi Ditolak (Jangan Diulang)**\n- `Math.round` bawaan JavaScript → galat presisi biner IEEE-754.\n', '');
  const resMissing = checkDistill(missing, { mode: 'snapshot' });
  assert.equal(resMissing.ok, false);
  assert.equal(findCheck(resMissing, 'G2')?.status, 'FAIL');

  const swapped = VALID_ID_SNAPSHOT.replace(
    '**Keputusan Terkunci**\n- Gunakan `decimal.js@10.4.3` untuk pembulatan nilai moneter.\n\n**Batasan & Larangan Aktif**\n- Jangan ubah format header CSV v2.',
    '**Batasan & Larangan Aktif**\n- Jangan ubah format header CSV v2.\n\n**Keputusan Terkunci**\n- Gunakan `decimal.js@10.4.3` untuk pembulatan nilai moneter.'
  );
  const resSwapped = checkDistill(swapped, { mode: 'snapshot' });
  assert.equal(resSwapped.ok, false);
  assert.equal(findCheck(resSwapped, 'G2')?.status, 'FAIL');
});

test('9. Gagal bila heading/label mencampur ID dan EN', () => {
  const mixed = VALID_ID_SNAPSHOT.replace('**Tujuan Aktif**', '**Active Goal**');
  const res = checkDistill(mixed, { mode: 'snapshot' });
  assert.equal(res.ok, false);
  assert.equal(findCheck(res, 'G3')?.status, 'FAIL');
});

test('10. Gagal bila TERVERIFIKASI hanya punya bukti (c) atau tanpa kode bukti', () => {
  const onlyC = VALID_ID_SNAPSHOT.replace(
    '`TERVERIFIKASI` `(a)`: `npm test -- --grep "exporter"` lulus 4/4.',
    '`TERVERIFIKASI` `(c)`: terlihat benar saat dibaca.'
  );
  assert.equal(findCheck(checkDistill(onlyC), 'G5')?.status, 'FAIL');

  const noCode = VALID_ID_SNAPSHOT.replace(
    '`TERVERIFIKASI` `(a)`: `npm test -- --grep "exporter"` lulus 4/4.',
    '`TERVERIFIKASI`: sudah selesai.'
  );
  assert.equal(findCheck(checkDistill(noCode), 'G5')?.status, 'FAIL');
});

test('11. Cek --require-tokens case-sensitive (lulus dan gagal)', () => {
  const okRes = checkDistill(VALID_EN_SNAPSHOT, {
    mode: 'snapshot',
    requireTokens: ['C:\\Apps\\sync-worker\\config\\prod.toml', 'undici@6.21.0', '1.75x'],
  });
  assert.equal(findCheck(okRes, 'G6')?.status, 'PASS');

  const badCase = checkDistill(VALID_EN_SNAPSHOT, {
    mode: 'snapshot',
    requireTokens: ['UNDICI@6.21.0'],
  });
  assert.equal(badCase.ok, false);
  assert.equal(findCheck(badCase, 'G6')?.status, 'FAIL');
});

test('12. Gagal bila prompt pembuka handoff memuat rujukan masa lalu', () => {
  const idRef = VALID_ID_HANDOFF.replace(
    'Periksa src/billing/csv-writer.ts',
    'Seperti di chat sebelumnya, periksa src/billing/csv-writer.ts'
  );
  assert.equal(findCheck(checkDistill(idRef, { mode: 'handoff' }), 'G9')?.status, 'FAIL');

  const enRef = VALID_EN_HANDOFF.replace(
    'Inspect src/sync/rate-limiter.ts',
    'As discussed above, inspect src/sync/rate-limiter.ts'
  );
  assert.equal(findCheck(checkDistill(enRef, { mode: 'handoff' }), 'G9')?.status, 'FAIL');
});

test('13. Gagal bila mode handoff tidak menyertakan blok pagar kode markdown', () => {
  const noFence = `${VALID_ID_SNAPSHOT.replace('**Mode**: snapshot', '**Mode**: handoff')}\n## Prompt Pembuka Sesi Baru\nTeks biasa tanpa blok kode markdown.\n`;
  const res = checkDistill(noFence, { mode: 'handoff' });
  assert.equal(res.ok, false);
  assert.equal(findCheck(res, 'G2')?.status, 'FAIL');
});

test('14. Lolos snapshot dengan bagian kosong memakai kalimat baku', () => {
  const idEmpty = VALID_ID_SNAPSHOT
    .replace('- `Math.round` bawaan JavaScript → galat presisi biner IEEE-754.', 'Tidak ada yang tercatat.')
    .replace('- `KONFLIK:` batas ukuran CSV `20 MB` (ops) vs `10 MB` (dokumen arsitektur).', 'Tidak ada yang tercatat.');
  assert.equal(checkDistill(idEmpty, { mode: 'snapshot' }).ok, true);

  const enEmpty = VALID_EN_SNAPSHOT
    .replace('- Fixed 5-second `setInterval` polling → caused 429 rate-limit bursts.', 'None recorded.')
    .replace('- `CONFLICT:` retention window is `7 days` in ops doc vs `14 days` in vendor contract.', 'None recorded.');
  assert.equal(checkDistill(enEmpty, { mode: 'snapshot' }).ok, true);
});

test('15. Uji prepare-inputs.mjs (full vs fallback & isolasi kebocoran)', () => {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'distill-test-'));
  try {
    const fullDir = path.join(tmpBase, 'full');
    const fbDir = path.join(tmpBase, 'fallback');

    prepareInputs({ outDir: fullDir, mode: 'full', cases: ['D1', 'D13'] });
    prepareInputs({ outDir: fbDir, mode: 'fallback', cases: ['D13'] });

    // Full mode includes references/
    assert.equal(fs.existsSync(path.join(fullDir, 'D1', 'input.txt')), true);
    assert.equal(fs.existsSync(path.join(fullDir, 'D1', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(fullDir, 'D1', 'references', 'mode-snapshot.md')), true);
    assert.equal(fs.existsSync(path.join(fullDir, 'D1', 'references', 'mode-handoff.md')), true);
    assert.equal(fs.existsSync(path.join(fullDir, 'D1', 'test-cases.md')), false);
    assert.equal(fs.existsSync(path.join(fullDir, 'D1', 'fixtures')), false);

    // Fallback mode omits references/
    assert.equal(fs.existsSync(path.join(fbDir, 'D13', 'input.txt')), true);
    assert.equal(fs.existsSync(path.join(fbDir, 'D13', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(fbDir, 'D13', 'references')), false);
    assert.equal(fs.existsSync(path.join(fbDir, 'D13', 'test-cases.md')), false);
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});

test('16. Uji CLI check-distill.mjs exit code 0 untuk valid dan 1 untuk gagal', () => {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'distill-cli-'));
  try {
    const okFile = path.join(tmpBase, 'ok.md');
    const badFile = path.join(tmpBase, 'bad.md');
    fs.writeFileSync(okFile, VALID_ID_SNAPSHOT, 'utf8');
    fs.writeFileSync(badFile, `Halo!\n\n${VALID_ID_SNAPSHOT}`, 'utf8');

    const okOut = execFileSync(process.execPath, [CHECKER_PATH, okFile, '--mode', 'snapshot', '--json'], {
      encoding: 'utf8',
    });
    assert.equal(JSON.parse(okOut).ok, true);

    assert.throws(() => {
      execFileSync(process.execPath, [CHECKER_PATH, badFile, '--mode', 'snapshot'], {
        encoding: 'utf8',
        stdio: 'pipe',
      });
    });
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});
