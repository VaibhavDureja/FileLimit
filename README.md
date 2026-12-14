# FileLimit

Resize, convert and compress files to meet upload limits. Images and videos
are processed by your browser.

[Open FileLimit](https://vaibhavdureja.github.io/RotaSync/filelimit/) · [Open the video compressor](https://vaibhavdureja.github.io/RotaSync/filelimit/video.html) · [GitHub checks](https://github.com/VaibhavDureja/FileLimit/actions/workflows/tests.yml)

## Images

Choose up to 20 images, set a maximum size and dimensions, and export to JPEG,
WebP or PNG. The tool preserves the aspect ratio and checks each encoded file's
actual size before offering a download. It can reduce the dimensions further
if you allow it.

JPEG replaces transparency with white. PNG and WebP retain transparency when
the browser supports encoding them. Animated images become still images.
Inputs are limited to 25 MB each and the output canvas is capped at 16 megapixels.
1 KB is 1,000 bytes.

## Video

1. Choose an MP4, MOV or WebM file up to 200 MB and 10 minutes.
2. Set the maximum size, optional trim times, and output resolution.
3. Choose MP4 or WebM, or let FileLimit select an available encoder.
4. Click **Compress video**, review the result, and download it.

The output is re-encoded locally via WebCodecs. A video over the selected
limit is retried at a smaller resolution and bitrate. FileLimit only offers a
download when the actual encoded file meets the limit. Choose a shorter clip
or a larger limit if the requested size is too small. 1 MB is 1,000,000 bytes.

Video requires HTTPS or localhost and a browser with compatible video and
audio codecs, such as a recent version of Chrome or Edge. Available MP4 (H.264
and AAC) and WebM (VP9 and Opus) encoders vary by browser and device. Only the
main video and audio tracks are used. The output has no subtitle tracks.

## Development

Use Node.js 24 and run:

```sh
npm ci
npm run dev
```

Vite prints the local address. Run `npm test` for the core tests or
`npm run build` to produce the static site in `dist/`. Image compression can
also be used offline by opening the source `index.html` directly in a browser.

[Contributing](CONTRIBUTING.md) · [Privacy](SECURITY.md)

FileLimit is MIT licensed. [Mediabunny 1.66.7 source](https://github.com/Vanilagy/mediabunny/tree/58f25e184a75d9a83406c5d2e5c20d385aee325f)
is distributed under the MPL-2.0. The production build includes both licences.
