export interface ToolDefinition {
  id: string;
  path: string;
  titleKey: 'toolConverterTitle' | 'toolCompressTitle' | 'toolFlipbookTitle' | 'toolPdfTitle';
  descKey: 'toolConverterDesc' | 'toolCompressDesc' | 'toolFlipbookDesc' | 'toolPdfDesc';
  formats: string[];
  accent: string;
}

export const TOOL_REGISTRY: ToolDefinition[] = [
  {
    id: 'pdf',
    path: '/pdf',
    titleKey: 'toolPdfTitle',
    descKey: 'toolPdfDesc',
    formats: ['Merge + Rotate', 'Split', 'Watermark', 'Sign', 'Protect', '35 Tools'],
    accent: 'from-rose-500/20 to-indigo-500/10 border-rose-500/30',
  },
  {
    id: 'converter',
    path: '/converter',
    titleKey: 'toolConverterTitle',
    descKey: 'toolConverterDesc',
    formats: ['WebP', 'JPEG', 'PNG', 'AVIF', 'HEIC', 'PDF', 'SVG'],
    accent: 'from-indigo-500/20 to-sky-500/10 border-indigo-500/30',
  },
  {
    id: 'compress',
    path: '/compress',
    titleKey: 'toolCompressTitle',
    descKey: 'toolCompressDesc',
    formats: ['Image', 'PDF', 'MP4 / WebM', 'GIF'],
    accent: 'from-emerald-500/20 to-teal-500/10 border-emerald-500/30',
  },
  {
    id: 'flipbook',
    path: '/flipbook',
    titleKey: 'toolFlipbookTitle',
    descKey: 'toolFlipbookDesc',
    formats: ['FlipHTML5', 'PDF'],
    accent: 'from-amber-500/20 to-orange-500/10 border-amber-500/30',
  },
];
