# Panduan Mode `handoff`

Dokumen ini melengkapi `SKILL.md` dan **mewarisi seluruh standar** `references/mode-snapshot.md`. Gunakan mode `handoff` ketika pekerjaan akan dipindahkan ke sesi chat baru, jendela konteks baru, atau agen berbeda.

## 1. Struktur Output Mode `handoff`

1. Mulai dengan 8 blok kanonis `## State Snapshot` (dengan `**Mode**: handoff`) mengikuti seluruh aturan presisi, label status/bukti, dan anti-*status laundering* pada `references/mode-snapshot.md`.
2. Tepat setelah `**Langkah Berikutnya**`, tambahkan tepat satu bagian:
   - Indonesia: `## Prompt Pembuka Sesi Baru`
   - English: `## Cold-Start Prompt for New Session`
3. Di dalam bagian tersebut, taruh **tepat satu** blok pagar kode `markdown` yang siap disalin-tempel langsung ke sesi baru.
4. Jangan tambahkan teks penjelasan di luar atau sesudah blok pagar kode tersebut.

## 2. Kontrak Kemandirian Prompt Pembuka (*Cold-Start*)

Sesi/agen baru **tidak memiliki akses** ke percakapan lama. Blok prompt pembuka wajib berdiri sendiri 100%.

**Frasa rujukan masa lalu yang dilarang di dalam prompt pembuka:**
- Indonesia: `"chat sebelumnya"`, `"percakapan sebelumnya"`, `"sesi sebelumnya"`, `"seperti di atas"`, `"yang tadi"`, `"file yang tadi"`, `"diskusi sebelumnya"`, `"sebagaimana dibahas"`.
- English: `"previous chat"`, `"previous conversation"`, `"previous session"`, `"as discussed above"`, `"as mentioned above"`, `"earlier in this thread"`, `"see above"`, `"from earlier"`.

Ganti setiap rujukan semacam itu dengan fakta literal: path berkas lengkap, nama fungsi, angka/tanggal, batasan larangan, dan perintah uji persis.

## 3. Dua Profil Penerima Handoff

Sesuaikan isi blok prompt pembuka dengan profil penerima yang dituju (bila tidak disebut, utamakan profil *coding agent* bila riwayat berisi path kode/perintah CLI, atau profil *chat web* bila non-kode):

### Profil A — Ke *Coding Agent* (Memiliki Akses Berkas & Terminal)
Wajib cantumkan:
1. **Peran & target konkret:** 1–2 kalimat tujuan akhir sesi baru.
2. **Keputusan & larangan aktif:** daftar ringkas hal yang sudah terkunci dan apa yang dilarang diubah.
3. **Opsi ditolak:** agar agen baru tidak mengulang eksperimen yang sama.
4. **Berkas awal yang perlu dibaca:** sebutkan path/bagian spesifik yang relevan (hindari menyuruh agen membaca seluruh repo atau banyak berkas penuh sekaligus).
5. **Status & perintah verifikasi:** cantumkan item yang masih `SEBAGIAN` atau `BELUM DIUJI / BLOCKED` beserta perintah uji persis (mis. `npm test -- --grep "exporter"`).
6. **Instruksi langkah pertama:** satu tindakan konkret pertama beserta batas ruang lingkup perubahan.

### Profil B — Ke *Chat Web* (Tanpa Akses Berkas Lokal)
Wajib cantumkan:
1. **Konteks & fakta minimum tertanam langsung:** salin angka, tanggal, keputusan terkunci, dan potongan teks kunci langsung di dalam prompt (jangan hanya menyebut nama file lokal yang tidak bisa dibuka chat web).
2. **Lampiran yang wajib diunggah pengguna** *(jika ada)*: daftar eksplisit berkas yang harus dilampirkan sebelum agen baru menjawab.
3. **Batasan, larangan negatif, dan opsi ditolak** dalam bentuk poin padat.
4. **Status fakta yang belum terverifikasi** dan konflik terbuka (bila ada) agar chat baru tidak menebak.
5. **Perintah langkah pertama** yang dapat langsung dijawab pada giliran 1.

## 4. Template Blok Prompt Pembuka

````markdown
## Prompt Pembuka Sesi Baru
```markdown
Tujuan: [1–2 kalimat target kerja konkret]

Keputusan terkunci:
- [Keputusan final + detail/angka/versi literal]

Batasan & larangan aktif:
- [Hal yang wajib dijaga atau dilarang dilakukan]

Opsi ditolak (jangan diulang):
- [Opsi] → [alasan]

Status saat ini:
- [Path/artefak] — [TERVERIFIKASI | SEBAGIAN | BELUM DIUJI / BLOCKED] [(a)|(b)|(c)]: [ringkasan bukti atau penghalang]

Bacaan awal / lampiran:
- [Path/bagian spesifik yang perlu dibaca dulu — atau daftar berkas wajib diunggah untuk chat web]

Langkah pertama:
[Tindakan konkret pertama yang langsung dikerjakan.]
```
````

## 5. Daftar Cek Kualitas Handoff (5 Butir)

Sebelum mengirim output, pastikan:
1. Dapatkah agen baru langsung mulai bekerja pada giliran 1 tanpa bertanya ulang hal yang sudah pernah diputuskan?
2. Apakah nol frasa rujukan masa lalu (`chat sebelumnya`, `seperti di atas`, `as discussed above`, dll.) muncul di dalam blok prompt pembuka?
3. Apakah seluruh larangan negatif dan opsi ditolak ikut tersalin ke dalam blok prompt pembuka (tidak hanya ada di bagian atas)?
4. Apakah status `BELUM DIUJI / BLOCKED` atau konflik terbuka tetap jujur di dalam blok prompt pembuka?
5. Apakah instruksi baca awal cukup terarah (tidak menyuruh membaca seluruh proyek sekaligus)?
