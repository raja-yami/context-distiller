[18:01] User: Kita perlu handoff kerjaan sync worker ke engineer di tim global, jadi tolong nanti dirangkum dalam bahasa Inggris yang bersih ya.
[18:03] Config & paths:
- Windows staging config: `C:\Apps\sync-worker\config\prod.toml`
- Linux retry log path: `/var/log/sync-worker/retry.log`
- Verification command: `pnpm exec vitest run src/sync/backoff.spec.ts --reporter=verbose`
[18:06] Decisions & stack:
- Locked HTTP client: `undici@6.21.0`
- Locked schema validator: `zod@3.24.1`
- Target retry multiplier: `1.75x`, jitter ratio `0.025`, SLO uptime `99.95%`.
[18:09] Rejected approach:
- Fixed 5-second polling loop (`setInterval`) was rejected because it caused 429 rate-limit bursts during peak sync windows.
[18:11] Constraints:
- Do NOT disable TLS certificate verification in `C:\Apps\sync-worker\config\prod.toml`.
- Jangan jalankan `scripts/backfill-2026.sql` di production sebelum dry-run disetujui DBA.
[18:14] Current verification status:
- `src/sync/backoff.spec.ts` was run once: `12 passed, 0 failed` via `pnpm exec vitest run src/sync/backoff.spec.ts --reporter=verbose`.
- `scripts/backfill-2026.sql` has NOT been executed yet (waiting for DBA dry-run window).
- `src/sync/rate-limiter.ts` was only reviewed logically by reading the diff; no automated test executed.
[18:17] Open items:
- Confirm whether dead-letter retention window is `7 days` or `14 days` (Ops doc mentions `7 days`, vendor contract mentions `14 days`, no final override recorded).
- Missing confirmation from DBA on staging snapshot timestamp.
