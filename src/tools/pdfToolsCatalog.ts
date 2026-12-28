export type PdfToolCategory =
  | 'organize'
  | 'edit'
  | 'to-pdf'
  | 'from-pdf'
  | 'security';

export interface PdfToolDef {
  id: string;
  category: PdfToolCategory;
  popular?: boolean;
  icon: string;
  titleEn: string;
  titleTr: string;
  descEn: string;
  descTr: string;
  badgeEn?: string;
  badgeTr?: string;
  /** Optional external route (e.g. /compress) instead of /pdf/:id */
  externalRoute?: string;
}

export const PDF_CATEGORIES: {
  id: PdfToolCategory;
  labelEn: string;
  labelTr: string;
}[] = [
  { id: 'organize', labelEn: 'Organize & Merge', labelTr: 'Düzenle & Birleştir' },
  { id: 'edit', labelEn: 'Edit & Annotate', labelTr: 'Düzenle & İşaretle' },
  { id: 'to-pdf', labelEn: 'Convert to PDF', labelTr: "PDF'e Dönüştür" },
  { id: 'from-pdf', labelEn: 'Convert from PDF', labelTr: "PDF'ten Dönüştür" },
  { id: 'security', labelEn: 'Security & Optimize', labelTr: 'Güvenlik & Optimize' },
];

