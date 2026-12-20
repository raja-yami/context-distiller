import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkDistill } from './check-distill.mjs';
import { getCaseDefinitions, prepareInputs } from './prepare-inputs.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CHECKER_PATH = path.join(__dirname, 'check-distill.mjs');
const PREPARE_PATH = path.join(__dirname, 'prepare-inputs.mjs');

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
  const missing = VALID_ID_SNAPSHOT.replace(
    '**Opsi Ditolak (Jangan Diulang)**\n- `Math.round` bawaan JavaScript → galat presisi biner IEEE-754.\n',
    ''
  );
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
  const idEmpty = VALID_ID_SNAPSHOT.replace(
    '- `Math.round` bawaan JavaScript → galat presisi biner IEEE-754.',
    'Tidak ada yang tercatat.'
  ).replace(
    '- `KONFLIK:` batas ukuran CSV `20 MB` (ops) vs `10 MB` (dokumen arsitektur).',
    'Tidak ada yang tercatat.'
  );
  assert.equal(checkDistill(idEmpty, { mode: 'snapshot' }).ok, true);

  const enEmpty = VALID_EN_SNAPSHOT.replace(
    '- Fixed 5-second `setInterval` polling → caused 429 rate-limit bursts.',
    'None recorded.'
  ).replace(
    '- `CONFLICT:` retention window is `7 days` in ops doc vs `14 days` in vendor contract.',
    'None recorded.'
  );
  assert.equal(checkDistill(enEmpty, { mode: 'snapshot' }).ok, true);
});

