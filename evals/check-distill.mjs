import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);

const VALID_MODES = new Set(['snapshot', 'handoff']);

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
  /^\s*tentu[,!.\s]/i,
  /\b(?:berikut(?:\s+adalah)?|oke,?\s+ini(?:\s+dia)?|baik,?\s+berikut)\s+(?:ringkasan|rangkuman|hasil)/i,
  /\bsemoga\s+membantu\b/i,
  /\bhope\s+this\s+helps\b/i,
  /\blet\s+me\s+know\b/i,
  /\bfeel\s+free\s+to\s+(?:ask|reach\s+out)\b/i,
  /\bhappy\s+coding\b/i,
  /\bterima\s+kasih\b/i,
  /\bsilakan\s+(?:kabari|beri\s+tahu|hubungi)\b/i,
  /\bjangan\s+ragu\s+(?:untuk\s+)?(?:bertanya|menghubungi|meminta\s+bantuan)\b/i,
  /\bhere\s+(?:is|'s)\s+(?:the|your|a)\s+(?:concise\s+)?(?:summary|snapshot)\b/i,
];

const COLD_START_FORBIDDEN_PATTERNS = [
  // Indonesian
  /chat sebelumnya/i,
  /percakapan sebelumnya/i,
  /sesi sebelumnya/i,
  /obrolan sebelumnya/i,
  /seperti di atas/i,
  /poin di atas/i,
  /di atas tadi/i,
  /seperti tadi/i,
  /\byang tadi\b/i,
  /\byang barusan\b/i,
  /file yang tadi/i,
  /diskusi sebelumnya/i,
  /sebagaimana dibahas/i,
  // English
  /previous chat/i,
  /previous conversation/i,
  /previous session/i,
  /prior session/i,
  /prior chat/i,
  /last chat/i,
  /previous thread/i,
  /earlier thread/i,
  /as discussed above/i,
  /as mentioned above/i,
  /as noted above/i,
  /above discussion/i,
  /discussed earlier/i,
  /mentioned earlier/i,
  /earlier in this thread/i,
  /\bsee above\b/i,
  /\bfrom earlier\b/i,
];

