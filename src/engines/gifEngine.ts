import gifsicle from 'gifsicle-wasm-browser';

export interface GifCompressOptions {
  lossy: number; // 0..200
  colors: number; // 16..256
  scale: number; // 25..100 (%)
}

export async function compressGifFile(
  file: File,
  options: GifCompressOptions
): Promise<{ blob: Blob; filename: string }> {
  const args: string[] = ['--optimize=3'];

  if (options.lossy > 0) {
    args.push(`--lossy=${options.lossy}`);
  }
  if (options.colors < 256) {
    args.push(`--colors=${options.colors}`);
  }
  if (options.scale < 100) {
    const factor = (options.scale / 100).toFixed(2);
    args.push(`--scale=${factor}`);
  }

  args.push('input.gif', '-o', '/out/output.gif');

  const resultFiles = await gifsicle.run({
    input: [{ file, name: 'input.gif' }],
    command: [args.join(' ')],
  });

  if (!resultFiles || resultFiles.length === 0) {
    throw new Error('Gifsicle failed to compress GIF.');
  }

  const outFile = resultFiles[0];
  return {
    blob: outFile,
    filename: file.name,
  };
}
