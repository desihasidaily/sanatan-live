# Sanatan Bhakti Live — publish pack

Few-file GitHub upload:

- `index.html` — devotional live page (GitHub Pages root)
- `thumbnail.jpg` — stream thumbnail
- `encoder/Dockerfile`, `encoder/package.json`, `encoder/encoder.js` — stream encoder
  (local page + original music embedded in `encoder.js`, unpacked at startup)

## Encoder (Railway / any Docker host)
- Root directory: `encoder`
- Required secret env: `YOUTUBE_STREAM_KEY` (never commit it)
- Optional env: `LIVE_MINS=60`, `REST_MINS=15`, `WIDTH=1280`, `HEIGHT=720`, `FPS=24`
- Health: `GET /health`
- Local test without key: `DRY_RUN=1 DRY_SECONDS=10 node encoder.js` (writes dry-run.mp4)

## Credits

Stock visuals courtesy of Pixabay contributors via Pixabay (https://pixabay.com), used under the Pixabay Content License. Music original/generated. Views/subscribers not guaranteed.
