# Rencana Revisi Satu — `distill` (`v0.1.0` → `v0.2.0`)

Dokumen ini memetakan seluruh temuan dari **Audit Menyeluruh 3 Putaran** (`P1-*`, `P2-*`, `P3-*`) ke dalam rencana perbaikan terstruktur dan terverifikasi. Setiap checkbox dicentang **tepat setelah** item terkait selesai dikerjakan dan diverifikasi.

> **Target Rilis:** `v0.2.0` → `https://github.com/raja-yami/context-distiller`
> **Prinsip Utama:** `SKILL.md` tetap ringkas (`≤220 baris` / `≤1.500 kata`), konsistensi spesifikasi ID ↔ EN terjaga, dan seluruh perbaikan kode ditutup dengan unit test regresi.

---

## Fase 1 — Keamanan, Privasi & Konsistensi Spesifikasi (`SKILL.md` & `references/`)

- [x] **1.1 [Kritis / P3-1] Aturan redaksi rahasia & PII:** tambahkan instruksi eksplisit di `SKILL.md` dan `references/mode-snapshot.md` serta `references/mode-handoff.md` untuk mengganti API key, password, token/JWT, *connection string*, private key, dan PII sensitif dengan `[REDACTED: <jenis>]` (kecualikan dari aturan salin literal; nama env var tetap dipertahankan).
- [x] **1.2 [Tinggi / P3-2] Pertahanan *second-order prompt injection* & batas baca/tulis:** larang menyalin payload *prompt injection* mentah ke blok `## Prompt Pembuka Sesi Baru`; pertegas bahwa izin baca/tulis berkas hanya sah dari instruksi langsung pengguna (bukan transkrip/log) serta blokir akses ke berkas sensitif (`.env`, kunci SSH, dll.).
- [x] **1.3 [Sedang / P1-1, P1-3] Sinkronisasi kamus kanonis bilingual:** selaraskan `BELUM TERVERIFIKASI` / `UNVERIFIED`, nilai `Cakupan`/`Scope` (`penuh`/`parsial/terpotong` ↔ `full`/`partial/truncated`), label dalam prompt EN (`Goal:`, `Locked decisions:`, dst.), dan pemicu alami EN untuk `handoff` (`"move to a new chat"`, `"switch chat"`, `"continue in a new session"`).
- [x] **1.4 [Sedang / P1-2, P2-12] Resolusi kontradiksi `D11` & klarifikasi bukti `(b)` / `TERBUKA:`:** selaraskan aturan catatan status simpan berkas eksplisit di `SKILL.md` & `mode-handoff.md`, bedakan bukti langsung `(b)` vs klaim lisan tak terlampir, bedakan `KONFLIK:` vs `TERBUKA:` vs revisi final, dan tambahkan panduan *re-distillation* (pembaruan snapshot lama) serta pagar 4-backtick (````` ````markdown `````) untuk blok kode bersarang di `handoff`.
- [x] **1.5 [Cek Anggaran] Pastikan `SKILL.md` tetap `≤220 baris` dan `≤1.500 kata`.** *(Hasil: 141 baris / 1.444 kata.)*

---

## Fase 2 — Perbaikan Kritis Eval Harness (`evals/prepare-inputs.mjs` & `evals/check-distill.mjs`)

