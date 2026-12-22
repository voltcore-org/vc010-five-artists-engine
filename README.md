# VC-010 · Five Artists Song Creation Engine

Next.js 16 (App Router) + TypeScript + Tailwind CSS studio specialized exclusively for five isolated artist profiles:

- **BackRoad Voltage** (`backroad_voltage`) — Southern gothic dark cinematic rap
- **Vail Cipher** (`vail_cipher`) — Cold cosmic cerebral rap
- **Funkastatic** (`funkastatic`) — Dark funk & witch-house electronic (female lead)
- **DJ Faultline** (`dj_faultline`) — Cinematic full-spectrum EDM
- **Aisle Nine** (`aisle_nine`) — Deadpan comedy rap

## Architecture (Batches 1–3)

- **Batch 1 — Studio Shell & 8 Engine Cores (`lib/engines/`)**: `artist-dna.ts`, `concept-title.ts`, `lyrics-prosody.ts`, `arrangement-physics.ts`, `vocal-director.ts`, `suno-v6-compiler.ts`, `stress-critic.ts`, `vault-backup.ts` (`VC-010_FIVE_ARTISTS v1` compatible). Mobile-first dark studio (`app/`, `components/studio/`).
- **Batch 2 — Server-Side AI Producer (`/api/studio`)**: Fail-closed `GET /api/studio/status` and `POST /api/studio` using native `fetch` + `AbortController`, CSRF `Origin`/`Host` verification, `64 KB` payload cap, rate limiting, and server-side Suno v6 + Stress Critic post-audits.
- **Batch 3 — 7-Platform HTML Upload Package Exporter (`lib/engines/release-exporter.ts`)**: XSS-hardened copy-ready dark-mode HTML export covering Facebook Reel, Facebook Full Video, YouTube Full Audio, YouTube Shorts, TikTok, Instagram Reels (0 hashtags in caption body), and SoundCloud (`< 500` chars, `All Rights Reserved`).

The original static prototype is archived under `legacy/`.

## Optional Server Environment Variables

Set one key in your host **Settings → Secrets** panel (never prefix with `NEXT_PUBLIC_`, never commit `.env`):

- `GEMINI_API_KEY` (default model `gemini-helium`, override with `GEMINI_MODEL`)
- `OPENROUTER_API_KEY` (default model `anthropic/claude-sonnet-4.5`, override with `OPENROUTER_MODEL`)
- `ANTHROPIC_API_KEY` (default model `claude-sonnet-4-5`, override with `ANTHROPIC_MODEL`)
- `STUDIO_PROVIDER` (optional explicit override: `gemini` | `openrouter` | `anthropic`)

All deterministic validators, Blueprint forms, Suno v6 compiler, Stress Critic, Vault backup, and 7-Platform HTML export work offline without any API key configured.

## Local Commands

```bash
npm run dev    # Start Next.js 16 dev server on 0.0.0.0:3000
npm run lint   # Run strict TypeScript check (tsc --noEmit)
npm test       # Compile and run Node unit test suites
npm run build  # Production build
npm start      # Start production server on 0.0.0.0:3000
```
