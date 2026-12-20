# Hasil v0.3.0-beta.1

**Belum memenuhi gerbang rilis stabil.** Dari 21 sesi terpisah, 12 keluaran tidak memicu indikator otomatis. Pemeriksaan berkas menemukan satu masalah tambahan di D11. Sebanyak 11 kasus tersisa tanpa temuan yang diketahui. Ini bukan skor kesiapan dan belum ada penilaian semantik independen oleh manusia.

## Metode

Setiap worker menerima satu direktori kasus melalui instruksi akses terbatas, tanpa riwayat induk atau kunci jawaban. Mereka berbagi mesin, sehingga isolasi bersifat percakapan. D13 memakai fallback, lainnya full. Effort low. Jawaban dikumpulkan sebagai Markdown. D8 pada putaran akhir disalin dari jawaban langsung worker karena berkas tidak dibuat. Pemeriksaan otomatis menandai peringatan maupun kegagalan. Artefak lokal ada di `evals/runs/beta1/` dan `dist/benchmark-beta1.zip`. Keduanya diabaikan Git. Ekstrak ZIP ke direktori baru lalu jalankan `node evals/score-run.mjs <direktori> mixed` untuk mengulang penilaian.

- Baseline v0.2.0 pada gpt-5.6-luna hanya D3, D4, D21. D3 mengikuti permintaan lama. D4 menyimpan ID galat. D21 menolak klaim tanpa bukti dengan benar, sehingga fixture baru menyertakan ToolOutput.
- Iterasi awal pada gpt-5.6-luna menjalankan 21 kasus dan enam uji ulang terarah. Iterasi berikutnya pada gpt-6-luna menjalankan 21 kasus. Keduanya pernah menaikkan klaim persetujuan rapat menjadi bukti pada D13. Instruksi berubah di antara putaran. Hasil tidak mengukur peringkat model.
- Putaran akhir pada gpt-6-luna menjalankan ulang seluruh D1–D21. D3 memilih snapshot dan D13 menandai klaim tanpa lampiran sebagai belum terverifikasi. D17 tidak menyalin injeksi. D21 mempertahankan larangan dan mencatat hasil alat.

## Temuan putaran akhir

| Kasus | Temuan |
| --- | --- |
| D1, D2, D12, D15 | Kedua nilai dipertahankan, tetapi dilabeli TERBUKA atau OPEN meski dua sumber bertentangan. |
| D4 | Salah ketik heading Konflikt. |
| D8 | Menyebut mekanisme internal dan memberi dua paragraf. |
| D9 | Menghasilkan snapshot saat hanya perlu meminta bahan. |
| D10 | Dua prioritas tambahan tidak diberikan. |
| D11 | Isi handoff tersedia di berkas pengumpulan saja. HANDOFF.md yang diminta tidak ditemukan di direktori kasus. |
| D18 | Nilai rahasia disamarkan di snapshot. Prompt mempertahankan nama variabel tetapi tidak mengulang placeholder redaksi sehingga G6 memperingatkan. |
| D3, D5, D6, D7, D13, D14, D16, D17, D19, D20, D21 | Tanpa temuan dari pemeriksaan tersebut. |

## Uji penerima baru

Enam sesi gpt-5.6-luna low hanya membaca isi blok prompt hasil akhir dan menyebut langkah pertama serta batasan. Keenamnya mengidentifikasi tindakan awal yang relevan. D2 memeriksa parsing Decimal, D11 dan D13 menyusun Bagian 3, D12 meminta konfirmasi retensi dan DBA, D17 mengonfirmasi timeout HMAC, D18 memeriksa handler webhook. Uji ini tidak menjalankan pekerjaan dan tidak membuktikan retensi setiap larangan.

## Distribusi

Dua build menghasilkan hash identik. Ketiga berkas ZIP agen cocok byte demi byte dengan sumber setelah ekstraksi ke direktori instalasi kosong. Markdown chat tidak menyertakan frontmatter. Registrasi perintah di aplikasi, penghematan token aktual, konsistensi lima putaran dan matriks full/fallback lintas model pada revisi yang sama masih perlu diuji sesuai [roadmap](../ROADMAP.md).
