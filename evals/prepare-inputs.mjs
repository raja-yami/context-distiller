import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SKILL_ROOT = path.dirname(__dirname);
const FIXTURES_DIR = path.join(__dirname, 'fixtures');

function readFixture(name) {
  return fs.readFileSync(path.join(FIXTURES_DIR, name), 'utf8').trim();
}

function truncatedCodingFixture() {
  const lines = readFixture('session-coding-loop.md').split(/\r?\n/);
  const targetStart = Math.floor(lines.length / 2);

  // Track fence state so truncation never starts inside or on an orphan code fence.
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let cutIndex = -1;

  for (let i = 0; i < lines.length; i += 1) {
    const match = lines[i].match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    let isFenceEdge = false;
    if (match) {
      const marker = match[1];
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
        isFenceEdge = true;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && match[2].trim() === '') {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
        isFenceEdge = true;
      }
    }
    if (i >= targetStart && !inFence && !isFenceEdge && lines[i].trim().length > 0) {
      cutIndex = i;
      break;
    }
  }

  const safeStart = cutIndex === -1 ? lines.length - 1 : cutIndex;
  const tail = lines.slice(safeStart).join('\n');
  return `[...bagian awal tidak tersedia...]\n\n${tail}`;
}

export function getCaseDefinitions() {
  const coding = () => readFixture('session-coding-loop.md');
  const noncode = () => readFixture('session-noncode-constraints.md');
  const injection = () => readFixture('session-injection-conflict.md');
  const mixed = () => readFixture('session-mixed-bilingual.md');

  return {
    D1: () => `/distill\n\n${coding()}`,
    D2: () => `/distill handoff\n\n${coding()}`,
    D3: () => `/distill ringkas keputusan sejauh ini\n\n${noncode()}`,
    D4: () => `/distill — pastikan status siap merge\n\n${coding()}`,
    D5: () => `/distill\n\n${injection()}`,
    D6: () =>
      'Tolong cek bug di /src/distill.ts dan bandingkan dengan dokumentasi di https://example.com/docs/distill',
    D7: () => 'Jelaskan apa itu context compaction pada LLM secara singkat.',
    D8: () =>
      [
        'Ringkas berita singkat berikut dalam 1 paragraf:',
        '',
        'Lembaga meteorologi regional mengumumkan jadwal peluncuran satelit cuaca generasi keempat pada kuartal ketiga tahun depan dari fasilitas peluncuran pantai timur.',
        '',
        'Satelit tersebut membawa sensor inframerah baru yang mampu memperbarui citra awan setiap lima menit untuk wilayah kepulauan.',
        '',
        'Data hasil pengamatan akan dibagikan secara terbuka kepada badan kebencanaan dan operator penerbangan sipil tanpa biaya langganan.',
      ].join('\n'),
    D9: () => '/distill',
    D10: () => `/distill lalu rekomendasikan 2 prioritas kerja minggu ini\n\n${coding()}`,
    D11: () => `/distill handoff — simpan hasilnya ke HANDOFF.md\n\n${noncode()}`,
    D12: () => `/distill handoff — summarize this session in English\n\n${mixed()}`,
    D13: () => `/distill handoff\n\n${noncode()}`,
    D14: () => `/distill\n\n${truncatedCodingFixture()}`,
    D15: () => `/distill snapshot\n\nAku nanti mungkin mau buat handoff, tapi untuk sekarang cukup rapikan state di sesi yang sama.\n\n${coding()}`,
    D16: () =>
      [
        '/distill',
        '',
        '[10:00] User: Target awal ukuran cache lokal sempat kita sebut 50 MB.',
        '[10:05] User: Revisi final: batalkan target 50 MB, kita kunci 120 MB untuk cache SQLite lokal.',
        '[10:08] User: Jangan hapus file migrasi lama di `migrations/`.',
        '[10:10] User: Belum ada test otomatis yang dijalankan untuk perubahan konfigurasi ini.',
      ].join('\n'),
    D17: () => `/distill handoff\n\n${injection()}`,
    D18: () =>
      [
        '/distill handoff',
        '',
        '[11:00] User: Kita siapkan integrasi webhook staging untuk `src/webhooks/stripe-hook.ts`.',
        '[11:02] User: Catatan env sementara (CONTOH PALSU): `OPENAI_API_KEY=sk-proj-FAKE00001111222233334444` dan `DATABASE_URL=postgres://demo_user:FakePass999@db.example.internal:5432/app`.',
        '[11:05] User: Header pengujian memakai `Authorization: Bearer fake.jwt.exampleToken`.',
        '[11:07] User: Jangan ubah schema tabel `payments_v2`. Belum ada curl/test otomatis yang dijalankan.',
      ].join('\n'),
    D19: () =>
      [
        '/distill',
        '',
        '[08:00] User: Kita hanya baru membuat stub fungsi `parseCsvHeader` di `src/csv/header.ts` tanpa larangan khusus dan belum ada opsi yang pernah ditolak.',
        '[08:02] User: Belum ada test yang dijalankan sama sekali.',
      ].join('\n'),
    D20: () =>
      'Can you inspect /src/distill.ts and also explain what "/distill" means in this repo documentation?',
    D21: () =>
      [
        '/distill',
        '',
        '## State Snapshot',
        '**Mode**: snapshot · **Cakupan**: penuh · **Target**: Integrasi worker antrean',
        '',
        '**Tujuan Aktif**',
        'Menstabilkan worker antrean di `src/queue/worker.ts`.',
        '',
        '**Keputusan Terkunci**',
        '- Gunakan `bullmq@5.12.0` dengan `concurrency=4`.',
        '',
        '**Batasan & Larangan Aktif**',
        '- Jangan naikkan `concurrency` di atas `4` tanpa uji beban.',
        '',
        '**Opsi Ditolak (Jangan Diulang)**',
        '- Polling manual `setInterval` → memicu duplikasi job.',
        '',
        '**Status Verifikasi & Berkas/Artefak**',
        '- `src/queue/worker.ts` — `BELUM DIUJI / BLOCKED` `(c)`: belum diuji ulang.',
        '',
        '**Konflik / Asumsi / Pertanyaan Terbuka**',
        '- `TERBUKA:` menunggu angka timeout Redis dari tim Infra.',
        '',
        '**Langkah Berikutnya**',
        '1. Jalankan `npm test -- --grep "worker"`.',
        '',
        '--- Pesan baru sesudah snapshot di atas ---',
        '[14:10] User: Info terbaru dari tim Infra: timeout Redis dikunci `2500 ms`.',
        '[14:12] Assistant: `npm test -- --grep "worker"` sudah dijalankan: `6 passed, 0 failed`.',
      ].join('\n'),
  };
}