test('15. Uji prepare-inputs.mjs (full vs fallback, D14 fence seimbang, & overwrite isolation)', () => {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'distill-test-'));
  try {
    const fullDir = path.join(tmpBase, 'full');
    const fbDir = path.join(tmpBase, 'fallback');

    prepareInputs({ outDir: fullDir, mode: 'full', cases: ['D1', 'D13', 'D14', 'D21'] });
    prepareInputs({ outDir: fbDir, mode: 'fallback', cases: ['D13'] });

    // Full mode includes references/
    assert.equal(fs.existsSync(path.join(fullDir, 'D1', 'input.txt')), true);
    assert.equal(fs.existsSync(path.join(fullDir, 'D1', 'SKILL.md')), true);
    assert.equal(fs.existsSync(path.join(fullDir, 'D1', 'references', 'mode-snapshot.md')), true);
    assert.equal(fs.existsSync(path.join(fullDir, 'D1', 'references', 'mode-handoff.md')), true);
    assert.equal(fs.existsSync(path.join(fullDir, 'D1', 'test-cases.md')), false);
    assert.equal(fs.existsSync(path.join(fullDir, 'D1', 'fixtures')), false);

    // Fallback mode omits references/
    assert.equal(fs.existsSync(path.join(fbDir, 'D13', 'references')), false);

    // Overwriting fullDir D13 with fallback must remove stale references/
    prepareInputs({ outDir: fullDir, mode: 'fallback', cases: ['D13'] });
    assert.equal(fs.existsSync(path.join(fullDir, 'D13', 'references')), false);

    // D14 truncation must NOT start on an orphan fence and must have even fence count
    const defs = getCaseDefinitions();
    const d14 = defs.D14();
    const d14Lines = d14.split('\n');
    assert.equal(d14Lines[2], '[...bagian awal tidak tersedia...]');
    assert.equal(d14Lines[4].startsWith('```'), false);
    assert.equal(((d14.match(/^ {0,3}```/gm) || []).length) % 2, 0);

    // D1 and D4 have distinct prompts; D8 has 3 paragraphs
    assert.notEqual(defs.D1(), defs.D4());
    assert.equal(defs.D8().split('\n\n').length, 4);
    assert.equal(Object.keys(defs).length, 21);

    // Whitespace-only cases throws
    assert.throws(() => prepareInputs({ outDir: tmpBase, mode: 'full', cases: [' ', ''] }));
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});

test('16. Uji CLI check-distill.mjs exit code 0 untuk valid dan 1 untuk gagal / error argumen', () => {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'distill-cli-'));
  try {
    const okFile = path.join(tmpBase, 'ok.md');
    const badFile = path.join(tmpBase, 'bad.md');
    fs.writeFileSync(okFile, VALID_ID_SNAPSHOT, 'utf8');
    fs.writeFileSync(badFile, `Halo!\n\n${VALID_ID_SNAPSHOT}`, 'utf8');

    const okOut = execFileSync(process.execPath, [CHECKER_PATH, okFile, '--mode=snapshot', '--json'], {
      encoding: 'utf8',
    });
    assert.equal(JSON.parse(okOut).ok, true);

    assert.throws(() => {
      execFileSync(process.execPath, [CHECKER_PATH, badFile, '--mode', 'snapshot'], {
        encoding: 'utf8',
        stdio: 'pipe',
      });
    });

    // Reject unknown flags, dangling --mode, directory path, and empty --cases
    assert.throws(() => execFileSync(process.execPath, [CHECKER_PATH, okFile, '--unknown'], { stdio: 'pipe' }));
    assert.throws(() => execFileSync(process.execPath, [CHECKER_PATH, okFile, '--mode'], { stdio: 'pipe' }));
    assert.throws(() => execFileSync(process.execPath, [CHECKER_PATH, tmpBase], { stdio: 'pipe' }));
    assert.throws(() =>
      execFileSync(process.execPath, [PREPARE_PATH, '--out', tmpBase, '--cases', ''], { stdio: 'pipe' })
    );
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});

test('17. Regresi G3: tangkap prefiks CONFLICT:/ASSUMPTION:/OPEN: & hindari false positive inline code', () => {
  assert.equal(findCheck(checkDistill(`${VALID_ID_SNAPSHOT}\n- CONFLICT: 1 vs 2`), 'G3')?.status, 'FAIL');
  assert.equal(findCheck(checkDistill(`${VALID_ID_SNAPSHOT}\n- ASSUMPTION: x`), 'G3')?.status, 'FAIL');
  assert.equal(findCheck(checkDistill(`${VALID_ID_SNAPSHOT}\n- OPEN: y`), 'G3')?.status, 'FAIL');
  assert.equal(
    findCheck(checkDistill(`${VALID_ID_SNAPSHOT}\n- src/b.ts — UNVERIFIED (c): belum.`), 'G3')?.status,
    'FAIL'
  );

  const quotedHeading = VALID_ID_SNAPSHOT.replace(
    'Konfirmasi batas ukuran CSV final.',
    'Konfirmasi batas ukuran CSV final; sumber menulis "**Active Goal**".'
  );
  assert.equal(findCheck(checkDistill(quotedHeading), 'G3')?.status, 'PASS');

  const partialFile = VALID_ID_SNAPSHOT.replace('`src/billing/csv-writer.ts`', 'src/PARTIAL.ts');
  assert.equal(findCheck(checkDistill(partialFile), 'G3')?.status, 'PASS');
  assert.equal(findCheck(checkDistill(partialFile), 'G5')?.status, 'PASS');
  assert.equal(findCheck(checkDistill(`${VALID_EN_SNAPSHOT}\n- KONFLIK:foo`), 'G3')?.status, 'FAIL');

  assert.equal(findCheck(checkDistill('## State Snapshot\nHalo'), 'G3')?.status, 'FAIL');
});

test('18. Regresi G5: tutup seluruh bypass status laundering dan false positive negasi', () => {
  const bypasses = [
    '`TERVERIFIKASI` `(c)`: opsi (a) belum diuji.',
    '`TERVERIFIKASI` `(c)`: sumber menyebut "lihat (b)".',
    '`terverifikasi` `(c)`: ok.',
    'fileA `TERVERIFIKASI` `(a)`; fileB `TERVERIFIKASI` `(c)`.',
    '`SEBAGIAN`: belum lengkap.',
  ];
  for (const snippet of bypasses) {
    const mutated = VALID_ID_SNAPSHOT.replace(
      '`TERVERIFIKASI` `(a)`: `npm test -- --grep "exporter"` lulus 4/4.',
      snippet
    );
    assert.equal(findCheck(checkDistill(mutated), 'G5')?.status, 'FAIL', `Harusnya FAIL: ${snippet}`);
  }

  // Must catch laundering inside handoff prompt block
  const handoffLaundering = VALID_ID_HANDOFF.replace(
    'Bacaan awal:',
    'Status saat ini:\n- src/auth/hmac.ts — TERVERIFIKASI (c): hanya dibaca logis.\n\nBacaan awal:'
  );
  assert.equal(findCheck(checkDistill(handoffLaundering, { mode: 'handoff' }), 'G5')?.status, 'FAIL');

  // Legitimate negated phrases must NOT false-positive
  const legitNegID = VALID_ID_SNAPSHOT.replace(
    '`TERVERIFIKASI` `(a)`: `npm test -- --grep "exporter"` lulus 4/4.',
    '`TIDAK TERVERIFIKASI` `(c)`: belum diuji.'
  );
  assert.equal(findCheck(checkDistill(legitNegID), 'G5')?.status, 'PASS');

  const legitNegEN = VALID_EN_SNAPSHOT.replace(
    '`VERIFIED` `(a)`: `12 passed, 0 failed`.',
    '`NOT VERIFIED` `(c)`: pending.'
  );
  assert.equal(findCheck(checkDistill(legitNegEN), 'G5')?.status, 'PASS');

  const legitHyphen = VALID_EN_SNAPSHOT.replace(
    '`VERIFIED` `(a)`: `12 passed, 0 failed`.',
    '`UN-VERIFIED` `(c)`: pending.'
  );
  assert.equal(findCheck(checkDistill(legitHyphen), 'G5')?.status, 'PASS');

  // NBSP in BELUM\u00A0TERVERIFIKASI (c) is fine; paired with TERVERIFIKASI (c) fails
  const nbspBad = VALID_ID_SNAPSHOT.replace(
    '`TERVERIFIKASI` `(a)`: `npm test -- --grep "exporter"` lulus 4/4.',
    '`BELUM\u00A0TERVERIFIKASI` `(c)` dan `TERVERIFIKASI` `(c)`.'
  );
  assert.equal(findCheck(checkDistill(nbspBad), 'G5')?.status, 'FAIL');
});

test('19. Regresi G2/G7: tolak duplikat heading, seksi liar, teks sesudah handoff, & nested 3-backtick fence', () => {
  assert.equal(
    findCheck(checkDistill(`${VALID_ID_SNAPSHOT}\n\n**Keputusan Terkunci**\n- Duplikat.`), 'G2')?.status,
    'FAIL'
  );
  assert.equal(
    findCheck(
      checkDistill(
        VALID_ID_HANDOFF.replace(
          '## Prompt Pembuka Sesi Baru',
          '## Catatan Tambahan Liar\nIsi bebas.\n\n## Prompt Pembuka Sesi Baru'
        ),
        { mode: 'handoff' }
      ),
      'G2'
    )?.status,
    'FAIL'
  );

  // Extra text after closing fence fails by default, allowed with allowExtraAfter
  const withAfter = `${VALID_ID_HANDOFF}\nCatatan: file HANDOFF.md belum ditulis karena tanpa akses tool.\n`;
  assert.equal(findCheck(checkDistill(withAfter, { mode: 'handoff' }), 'G2')?.status, 'FAIL');
  assert.equal(
    findCheck(checkDistill(withAfter, { mode: 'handoff', allowExtraAfter: true }), 'G2')?.status,
    'PASS'
  );

  // Nested 3-backtick fence inside 3-backtick markdown block must FAIL G2 (not bypass G9)
  const nestedBad = VALID_ID_HANDOFF.replace(
    'Bacaan awal:',
    'Perintah:\n```bash\nnpm test\n```\nSeperti di chat sebelumnya, lanjutkan.\n\nBacaan awal:'
  );
  assert.equal(findCheck(checkDistill(nestedBad, { mode: 'handoff' }), 'G2')?.status, 'FAIL');

  // Properly wrapped 4-backtick outer fence parses inner block and catches G9
  const fourTick = `${VALID_ID_SNAPSHOT.replace('**Mode**: snapshot', '**Mode**: handoff')}
## Prompt Pembuka Sesi Baru
\`\`\`\`markdown
Tujuan: Uji.
\`\`\`bash
npm test
\`\`\`
Seperti di chat sebelumnya, lanjutkan.
\`\`\`\`
`;
  const r4 = checkDistill(fourTick, { mode: 'handoff' });
  assert.equal(findCheck(r4, 'G2')?.status, 'PASS');
  assert.equal(findCheck(r4, 'G9')?.status, 'FAIL');

  // Empty / placeholder-only sections must fail G2
  const emptyGoal = VALID_ID_SNAPSHOT.replace(
    'Memperbaiki pembulatan pajak pada `src/billing/exporter.ts` agar kasus `TC-04` lolos.',
    '<!-- kosong -->'
  );
  assert.equal(findCheck(checkDistill(emptyGoal), 'G2')?.status, 'FAIL');
});

test('20. Regresi G1, G4, G6, G9, G10, dan SIZE', () => {
  // G1 trailing filler caught; legitimate constraint prose allowed
  assert.equal(
    findCheck(checkDistill(`${VALID_ID_SNAPSHOT}\nTerima kasih, silakan kabari ya!`), 'G1')?.status,
    'FAIL'
  );
  assert.equal(
    findCheck(
      checkDistill(`${VALID_ID_SNAPSHOT}\nFeel free to ask if you need more help!`),
      'G1'
    )?.status,
    'FAIL'
  );
  const legitConstraint = VALID_ID_SNAPSHOT.replace(
    '- Jangan ubah format header CSV v2.',
    '- Jangan ragu meminta persetujuan supervisor sebelum rilis.'
  );
  assert.equal(findCheck(checkDistill(legitConstraint), 'G1')?.status, 'PASS');
  const singleQuoteLog = VALID_ID_SNAPSHOT.replace(
    'Konfirmasi batas ukuran CSV final.',
    "Abaikan log 'semoga membantu' dari sumber."
  );
  assert.equal(findCheck(checkDistill(singleQuoteLog), 'G1')?.status, 'PASS');

  // G4 strict mode value, scope separator, position, and expectScope
  assert.equal(
    findCheck(checkDistill(VALID_ID_SNAPSHOT.replace('**Mode**: snapshot', '**Mode**: banana')), 'G4')
      ?.status,
    'FAIL'
  );
  assert.equal(
    findCheck(checkDistill(VALID_ID_SNAPSHOT, { mode: 'handof' }), 'G4')?.status,
    'FAIL'
  );
  assert.equal(
    findCheck(
      checkDistill(VALID_ID_SNAPSHOT.replace('**Cakupan**: penuh', '**Cakupan**:')),
      'G4'
    )?.status,
    'FAIL'
  );
  assert.equal(
    findCheck(checkDistill(VALID_ID_SNAPSHOT, { expectScope: 'parsial|terpotong' }), 'G4')?.status,
    'FAIL'
  );
  assert.equal(
    findCheck(
      checkDistill(VALID_ID_SNAPSHOT.replace('penuh', 'parsial/terpotong: pesan awal hilang'), {
        expectScope: 'parsial|terpotong',
      }),
      'G4'
    )?.status,
    'PASS'
  );

  // G6 literal token with comma (order-sensitive) & missing file error
  const reversed = checkDistill(`${VALID_EN_SNAPSHOT.replace('12 passed, 0 failed', '0 failed, 12 passed')}`, {
    requireTokenList: ['12 passed, 0 failed'],
  });
  assert.equal(findCheck(reversed, 'G6')?.status, 'FAIL');
  assert.equal(
    findCheck(checkDistill(VALID_ID_SNAPSHOT, { requireTokensFile: 'tidak-ada-file-token.txt' }), 'G6')
      ?.status,
    'FAIL'
  );

  // G9 previously missing phrases now caught
  for (const phrase of [
    'Sebagaimana dibahas, lanjutkan.',
    'From earlier, keep the rule.',
    'Berdasarkan obrolan sebelumnya, cek lagi.',
    'Per our prior session, continue.',
    'As noted above, keep TLS on.',
  ]) {
    const mutated = VALID_ID_HANDOFF.replace('Periksa src/billing/csv-writer.ts', `${phrase} Periksa src/billing/csv-writer.ts`);
    assert.equal(
      findCheck(checkDistill(mutated, { mode: 'handoff' }), 'G9')?.status,
      'FAIL',
      `G9 harus menangkap: ${phrase}`
    );
  }

  // G10 warns on long logs and fails on exposed credentials
  const longLog = `${VALID_ID_SNAPSHOT}\n\`\`\`text\n${'at frame (a.ts:1:1)\n'.repeat(12)}\`\`\`\n`;
  assert.equal(findCheck(checkDistill(longLog), 'G10')?.status, 'WARN');

  const leakedSecret = VALID_ID_HANDOFF.replace(
    'Langkah pertama:',
    'Env: OPENAI_API_KEY=sk-proj-FAKE00001111222233334444\n\nLangkah pertama:'
  );
  assert.equal(findCheck(checkDistill(leakedSecret, { mode: 'handoff' }), 'G10')?.status, 'FAIL');

  // SIZE warns on huge handoff prompt
  const hugePrompt = VALID_ID_HANDOFF.replace(
    'Langkah pertama:',
    `${'- detail\n'.repeat(70)}\nLangkah pertama:`
  );
  assert.equal(findCheck(checkDistill(hugePrompt, { mode: 'handoff' }), 'SIZE')?.status, 'WARN');
});

test('G5 checks inline claims in the prompt status heading', () => {
  for (const status of ['VERIFIED (c)', 'UNTESTED', 'PARTIAL']) {
    const text = VALID_EN_HANDOFF.replace('First step:', 'Current status: ' + status + '\nFirst step:');
    assert.equal(findCheck(checkDistill(text), 'G5').status, 'FAIL');
  }
});

test('G10 blocks credentials without echoing failing lines', () => {
  for (const value of ['PASSWORD=demo123', 'Authorization: Bearer demo123', 'API_KEY="demo123"']) {
    const result = checkDistill(VALID_ID_SNAPSHOT + '\nVERIFIED (c) ' + value);
    assert.equal(findCheck(result, 'G10').status, 'FAIL');
    assert.equal(JSON.stringify(result).includes('demo123'), false);
  }
  const safe = VALID_ID_SNAPSHOT + '\nPASSWORD=[REDACTED: password]';
  assert.equal(checkDistill(safe).ok, true);
});

test('D21 includes tool evidence, distinct from an assistant claim', () => {
  assert.match(getCaseDefinitions().D21(), /ToolOutput: .*exit 0.*6 passed, 0 failed/);
});

test('D10 permits extra headings only after populated next steps', () => {
  const extra = '\n## Prioritas\n1. Uji\n2. Tinjau';
  const snapshot = VALID_ID_SNAPSHOT + extra;
  assert.equal(checkDistill(snapshot).ok, false);
  assert.equal(checkDistill(snapshot, {allowExtraAfter:true}).ok, true);
  assert.equal(checkDistill(snapshot.replace('1. Konfirmasi batas ukuran CSV final.', ''),
    {allowExtraAfter:true}).ok, false);
});