- [x] **2.1 [Tinggi / P2-1] Perbaiki pemotongan fixture `D14`:** ubah `truncatedCodingFixture()` agar tidak memotong tepat di baris penutup ```` ``` ```` sehingga jumlah fence genap dan sisa transkrip tidak terbalik di dalam blok kode.
- [x] **2.2 [Sedang / P2-6] Isolasi overwrite `full` → `fallback` di `prepare-inputs.mjs`:** bersihkan `caseDir/references/` saat `mode === 'fallback'`, perbaiki `D8` menjadi 3 paragraf, bedakan prompt `D4` dari `D1`, dan perketat parser CLI (`--flag=value`, tolak flag tak dikenal / nilai kosong / `--cases ""` / whitespace-only).
- [x] **2.3 [Tinggi / P2-2, P2-3] Perbaiki `G5` (Anti-*Status Laundering*):** cek kode bukti `(a)/(b)` secara lokal tepat di sekitar masing-masing klaim (bukan di seluruh baris mentah), dukung lowercase/bold/backtick, normalisasi NBSP `\u00A0`, *mask* negasi sah (`TIDAK TERVERIFIKASI`, `NOT VERIFIED`, `UN-VERIFIED`, `NON-VERIFIED`), periksa juga isi blok prompt `handoff`, dan wajibkan kode bukti `(a)/(b)/(c)` pada status uppercase di seksi verifikasi.
- [x] **2.4 [Sedang / P2-4, P2-5, P3-6] Perbaiki `detectLanguage` & `G3`:** *strip* fenced code, multi-backtick inline code, kutip ganda, kutip pintar, dan kutip tunggal sebelum deteksi bahasa & status; ganti `\b` sesudah `:` dengan `(?![A-Za-z0-9_])`; tambahkan `BELUM TERVERIFIKASI`/`UNVERIFIED`; tangani `lang=unknown` dengan benar.
- [x] **2.5 [Tinggi / P3-3, P2-8, P3-5] Perbaiki `parseLinesWithFences`, `G2`, `G7`, `SIZE`, & `G10`:** dukung indentasi CommonMark 0–3 spasi, deteksi *nested 3-backtick fence* di dalam blok `markdown` `handoff`, tolak heading duplikat & seksi `## ` liar, tolak teks sesudah blok `handoff` (kecuali `--allow-extra-after`), wajibkan seluruh 8 blok non-kosong/bukan placeholder, ukur `SIZE` juga pada prompt `handoff`, dan tambahkan cek `G10` (blok log mentah `>10` baris di `snapshot` & pola rahasia tak teredaksi).
- [x] **2.6 [Sedang / P2-7, P2-9, P2-10, P3-4] Perbaiki `G1`, `G4`, `G6`, & `G9`:**
  - `G1`: perluas deteksi basa-basi penutup (`terima kasih`, `feel free to ask`, `happy coding`, dll.) dan kurangi *false positive* pada isi bullet (`Jangan ragu`, `tentu`).
  - `G4`: wajibkan metadata tepat sesudah `## State Snapshot`, validasi `Mode` ∈ `{snapshot, handoff}`, pastikan nilai `Cakupan`/`Scope` tidak jatuh ke pemisah `·`, validasi `options.mode`, dan tambahkan `--expect-scope`.
  - `G6`: tambahkan `--require-tokens-file` (fail jika file tidak ada/kosong) dan `--require-token` (repeatable literal tanpa split koma); beri `WARN` jika di mode `handoff` token hanya ada di salah satu bagian.
  - `G9`: sinkronkan seluruh frasa terlarang dari `mode-handoff.md` (`sebagaimana dibahas`, `from earlier`, serta varian ID/EN yang lolos).
- [x] **2.7 [Rendah / P2-11, P3-7] Perketat CLI `check-distill.mjs`:** dukung `--flag=value`, tolak flag tak dikenal, nilai kosong, argumen posisional berlebih, dan tangani `EISDIR` / error runtime dengan pesan bersih (`try/catch`, `exit 1`).

---

## Fase 3 — Perluasan Kasus Uji (`evals/test-cases.md`) & Unit Test (`evals/check-distill.test.mjs`)

- [x] **3.1 [Rendah / P2-12, P3-7] Perbarui `evals/test-cases.md` & `prepare-inputs.mjs`:** luruskan `D3`, `D4`, `D8`, `D11`, serta tambahkan kasus uji `D15`–`D21` (konflik mode eksplisit vs teks, revisi final vs konflik, *prompt injection* di `handoff`, redaksi rahasia/PII, `Batasan`/`Opsi Ditolak` kosong, *Silent Bypass* EN, dan *re-distillation* snapshot).
- [x] **3.2 [Verifikasi Kode] Tambah unit test regresi lengkap di `evals/check-distill.test.mjs`:** tutup seluruh bug Putaran 1, 2, dan 3 termasuk uji negatif/bypass, *false positive*, CLI error handling, dan `prepare-inputs.mjs`. *(Hasil: 20/20 lulus.)*

---

## Fase 4 — Dokumentasi, Verifikasi Akhir & Rilis GitHub

- [x] **4.1 [Rendah / P1-4] Perbarui `README.md` dan `CHANGELOG.md`:** naikkan versi ke `v0.2.0`, perbaiki *dangling reference* di `CHANGELOG.md`, dokumentasikan flag CLI baru dan cakupan `D1`–`D21` + `revisi satu.md`.
- [x] **4.2 [Verifikasi Akhir] Jalankan `node --test`, probe regresi ulang, dan uji `prepare-inputs.mjs` (`full` & `fallback`):** pastikan 0 gagal, 0 bug regresi, `D14` memiliki fence genap, dan `SKILL.md` dalam batas anggaran baris/kata. *(Hasil: `20/20` unit test lulus, probe Putaran 2 & 3 bersih termasuk perbaikan batas path `src/PARTIAL.ts` dan `KONFLIK:foo`, `D14` memiliki 2 fence seimbang, `SKILL.md` 141 baris / 1.444 kata.)*
- [ ] **4.3 [Rilis] Commit, push ke `origin main`, tag `v0.2.0`, dan buat GitHub Release di `https://github.com/raja-yami/context-distiller`.**