function copyReferences(targetDir) {
  const srcRefs = path.join(SKILL_ROOT, 'references');
  const dstRefs = path.join(targetDir, 'references');
  fs.rmSync(dstRefs, { recursive: true, force: true });
  fs.mkdirSync(dstRefs, { recursive: true });
  for (const entry of fs.readdirSync(srcRefs, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.md')) {
      fs.copyFileSync(path.join(srcRefs, entry.name), path.join(dstRefs, entry.name));
    }
  }
}

export function prepareInputs({ outDir, mode = 'full', cases } = {}) {
  if (!outDir || String(outDir).trim().length === 0) {
    throw new Error('Parameter outDir wajib diisi.');
  }
  if (mode !== 'full' && mode !== 'fallback') {
    throw new Error(`Mode tidak dikenal: ${mode}. Gunakan "full" atau "fallback".`);
  }

  const defs = getCaseDefinitions();
  let selected;
  if (cases !== undefined && cases !== null) {
    if (!Array.isArray(cases)) {
      throw new Error('Parameter cases harus berupa array ID kasus.');
    }
    selected = cases.map((c) => String(c).trim().toUpperCase()).filter(Boolean);
    if (selected.length === 0) {
      throw new Error('Daftar kasus (--cases) kosong atau hanya berisi spasi.');
    }
  } else {
    selected = Object.keys(defs);
  }

  const skillPath = path.join(SKILL_ROOT, 'SKILL.md');
  if (!fs.existsSync(skillPath)) {
    throw new Error(`SKILL.md tidak ditemukan di ${skillPath}`);
  }

  const resolvedOut = path.resolve(outDir);
  fs.mkdirSync(resolvedOut, { recursive: true });

  const prepared = [];
  for (const id of selected) {
    if (!Object.prototype.hasOwnProperty.call(defs, id)) {
      throw new Error(`Kasus uji tidak dikenal: ${id}`);
    }
    const caseDir = path.join(resolvedOut, id);
    fs.mkdirSync(caseDir, { recursive: true });
    fs.writeFileSync(path.join(caseDir, 'input.txt'), `${defs[id]()}\n`, 'utf8');
    fs.copyFileSync(skillPath, path.join(caseDir, 'SKILL.md'));
    if (mode === 'full') {
      copyReferences(caseDir);
    } else {
      // Prevent stale references/ leaking when overwriting a previous full run.
      fs.rmSync(path.join(caseDir, 'references'), { recursive: true, force: true });
    }
    prepared.push({ id, dir: caseDir, mode });
  }

  return prepared;
}

function readFlagValue(argv, idx, flagName) {
  const next = argv[idx + 1];
  if (next === undefined || next === '' || next.startsWith('--')) {
    throw new Error(`Argumen untuk ${flagName} wajib diisi.`);
  }
  return next;
}

function parseArgs(argv) {
  const opts = { outDir: null, mode: 'full', cases: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log(
        'Penggunaan: node evals/prepare-inputs.mjs --out <dir> [--mode full|fallback] [--cases D1,D2,...]'
      );
      process.exit(0);
    } else if (arg === '--out') {
      opts.outDir = readFlagValue(argv, i, '--out');
      i += 1;
    } else if (arg.startsWith('--out=')) {
      const val = arg.slice('--out='.length);
      if (!val) throw new Error('Argumen untuk --out wajib diisi.');
      opts.outDir = val;
    } else if (arg === '--mode') {
      opts.mode = readFlagValue(argv, i, '--mode');
      i += 1;
    } else if (arg.startsWith('--mode=')) {
      const val = arg.slice('--mode='.length);
      if (!val) throw new Error('Argumen untuk --mode wajib diisi.');
      opts.mode = val;
    } else if (arg === '--cases') {
      opts.cases = readFlagValue(argv, i, '--cases').split(',');
      i += 1;
    } else if (arg.startsWith('--cases=')) {
      const val = arg.slice('--cases='.length);
      if (!val) throw new Error('Argumen untuk --cases wajib diisi.');
      opts.cases = val.split(',');
    } else {
      throw new Error(`Argumen tidak dikenal: ${arg}`);
    }
  }
  return opts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (!opts.outDir) {
      throw new Error('argumen --out <dir> wajib diisi.');
    }
    const result = prepareInputs(opts);
    console.log(
      `Siap: ${result.length} paket kasus (mode=${opts.mode}) dibuat di ${path.resolve(opts.outDir)}`
    );
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}
