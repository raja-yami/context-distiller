# Changelog — `distill`

## `v0.3.0`

- Pemilihan mode dari perintah aktif, penggabungan revisi, kompresi adaptif dan penjelasan bukti untuk handoff mandiri.
- Checker memblokir pola kredensial, memeriksa klaim di baris status dan mendukung bagian tambahan D10. D21 menyertakan bukti alat.
- Tambahan pemeriksa batch, [laporan](evals/RESULTS.md), [roadmap](ROADMAP.md) dan pembuat ZIP agen serta Markdown chat.

## `v0.2.0` — 2026-12-20

Revisi menyeluruh hasil audit 3 putaran (lihat [revisi satu.md](revisi%20satu.md)): penguatan keamanan/redaksi rahasia, perbaikan bug pada eval harness, sinkronisasi spesifikasi ID ↔ EN, dan perluasan kasus uji ke `D1`–`D21`.

### Ditambahkan
- Aturan wajib **redaksi rahasia & PII** (`[REDACTED: <jenis>]`) pada `SKILL.md`, `references/mode-snapshot.md`, dan `references/mode-handoff.md`.
- Pertahanan *second-order prompt injection* di `handoff` (larangan menyalin payload injeksi mentah ke prompt pembuka) dan pembatasan izin baca/tulis berkas hanya dari instruksi langsung pengguna.
- Panduan *re-distillation* snapshot lama, resolusi `KONFLIK:` vs `TERBUKA:` vs revisi final, pagar luar 4-backtick untuk blok kode bersarang, serta label EN baku untuk isi prompt pembuka `handoff`.
- Kasus uji baru `D15`–`D21` di `evals/test-cases.md` dan `evals/prepare-inputs.mjs` (konflik mode eksplisit, revisi final, *prompt injection* di `handoff`, redaksi rahasia, bagian kosong, *Silent Bypass* EN, dan *re-distillation*).
- Cek `G10` di `evals/check-distill.mjs` (peringatan blok log mentah `>10` baris di `snapshot` & pola rahasia tak teredaksi), opsi `--expect-scope`, `--require-token` (literal tanpa split koma), `--require-tokens-file`, dan `--allow-extra-after`.

### Diperbaiki
- **`evals/prepare-inputs.mjs`:** memperbaiki pemotongan `D14` agar tidak berhenti pada baris penutup fence ```` ``` ````, membersihkan `references/` saat overwrite `full` → `fallback`, memisahkan prompt `D4` dari `D1`, menjadikan `D8` 3 paragraf, dan memperketat parsing flag CLI.
- **`evals/check-distill.mjs`:** menutup bypass `G5` (cek kode bukti lokal per klaim, dukung lowercase/NBSP, periksa isi prompt `handoff`, wajibkan kode bukti pada status uppercase, *mask* negasi sah), memperbaiki regex `G3` (`:` + non-word), *strip* inline code & kutip tunggal pada deteksi bahasa/filler, mendeteksi *nested 3-backtick fence* & teks sesudah blok `handoff`, menolak duplikat heading / seksi liar / 8 blok kosong, menyinkronkan seluruh frasa terlarang `G9` (termasuk `sebagaimana dibahas` & `from earlier`), serta memperketat `G1`, `G4`, `G6`, `SIZE`, dan penanganan error CLI (`EISDIR`, `--flag=value`, flag tak dikenal).
- **`SKILL.md` / `references/` / `test-cases.md`:** menyelaraskan `BELUM TERVERIFIKASI` / `UNVERIFIED`, nilai `Cakupan`/`Scope` (`full`/`partial/truncated`), pemicu alami EN untuk `handoff`, resolusi kontradiksi `D11`, serta klarifikasi bukti `(b)` vs klaim lisan tak terlampir.

### Status Evaluasi
- Unit test mekanis `evals/check-distill.test.mjs`: `20/20` lulus pada Node `v26.14.0`.
- Evaluasi perilaku LLM `D1`–`D21` (mode `full` & `fallback`): **`BELUM DIUJI / BLOCKED`**.
- Deteksi *slash command* native `/distill` di platform target: **`BELUM DIUJI / BLOCKED`**.

---

## `v0.1.0` — 2026-12-19

Draf produksi awal repo mandiri `distill` (menggabungkan *State Snapshot* dan paket serah terima *handoff* dalam satu skill dua mode).

### Ditambahkan
- `SKILL.md` — instruksi inti, Gerbang Input & *Silent Bypass*, pagar *prompt injection*, pemuatan progresif, protokol 4 tahap anti-*status laundering*, verifikasi diri 6 cek, kamus kanonis bilingual (ID ↔ EN), format *fallback* mandiri, dan contoh *few-shot* mini.
- `references/mode-snapshot.md` — panduan detail mode `snapshot`, kompresi sesi panjang, presisi literal, resolusi konflik vs revisi final, dan daftar *anti-pattern*.
- `references/mode-handoff.md` — panduan detail mode `handoff`, kontrak kemandirian *cold-start*, profil penerima *coding agent* vs *chat web*, template prompt pembuka, dan cek kualitas 5 butir.
- `README.md` — dokumentasi masalah, perbandingan *Before vs After*, kontrak instalasi *dual-target*, panduan `git init` mandiri, dan catatan kompatibilitas lintas model.
- `.gitignore` — mengabaikan berkas sistem OS, `node_modules/`, dan artefak sementara `evals/runs/*` (mempertahankan `evals/runs/.gitkeep`).
- `evals/` — protokol uji dan 14 kasus (`test-cases.md`), 4 transkrip fixture realistis (`fixtures/`), pembuat paket input terisolasi (`prepare-inputs.mjs`), checker mekanis (`check-distill.mjs`), unit test (`check-distill.test.mjs`), dan direktori kosong `runs/.gitkeep`.

### Status Evaluasi Perilaku
- Uji mekanis skrip checker & pembuat paket input: `16/16` unit test awal lulus (sebelum perbaikan audit `v0.2.0`).
- Evaluasi perilaku LLM `D1`–`D14` (mode `full` & `fallback`): **`BELUM DIUJI / BLOCKED`**.
- Deteksi *slash command* native `/distill` di platform target: **`BELUM DIUJI / BLOCKED`**.
