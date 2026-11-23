import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  QUALITY_LOW,
  QUALITY_MEDIUM,
  WebMOutputFormat,
} from 'mediabunny';
import { replaceExtension } from './format';

export type VideoQualityPreset = 'low' | 'medium' | 'high';
export type VideoOutputContainer = 'mp4' | 'webm';

export interface VideoCompressOptions {
  quality: VideoQualityPreset;
  format: VideoOutputContainer;
  removeAudio: boolean;
  onProgress?: (progress: number) => void;
}

export function isWebCodecsSupported(): boolean {
  return typeof window !== 'undefined' && typeof VideoEncoder !== 'undefined';
}

export async function compressVideoFile(
  file: File,
  options: VideoCompressOptions
): Promise<{ blob: Blob; filename: string }> {
  if (!isWebCodecsSupported()) {
    throw new Error('WebCodecs VideoEncoder is not supported in this browser.');
  }

  const qualityMap = {
    low: QUALITY_LOW,
    medium: QUALITY_MEDIUM,
    high: QUALITY_HIGH,
  } as const;

  const selectedQuality = qualityMap[options.quality];

  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });

  const target = new BufferTarget();
  const outputFormat =
    options.format === 'webm' ? new WebMOutputFormat() : new Mp4OutputFormat();

  const output = new Output({
    format: outputFormat,
    target,
  });

  try {
    const conversion = await Conversion.init({
      input,
      output,
      copy: false,
      video: {
        bitrate: selectedQuality,
      },
      audio: options.removeAudio
        ? { discard: true }
        : {
            bitrate: selectedQuality,
          },
    });

    if (!conversion.isValid) {
      throw new Error('Video cannot be transcoded with the selected settings.');
    }

    if (options.onProgress) {
      conversion.onProgress = (progress) => {
        options.onProgress?.(Math.min(1, Math.max(0, progress)));
      };
    }

    await conversion.execute();

    const buffer = target.buffer;
    if (!buffer) {
      throw new Error('Empty output buffer from video conversion.');
    }

    const mimeType = options.format === 'webm' ? 'video/webm' : 'video/mp4';
    return {
      blob: new Blob([buffer], { type: mimeType }),
      filename: replaceExtension(file.name, options.format),
    };
  } finally {
    input.dispose();
  }
}
