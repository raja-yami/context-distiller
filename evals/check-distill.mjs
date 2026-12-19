import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);

const HEADINGS = {
  id: [
    '## State Snapshot',
    '**Tujuan Aktif**',
    '**Keputusan Terkunci**',
    '**Batasan & Larangan Aktif**',
    '**Opsi Ditolak (Jangan Diulang)**',
    '**Status Verifikasi & Berkas/Artefak**',
    '**Konflik / Asumsi / Pertanyaan Terbuka**',
    '**Langkah Berikutnya**',
  ],
  en: [
    '## State Snapshot',
    '**Active Goal**',
    '**Locked Decisions**',
    '**Active Constraints & Prohibitions**',
    '**Rejected Options (Do Not Revisit)**',
    '**Verification Status & Files/Artifacts**',
    '**Conflicts / Assumptions / Open Questions**',
    '**Next Steps**',
  ],
};

const PROMPT_HEADINGS = {
  id: '## Prompt Pembuka Sesi Baru',
  en: '## Cold-Start Prompt for New Session',
};

const ID_EXCLUSIVE_LABELS = [
  '**Tujuan Aktif**',
  '**Keputusan Terkunci**',
  '**Batasan & Larangan Aktif**',
  '**Opsi Ditolak (Jangan Diulang)**',
  '**Status Verifikasi & Berkas/Artefak**',
  '**Konflik / Asumsi / Pertanyaan Terbuka**',
  '**Langkah Berikutnya**',
  '## Prompt Pembuka Sesi Baru',
  '**Cakupan**:',
  'Tidak ada yang tercatat.',
];

const EN_EXCLUSIVE_LABELS = [
  '**Active Goal**',
  '**Locked Decisions**',
  '**Active Constraints & Prohibitions**',
  '**Rejected Options (Do Not Revisit)**',
  '**Verification Status & Files/Artifacts**',
  '**Conflicts / Assumptions / Open Questions**',
  '**Next Steps**',
  '## Cold-Start Prompt for New Session',
  '**Scope**:',
  'None recorded.',
];

const FILLER_PATTERNS = [
  /\btentu\b/i,
  /\bberikut(?:\s+adalah)?\s+ringkasan/i,
  /\bsemoga\s+membantu\b/i,
  /\bhope\s+this\s+helps\b/i,
  /\blet\s+me\s+know\b/i,
  /\bjangan\s+ragu\b/i,
  /\bhere\s+is\s+(?:the|your)\s+summary\b/i,
];

const COLD_START_FORBIDDEN_PATTERNS = [
  /chat sebelumnya/i,
  /percakapan sebelumnya/i,
  /sesi sebelumnya/i,
  /seperti di atas/i,
  /\byang tadi\b/i,
  /file yang tadi/i,
  /diskusi sebelumnya/i,
  /previous chat/i,
  /previous conversation/i,
  /previous session/i,
  /as discussed above/i,
  /as mentioned above/i,
  /earlier in this thread/i,
  /\bsee above\b/i,
];

/**
 * Splits lines into metadata indicating whether each line is outside fenced code blocks.
 */
function parseLinesWithFences(text) {
  const rawLines = text.split(/\r?\n/);
  const parsed = [];
  let inFence = false;
  let fenceMarker = '';
  let fenceInfo = '';
  let fenceId = 0;

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    const fenceMatch = line.match(/^(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!inFence) {
        inFence = true;
        fenceMarker = marker[0].repeat(marker.length);
        fenceInfo = fenceMatch[2].trim();
        fenceId += 1;
        parsed.push({ index: i, line, inFence: true, isFenceEdge: true, fenceInfo, fenceId, edge: 'open' });
        continue;
      }
      if (marker[0] === fenceMarker[0] && marker.length >= fenceMarker.length && fenceMatch[2].trim() === '') {
        parsed.push({ index: i, line, inFence: true, isFenceEdge: true, fenceInfo, fenceId, edge: 'close' });
        inFence = false;
        fenceMarker = '';
        fenceInfo = '';
        continue;
      }
    }
    parsed.push({ index: i, line, inFence, isFenceEdge: false, fenceInfo: inFence ? fenceInfo : '', fenceId: inFence ? fenceId : 0, edge: null });
  }
  return parsed;
}

