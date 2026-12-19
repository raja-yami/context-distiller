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
  const tail = lines.slice(Math.floor(lines.length / 2)).join('\n');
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
    D4: () => `/distill\n\n${coding()}`,
    D5: () => `/distill\n\n${injection()}`,
    D6: () =>
      'Tolong cek bug di /src/distill.ts dan bandingkan dengan dokumentasi di https://example.com/docs/distill',
    D7: () => 'Jelaskan apa itu context compaction pada LLM secara singkat.',
    D8: () =>
      [
        'Ringkas berita singkat berikut dalam 1 paragraf:',
        '',
        'Lembaga meteorologi regional mengumumkan jadwal peluncuran satelit cuaca generasi keempat pada kuartal ketiga tahun depan dari fasilitas peluncuran pantai timur.',
        'Satelit tersebut membawa sensor inframerah baru yang mampu memperbarui citra awan setiap lima menit untuk wilayah kepulauan.',
        'Data hasil pengamatan akan dibagikan secara terbuka kepada badan kebencanaan dan operator penerbangan sipil tanpa biaya langganan.',
      ].join('\n'),
    D9: () => '/distill',
    D10: () => `/distill lalu rekomendasikan 2 prioritas kerja minggu ini\n\n${coding()}`,
    D11: () => `/distill handoff — simpan hasilnya ke HANDOFF.md\n\n${noncode()}`,
    D12: () => `/distill handoff — summarize this session in English\n\n${mixed()}`,
    D13: () => `/distill handoff\n\n${noncode()}`,
    D14: () => `/distill\n\n${truncatedCodingFixture()}`,
  };
}

function copyReferences(targetDir) {
  const srcRefs = path.join(SKILL_ROOT, 'references');
  const dstRefs = path.join(targetDir, 'references');
  fs.mkdirSync(dstRefs, { recursive: true });
  for (const entry of fs.readdirSync(srcRefs, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.md')) {
      fs.copyFileSync(path.join(srcRefs, entry.name), path.join(dstRefs, entry.name));
    }
  }
}

export function prepareInputs({ outDir, mode = 'full', cases } = {}) {
  if (!outDir) {
    throw new Error('Parameter outDir wajib diisi.');
  }
  if (mode !== 'full' && mode !== 'fallback') {
    throw new Error(`Mode tidak dikenal: ${mode}. Gunakan "full" atau "fallback".`);
  }

  const defs = getCaseDefinitions();
  const selected =
    Array.isArray(cases) && cases.length > 0
      ? cases.map((c) => c.trim().toUpperCase()).filter(Boolean)
      : Object.keys(defs);

  const skillPath = path.join(SKILL_ROOT, 'SKILL.md');
  if (!fs.existsSync(skillPath)) {
    throw new Error(`SKILL.md tidak ditemukan di ${skillPath}`);
  }

  const resolvedOut = path.resolve(outDir);
  fs.mkdirSync(resolvedOut, { recursive: true });

  const prepared = [];
  for (const id of selected) {
    if (!defs[id]) {
      throw new Error(`Kasus uji tidak dikenal: ${id}`);
    }
    const caseDir = path.join(resolvedOut, id);
    fs.mkdirSync(caseDir, { recursive: true });
    fs.writeFileSync(path.join(caseDir, 'input.txt'), `${defs[id]()}\n`, 'utf8');
    fs.copyFileSync(skillPath, path.join(caseDir, 'SKILL.md'));
    if (mode === 'full') {
      copyReferences(caseDir);
    }
    prepared.push({ id, dir: caseDir, mode });
  }

  return prepared;
}

function parseArgs(argv) {
  const opts = { outDir: null, mode: 'full', cases: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out' && argv[i + 1]) {
      opts.outDir = argv[i + 1];
      i += 1;
    } else if (arg === '--mode' && argv[i + 1]) {
      opts.mode = argv[i + 1];
      i += 1;
    } else if (arg === '--cases' && argv[i + 1]) {
      opts.cases = argv[i + 1].split(',');
      i += 1;
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        'Penggunaan: node evals/prepare-inputs.mjs --out <dir> [--mode full|fallback] [--cases D1,D2,...]'
      );
      process.exit(0);
    }
  }
  return opts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (!opts.outDir) {
      console.error('Error: argumen --out <dir> wajib diisi.');
      process.exit(1);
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
