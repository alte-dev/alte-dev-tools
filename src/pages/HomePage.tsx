import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Layers, ArrowRightLeft, Minimize2, BookOpen, FileText } from 'lucide-react';
import { TOOL_REGISTRY } from '../tools/registry';
import { useLanguage } from '../i18n/LanguageContext';

export function HomePage() {
  const { t } = useLanguage();

  const iconFor = (id: string) => {
    if (id === 'pdf') return <FileText className="w-5 h-5 text-rose-400" />;
    if (id === 'converter') return <ArrowRightLeft className="w-5 h-5 text-indigo-400" />;
    if (id === 'flipbook') return <BookOpen className="w-5 h-5 text-amber-400" />;
    return <Minimize2 className="w-5 h-5 text-emerald-400" />;
  };

  return (
    <div className="space-y-10 py-4">
      <section className="max-w-2xl space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-xs text-zinc-300">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>{t('localBadge')}</span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
          {t('heroTitle')}
        </h1>

        <p className="text-base text-zinc-400 leading-relaxed">
          {t('heroSubtitle')}
        </p>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {TOOL_REGISTRY.map((tool) => (
          <Link
            key={tool.id}
            to={tool.path}
            className={`group rounded-2xl border bg-gradient-to-br p-6 transition-all hover:scale-[1.01] hover:shadow-lg hover:shadow-black/30 ${tool.accent}`}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="w-10 h-10 rounded-xl bg-zinc-950/70 border border-zinc-800 flex items-center justify-center">
                {iconFor(tool.id)}
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-300 group-hover:text-white transition-colors">
                {t('openTool')}
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>

            <h2 className="mt-5 text-lg font-semibold text-white">
              {t(tool.titleKey)}
            </h2>

            <p className="mt-1.5 text-sm text-zinc-400 leading-relaxed">
              {t(tool.descKey)}
            </p>

            <div className="mt-5 flex flex-wrap gap-1.5">
              {tool.formats.map((fmt) => (
                <span
                  key={fmt}
                  className="px-2 py-0.5 rounded-md bg-zinc-950/60 border border-zinc-800/80 text-[11px] font-mono text-zinc-300"
                >
                  {fmt}
                </span>
              ))}
            </div>
          </Link>
        ))}
      </section>

      <section className="rounded-2xl border border-zinc-800/70 bg-zinc-900/30 p-5 flex items-start gap-3.5">
        <div className="w-9 h-9 rounded-lg bg-zinc-800/80 flex items-center justify-center shrink-0 mt-0.5">
          <Layers className="w-4 h-4 text-zinc-300" />
        </div>
        <div>
          <h3 className="text-sm font-medium text-zinc-200">{t('comingSoon')}</h3>
          <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
            {t('comingSoonDesc')}
          </p>
        </div>
      </section>
    </div>
  );
}
