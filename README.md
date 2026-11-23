# Alte Dev Tools — Converter & Compress

**100% browser-local, privacy-first file converter and compressor.**  
All conversions and compressions run directly on your device using WebAssembly and WebCodecs — zero server uploads, zero tracking.

🌐 **Live Site:** https://alte-dev.github.io/alte-dev-tools/

## Tools

- **`/converter` — Alte Converter:** Web edition of [alte-dev/macos-file-converter](https://github.com/alte-dev/macos-file-converter). Batch convert PNG, JPEG, WebP, AVIF, HEIC/HEIF, SVG, BMP, TIFF to **WebP, JPEG, PNG, AVIF, or PDF** with quality, max-dimension, and ZIP export controls.
- **`/compress` — Alte Compress:** Inspired by [ishanjalan/Neutron](https://github.com/ishanjalan/Neutron) (MIT). Compress:
  - **Images** (MozJPEG, WebP, AVIF, PNG, SVG, HEIC)
  - **PDF** (Ghostscript WASM + `pdf-lib` fallback)
  - **Video** (WebCodecs + Mediabunny for MP4 / WebM)
  - **GIF** (Gifsicle WASM)

## Development

```bash
pnpm install
pnpm dev
pnpm build
```

## Credits & License

- MIT License
- Inspired by [alte-dev/macos-file-converter](https://github.com/alte-dev/macos-file-converter) and [ishanjalan/Neutron](https://github.com/ishanjalan/Neutron) (MIT).
