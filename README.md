# `distill` (`/distill` — Penyuling Konteks & Paket Serah Terima)

Agent Skill mandiri (**v0.2.0**) yang menggabungkan pemadatan sesi panjang (*State Snapshot*) dan paket serah terima lintas sesi (*handoff pack*) dalam satu skill dengan dua mode (`snapshot` dan `handoff`).

---

## Masalah yang Diselesaikan

Ketika sesi AI memanjang atau berpindah jendela chat, empat kegagalan paling sering muncul:

- ***Lost in the middle*:** larangan negatif, versi paket, atau angka penting tenggelam di tengah riwayat panjang.
- ***Status laundering*:** klaim lama *"sudah beres"* tanpa tes otomatis berubah menjadi dianggap selesai/terverifikasi.
- ***Noise* sesi panjang:** *log* error mentah dan basa-basi memakan jendela konteks.
- **Pengulangan debat:** opsi yang sudah ditolak di awal kembali diusulkan di sesi baru.

### Perbandingan *Before vs After*

**Potongan riwayat mentah:**
> *"Tadi kita sempat coba pakai Math.round tapi angkanya meleset di desimal negatif, jadi batal dan kita kunci pakai decimal.js@10.4.3. Jangan ubah format kolom CSV v2 ya! Oh iya, timeout ekspor disebut 1500 ms di awal, tapi catatan sore tulis 800 ms. File src/billing/exporter.ts kayaknya sudah beres semua, walau npm test belum dijalankan ulang setelah edit terakhir."*

**Sebelum (tanpa `/distill`):**
> *"Oke, saya ringkas ya! Semuanya sudah beres dengan baik menggunakan pembulatan baru. Format CSV sudah dijaga, dan semoga membantu! Kalau butuh apa-apa lagi jangan ragu bertanya."*

*(Opsi ditolak hilang, versi paket hilang, larangan tidak eksplisit, konflik timeout lenyap, dan status belum teruji berubah menjadi "sudah beres".)*

**Sesudah (dengan `/distill`):**
```markdown
## State Snapshot
**Mode**: snapshot · **Cakupan**: penuh · **Target**: Perbaikan ekspor CSV billing

**Tujuan Aktif**
Memperbaiki pembulatan angka desimal pada ekspor CSV billing.

**Keputusan Terkunci**
- Gunakan `decimal.js@10.4.3` untuk pembulatan nilai moneter.

**Batasan & Larangan Aktif**
- Jangan ubah format kolom CSV v2.

**Opsi Ditolak (Jangan Diulang)**
- `Math.round` → angkanya meleset pada kasus desimal negatif.

**Status Verifikasi & Berkas/Artefak**
- `src/billing/exporter.ts` — `BELUM DIUJI / BLOCKED` `(c)`: diklaim "sudah beres", namun `npm test` belum dijalankan ulang setelah edit terakhir.

**Konflik / Asumsi / Pertanyaan Terbuka**
- `KONFLIK:` timeout ekspor disebut `1500 ms` di awal dan `800 ms` pada catatan sore tanpa pembatalan tegas.

**Langkah Berikutnya**
1. Konfirmasi timeout ekspor (`1500 ms` atau `800 ms`).
2. Jalankan `npm test` untuk memverifikasi `src/billing/exporter.ts`.
```

---

## Dua Mode & Contoh Pemanggilan

| Mode | Kapan Dipakai | Output |
| :-- | :-- | :-- |
| `snapshot` *(default)* | Merampingkan konteks di dalam sesi yang sama | 8 blok kanonis `## State Snapshot` ([references/mode-snapshot.md](references/mode-snapshot.md)) |
| `handoff` | Pindah chat, jendela konteks baru, atau agen berbeda | 8 blok `## State Snapshot` + `## Prompt Pembuka Sesi Baru` tahan *cold-start* ([references/mode-handoff.md](references/mode-handoff.md)) |

Contoh pemicu:
- Eksplisit: `/distill`, `/distill handoff`, `/distill lalu rekomendasikan prioritas berikutnya`
- Alami: *"padatkan sesi ini"*, *"ringkas keputusan sejauh ini"*, *"buat handoff"*, *"pindah chat"*, *"distill this session"*, *"create handoff pack"*
- **Silent Bypass:** `/distill` di tengah path (`/src/distill.ts`), URL, blok kode, pertanyaan konsep umum, atau ringkasan artikel eksternal biasa dilewati secara senyap tanpa format snapshot.

---

## Kontrak Instalasi Agen (*Dual-Target*)

