# FileLimit

**Smaller images. No uploads.** An offline browser tool for meeting maximum image sizes on application portals, job forms and other websites.

[![Tests](https://github.com/VaibhavDureja/FileLimit/actions/workflows/tests.yml/badge.svg)](https://github.com/VaibhavDureja/FileLimit/actions/workflows/tests.yml)

## Get started

1. Download and extract this repository using **Code → Download ZIP**.
2. Open index.html in a modern browser with Canvas and createImageBitmap support.
3. Select up to 20 local images, set your maximum size and pixel dimensions, and click Compress images.
4. Review the reported byte count and dimensions. Download individual JPEG results.

## Features

- Custom maximum file size, using decimal KB (1 KB = 1,000 bytes).
- Aspect-ratio-preserving resizing, without upscaling.
- Iterative JPEG quality selection and optional additional downscaling.
- Batch processing with individual results and errors.
- Only offers a download if the actual encoded size meets the limit.
- No backend, paid APIs, analytics or external libraries.

## Limitations

This version exports JPEG only; transparency becomes white and animation is not preserved. Input decoding depends on browser support. The input limit is 25 MB per file and the working canvas is capped at 16 megapixels. The browser must still decode the original image, so very large images may exhaust memory. Target sizes or dimensional requirements may be impossible to meet; the application reports failure rather than supplying an oversized file. Max dimensions are bounds, not exact dimensions.

Re-encoding does not intentionally copy original metadata, but is not a forensic sanitisation guarantee. The tool does not verify passport-photo composition, identity document rules or PDF requirements.

## Development

Run `node --test compress.test.cjs` on Node.js 22. Six core tests cover sizing, quality search and failure paths using synthetic encoders. See Actions for actual results. Browser Canvas encoding and download behaviour require manual testing.

[Contributing](CONTRIBUTING.md) · [Privacy](SECURITY.md)

MIT licensed · Maintained by Vaibhav Dureja · v0.1.0 source release.