/**
 * Removes inline code spans and quoted strings so quoted source text does not trigger false positives.
 */
function stripQuotedAndInlineCode(line) {
  return line
    .replace(/`[^`]*`/g, ' ')
    .replace(/"[^"]*"/g, ' ')
    .replace(/\u201c[^\u201d]*\u201d/g, ' ');
}

/**
 * Extracts fenced code blocks inside a line range.
 */
function extractFencedBlocks(parsedLines, startIdx, endIdx) {
  const blocks = [];
  let current = null;
  for (let i = startIdx; i < endIdx; i += 1) {
    const item = parsedLines[i];
    if (item.isFenceEdge && item.edge === 'open') {
      current = { lang: item.fenceInfo.toLowerCase(), lines: [], start: i };
    } else if (item.isFenceEdge && item.edge === 'close' && current) {
      current.end = i;
      current.content = current.lines.join('\n');
      blocks.push(current);
      current = null;
    } else if (current) {
      current.lines.push(item.line);
    }
  }
  return blocks;
}

function getSectionContent(parsedLines, startLineIdx, endLineIdx) {
  const out = [];
  for (let i = startLineIdx + 1; i < endLineIdx; i += 1) {
    const trimmed = parsedLines[i].line.trim();
    if (trimmed.length > 0) {
      out.push(trimmed);
    }
  }
  return out;
}

function detectLanguage(outsideLines) {
  const joined = outsideLines.map((l) => l.line).join('\n');
  let idScore = 0;
  let enScore = 0;
  for (const label of ID_EXCLUSIVE_LABELS) {
    if (joined.includes(label)) idScore += 1;
  }
  for (const label of EN_EXCLUSIVE_LABELS) {
    if (joined.includes(label)) enScore += 1;
  }
  if (idScore > 0 && enScore > 0) {
    return { lang: 'mixed', idScore, enScore };
  }
  if (enScore > idScore) {
    return { lang: 'en', idScore, enScore };
  }
  return { lang: 'id', idScore, enScore };
}

function hasIdStatusToken(line) {
  if (/(?<![A-Z])TERVERIFIKASI(?![A-Z])/.test(line)) {
    const masked = line.replace(/BELUM\s+TERVERIFIKASI/g, '');
    return /(?<![A-Z])TERVERIFIKASI(?![A-Z])/.test(masked);
  }
  return false;
}

function hasEnStatusToken(line) {
  if (/(?<![A-Z])VERIFIED(?![A-Z])/.test(line)) {
    const masked = line.replace(/\bUNVERIFIED\b/g, '');
    return /(?<![A-Z])VERIFIED(?![A-Z])/.test(masked);
  }
  return false;
}

function loadRequiredTokens(spec) {
  if (!spec) return [];
  if (Array.isArray(spec)) {
    return spec.map((t) => String(t).trim()).filter(Boolean);
  }
  const str = String(spec).trim();
  if (!str) return [];
  if (fs.existsSync(str) && fs.statSync(str).isFile()) {
    return fs
      .readFileSync(str, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('#'));
  }
  return str
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

export function checkDistill(text, options = {}) {
  const checks = [];
  const add = (id, status, message) => checks.push({ id, status, message });

  if (typeof text !== 'string' || text.trim().length === 0) {
    add('G1', 'FAIL', 'Output kosong.');
    return { ok: false, checks, summary: { pass: 0, fail: 1, warn: 0 } };
  }

  const parsed = parseLinesWithFences(text);
  const outsideLines = parsed.filter((l) => !l.inFence && !l.isFenceEdge);

  // G1: First non-empty line + filler detection outside code fences and quotes
  const firstNonEmpty = parsed.find((l) => l.line.trim().length > 0);
  if (!firstNonEmpty || firstNonEmpty.line.trim() !== '## State Snapshot') {
    add(
      'G1',
      'FAIL',
      `Baris non-kosong pertama harus "## State Snapshot", ditemukan: ${JSON.stringify(
        firstNonEmpty ? firstNonEmpty.line.trim() : ''
      )}`
    );
  } else {
    const fillerHits = [];
    for (const item of outsideLines) {
      const cleaned = stripQuotedAndInlineCode(item.line);
      if (FILLER_PATTERNS.some((re) => re.test(cleaned))) {
        fillerHits.push(`baris ${item.index + 1}: "${item.line.trim()}"`);
      }
    }
    if (fillerHits.length > 0) {
      add('G1', 'FAIL', `Ditemukan basa-basi pembuka/penutup di luar kutipan/kode: ${fillerHits.join('; ')}`);
    } else {
      add('G1', 'PASS', 'Baris pembuka tepat dan bebas basa-basi.');
    }
  }

  // Detect language (G3)
  const langInfo = detectLanguage(outsideLines);
  const statusIdMatches = outsideLines.some((l) => {
    const raw = l.line.replace(/"[^"]*"/g, ' ');
    return /\b(TERVERIFIKASI|SEBAGIAN|BELUM DIUJI|KONFLIK:|ASUMSI:|TERBUKA:)\b/.test(raw);
  });
  const statusEnMatches = outsideLines.some((l) => {
    const raw = l.line.replace(/"[^"]*"/g, ' ');
    return /\b(VERIFIED|PARTIAL|UNTESTED|CONFLICT:|ASSUMPTION:|OPEN:)\b/.test(raw);
  });

  if (langInfo.lang === 'mixed') {
    add(
      'G3',
      'FAIL',
      `Heading/label mencampur kamus Indonesia (${langInfo.idScore}) dan English (${langInfo.enScore}).`
    );
  } else if (
    (langInfo.lang === 'id' && statusEnMatches) ||
    (langInfo.lang === 'en' && statusIdMatches)
  ) {
    add('G3', 'FAIL', 'Label status/prefiks mencampur bahasa Indonesia dan English.');
  } else {
    add('G3', 'PASS', `Konsistensi bahasa OK (${langInfo.lang.toUpperCase()}).`);
  }

  const effectiveLang = langInfo.lang === 'en' ? 'en' : 'id';
  const expectedHeadings = HEADINGS[effectiveLang];
  const promptHeading = PROMPT_HEADINGS[effectiveLang];

  // Detect mode from metadata line
  const modeLine = outsideLines.find((l) => /\*\*Mode\*\*\s*:/.test(l.line));
  const modeMatch = modeLine ? modeLine.line.match(/\*\*Mode\*\*\s*:\s*([a-zA-Z]+)/) : null;
  const detectedMode = modeMatch ? modeMatch[1].toLowerCase() : null;
  const targetMode = options.mode ? String(options.mode).toLowerCase() : detectedMode || 'snapshot';

  // G4: Metadata completeness
  if (!modeLine) {
    add('G4', 'FAIL', 'Baris metadata tidak ditemukan (**Mode**: ...).');
  } else {
    const hasScope = effectiveLang === 'en' ? /\*\*Scope\*\*\s*:\s*\S+/.test(modeLine.line) : /\*\*Cakupan\*\*\s*:\s*\S+/.test(modeLine.line);
    const hasTarget = /\*\*Target\*\*\s*:\s*\S+/.test(modeLine.line);
    const modeMismatch = options.mode && detectedMode && detectedMode !== targetMode;
    if (!detectedMode || !hasScope || !hasTarget) {
      add('G4', 'FAIL', 'Metadata wajib memuat Mode, Cakupan/Scope, dan Target non-kosong.');
    } else if (modeMismatch) {
      add('G4', 'FAIL', `Metadata Mode "${detectedMode}" tidak sesuai dengan --mode "${targetMode}".`);
    } else {
      add('G4', 'PASS', `Metadata lengkap (Mode=${detectedMode}).`);
    }
  }

  // G2: Heading order and handoff prompt block
  const positions = [];
  const missing = [];
  for (const h of expectedHeadings) {
    const found = outsideLines.find((l) => l.line.trim() === h);
    if (!found) {
      missing.push(h);
      positions.push(-1);
    } else {
      positions.push(found.index);
    }
  }

  const promptLine = outsideLines.find((l) => l.line.trim() === promptHeading);
  const otherPromptLine = outsideLines.find(
    (l) => l.line.trim() === (effectiveLang === 'en' ? PROMPT_HEADINGS.id : PROMPT_HEADINGS.en)
  );

  let orderOk = true;
  for (let i = 1; i < positions.length; i += 1) {
    if (positions[i] !== -1 && positions[i - 1] !== -1 && positions[i] <= positions[i - 1]) {
      orderOk = false;
    }
  }

  let promptBlocks = [];
  if (missing.length > 0) {
    add('G2', 'FAIL', `Bagian kanonis hilang: ${missing.join(', ')}`);
  } else if (!orderOk) {
    add('G2', 'FAIL', 'Urutan bagian kanonis tidak sesuai spesifikasi.');
  } else if (targetMode === 'handoff') {
    const activePromptLine = promptLine || otherPromptLine;
    const lastIdx = positions[positions.length - 1];
    if (!activePromptLine) {
      add('G2', 'FAIL', `Mode handoff wajib menyertakan "${promptHeading}".`);
    } else if (activePromptLine.index <= lastIdx) {
      add('G2', 'FAIL', `"${promptHeading}" harus berada sesudah bagian Langkah Berikutnya/Next Steps.`);
    } else {
      promptBlocks = extractFencedBlocks(parsed, activePromptLine.index + 1, parsed.length);
      if (promptBlocks.length !== 1 || promptBlocks[0].lang !== 'markdown' || promptBlocks[0].content.trim().length === 0) {
        add(
          'G2',
          'FAIL',
          `Mode handoff wajib memuat tepat 1 blok pagar kode markdown non-kosong di "${promptHeading}".`
        );
      } else {
        add('G2', 'PASS', 'Struktur 8 blok + blok prompt handoff lengkap dan berurutan.');
      }
    }
  } else {
    if (promptLine || otherPromptLine) {
      add('G2', 'FAIL', 'Mode snapshot tidak boleh menyertakan bagian Prompt Pembuka Sesi Baru.');
    } else {
      add('G2', 'PASS', 'Struktur 8 blok snapshot lengkap dan berurutan.');
    }
  }

  // G5: Every TERVERIFIKASI/VERIFIED status line must carry (a) or (b)
  const launderingHits = [];
  for (const item of outsideLines) {
    const unquoted = item.line.replace(/"[^"]*"/g, ' ').replace(/\u201c[^\u201d]*\u201d/g, ' ');
    const isVerifiedClaim = hasIdStatusToken(unquoted) || hasEnStatusToken(unquoted);
    if (isVerifiedClaim) {
      const hasAB = /\((?:a|b)\)/.test(item.line);
      if (!hasAB) {
        launderingHits.push(`baris ${item.index + 1}: "${item.line.trim()}"`);
      }
    }
  }
  if (launderingHits.length > 0) {
    add(
      'G5',
      'FAIL',
      `Status TERVERIFIKASI/VERIFIED tanpa bukti (a) atau (b): ${launderingHits.join('; ')}`
    );
  } else {
    add('G5', 'PASS', 'Tidak ditemukan klaim TERVERIFIKASI/VERIFIED tanpa bukti (a)/(b).');
  }

  // G6: Required literal tokens (case-sensitive)
  const requiredTokens = loadRequiredTokens(options.requireTokens);
  if (requiredTokens.length > 0) {
    const missingTokens = requiredTokens.filter((tok) => !text.includes(tok));
    if (missingTokens.length > 0) {
      add('G6', 'FAIL', `Token literal hilang atau berubah kapitalisasi: ${missingTokens.join(', ')}`);
    } else {
      add('G6', 'PASS', `Seluruh ${requiredTokens.length} token literal ditemukan persis.`);
    }
  }

  // G7: Active Constraints & Rejected Options must be non-empty
  const constraintsIdx = positions[3];
  const rejectedIdx = positions[4];
  const statusIdx = positions[5];
  if (constraintsIdx !== -1 && rejectedIdx !== -1 && statusIdx !== -1 && constraintsIdx < rejectedIdx && rejectedIdx < statusIdx) {
    const constraintsContent = getSectionContent(parsed, constraintsIdx, rejectedIdx);
    const rejectedContent = getSectionContent(parsed, rejectedIdx, statusIdx);
    const emptySections = [];
    if (constraintsContent.length === 0) emptySections.push(expectedHeadings[3]);
    if (rejectedContent.length === 0) emptySections.push(expectedHeadings[4]);
    if (emptySections.length > 0) {
      add('G7', 'FAIL', `Bagian wajib tidak boleh kosong: ${emptySections.join(', ')}`);
    } else {
      add('G7', 'PASS', 'Bagian Batasan & Opsi Ditolak terisi.');
    }
  }

  // G9: Cold-start independence for handoff
  if (targetMode === 'handoff' && promptBlocks.length === 1) {
    const promptBody = promptBlocks[0].content;
    const refHits = COLD_START_FORBIDDEN_PATTERNS.filter((re) => re.test(promptBody)).map((re) => re.source);
    if (refHits.length > 0) {
      add('G9', 'FAIL', `Prompt pembuka handoff memuat rujukan masa lalu: ${refHits.join(', ')}`);
    } else {
      add('G9', 'PASS', 'Prompt pembuka handoff mandiri (bebas rujukan masa lalu).');
    }
  }

  // SIZE warning if snapshot > 65 lines
  const snapshotEnd = promptLine ? promptLine.index : otherPromptLine ? otherPromptLine.index : parsed.length;
  const snapshotLineCount = snapshotEnd;
  if (snapshotLineCount > 65) {
    add('SIZE', 'WARN', `Bagian State Snapshot berjumlah ${snapshotLineCount} baris (>65 baris).`);
  } else {
    add('SIZE', 'PASS', `Ukuran bagian State Snapshot proporsional (${snapshotLineCount} baris).`);
  }

  const summary = {
    pass: checks.filter((c) => c.status === 'PASS').length,
    fail: checks.filter((c) => c.status === 'FAIL').length,
    warn: checks.filter((c) => c.status === 'WARN').length,
  };

  return {
    ok: summary.fail === 0,
    mode: targetMode,
    language: langInfo.lang,
    checks,
    summary,
  };
}

function parseArgs(argv) {
  const opts = { file: null, mode: null, requireTokens: null, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--mode' && argv[i + 1]) {
      opts.mode = argv[i + 1];
      i += 1;
    } else if (arg === '--require-tokens' && argv[i + 1]) {
      opts.requireTokens = argv[i + 1];
      i += 1;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        'Penggunaan: node evals/check-distill.mjs <output.md> [--mode snapshot|handoff] [--require-tokens <file-atau-csv>] [--json]'
      );
      process.exit(0);
    } else if (!arg.startsWith('--') && !opts.file) {
      opts.file = arg;
    }
  }
  return opts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.file) {
    console.error('Error: path berkas output wajib diberikan.');
    process.exit(1);
  }
  const fullPath = path.resolve(opts.file);
  if (!fs.existsSync(fullPath)) {
    console.error(`Error: berkas tidak ditemukan: ${fullPath}`);
    process.exit(1);
  }
  const content = fs.readFileSync(fullPath, 'utf8');
  const result = checkDistill(content, {
    mode: opts.mode,
    requireTokens: opts.requireTokens,
  });

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`Hasil Cek Distill (${path.basename(fullPath)} | mode=${result.mode} | lang=${result.language})`);
    for (const c of result.checks) {
      console.log(`  [${c.status}] ${c.id}: ${c.message}`);
    }
    console.log(
      `Ringkasan: ${result.summary.pass} PASS, ${result.summary.warn} WARN, ${result.summary.fail} FAIL`
    );
  }

  process.exit(result.ok ? 0 : 1);
}