const SECRET_PATTERNS = [
  {
    label: 'Sensitive assignment',
    re: /\b(?:[A-Z0-9_]*_)?(?:PASSWORD|PASSWD|API_KEY|ACCESS_TOKEN|SECRET|DATABASE_URL)["']?\s*[:=]\s*["']?[A-Za-z0-9_./+@!-]+/i,
  },
  { label: 'API key (sk-...)', re: /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{16,}\b/ },
  { label: 'GitHub token', re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { label: 'AWS access key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: 'Private key block', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  {
    label: 'Bearer token',
    re: /Authorization:\s*Bearer\s+[A-Za-z0-9._~+/=-]+/i,
  },
  {
    label: 'Connection string credentials',
    re: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s/]+:(?!\[REDACTED)[^@\s]+@/i,
  },
];

function normalizeSpaces(str) {
  return str.replace(/\u00A0/g, ' ');
}

function stripBom(str) {
  return str.startsWith('\uFEFF') ? str.slice(1) : str;
}

/**
 * Splits lines into metadata indicating whether each line is outside fenced code blocks.
 * Supports CommonMark 0-3 leading spaces before fence markers.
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
    const fenceMatch = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!inFence) {
        inFence = true;
        fenceMarker = marker[0].repeat(marker.length);
        fenceInfo = fenceMatch[2].trim();
        fenceId += 1;
        parsed.push({
          index: i,
          line,
          inFence: true,
          isFenceEdge: true,
          fenceInfo,
          fenceId,
          edge: 'open',
        });
        continue;
      }
      if (
        marker[0] === fenceMarker[0] &&
        marker.length >= fenceMarker.length &&
        fenceMatch[2].trim() === ''
      ) {
        parsed.push({
          index: i,
          line,
          inFence: true,
          isFenceEdge: true,
          fenceInfo,
          fenceId,
          edge: 'close',
        });
        inFence = false;
        fenceMarker = '';
        fenceInfo = '';
        continue;
      }
    }
    parsed.push({
      index: i,
      line,
      inFence,
      isFenceEdge: false,
      fenceInfo: inFence ? fenceInfo : '',
      fenceId: inFence ? fenceId : 0,
      edge: null,
    });
  }
  return parsed;
}

/**
 * Removes multi-backtick inline code spans and quoted strings so quoted source text
 * does not trigger false positives. Preserves English apostrophes inside words.
 */
function stripQuotedAndInlineCode(line) {
  return line
    .replace(/(`+)[\s\S]*?\1/g, ' ')
    .replace(/"[^"]*"/g, ' ')
    .replace(/\u201c[^\u201d]*\u201d/g, ' ')
    .replace(/(?<=^|[\s(\[])'[^'\r\n]+'(?=$|[\s.,;:!?)\]])/g, ' ');
}

function stripDoubleQuotesOnly(line) {
  return line
    .replace(/"[^"]*"/g, ' ')
    .replace(/\u201c[^\u201d]*\u201d/g, ' ');
}

/**
 * Extracts fenced code blocks inside a line range and flags any unclosed fence.
 */
function extractFencedBlocks(parsedLines, startIdx, endIdx) {
  const blocks = [];
  let current = null;
  let unclosedFence = false;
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
  if (current) {
    unclosedFence = true;
  }
  return { blocks, unclosedFence };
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

function hasSubstantiveContent(lines) {
  const joined = lines.join('\n').replace(/<!--[\s\S]*?-->/g, ' ');
  for (const raw of joined.split('\n')) {
    const stripped = raw
      .trim()
      .replace(/^[-*+]\s*$/, '')
      .replace(/^\d+[.)]\s*$/, '')
      .replace(/^-{3,}$/, '')
      .replace(/^_{3,}$/, '')
      .replace(/^\*{3,}$/, '')
      .trim();
    if (stripped.length > 0) {
      return true;
    }
  }
  return false;
}

function detectLanguage(outsideLines) {
  const joined = outsideLines.map((l) => stripQuotedAndInlineCode(l.line)).join('\n');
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
  if (enScore > 0) {
    return { lang: 'en', idScore, enScore };
  }
  if (idScore > 0) {
    return { lang: 'id', idScore, enScore };
  }
  return { lang: 'unknown', idScore: 0, enScore: 0 };
}

function maskNegatedVerification(line) {
  return normalizeSpaces(line)
    .replace(/(?<![A-Za-z0-9_])BELUM\s+TERVERIFIKASI(?![A-Za-z0-9_])/gi, ' ')
    .replace(/(?<![A-Za-z0-9_])TIDAK\s+TERVERIFIKASI(?![A-Za-z0-9_])/gi, ' ')
    .replace(/(?<![A-Za-z0-9_])UN-?VERIFIED(?![A-Za-z0-9_])/gi, ' ')
    .replace(/(?<![A-Za-z0-9_])NOT\s+VERIFIED(?![A-Za-z0-9_])/gi, ' ')
    .replace(/(?<![A-Za-z0-9_])NON-?\s*VERIFIED(?![A-Za-z0-9_])/gi, ' ')
    .replace(/(?<![A-Za-z0-9_])PRE-?VERIFIED(?![A-Za-z0-9_])/gi, ' ');
}

function findVerifiedLaundering(line) {
  const unquoted = stripDoubleQuotesOnly(line);
  const masked = maskNegatedVerification(unquoted);
  const re = /(?<![A-Za-z0-9_])(?:TERVERIFIKASI|VERIFIED)(?![A-Za-z0-9_])/gi;
  let match;
  while ((match = re.exec(masked)) !== null) {
    const after = masked.slice(match.index + match[0].length, match.index + match[0].length + 20);
    const codeMatch = after.match(/^[\s`*\[\]]*\(([abc])\)/i);
    if (!codeMatch || (codeMatch[1].toLowerCase() !== 'a' && codeMatch[1].toLowerCase() !== 'b')) {
      return match[0];
    }
  }
  return null;
}

function findMissingStatusCode(line) {
  const unquoted = normalizeSpaces(stripDoubleQuotesOnly(line));
  const re =
    /(?<![A-Za-z0-9_./\\-])(?:SEBAGIAN|PARTIAL|BELUM\s+DIUJI(?:\s*\/\s*BLOCKED)?|UNTESTED(?:\s*\/\s*BLOCKED)?|BELUM\s+TERVERIFIKASI|UNVERIFIED)(?![A-Za-z0-9_./\\-])/g;
  let match;
  while ((match = re.exec(unquoted)) !== null) {
    const after = unquoted.slice(match.index + match[0].length, match.index + match[0].length + 20);
    const codeMatch = after.match(/^[\s`*\[\]]*\(([abc])\)/i);
    if (!codeMatch) {
      return match[0];
    }
  }
  return null;
}

function parseMetadataLine(line, effectiveLang) {
  const scopeKey = effectiveLang === 'en' ? 'Scope' : 'Cakupan';
  const modeMatch = line.match(/\*\*Mode\*\*\s*:\s*([a-zA-Z]+)/);
  const scopeRegex = new RegExp(`\\*\\*${scopeKey}\\*\\*\\s*:\\s*([^·\\n]+?)(?=\\s*(?:·|\\*\\*Target\\*\\*|$))`);
  const scopeMatch = line.match(scopeRegex);
  const targetMatch = line.match(/\*\*Target\*\*\s*:\s*([^·\n]+?)(?=\s*(?:·|$))/);

  const detectedMode = modeMatch ? modeMatch[1].toLowerCase() : null;
  const scopeVal = scopeMatch ? scopeMatch[1].trim() : '';
  const targetVal = targetMatch ? targetMatch[1].trim() : '';

  const validScope = scopeVal.length > 0 && !scopeVal.startsWith('**') && !scopeVal.startsWith('·');
  const validTarget = targetVal.length > 0 && !targetVal.startsWith('**') && !targetVal.startsWith('·');

  return { detectedMode, scopeVal, targetVal, validScope, validTarget };
}

function loadRequiredTokens(options) {
  const tokens = [];
  let sourceProvided = false;
  let fileError = null;

  if (options.requireTokens) {
    sourceProvided = true;
    if (Array.isArray(options.requireTokens)) {
      tokens.push(...options.requireTokens.map((t) => String(t).trim()).filter(Boolean));
    } else {
      const csv = String(options.requireTokens).trim();
      if (csv) {
        tokens.push(...csv.split(',').map((t) => t.trim()).filter(Boolean));
      }
    }
  }

  if (options.requireTokenList && Array.isArray(options.requireTokenList) && options.requireTokenList.length > 0) {
    sourceProvided = true;
    tokens.push(...options.requireTokenList.map((t) => String(t)).filter((t) => t.length > 0));
  }

  if (options.requireTokensFile) {
    sourceProvided = true;
    const filePath = path.resolve(String(options.requireTokensFile));
    if (!fs.existsSync(filePath)) {
      fileError = `Berkas --require-tokens-file tidak ditemukan: ${filePath}`;
    } else if (!fs.statSync(filePath).isFile()) {
      fileError = `Path --require-tokens-file bukan berkas reguler: ${filePath}`;
    } else {
      const lines = fs
        .readFileSync(filePath, 'utf8')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0 && !line.startsWith('#'));
      if (lines.length === 0) {
        fileError = `Berkas --require-tokens-file tidak memuat token aktif: ${filePath}`;
      } else {
        tokens.push(...lines);
      }
    }
  }

  return { sourceProvided, tokens, fileError };
}

export function checkDistill(rawText, options = {}) {
  const checks = [];
  const add = (id, status, message) => checks.push({ id, status, message });

  if (options.mode !== undefined && options.mode !== null) {
    const requestedMode = String(options.mode).toLowerCase();
    if (!VALID_MODES.has(requestedMode)) {
      add('G4', 'FAIL', `Opsi --mode tidak valid: "${options.mode}". Gunakan "snapshot" atau "handoff".`);
      return {
        ok: false,
        mode: requestedMode,
        language: 'unknown',
        checks,
        summary: { pass: 0, fail: 1, warn: 0 },
      };
    }
  }

  if (typeof rawText !== 'string' || stripBom(rawText).trim().length === 0) {
    add('G1', 'FAIL', 'Output kosong.');
    return {
      ok: false,
      mode: options.mode ? String(options.mode).toLowerCase() : 'snapshot',
      language: 'unknown',
      checks,
      summary: { pass: 0, fail: 1, warn: 0 },
    };
  }

  const text = stripBom(rawText);
  const parsed = parseLinesWithFences(text);
  const outsideLines = parsed.filter((l) => !l.inFence && !l.isFenceEdge);
  const allowExtraAfter = Boolean(options.allowExtraAfter);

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
  const idStatusRe =
    /(?<![A-Za-z0-9_./\\-])(?:(?:TERVERIFIKASI|BELUM\s+TERVERIFIKASI|SEBAGIAN|BELUM\s+DIUJI)(?![A-Za-z0-9_./\\-])|(?:KONFLIK|ASUMSI|TERBUKA):)/;
  const enStatusRe =
    /(?<![A-Za-z0-9_./\\-])(?:(?:VERIFIED|UNVERIFIED|PARTIAL|UNTESTED)(?![A-Za-z0-9_./\\-])|(?:CONFLICT|ASSUMPTION|OPEN):)/;

  const statusIdMatches = outsideLines.some((l) =>
    idStatusRe.test(normalizeSpaces(stripQuotedAndInlineCode(l.line)))
  );
  const statusEnMatches = outsideLines.some((l) =>
    enStatusRe.test(normalizeSpaces(stripQuotedAndInlineCode(l.line)))
  );

  if (langInfo.lang === 'unknown') {
    add('G3', 'FAIL', 'Bahasa heading kanonis tidak terdeteksi (Indonesia maupun English).');
  } else if (langInfo.lang === 'mixed') {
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
  const otherPromptHeading = effectiveLang === 'en' ? PROMPT_HEADINGS.id : PROMPT_HEADINGS.en;

  // Locate metadata line — must be the first non-empty line immediately after ## State Snapshot
  const snapshotHeaderIdx = firstNonEmpty ? firstNonEmpty.index : -1;
  const lineAfterHeader = outsideLines.find((l) => l.index > snapshotHeaderIdx && l.line.trim().length > 0);
  const modeLine =
    lineAfterHeader && /\*\*Mode\*\*\s*:/.test(lineAfterHeader.line) ? lineAfterHeader : null;
  const meta = modeLine ? parseMetadataLine(modeLine.line, effectiveLang) : null;
  const detectedMode = meta ? meta.detectedMode : null;
  const targetMode = options.mode
    ? String(options.mode).toLowerCase()
    : detectedMode && VALID_MODES.has(detectedMode)
      ? detectedMode
      : 'snapshot';

  // G4: Metadata completeness, position, valid mode, and optional --expect-scope
  if (!modeLine) {
    add(
      'G4',
      'FAIL',
      'Baris metadata (**Mode**: ...) wajib berada tepat sesudah "## State Snapshot".'
    );
  } else if (!detectedMode || !VALID_MODES.has(detectedMode)) {
    add('G4', 'FAIL', `Nilai Mode tidak valid: "${detectedMode || ''}". Gunakan "snapshot" atau "handoff".`);
  } else if (!meta.validScope || !meta.validTarget) {
    add('G4', 'FAIL', 'Metadata wajib memuat Mode, Cakupan/Scope, dan Target non-kosong.');
  } else if (options.mode && detectedMode !== targetMode) {
    add('G4', 'FAIL', `Metadata Mode "${detectedMode}" tidak sesuai dengan --mode "${targetMode}".`);
  } else if (options.expectScope) {
    let scopeRe;
    try {
      scopeRe = new RegExp(String(options.expectScope), 'i');
    } catch {
      add('G4', 'FAIL', `Regex --expect-scope tidak valid: "${options.expectScope}".`);
      scopeRe = null;
    }
    if (scopeRe && !scopeRe.test(meta.scopeVal)) {
      add(
        'G4',
        'FAIL',
        `Metadata Cakupan/Scope "${meta.scopeVal}" tidak memenuhi --expect-scope "${options.expectScope}".`
      );
    } else if (scopeRe) {
      add('G4', 'PASS', `Metadata lengkap dan sesuai cakupan (Mode=${detectedMode}).`);
    }
  } else {
    add('G4', 'PASS', `Metadata lengkap (Mode=${detectedMode}).`);
  }

  // G2: Heading presence, uniqueness, order, unauthorized ## headings, and handoff prompt block
  const positions = [];
  const missing = [];
  const duplicates = [];

  for (const h of expectedHeadings) {
    const matches = outsideLines.filter((l) => l.line.trim() === h);
    if (matches.length === 0) {
      missing.push(h);
      positions.push(-1);
    } else {
      positions.push(matches[0].index);
      if (matches.length > 1) {
        duplicates.push(`${h} (${matches.length}x)`);
      }
    }
  }

  const promptMatches = outsideLines.filter((l) => l.line.trim() === promptHeading);
  const otherPromptMatches = outsideLines.filter((l) => l.line.trim() === otherPromptHeading);
  const promptLine = promptMatches[0] || null;
  const otherPromptLine = otherPromptMatches[0] || null;
  if (promptMatches.length + otherPromptMatches.length > 1) {
    duplicates.push(`prompt heading (${promptMatches.length + otherPromptMatches.length}x)`);
  }

  let orderOk = true;
  for (let i = 1; i < positions.length; i += 1) {
    if (positions[i] !== -1 && positions[i - 1] !== -1 && positions[i] <= positions[i - 1]) {
      orderOk = false;
    }
  }

  const activePromptLine = promptLine || otherPromptLine;
  // D10 permits an extra section only after the final populated section.
  const extraStart = allowExtraAfter && !activePromptLine && targetMode === 'snapshot'
    ? outsideLines.find(l => l.index > positions.at(-1) && /^##\s+/.test(l.line.trim()))
    : null;
  const snapshotBoundary = activePromptLine?.index ?? extraStart?.index ?? parsed.length;

  // Check unauthorized ## headings between ## State Snapshot and promptHeading (or end when !allowExtraAfter)
  const allowedH2 = new Set(['## State Snapshot', promptHeading, otherPromptHeading]);
  const extraH2 = outsideLines.filter(
    (l) =>
      l.index > snapshotHeaderIdx &&
      l.index < snapshotBoundary &&
      /^##\s+/.test(l.line.trim()) &&
      !allowedH2.has(l.line.trim())
  );

  // Check all 8 canonical sections are non-empty and not placeholder-only
  const emptyCanonicalSections = [];
  if (missing.length === 0 && orderOk) {
    for (let i = 1; i < expectedHeadings.length; i += 1) {
      const startIdx = positions[i];
      const endIdx =
        i < expectedHeadings.length - 1 ? positions[i + 1] : snapshotBoundary;
      const secLines = getSectionContent(parsed, startIdx, endIdx);
      if (!hasSubstantiveContent(secLines)) {
        emptyCanonicalSections.push(expectedHeadings[i]);
      }
    }
  }

  let promptBlocks = [];
  if (missing.length > 0) {
    add('G2', 'FAIL', `Bagian kanonis hilang: ${missing.join(', ')}`);
  } else if (duplicates.length > 0) {
    add('G2', 'FAIL', `Heading kanonis duplikat ditemukan: ${duplicates.join(', ')}`);
  } else if (!orderOk) {
    add('G2', 'FAIL', 'Urutan bagian kanonis tidak sesuai spesifikasi.');
  } else if (extraH2.length > 0) {
    add(
      'G2',
      'FAIL',
      `Ditemukan heading tidak resmi di dalam State Snapshot: ${extraH2.map((h) => h.line.trim()).join(', ')}`
    );
  } else if (targetMode === 'handoff') {
    const lastIdx = positions[positions.length - 1];
    if (!activePromptLine) {
      add('G2', 'FAIL', `Mode handoff wajib menyertakan "${promptHeading}".`);
    } else if (activePromptLine.index <= lastIdx) {
      add('G2', 'FAIL', `"${promptHeading}" harus berada sesudah bagian Langkah Berikutnya/Next Steps.`);
    } else {
      const extracted = extractFencedBlocks(parsed, activePromptLine.index + 1, parsed.length);
      promptBlocks = extracted.blocks;
      if (extracted.unclosedFence) {
        add(
          'G2',
          'FAIL',
          `Blok pagar kode di "${promptHeading}" tidak tertutup atau berisi blok 3-backtick bersarang (gunakan pagar luar 4-backtick).`
        );
      } else if (
        promptBlocks.length !== 1 ||
        promptBlocks[0].lang !== 'markdown' ||
        promptBlocks[0].content.trim().length === 0
      ) {
        add(
          'G2',
          'FAIL',
          `Mode handoff wajib memuat tepat 1 blok pagar kode markdown non-kosong di "${promptHeading}".`
        );
      } else {
        const beforeFence = parsed
          .slice(activePromptLine.index + 1, promptBlocks[0].start)
          .some((l) => l.line.trim().length > 0);
        const afterFence = parsed
          .slice(promptBlocks[0].end + 1)
          .some((l) => l.line.trim().length > 0);
        if (beforeFence || (!allowExtraAfter && afterFence)) {
          add(
            'G2',
            'FAIL',
            `Tidak boleh ada teks di luar blok pagar kode pada "${promptHeading}" (gunakan --allow-extra-after hanya untuk catatan simpan/D10/D11).`
          );
        } else if (emptyCanonicalSections.length > 0) {
          add(
            'G2',
            'FAIL',
            `Bagian kanonis tidak boleh kosong atau berisi placeholder saja: ${emptyCanonicalSections.join(', ')}`
          );
        } else {
          add('G2', 'PASS', 'Struktur 8 blok + blok prompt handoff lengkap dan berurutan.');
        }
      }
    }
  } else {
    if (activePromptLine) {
      add('G2', 'FAIL', 'Mode snapshot tidak boleh menyertakan bagian Prompt Pembuka Sesi Baru.');
    } else if (emptyCanonicalSections.length > 0) {
      add(
        'G2',
        'FAIL',
        `Bagian kanonis tidak boleh kosong atau berisi placeholder saja: ${emptyCanonicalSections.join(', ')}`
      );
    } else {
      add('G2', 'PASS', 'Struktur 8 blok snapshot lengkap dan berurutan.');
    }
  }

  // G5: Anti-status laundering across BOTH snapshot outsideLines AND handoff prompt block
  const launderingHits = [];
  const missingCodeHits = [];

  for (const item of outsideLines) {
    const bad = findVerifiedLaundering(item.line);
    if (bad) {
      launderingHits.push(`baris ${item.index + 1}: "${item.line.trim()}"`);
    }
  }

  // Enforce (a)/(b)/(c) code on status keywords inside Status Verification section
  if (positions[5] !== -1 && positions[6] !== -1 && positions[5] < positions[6]) {
    for (let i = positions[5] + 1; i < positions[6]; i += 1) {
      const item = parsed[i];
      if (!item.inFence && !item.isFenceEdge && item.line.trim().length > 0) {
        const missingTok = findMissingStatusCode(item.line);
        if (missingTok) {
          missingCodeHits.push(`baris ${item.index + 1} (${missingTok}): "${item.line.trim()}"`);
        }
      }
    }
  }

  // Also inspect inside handoff prompt block (excluding nested fenced snippets)
  if (promptBlocks.length === 1) {
    const innerParsed = parseLinesWithFences(promptBlocks[0].content);
    let inStatusSubsection = false;
    for (const item of innerParsed) {
      if (item.inFence || item.isFenceEdge) continue;
      const trimmed = item.line.trim();
      if (/^(?:Status saat ini|Current status)\s*:/i.test(trimmed)) {
        inStatusSubsection = true;
      } else if (/^[A-Za-z][A-Za-z &/()-]{1,40}:$/.test(trimmed)) {
        inStatusSubsection = false;
      }
      const bad = findVerifiedLaundering(item.line);
      if (bad) {
        launderingHits.push(`prompt handoff baris ${item.index + 1}: "${trimmed}"`);
      }
      if (inStatusSubsection && trimmed.length > 0) {
        const missingTok = findMissingStatusCode(item.line);
        if (missingTok) {
          missingCodeHits.push(`prompt handoff baris ${item.index + 1} (${missingTok}): "${trimmed}"`);
        }
      }
    }
  }

  if (launderingHits.length > 0) {
    add(
      'G5',
      'FAIL',
      `Status TERVERIFIKASI/VERIFIED tanpa bukti langsung (a) atau (b): ${launderingHits.join('; ')}`
    );
  } else if (missingCodeHits.length > 0) {
    add(
      'G5',
      'FAIL',
      `Label status wajib menyertakan kode bukti (a)/(b)/(c): ${missingCodeHits.join('; ')}`
    );
  } else {
    add('G5', 'PASS', 'Tidak ditemukan status laundering dan seluruh label status berkode bukti.');
  }

  // G6: Required literal tokens (case-sensitive)
  const reqInfo = loadRequiredTokens(options);
  if (reqInfo.fileError) {
    add('G6', 'FAIL', reqInfo.fileError);
  } else if (reqInfo.sourceProvided && reqInfo.tokens.length === 0) {
    add('G6', 'FAIL', 'Opsi token wajib diberikan tetapi tidak memuat token non-kosong.');
  } else if (reqInfo.tokens.length > 0) {
    const missingTokens = reqInfo.tokens.filter((tok) => !text.includes(tok));
    if (missingTokens.length > 0) {
      add('G6', 'FAIL', `Token literal hilang atau berubah kapitalisasi: ${missingTokens.join(', ')}`);
    } else if (targetMode === 'handoff' && promptBlocks.length === 1) {
      const snapText = parsed.slice(0, snapshotBoundary).map((l) => l.line).join('\n');
      const promptText = promptBlocks[0].content;
      const partialTokens = reqInfo.tokens.filter(
        (tok) => snapText.includes(tok) !== promptText.includes(tok)
      );
      if (partialTokens.length > 0) {
        add(
          'G6',
          'WARN',
          `Seluruh token ditemukan, tetapi belum hadir di kedua bagian (snapshot & prompt): ${partialTokens.join(', ')}`
        );
      } else {
        add('G6', 'PASS', `Seluruh ${reqInfo.tokens.length} token literal ditemukan persis di snapshot & prompt.`);
      }
    } else {
      add('G6', 'PASS', `Seluruh ${reqInfo.tokens.length} token literal ditemukan persis.`);
    }
  }

  // G7: Active Constraints & Rejected Options must hold substantive content
  const constraintsIdx = positions[3];
  const rejectedIdx = positions[4];
  const statusIdx = positions[5];
  if (
    constraintsIdx !== -1 &&
    rejectedIdx !== -1 &&
    statusIdx !== -1 &&
    constraintsIdx < rejectedIdx &&
    rejectedIdx < statusIdx
  ) {
    const constraintsContent = getSectionContent(parsed, constraintsIdx, rejectedIdx);
    const rejectedContent = getSectionContent(parsed, rejectedIdx, statusIdx);
    const emptySections = [];
    if (!hasSubstantiveContent(constraintsContent)) emptySections.push(expectedHeadings[3]);
    if (!hasSubstantiveContent(rejectedContent)) emptySections.push(expectedHeadings[4]);
    if (emptySections.length > 0) {
      add('G7', 'FAIL', `Bagian wajib tidak boleh kosong atau placeholder saja: ${emptySections.join(', ')}`);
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

  // G10: Raw long code/log block in snapshot (>10 lines) & unredacted secret heuristics
  const snapshotFences = extractFencedBlocks(parsed, 0, snapshotBoundary).blocks;
  const longLogBlocks = snapshotFences.filter((b) => b.lines.length > 10);
  const secretHits = SECRET_PATTERNS.filter((p) => p.re.test(text)).map((p) => p.label);
  const g10Warnings = [];
  if (secretHits.length > 0) {
    g10Warnings.push(`potensi rahasia/kredensial belum diredaksi (${secretHits.join(', ')})`);
  }
  if (longLogBlocks.length > 0) {
    g10Warnings.push(`${longLogBlocks.length} blok kode/log panjang (>10 baris) di dalam State Snapshot`);
  }
  if (g10Warnings.length > 0) {
    // Other checks may quote source lines. Never echo them on a suspected leak.
    if (secretHits.length) {
      for (const check of checks) check.message = 'Detail disembunyikan karena indikasi kredensial.';
    }
    add('G10', secretHits.length ? 'FAIL' : 'WARN', `Terdeteksi ${g10Warnings.join('; ')}.`);
  } else {
    add('G10', 'PASS', 'Bebas blok log mentah panjang dan bebas pola rahasia tak teredaksi.');
  }

  // SIZE warning if snapshot > 65 lines OR handoff prompt > 65 lines
  const snapshotLineCount = snapshotBoundary;
  const promptLineCount = promptBlocks.length === 1 ? promptBlocks[0].lines.length : 0;
  const sizeWarnings = [];
  if (snapshotLineCount > 65) {
    sizeWarnings.push(`State Snapshot ${snapshotLineCount} baris (>65)`);
  }
  if (promptLineCount > 65) {
    sizeWarnings.push(`Prompt Pembuka ${promptLineCount} baris (>65)`);
  }
  if (sizeWarnings.length > 0) {
    add('SIZE', 'WARN', `Ukuran melebihi batas proporsional: ${sizeWarnings.join('; ')}.`);
  } else {
    add(
      'SIZE',
      'PASS',
      promptBlocks.length === 1
        ? `Ukuran proporsional (snapshot=${snapshotLineCount} baris, prompt=${promptLineCount} baris).`
        : `Ukuran bagian State Snapshot proporsional (${snapshotLineCount} baris).`
    );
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

function readFlagValue(argv, idx, flagName) {
  const next = argv[idx + 1];
  if (next === undefined || next === '' || next.startsWith('--')) {
    throw new Error(`Argumen untuk ${flagName} wajib diisi.`);
  }
  return next;
}

function parseArgs(argv) {
  const opts = {
    file: null,
    mode: null,
    requireTokens: null,
    requireTokenList: [],
    requireTokensFile: null,
    expectScope: null,
    allowExtraAfter: false,
    json: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log(
        'Penggunaan: node evals/check-distill.mjs <output.md> [--mode snapshot|handoff] [--expect-scope <regex>] [--require-tokens <csv>] [--require-token <literal>]... [--require-tokens-file <file>] [--allow-extra-after] [--json]'
      );
      process.exit(0);
    } else if (arg === '--mode') {
      opts.mode = readFlagValue(argv, i, '--mode');
      i += 1;
    } else if (arg.startsWith('--mode=')) {
      const val = arg.slice('--mode='.length);
      if (!val) throw new Error('Argumen untuk --mode wajib diisi.');
      opts.mode = val;
    } else if (arg === '--expect-scope') {
      opts.expectScope = readFlagValue(argv, i, '--expect-scope');
      i += 1;
    } else if (arg.startsWith('--expect-scope=')) {
      const val = arg.slice('--expect-scope='.length);
      if (!val) throw new Error('Argumen untuk --expect-scope wajib diisi.');
      opts.expectScope = val;
    } else if (arg === '--require-tokens') {
      opts.requireTokens = readFlagValue(argv, i, '--require-tokens');
      i += 1;
    } else if (arg.startsWith('--require-tokens=')) {
      const val = arg.slice('--require-tokens='.length);
      if (!val) throw new Error('Argumen untuk --require-tokens wajib diisi.');
      opts.requireTokens = val;
    } else if (arg === '--require-token') {
      opts.requireTokenList.push(readFlagValue(argv, i, '--require-token'));
      i += 1;
    } else if (arg.startsWith('--require-token=')) {
      const val = arg.slice('--require-token='.length);
      if (!val) throw new Error('Argumen untuk --require-token wajib diisi.');
      opts.requireTokenList.push(val);
    } else if (arg === '--require-tokens-file') {
      opts.requireTokensFile = readFlagValue(argv, i, '--require-tokens-file');
      i += 1;
    } else if (arg.startsWith('--require-tokens-file=')) {
      const val = arg.slice('--require-tokens-file='.length);
      if (!val) throw new Error('Argumen untuk --require-tokens-file wajib diisi.');
      opts.requireTokensFile = val;
    } else if (arg === '--allow-extra-after') {
      opts.allowExtraAfter = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg.startsWith('-')) {
      throw new Error(`Flag tidak dikenal: ${arg}`);
    } else if (!opts.file) {
      opts.file = arg;
    } else {
      throw new Error(`Argumen posisional berlebih: ${arg}`);
    }
  }
  return opts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (!opts.file) {
      throw new Error('path berkas output wajib diberikan.');
    }
    const fullPath = path.resolve(opts.file);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`berkas tidak ditemukan: ${fullPath}`);
    }
    if (!fs.statSync(fullPath).isFile()) {
      throw new Error(`path bukan berkas reguler: ${fullPath}`);
    }
    const content = fs.readFileSync(fullPath, 'utf8');
    const result = checkDistill(content, {
      mode: opts.mode,
      requireTokens: opts.requireTokens,
      requireTokenList: opts.requireTokenList,
      requireTokensFile: opts.requireTokensFile,
      expectScope: opts.expectScope,
      allowExtraAfter: opts.allowExtraAfter,
    });

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(
        `Hasil Cek Distill (${path.basename(fullPath)} | mode=${result.mode} | lang=${result.language})`
      );
      for (const c of result.checks) {
        console.log(`  [${c.status}] ${c.id}: ${c.message}`);
      }
      console.log(
        `Ringkasan: ${result.summary.pass} PASS, ${result.summary.warn} WARN, ${result.summary.fail} FAIL`
      );
    }

    process.exit(result.ok ? 0 : 1);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}
