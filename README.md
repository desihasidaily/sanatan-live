# Sanatan Bhakti Live — publish pack

GitHub upload (every file <2.5 MB):

- `index.html` — devotional live page (GitHub Pages root)
- `thumbnail.jpg` — stream thumbnail
- `encoder/Dockerfile`, `encoder/package.json`, `encoder/encoder.js` — stream encoder
- `encoder/local-page/index.html` — bundled live page the encoder captures
- `encoder/music/playlist.txt` + `encoder/music/tracks/01.ogg` … `18.ogg` —
  18 vocal bhakti songs as separate files (opus 48k), played in order via
  ffmpeg concat and looped (~69:16 total)

## Encoder (Railway / any Docker host)
- Root directory: `encoder`
- Required secret env: `YOUTUBE_STREAM_KEY` (never commit it)
- Optional env: `LIVE_MINS=60` (page-refresh interval; stream is continuous,
  no rest gap - stopping ingest ends the YouTube broadcast), `WIDTH=1280`,
  `HEIGHT=720`, `FPS=24`. `REST_MINS` is deprecated/ignored.
- Health: `GET /health`
- Local test without key: `DRY_RUN=1 DRY_SECONDS=10 node encoder.js` (writes dry-run.mp4)

Music: 18 vocal bhakti songs (17 Pixabay tracks + 1 original synthesized Maa Durga Vandana). Credits: Mahadev Hindi Bhajan 'Jata Me Ganga' Quality AI Vocals by ribhavagrawal via Pixabay (ID 560981); Hanuman Sankat Nashak by bhavbhaktioriginal via Pixabay (ID 467046); Telugu Venkateswara Bhajan by poorartistt via Pixabay (ID 585876); Bengali Krishna Kirtan by poorartistt via Pixabay (ID 585865); Maharashtrian Vitthal Abhang by poorartistt via Pixabay (ID 585851); Ganpati Mera Saarthi by poorartistt via Pixabay (ID 565973); Parvat Ki Khamoshi by poorartistt via Pixabay (ID 565976); Radhe Radhe Ambient Bhajan by poorartistt via Pixabay (ID 585866); Sankat Me Hanuman by poorartistt via Pixabay (ID 565965); Kanha Ki Bansuri by poorartistt via Pixabay (ID 585862); Shri Hari Aao by poorartistt via Pixabay (ID 574583); Vedanti Bhakti Bhajan by vedantibhakti via Pixabay (ID 313424); Jai Hanuman Sang Hanuman Chalisa Bhajan by ribhavagrawal via Pixabay (ID 584345); Veer Hanuman Bhajan by poorartistt via Pixabay (ID 585853); Ganpati Bappa Bhajan by poorartistt via Pixabay (ID 585859); Khatu Shyam Jay Hindi Bhajan by ribhavagrawal via Pixabay (ID 584346); Jagannath Rath Yatra Hindi Bhajan by poorartistt via Pixabay (ID 585874); Maa Durga Vandana (original synthesized mantra chant) by Sanatan Bhakti Live (original). Put these credits in the YouTube stream description. All visuals original/generated. Views/subscribers not guaranteed.

## Support QR (29 Dec 2026)
- Live page shows a "Support Bhakti Live" QR card on the right side for
  25 seconds every 2 minutes (`?qr=1` forces it, `?qr=0` hides it).
  Mantra/deity text stays clear.
- QR opens `support.html` (voluntary Razorpay support from ₹10, 18+
  confirm, donor name/message optional). No personal UPI/name is shown.
  Support is fully optional; nothing is bought and no result is promised.
- Server product `sanatan_donation` must exist in GOD server payments
  catalogue before the support page can create orders.
- Files: `support.html`, `support-qr.png`,
  `encoder/local-page/support-qr.png`; encoder serves `.png` as image/png.
- WARNING: Railway redeploy restarts the encoder and breaks RTMP ingest;
  the current YouTube broadcast may end and a new live may be needed.
  Deploy only at a chosen time, not silently during peak viewing.
