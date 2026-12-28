import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LanguageProvider } from './i18n/LanguageContext';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { ConverterPage } from './pages/ConverterPage';
import { CompressPage } from './pages/CompressPage';
import { FlipbookPage } from './pages/FlipbookPage';
import { PdfToolkitPage } from './pages/PdfToolkitPage';

export function App() {
  return (
    <LanguageProvider>
      <HashRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/converter" element={<ConverterPage />} />
            <Route path="/compress" element={<CompressPage />} />
            <Route path="/flipbook" element={<FlipbookPage />} />
            <Route path="/pdf" element={<PdfToolkitPage />} />
            <Route path="/pdf/:toolId" element={<PdfToolkitPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </HashRouter>
    </LanguageProvider>
  );
}

export default App;
