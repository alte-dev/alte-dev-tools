export interface ToolDefinition {
  id: string;
  path: string;
  titleKey: 'toolConverterTitle' | 'toolCompressTitle' | 'toolFlipbookTitle';
  descKey: 'toolConverterDesc' | 'toolCompressDesc' | 'toolFlipbookDesc';
  formats: string[];
  accent: string;
}

export const TOOL_REGISTRY: ToolDefinition[] = [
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