export const PDF_TOOLS_CATALOG: PdfToolDef[] = [
  // === ORGANIZE & MERGE ===
  {
    id: 'merge-pdf',
    category: 'organize',
    popular: true,
    icon: 'Layers',
    titleEn: 'Merge PDF',
    titleTr: 'PDF Birleştir',
    descEn: 'Combine multiple PDFs in File Mode or Page Mode with per-page rotate, drag reorder & print orientation fix.',
    descTr: 'Dosya Modu veya Sayfa Modu ile birleştir; sayfaları tek tek sağa/sola döndür, sırala ve baskı yönünü eşitle.',
    badgeEn: 'Page Mode + Rotate',
    badgeTr: 'Sayfa Modu + Döndür',
  },
  {
    id: 'split-pdf',
    category: 'organize',
    popular: true,
    icon: 'Scissors',
    titleEn: 'Split PDF',
    titleTr: 'PDF Böl',
    descEn: 'Split by custom ranges, every N pages, or burst every page into separate PDFs (ZIP).',
    descTr: 'Özel sayfa aralıklarına göre, her N sayfada bir veya tüm sayfaları ayrı PDF olarak böl.',
  },
  {
    id: 'organize-pdf',
    category: 'organize',
    popular: true,
    icon: 'LayoutGrid',
    titleEn: 'Organize & Duplicate',
    titleTr: 'Sayfa Düzenle & Çoğalt',
    descEn: 'Visually reorder, duplicate, rotate, delete, or add blank pages in a single PDF.',
    descTr: 'Tek bir PDF içindeki sayfaları sürükleyip sırala, çoğalt, döndür, sil veya boş sayfa ekle.',
  },
  {
    id: 'extract-pages',
    category: 'organize',
    popular: true,
    icon: 'FileOutput',
    titleEn: 'Extract Pages',
    titleTr: 'Sayfa Ayıkla',
    descEn: 'Pick specific pages visually or by range and export them as a new PDF or ZIP.',
    descTr: 'İstediğin sayfaları görsel olarak veya aralık girerek seçip yeni PDF ya da ZIP olarak kaydet.',
  },
  {
    id: 'delete-pages',
    category: 'organize',
    icon: 'Trash2',
    titleEn: 'Delete Pages',
    titleTr: 'Sayfa Sil',
    descEn: 'Click thumbnails or enter page numbers to remove unwanted pages.',
    descTr: 'İstenmeyen sayfaları önizlemeden tıklayarak veya numara girerek çıkar.',
  },
  {
    id: 'rotate-pdf',
    category: 'organize',
    popular: true,
    icon: 'RotateCw',
    titleEn: 'Rotate PDF',
    titleTr: 'PDF Döndür',
    descEn: 'Rotate individual pages, all pages, odd/even, or landscape-only pages left or right.',
    descTr: 'Tek tek sayfaları, tümünü, tek/çift veya sadece yatay sayfaları sağa/sola döndür.',
  },
  {
    id: 'reverse-pages',
    category: 'organize',
    icon: 'ArrowUpDown',
    titleEn: 'Reverse Pages',
    titleTr: 'Sayfaları Ters Çevir',
    descEn: 'Flip the entire document order from last page to first page.',
    descTr: 'PDF sayfa sırasını sondan başa doğru ters çevir.',
  },
  {
    id: 'add-blank-page',
    category: 'organize',
    icon: 'FilePlus2',
    titleEn: 'Add Blank Page',
    titleTr: 'Boş Sayfa Ekle',
    descEn: 'Insert blank A4, Letter, or matching-size pages at any position or after every page.',
    descTr: 'Başlangıca, sona, her sayfa arasına veya belirli konuma boş sayfa ekle.',
  },
  {
    id: 'alternate-mix',
    category: 'organize',
    icon: 'Shuffle',
    titleEn: 'Alternate & Mix (Duplex)',
    titleTr: 'Çift Yönlü Harmanla',
    descEn: 'Interleave odd & even scans from two PDFs (with optional reverse for duplex scanners).',
    descTr: 'İki PDF dosyasının sayfalarını dönüşümlü birleştir (ön/arka tarama için ters çevirme destekli).',
  },
  {
    id: 'nup-pdf',
    category: 'organize',
    icon: 'Grid2x2',
    titleEn: 'N-Up PDF',
    titleTr: 'Çoklu Sayfa (N-Up)',
    descEn: 'Arrange 2, 4, 6, or 9 pages onto each sheet for compact printing and handouts.',
    descTr: 'Tasarruflu çıktı için her kağıda 2, 4, 6 veya 9 sayfa yerleştir.',
  },
  {
    id: 'booklet-pdf',
    category: 'organize',
    icon: 'BookOpen',
    titleEn: 'PDF Booklet',
    titleTr: 'Kitapçık Oluştur',
    descEn: 'Impose pages in saddle-stitch 2-up folding order ready for double-sided printing.',
    descTr: 'Katlanıp zımbalanacak çift taraflı kitapçık baskı sırasına otomatik diz.',
  },
  {
    id: 'combine-single-page',
    category: 'organize',
    icon: 'ScrollText',
    titleEn: 'Combine to Single Page',
    titleTr: 'Tek Uzun Sayfa Yap',
    descEn: 'Stitch all PDF pages vertically into one continuous tall page.',
    descTr: 'Tüm PDF sayfalarını dikey olarak tek bir kesintisiz uzun sayfada birleştir.',
  },
  {
    id: 'posterize-pdf',
    category: 'organize',
    icon: 'Columns2',
    titleEn: 'Divide / Posterize Pages',
    titleTr: 'Sayfaları Böl / Poster',
    descEn: 'Split wide two-page spreads in half or tile pages into 2×2 posters.',
    descTr: 'Geniş çift sayfalı taramaları ortadan ikiye böl veya 2×2 poster parçalarına ayır.',
  },

  // === EDIT & ANNOTATE ===
  {
    id: 'add-watermark',
    category: 'edit',
    popular: true,
    icon: 'Droplets',
    titleEn: 'Add Watermark',
    titleTr: 'Filigran Ekle',
    descEn: 'Stamp custom text (full Turkish support) or logo image watermarks across pages.',
    descTr: 'Sayfalara özelleştirilebilir metin veya logo görseli filigranı ekle.',
  },
  {
    id: 'page-numbers',
    category: 'edit',
    popular: true,
    icon: 'Hash',
    titleEn: 'Page Numbers',
    titleTr: 'Sayfa Numarası Ekle',
    descEn: 'Insert customizable page numbers (1, 1/N, Page 1, Roman) at any position.',
    descTr: 'Herhangi bir köşeye veya ortaya özelleştirilebilir sayfa numarası ekle.',
  },
  {
    id: 'header-footer',
    category: 'edit',
    icon: 'PanelTop',
    titleEn: 'Header & Footer',
    titleTr: 'Üst Bilgi & Alt Bilgi',
    descEn: 'Add left, center, and right header/footer text with {page} and {total} variables.',
    descTr: 'Sol, orta ve sağ üst/alt bilgi metni ekle ({page} ve {total} değişkenli).',
  },
  {
    id: 'crop-pdf',
    category: 'edit',
    popular: true,
    icon: 'Crop',
    titleEn: 'Crop PDF',
    titleTr: 'PDF Kırp',
    descEn: 'Trim top, bottom, left, and right margins with a live visual crop preview.',
    descTr: 'Canlı önizleme eşliğinde tüm sayfaların kenar boşluklarını kırp.',
  },
  {
    id: 'sign-pdf',
    category: 'edit',
    popular: true,
    icon: 'PenTool',
    titleEn: 'Sign PDF',
    titleTr: 'PDF İmzala',
    descEn: 'Draw, type, or upload your signature and place it anywhere on the page.',
    descTr: 'İmzanı çiz, yaz veya görsel olarak yükle ve istediğin sayfanın üzerine yerleştir.',
  },
  {
    id: 'fix-page-size',
    category: 'edit',
    popular: true,
    icon: 'Maximize2',
    titleEn: 'Fix Page Size',
    titleTr: 'Sayfa Boyutunu Eşitle',
    descEn: 'Normalize mixed page sizes & orientations to uniform A4, Letter, A3, or A5.',
    descTr: 'Farklı boyut ve yöndeki sayfaları tek tip A4, Letter, A3 veya A5 boyutuna eşitle.',
  },
  {
    id: 'invert-colors',
    category: 'edit',
    icon: 'Contrast',
    titleEn: 'Invert Colors',
    titleTr: 'Renkleri Ters Çevir',
    descEn: 'Convert your PDF into a dark-mode inverted version for comfortable reading.',
    descTr: 'PDF renklerini ters çevirerek karanlık mod sürümü oluştur.',
  },
  {
    id: 'pdf-greyscale',
    category: 'edit',
    icon: 'Palette',
    titleEn: 'PDF to Greyscale',
    titleTr: 'Siyah-Beyaz (Gri Ton)',
    descEn: 'Convert color PDFs to crisp greyscale for clean monochrome printing.',
    descTr: 'Renkli PDF dosyalarını ekonomik siyah-beyaz baskı için gri tona dönüştür.',
  },
  {
    id: 'scanner-effect',
    category: 'edit',
    icon: 'ScanLine',
    titleEn: 'Scanner Effect',
    titleTr: 'Tarayıcı Efekti',
    descEn: 'Make digital PDFs look like realistic scanned documents with paper grain and subtle tilt.',
    descTr: 'Dijital PDF belgelerine gerçekçi tarayıcı (scan) görünümü ve hafif eğim ver.',
  },
  {
    id: 'remove-blank-pages',
    category: 'edit',
    icon: 'Sparkles',
    titleEn: 'Remove Blank Pages',
    titleTr: 'Boş Sayfaları Temizle',
    descEn: 'Automatically detect and remove blank or near-blank pages with adjustable sensitivity.',
    descTr: 'Boş veya neredeyse boş sayfaları otomatik tespit edip tek tıkla sil.',
  },

  // === CONVERT TO PDF ===
  {
    id: 'images-to-pdf',
    category: 'to-pdf',
    popular: true,
    icon: 'Images',
    titleEn: 'Images to PDF',
    titleTr: 'Görsellerden PDF',
    descEn: 'Combine JPG, PNG, WebP, HEIC, BMP, and SVG images into a print-ready PDF.',
    descTr: 'JPG, PNG, WebP, HEIC, BMP ve SVG görsellerini tek bir PDF belgesinde birleştir.',
  },
  {
    id: 'text-to-pdf',
    category: 'to-pdf',
    icon: 'FileText',
    titleEn: 'Text / Markdown to PDF',
    titleTr: 'Metin / Markdown → PDF',
    descEn: 'Turn plain text or Markdown documents into a cleanly formatted PDF.',
    descTr: 'Düz metin veya Markdown içeriklerini temiz biçimlendirilmiş PDF dosyasına çevir.',
  },

  // === CONVERT FROM PDF ===
  {
    id: 'pdf-to-images',
    category: 'from-pdf',
    popular: true,
    icon: 'ImageDown',
    titleEn: 'PDF to Images',
    titleTr: 'PDF → Görsel (JPG/PNG/WebP)',
    descEn: 'Export PDF pages as high-DPI JPG, PNG, or WebP images individually or as ZIP.',
    descTr: 'PDF sayfalarını yüksek çözünürlüklü JPG, PNG veya WebP olarak tek tek ya da ZIP indir.',
  },
  {
    id: 'pdf-to-text',
    category: 'from-pdf',
    icon: 'FileType',
    titleEn: 'PDF to Text',
    titleTr: 'PDF → Metin (TXT)',
    descEn: 'Extract selectable text page-by-page to copy or download as a .txt file.',
    descTr: 'PDF içindeki metinleri sayfa sayfa çıkar, kopyala veya .txt olarak indir.',
  },
  {
    id: 'pdf-to-markdown',
    category: 'from-pdf',
    icon: 'FileCode2',
    titleEn: 'PDF to Markdown / AI',
    titleTr: 'PDF → Markdown / AI',
    descEn: 'Extract clean Markdown with page headings, ready to paste into AI tools.',
    descTr: 'Sayfa başlıklarıyla temiz Markdown çıkar; yapay zeka araçlarına yapıştırmaya hazır.',
  },
  {
    id: 'page-dimensions',
    category: 'from-pdf',
    icon: 'Ruler',
    titleEn: 'Page Dimensions',
    titleTr: 'Sayfa Boyutları İncele',
    descEn: 'Inspect exact mm, inch, pt dimensions, rotation, and orientation of every page.',
    descTr: 'Her sayfanın mm, inç, pt boyutlarını, yönünü (yatay/dikey) ve standart kağıt eşleşmesini gör.',
  },

  // === SECURITY & OPTIMIZE ===
  {
    id: 'compress-pdf',
    category: 'security',
    popular: true,
    icon: 'Minimize2',
    titleEn: 'Compress PDF',
    titleTr: 'PDF Sıkıştır',
    descEn: 'Shrink PDF file size locally using Ghostscript WASM presets (Screen / eBook / Printer).',
    descTr: 'Ghostscript WASM ile PDF dosya boyutunu cihazında küçült (Ekran / e-Kitap / Yazıcı).',
    externalRoute: '/compress',
  },
  {
    id: 'protect-pdf',
    category: 'security',
    popular: true,
    icon: 'Lock',
    titleEn: 'Protect PDF',
    titleTr: 'PDF Şifrele',
    descEn: 'Encrypt your PDF with a password and configure print/copy/edit permissions.',
    descTr: 'PDF dosyanı şifreyle koru; yazdırma, kopyalama ve düzenleme izinlerini ayarla.',
  },
  {
    id: 'unlock-pdf',
    category: 'security',
    icon: 'Unlock',
    titleEn: 'Unlock PDF',
    titleTr: 'PDF Şifre Kaldır',
    descEn: 'Remove password protection from a PDF you own and save an unlocked copy.',
    descTr: 'Şifresini bildiğin PDF dosyasının şifre korumasını kaldırıp açık kopya kaydet.',
  },
  {
    id: 'metadata-pdf',
    category: 'security',
    icon: 'Tags',
    titleEn: 'Metadata Editor & Sanitize',
    titleTr: 'Metadata Düzenle & Temizle',
    descEn: 'View, edit, or wipe all PDF metadata (Title, Author, Subject, Creator, Keywords).',
    descTr: 'PDF metadata bilgilerini görüntüle, düzenle veya gizlilik için tek tıkla tamamen sil.',
  },
  {
    id: 'flatten-rasterize',
    category: 'security',
    icon: 'Shield',
    titleEn: 'Flatten & Rasterize',
    titleTr: 'Düzleştir & Rasterize Et',
    descEn: 'Flatten form fields or convert pages to non-editable images for tamper-proof sharing.',
    descTr: 'Form alanlarını düzleştir veya sayfaları değiştirilemez görsele çevir.',
  },
  {
    id: 'compare-pdfs',
    category: 'security',
    icon: 'GitCompare',
    titleEn: 'Compare PDFs',
    titleTr: 'PDF Karşılaştır',
    descEn: 'Compare two PDF files side-by-side with automatic visual pixel-diff highlighting.',
    descTr: 'İki PDF dosyasını yan yana ve otomatik görsel fark (diff) vurgulamasıyla karşılaştır.',
  },
];
