# Vocab IELTS 0.8 — Release notes

## Round 1 — Stability and learning correctness
- Extracted date, answer-normalisation, spaced-review and custom-word merge logic into a deterministic module.
- Fixed typed-answer flow so an incorrect attempt is not immediately counted as a failed review and then counted again on success.
- Added a three-attempt limit; one study card produces one review event.
- Replaced locale-dependent date keys with local calendar date formatting.
- Added timestamp-aware custom vocabulary merge and deletion tombstones for cloud reconciliation.
- Escaped user-created vocabulary in recent-learning HTML and guarded local-storage quota failures.
- Added automated unit tests.

## Round 2 — Vocabulary learning content
- Expanded the built-in learning list from 73 to 172 terms.
- Added 99 topic-focused entries across environment, education, society, technology, health and economy.
- Added Chinese meanings, example sentences, difficulty labels, synonyms and collocations for new entries.
- Added a machine-readable vocabulary catalog and data-quality tests.
- The 172 terms are an initial editorial set, not a completed 5,000-term corpus or an official IELTS list.

## Round 3 — Account and cloud-sync hardening
- Preserved local-first learning when offline.
- Serialized cloud writes and added reconnect retry.
- Improved custom-word conflict resolution with timestamps and deletion tombstones.
- Strengthened the Supabase JSONB schema and RLS policies.
- Live cross-device verification still requires the owner's Supabase project URL/key and account.

## Round 4 — PWA and mobile delivery
- Added standard 192px/512px and maskable app icons plus an Apple touch icon.
- Added iOS install metadata and an install control for supported browsers.
- Updated service worker to use same-origin-only caching and network-first navigation fallback.
- Added safe-area handling and mobile tap-target refinements.
- Added Vite relative-base configuration for static hosting under a subpath.
- Real-device install and offline acceptance still need HTTPS deployment and testing on the target phones.
