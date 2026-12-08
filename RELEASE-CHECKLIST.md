# Beta acceptance checklist

## Completed in source
- [x] Learning engine extracted and unit-tested
- [x] One study card commits one review result
- [x] Local date / streak calculation is locale-independent
- [x] User-entered vocabulary is escaped before HTML rendering
- [x] Local-first storage and offline sync status
- [x] Custom vocabulary timestamp merge and deletion tombstones
- [x] 172 curated terms with six topic categories
- [x] CSV import/export supports synonyms and collocations
- [x] PWA manifest, raster icons, Apple touch icon and service worker
- [x] iOS install guidance and install prompt for supported browsers
- [x] Automated tests pass in the build workspace

## Required before public beta
- [ ] Run `npm install`, `npm test`, and `npm run build` on the user's Mac
- [ ] Configure a real Supabase project URL and anon/public key
- [ ] Run `supabase-schema.sql` in Supabase SQL Editor
- [ ] Configure email confirmation and allowed redirect URLs
- [ ] Deploy the `dist/` folder to an HTTPS domain
- [ ] Verify sign-up, sign-in, sign-out and cross-device merge with two devices
- [ ] Verify iPhone Safari Add to Home Screen and Android Chrome install
- [ ] Verify airplane-mode launch, offline study, reconnect and sync
- [ ] Review the vocabulary entries and add the next batches toward 5,000

## Release boundary
This package is a PWA beta candidate. It is not yet a signed native iOS/Android binary and has not been submitted to App Store or Google Play.
