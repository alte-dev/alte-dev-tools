import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  Columns2,
  Contrast,
  Crop,
  Droplets,
  FileCode2,
  FileOutput,
  FilePlus2,
  FileText,
  FileType,
  GitCompare,
  Grid2x2,
  Hash,
  ImageDown,
  Images,
  Layers,
  LayoutGrid,
  Lock,
  Maximize2,
  Minimize2,
  Palette,
  PanelTop,
  PenTool,
  RotateCw,
  Ruler,
  ScanLine,
  Scissors,
  ScrollText,
  Search,
  Shield,
  Shuffle,
  Sparkles,
  Tags,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  PDF_CATEGORIES,
  PDF_TOOLS_CATALOG,
  PdfToolCategory,
} from '../tools/pdfToolsCatalog';
import { MergePdfTool } from '../components/pdf/MergePdfTool';
import { OrganizeTools } from '../components/pdf/OrganizeTools';
import { EditTools } from '../components/pdf/EditTools';
import { ConvertTools } from '../components/pdf/ConvertTools';
import { SecurityTools } from '../components/pdf/SecurityTools';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Layers,
  Scissors,
  LayoutGrid,
  FileOutput,
  Trash2,
  RotateCw,
  ArrowUpDown,
  FilePlus2,
  Shuffle,
  Grid2x2,
  BookOpen,
  ScrollText,
  Columns2,
  Droplets,
  Hash,
  PanelTop,
  Crop,
  PenTool,
  Maximize2,
  Contrast,
  Palette,
  ScanLine,
  Sparkles,
  Images,
  FileText,
  ImageDown,
  FileType,
  FileCode2,
  Ruler,
  Minimize2,
  Lock,
  Unlock,
  Tags,
  Shield,
  GitCompare,
};

const CATEGORY_ACCENT: Record<PdfToolCategory, string> = {
  organize: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/25',
  edit: 'text-amber-400 bg-amber-500/10 border-amber-500/25',
  'to-pdf': 'text-sky-400 bg-sky-500/10 border-sky-500/25',
  'from-pdf': 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25',
  security: 'text-rose-400 bg-rose-500/10 border-rose-500/25',
};

export function PdfToolkitPage() {
  const { toolId } = useParams<{ toolId?: string }>();
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const isTr = lang === 'tr';

  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | 'popular' | PdfToolCategory>('all');

  const activeTool = useMemo(
    () => (toolId ? PDF_TOOLS_CATALOG.find((t) => t.id === toolId) : undefined),
    [toolId]
  );

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PDF_TOOLS_CATALOG.filter((t) => {
      if (activeCategory === 'popular' && !t.popular) return false;
      if (activeCategory !== 'all' && activeCategory !== 'popular' && t.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return (
        t.titleEn.toLowerCase().includes(q) ||
        t.titleTr.toLowerCase().includes(q) ||
        t.descEn.toLowerCase().includes(q) ||
        t.descTr.toLowerCase().includes(q) ||
        t.id.includes(q)
      );
    });
  }, [query, activeCategory]);

  // === ACTIVE TOOL VIEW ===
  if (activeTool) {
    const Icon = ICON_MAP[activeTool.icon] || FileText;
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-2">
            <Link
              to="/pdf"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-100 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {isTr ? 'Tüm PDF Araçlarına Dön' : 'Back to PDF Toolkit'}
            </Link>
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${CATEGORY_ACCENT[activeTool.category]}`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-2xl font-semibold text-white tracking-tight">
                  {isTr ? activeTool.titleTr : activeTool.titleEn}
                </h1>
                <p className="text-sm text-zinc-400">
                  {isTr ? activeTool.descTr : activeTool.descEn}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-1">
          {activeTool.id === 'merge-pdf' ? (
            <MergePdfTool />
          ) : activeTool.category === 'organize' ? (
            <OrganizeTools toolId={activeTool.id} />
          ) : activeTool.category === 'edit' ? (
            <EditTools toolId={activeTool.id} />
          ) : activeTool.category === 'to-pdf' || activeTool.category === 'from-pdf' ? (
            <ConvertTools toolId={activeTool.id} />
          ) : (
            <SecurityTools toolId={activeTool.id} />
          )}
        </div>
      </div>
    );
  }

  // === PDF TOOLKIT HUB VIEW ===
  return (
    <div className="space-y-7">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            {isTr ? 'Alte PDF Araçları' : 'Alte PDF Toolkit'}
          </h1>
          <p className="text-sm text-zinc-400 mt-1.5 max-w-2xl">
            {isTr
              ? `${PDF_TOOLS_CATALOG.length} adet %100 tarayıcı içi PDF aracı. Birleştir, döndür, böl, filigran ekle, imzala, kırp, şifrele ve dönüştür — sunucuya yükleme yok.`
              : `${PDF_TOOLS_CATALOG.length} browser-local PDF utilities. Merge, rotate, split, watermark, sign, crop, protect, and convert — zero uploads.`}
          </p>
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isTr ? 'PDF aracı ara (örn. birleştir, döndür)...' : 'Search PDF tools (e.g. merge, rotate)...'}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900/80 pl-9 pr-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setActiveCategory('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            activeCategory === 'all'
              ? 'bg-indigo-500 text-white'
              : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          {isTr ? `Tümü (${PDF_TOOLS_CATALOG.length})` : `All (${PDF_TOOLS_CATALOG.length})`}
        </button>
        <button
          type="button"
          onClick={() => setActiveCategory('popular')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            activeCategory === 'popular'
              ? 'bg-indigo-500 text-white'
              : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          {isTr ? 'Popüler' : 'Popular'}
        </button>
        {PDF_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setActiveCategory(cat.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              activeCategory === cat.id
                ? 'bg-indigo-500 text-white'
                : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {isTr ? cat.labelTr : cat.labelEn}
          </button>
        ))}
      </div>

      {/* Tools Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {filteredTools.map((tool) => {
          const Icon = ICON_MAP[tool.icon] || FileText;
          const target = tool.externalRoute || `/pdf/${tool.id}`;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => navigate(target)}
              className="group text-left rounded-2xl border border-zinc-800/90 bg-zinc-900/45 hover:bg-zinc-900/90 hover:border-zinc-700 p-4 transition-all hover:scale-[1.01] cursor-pointer flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center ${CATEGORY_ACCENT[tool.category]}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  {(tool.badgeTr || tool.badgeEn) && (
                    <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-[10px] font-medium text-indigo-300">
                      {isTr ? tool.badgeTr : tool.badgeEn}
                    </span>
                  )}
                </div>
                <h2 className="mt-3 text-sm font-semibold text-zinc-100 group-hover:text-white">
                  {isTr ? tool.titleTr : tool.titleEn}
                </h2>
                <p className="mt-1 text-xs text-zinc-400 leading-relaxed">
                  {isTr ? tool.descTr : tool.descEn}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {filteredTools.length === 0 && (
        <div className="text-center py-12 text-sm text-zinc-500">
          {isTr ? 'Aramana uygun PDF aracı bulunamadı.' : 'No PDF tools matched your search.'}
        </div>
      )}
    </div>
  );
}
