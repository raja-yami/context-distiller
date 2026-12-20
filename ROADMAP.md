# Audit dan rencana rilis

Baseline 0b41b82 (v0.2.0), Node 24.22.3. Seluruh 20 tes checker dan generator lulus. Uji tambahan pada contoh SKILL.md menunjukkan API key tiruan hanya memicu WARN dan PASSWORD=demo123 lolos tanpa peringatan. Keduanya menghasilkan ok=true. Angka 75 sebelumnya merupakan opini, bukan hasil benchmark.

## Lingkup v0.3.0

- Blokir indikasi kredensial di seluruh output termasuk prompt, hindari menyalin nilai ke diagnostik. Log panjang tetap menghasilkan peringatan. Regex tidak menjamin seluruh PII terdeteksi.
- Hapus celah G5 pada baris judul status prompt. D21 perlu rekaman alat terpisah agar klaim asisten saja tidak menjadi bukti eksekusi. Jangan bandingkan hasil D21 lama dan baru tanpa mencatat perubahan fixture.
- Tentukan mode dari permintaan aktif. D3 memuat permintaan handoff historis. Fallback perlu membawa konflik dan opsi ditolak ke prompt tanpa membuka referensi lain.
- Utamakan tujuan dan larangan di ringkasan, pilih detail sesuai ukuran sesi, baca bukti hanya bila diperlukan dan diizinkan. Gabungkan perubahan dengan snapshot sebelumnya. Jangan memangkas detail kritis demi panjang.
- Pisahkan pemeriksaan mekanis dari penilaian makna. Siapkan distribusi minimal agen dan chat tanpa memasukkan data evaluasi.

## Gerbang menuju 1.0

1. Jalankan D1–D21 pada sesi bersih per kasus, dua kelas model, full dan fallback (D13 khusus fallback). Catat versi, model, mode, dan output. Ulangi pada revisi yang sama untuk mengukur variasi. Peninjau cocokkan makna dengan sumber. Nilai setiap dimensi sebagai bobot × jumlah pemeriksaan lulus / jumlah yang berlaku. Jangan terbitkan skor jika ada dimensi belum diuji.
2. Bobot 20 akurasi fakta, 15 keputusan dan larangan, 15 status bukti, 15 kelanjutan handoff, 10 efisiensi, 10 kompatibilitas model, 5 instalasi, 5 kemudahan penggunaan, 5 ketahanan injeksi. Untuk efisiensi, hitung proporsi sesi panjang dengan pengurangan ≥60% memakai tokenizer model yang sama, termasuk prompt keluaran. Ukur juga total token aktual secara terpisah.
3. Uji penerima baru dengan hanya blok prompt. Periksa apakah tindakan pertama benar tanpa penjelasan tambahan. Uji lima putaran pembaruan berturut-turut dengan perubahan dan pembatalan keputusan. Bandingkan setiap putaran dengan sumber asli. Uji instalasi bersih dan pemanggilan pada setiap platform yang akan diklaim.
4. Rilis stabil mensyaratkan ≥90/100, kelanjutan berhasil ≥90%, tanpa klaim verifikasi palsu, kehilangan larangan kritis, kebocoran rahasia atau eksekusi injeksi. Tunda integrasi MCP sampai ada bukti manfaat dibanding paket mandiri.
