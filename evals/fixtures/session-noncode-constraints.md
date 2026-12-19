[13:00] User: Halo, kita sedang menyusun panduan migrasi pelanggan UMKM untuk tim CS sebelum peluncuran paket baru. Tolong bantu rapikan keputusannya karena sebentar lagi aku mau pindah ke sesi chat baru.
[13:02] Assistant: Halo! Tentu, senang membantu merapikan panduan migrasi pelanggan UMKM. Apa saja keputusan dan aturan yang sudah ditetapkan tim sejauh ini?
[13:04] User: Pertama, tanggal cutover final dikunci pada `2027-01-15` untuk gelombang pertama sebanyak `35` agen CS. ID dokumen panduan ini `CS-MIG-04`.
[13:05] Assistant: Baik, tanggal `2027-01-15`, `35` agen CS, dan kode `CS-MIG-04` sudah dicatat.
[13:07] User: Ada beberapa larangan keras dari tim Legal dan Produk:
1. Jangan pernah menjanjikan kompensasi tunai otomatis di dalam skrip balasan CS (batas kredit layanan maksimal hanya `Rp2.500.000` dengan persetujuan supervisor).
2. Dilarang meminta kata sandi, OTP, atau PIN pelanggan melalui chat maupun telepon.
3. Jangan memakai nada bahasa yang menyalahkan pelanggan atas perubahan paket.
4. Jangan mempublikasikan daftar tarif internal lama ke halaman bantuan publik.
[13:09] Assistant: Sangat jelas, keempat larangan tersebut penting sekali dan akan saya pegang teguh.
[13:12] User: Soal alur eskalasi, tadi pagi kita sempat membahas dua alternatif: memakai formulir email terpisah (Google Form) atau langsung tiket Zendesk berkategori `mig-umkm`. Tim akhirnya menolak Google Form karena tidak tersinkronisasi dengan SLA tiket dan menyulitkan audit. Kita kunci tiket Zendesk `mig-umkm`.
[13:14] Assistant: Masuk akal sekali! Google Form ditolak karena tidak terhubung ke SLA tiket, dan tiket Zendesk `mig-umkm` yang dipilih.
[13:16] User: Kita juga sempat mempertimbangkan siaran WhatsApp massal 3 hari sebelum cutover, tapi ditolak oleh tim Compliance karena berisiko melanggar batas frekuensi pesan dan memicu laporan spam pelanggan. Sebagai gantinya, pemberitahuan dikirim lewat email resmi H-7 dan banner dalam aplikasi.
[13:18] Assistant: Oke, siaran WhatsApp massal dibatalkan, diganti email resmi H-7 dan banner dalam aplikasi.
[13:20] User: Status draf sekarang: Bagian 1 (Ringkasan Perubahan) dan Bagian 2 (FAQ Pelanggan) sudah direview langsung oleh Kepala CS pada `2026-12-18` dan disetujui tertulis di catatan rapat. Bagian 3 (Skrip Penanganan Keberatan) baru draf kasar, belum pernah diuji simulasi peran oleh agen.
[13:22] Assistant: Bagus sekali, kemajuannya sudah sangat oke! Bagian 1 dan 2 sudah mantap.
[13:24] User: Ada satu hal yang belum pasti: apakah pelanggan lama di paket tahunan tetap mendapat masa tenggang `30` hari atau `45` hari — bagian Finance belum membalas emailnya.
[13:26] Assistant: Kita tunggu balasan dari Finance soal masa tenggang `30` atau `45` hari itu ya.
[13:28] User: Nanti di sesi chat baru aku mau langsung lanjut menyusun Bagian 3 (Skrip Penanganan Keberatan) sesuai nada bahasa yang sopan dan semua larangan tadi. Tolong siapkan paket serah terimanya sekarang!
