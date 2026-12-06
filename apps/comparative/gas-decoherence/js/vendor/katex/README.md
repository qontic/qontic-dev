# KaTeX 0.16.9 (vendored)

The maths typesetter of the Physics tab (its text is in index.html since 2.0.0), kept with the app so that the formulas render offline and where a public CDN is blocked. If it cannot load, the page still shows, with the formulas as TeX source.

- Source: the npm package `katex@0.16.9` (`npm pack`), tarball integrity `sha512-fsSYjWS0EEOwvy81j3vRA8TEAhQhKiqO+FQaKWp0m39qwOzHVBgAUBIXWj1pB+O2W3fIpNa6Y9KSKCVbfPhyAQ==`, as the registry lists it (jsDelivr serves the same package files).
- Files: `dist/katex.min.js` (SHA-256 `dc84b296…a58ae`), `dist/katex.min.css` (SHA-256 `505d5f82…b5c3`), unchanged, and the twenty `dist/fonts/*.woff2` fonts. The `.woff` and `.ttf` copies are left out: the stylesheet lists `.woff2` first, which every browser the app supports reads.
- License: MIT (`LICENSE`, copyright Khan Academy and other contributors).
- To update: replace these files from the same package version, and keep this note's version and checksums current.