### 1. *Coding Agent* (Antigravity, Claude Code, Cursor, dll.)
1. Salin seluruh folder `distill/` (`SKILL.md` dan `references/`; folder `evals/` bersifat opsional saat runtime) ke direktori skill platform target, misalnya `.agents/skills/distill/`, `.claude/skills/distill/`, `.cursor/skills/distill/`, atau direktori global sesuai dokumentasi versi platform Anda.
2. **Pengecekan *slash command* `/distill`:** periksa apakah versi platform target otomatis mendaftarkan `/distill` dari YAML frontmatter `name: distill`. Jangan mengasumsikan pendaftaran otomatis tanpa memverifikasi di platform tersebut. Bila platform memakai folder *commands* terpisah, buat *wrapper* atau referensi tipis yang menunjuk ke `SKILL.md` — **jangan menggandakan isi `SKILL.md`**.
3. Mode *default* skill ini bersifat *read-only*; ia hanya menulis ke berkas seperti `STATE.md` atau `HANDOFF.md` bila diminta eksplisit oleh pengguna.

### 2. *Chat Web* (ChatGPT, Gemini, Claude Projects, API)
- **Dengan dukungan berkas lampiran/proyek:** unggah `SKILL.md` (tanpa YAML frontmatter bila dimasukkan ke *System Prompt*) beserta `references/mode-snapshot.md` dan `references/mode-handoff.md`.
- **Hanya satu kotak instruksi (*fallback*):** salin isi `SKILL.md` saja (tanpa YAML frontmatter bila diperlukan). Format output dan aturan anti-*status laundering* tetap utuh berkat *fallback* mandiri di dalam `SKILL.md`.

### Format Laporan Hasil Pemasangan
Saat agen melaporkan hasil pemasangan `distill`, gunakan tepat salah satu label status jujur berikut beserta kode bukti **`(a)`** dijalankan alat/tes, **`(b)`** dicocokkan langsung ke teks/berkas, atau **`(c)`** tinjauan logis saja:
- `TERVERIFIKASI` — hanya jika didukung bukti `(a)` atau `(b)`.
- `SEBAGIAN` — sebagian terpasang atau teruji, masih ada bagian belum diverifikasi.
- `BELUM DIUJI / BLOCKED` — belum dijalankan pada platform target (misalnya deteksi *slash command* `/distill` yang belum dicek).

---

## Inisialisasi Repo Git Mandiri

Folder `distill/` dirancang sebagai satu repo Git mandiri. Jangan menjalankan `git init` di folder rak penyimpanan induk.

```bash
cd distill
git init
git add .
git commit -m "chore: initial distill v0.1.0 draft"
```

---

## Catatan Kompatibilitas Lintas Kelas Model

Bedakan secara jujur antara **mekanisme penjaga desain** dan **hasil uji perilaku terukur**:
- **Mekanisme penjaga desain:** `SKILL.md` dijaga ringkas (≤220 baris / ≤1.500 kata), memakai pemuatan progresif (`references/`), menyediakan *fallback* mandiri, kamus kanonis bilingual tetap, dan daftar cek diri 6 butir agar ramah terhadap model *low-effort* sekalipun.
- **Hasil uji perilaku terukur (`D1`–`D21`):** **`BELUM DIUJI / BLOCKED`** — evaluasi pada sesi worker terisolasi lintas kelas model belum dijalankan untuk `v0.2.0`.

Lihat protokol pengujian, 21 kasus uji, dan *scorecard* kosong di [evals/test-cases.md](evals/test-cases.md).

### CLI Checker Mekanis (`evals/check-distill.mjs`)
```bash
node evals/check-distill.mjs <output.md> [--mode snapshot|handoff] [--expect-scope <regex>] \
  [--require-tokens <csv>] [--require-token <literal>]... [--require-tokens-file <file>] \
  [--allow-extra-after] [--json]
```

---

## Pohon Direktori Internal `distill/`

```text
distill/
├── SKILL.md
├── README.md
├── CHANGELOG.md
├── revisi satu.md
├── .gitignore
├── references/
│   ├── mode-snapshot.md
│   └── mode-handoff.md
└── evals/
    ├── test-cases.md
    ├── prepare-inputs.mjs
    ├── check-distill.mjs
    ├── check-distill.test.mjs
    ├── fixtures/
    │   ├── session-coding-loop.md
    │   ├── session-noncode-constraints.md
    │   ├── session-injection-conflict.md
    │   └── session-mixed-bilingual.md
    └── runs/
        └── .gitkeep
```
