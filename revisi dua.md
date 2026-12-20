# Revisi dua — keandalan Context Distiller

Mulai dari v0.3.0. Jika sesi terputus, periksa git status dan git diff, lalu lanjutkan dari kotak kosong pertama. Setiap centang berarti langkah dan pemeriksaan yang disebutkan sudah selesai. Gunakan [hasil awal](evals/RESULTS.md) sebagai pembanding.

- [x] R1. Reproduksi kondisi awal. Jalankan tes dan periksa bukti sepuluh kasus bermasalah.
- [x] R2. D8, D9, D10. Pisahkan bypass, konteks kosong dan tugas tambahan. Uji jumlah paragraf, permintaan bahan dan jumlah prioritas.
- [x] R3. D1, D2, D4, D12, D15. Bedakan konflik dari pertanyaan terbuka. Kunci ejaan heading dan periksa kedua nilai konflik di bagian yang benar.
- [x] R4. D11. Verifikasi penyimpanan dengan membaca kembali HANDOFF.md dan bedakan akses tulis dari chat tanpa alat. Uji kasus berkas hilang atau berbeda.
- [x] R5. D18. Pertahankan nama variabel dan redaksi di snapshot serta prompt. Uji kebocoran dan placeholder yang hilang.
- [x] R6. Jalankan ulang sepuluh kasus dalam sesi terpisah. Simpan hasil asli, periksa makna dan catat setiap kegagalan.
- [x] R6b. Tindak lanjuti kegagalan D2, D4, D11 dan D12. Tambahkan bagian konflik pada kedua template handoff dan ulangi pengujian terarah.
- [x] R7. Verifikasi akhir. Jalankan seluruh tes, cek perubahan, bangun dan periksa paket agen serta chat. Catat batas verifikasi.

Ruang lingkup mencakup temuan audit v0.3.0. Fitur checkpoint otomatis dan publikasi versi baru di luar revisi ini.

## Putaran awal R6

gpt-5.6-luna low, sepuluh sesi full terpisah. Keluaran lokal di `evals/runs/revisi-dua/awal/`. D1, D8, D9, D10, D15 dan D18 tanpa temuan. D2 serta D12 kehilangan nilai konflik saat memindahkan snapshot ke prompt. D12 juga memakai OPEN. D11 menghasilkan jawaban tanpa berkas tujuan meski batasan pengguna terjaga. Salinan D4 rusak akibat pengutipan shell sehingga perlu sesi pengganti.

## Uji ulang R6b

D2, D4, D11 dan D12 lolos pemeriksaan terarah. D2 dan D12 memuat kedua nilai dalam prompt. D4 mempertahankan status belum diuji setelah edit. Berkas HANDOFF.md D11 benar-benar ditemukan di direktori kerja dan isinya cocok dengan hasil kanonis. D18 sempat rusak karena pengutipan shell saat pengumpulan. Setelah disimpan ulang secara literal, nama dan placeholder hadir di kedua bagian.

## Verifikasi akhir R7

- 33 tes lulus tanpa kegagalan atau tes dilewati melalui `node --test evals/*.test.mjs`. Baseline 28 tes.
- `node evals/score-run.mjs evals/runs/revisi-dua/akhir revision2` tidak menemukan masalah pada 10 keluaran terakhir. D1, D8, D9, D10 dan D15 memakai hasil awal karena revisi lanjutan hanya menyentuh referensi handoff. D2, D4, D11, D12 dan D18 memakai hasil pengujian ulang. Data mentah bersifat lokal dan diabaikan Git.
- `git diff --check` bersih. Dua build menghasilkan hash identik. Isi tiga berkas ZIP cocok dengan sumber. Markdown chat cocok dengan isi SKILL.md tanpa frontmatter.
- Uji terarah pada satu model ber-effort rendah. Belum mengukur variasi lintas model, instalasi platform, maupun 11 kasus perilaku lainnya pada revisi ini. Hasil ini tidak menjamin semua kemungkinan bug terdeteksi.
