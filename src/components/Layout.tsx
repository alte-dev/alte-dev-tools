import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ShieldCheck, ArrowRightLeft, Minimize2, LayoutGrid, BookOpen, FileText } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

export function Layout({ children }: { children: React.ReactNode }) {
  const { lang, setLang, t } = useLanguage();

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-zinc-800 text-white border border-zinc-700/80'
        : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2.5 group">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center shadow-sm shadow-indigo-500/20">
                <span className="text-white font-bold text-sm tracking-tight">A</span>
              </div>
              <div className="leading-tight">
                <span className="font-semibold text-sm text-zinc-100 tracking-tight block">
                  {t('brandName')}
                </span>
                <span className="text-[11px] text-zinc-400 block">
                  {t('brandTagline')}
                </span>
              </div>
            </Link>

            <nav className="hidden sm:flex items-center gap-1">
              <NavLink to="/" end className={navClass}>
                <LayoutGrid className="w-3.5 h-3.5" />
                {t('navHub')}
              </NavLink>
              <NavLink to="/pdf" className={navClass}>
                <FileText className="w-3.5 h-3.5" />
                {t('navPdf')}
              </NavLink>
              <NavLink to="/converter" className={navClass}>
                <ArrowRightLeft className="w-3.5 h-3.5" />
                {t('navConverter')}
              </NavLink>
              <NavLink to="/compress" className={navClass}>
                <Minimize2 className="w-3.5 h-3.5" />
                {t('navCompress')}
              </NavLink>
              <NavLink to="/flipbook" className={navClass}>
                <BookOpen className="w-3.5 h-3.5" />
                {t('navFlipbook')}
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t('localBadge')}</span>
            </div>

            <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-900 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  lang === 'en' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('tr')}
                className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  lang === 'tr' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                TR
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Nav */}
        <div className="sm:hidden border-t border-zinc-800/60 px-4 py-2 flex items-center gap-1 overflow-x-auto">
          <NavLink to="/" end className={navClass}>
            <LayoutGrid className="w-3.5 h-3.5" />
            {t('navHub')}
          </NavLink>
          <NavLink to="/pdf" className={navClass}>
            <FileText className="w-3.5 h-3.5" />
            {t('navPdf')}
          </NavLink>
          <NavLink to="/converter" className={navClass}>
            <ArrowRightLeft className="w-3.5 h-3.5" />
            {t('navConverter')}
          </NavLink>
          <NavLink to="/compress" className={navClass}>
            <Minimize2 className="w-3.5 h-3.5" />
            {t('navCompress')}
          </NavLink>
          <NavLink to="/flipbook" className={navClass}>
            <BookOpen className="w-3.5 h-3.5" />
            {t('navFlipbook')}
          </NavLink>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8">
        {children}
      </main>

      <footer className="border-t border-zinc-800/60 py-6 text-center text-xs text-zinc-500">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>{t('footerNote')}</span>
          <span>{t('credits')}</span>
        </div>
      </footer>
    </div>
  );
}
