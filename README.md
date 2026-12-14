# PDF Workbench

A browser-based PDF editor for organising and marking up documents. Open one or
more PDFs, arrange their pages, and export a new PDF. Files are processed in the
browser using PDF.js and pdf-lib. The app has no upload service or accounts.

[Open PDF Workbench in your browser](https://vaibhavdureja.github.io/RotaSync/pdf-workbench/)

## Use the app

- **Add PDFs** to combine documents. Try the built-in sample to start without a
  file.
- Drag pages to reorder them or use **Move up** and **Move down**.
- Rotate, duplicate, or remove individual pages.
- Use **Add text** to place a note. Use **Highlight area** to mark a rectangle.
- Choose **Export PDF** for the whole draft, or **Extract this page** for one
  page. Use **Undo** or **Redo** to review your changes.

The workspace is temporary. Export before closing it. Encrypted PDFs need an
unlocked copy. Text is added as an overlay using Latin characters and common
punctuation. Existing page content stays as part of the original PDF page.
Exports can flatten supported form fields and invalidate digital signatures.
The editor supports up to 180 pages, 50 MB per file, and 150 MB per session.

## Run locally

Install [Node.js 22.13 or later](https://nodejs.org/). The GitHub checks use Node
24.

```sh
git clone --branch pdf-workbench --single-branch https://github.com/VaibhavDureja/FileLimit.git pdf-workbench
cd pdf-workbench
npm ci
npm run dev
```

Open the local address that Vite prints in the terminal. To test or build the
app, run `npm test` or `npm run build`. The build goes in `dist/` and can be
served from any static web server, including from a subdirectory.

The app is licensed under [MIT](LICENSE). The bundled font has its own
[license](public/font-license.txt). Built copies include dependency notices in
`pdf-assets/THIRD-PARTY-NOTICES.txt`.
