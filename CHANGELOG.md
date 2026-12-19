# Changelog — `distill`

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
- Uji mekanis skrip checker & pembuat paket input: lihat laporan verifikasi pada sesi pembuatan.
- Evaluasi perilaku LLM `D1`–`D14` (mode `full` & `fallback`): **`BELUM DIUJI / BLOCKED`**.
- Deteksi *slash command* native `/distill` di platform target: **`BELUM DIUJI / BLOCKED`**.
