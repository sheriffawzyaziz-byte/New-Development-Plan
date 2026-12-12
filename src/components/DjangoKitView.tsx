import React, { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FileText,
  FolderArchive,
  Layers,
  Search,
} from 'lucide-react';
import type { Locale, ThemeMode } from '../types/tallybox';
import { DJANGO_BUNDLE_FILES, type DjangoBundleFile, type DjangoBundleGroup } from '../lib/djangoBundle';
import { buildZipArchive } from '../lib/zipBuilder';

interface DjangoKitViewProps {
  locale: Locale;
  theme: ThemeMode;
}

type InspectorTab = 'code' | 'preview' | 'mapping';
type GroupFilter = 'all' | DjangoBundleGroup;

const TEMPLATE_MAPPING_ROWS = [
  {
    moduleEn: 'App Shell & Theme',
    moduleAr: 'الهيكل العام والسمة',
    reactSource: 'AppShell.tsx + index.css',
    djangoTarget: 'templates/base.html + _sidebar.html + _topbar.html',
    bsClasses: '.tb-app-shell, .tb-sidebar, .tb-topbar, [data-bs-theme]',
    contextKeys: 'active_nav, active_branch, branches, open_orders_count, low_stock_count',
  },
  {
    moduleEn: 'Operations Dashboard',
    moduleAr: 'لوحة القيادة والتقارير',
    reactSource: 'DashboardView.tsx',
    djangoTarget: 'templates/dashboard/index.html',
    bsClasses: '.row.g-3, .tb-surface, .tb-kpi-value, .table-responsive',
    contextKeys: 'metrics, recent_orders, payment_mix, date_from, date_to, preset',
  },
  {
    moduleEn: 'POS Terminal',
    moduleAr: 'نقطة البيع (POS)',
    reactSource: 'PosView.tsx',
    djangoTarget: 'templates/pos/terminal.html',
    bsClasses: '.tb-pos-grid, .tb-pos-item-card, .tb-surface-muted',
    contextKeys: 'categories, active_category, menu_items, tables',
  },
  {
    moduleEn: 'Orders & KDS Board',
    moduleAr: 'الطلبات وشاشات المطبخ',
    reactSource: 'OrdersView.tsx',
    djangoTarget: 'templates/orders/kds_board.html',
    bsClasses: '.tb-kds-grid, .tb-kds-ticket, .tb-kds-ticket-urgent',
    contextKeys: 'kds_orders, station',
  },
  {
    moduleEn: 'Till, Returns & Discounts',
    moduleAr: 'الخزينة والمرتجعات والخصومات',
    reactSource: 'FinanceTillView.tsx',
    djangoTarget: 'templates/finance/till_reports.html',
    bsClasses: '.nav-pills, .tab-content, .tb-surface',
    contextKeys: 'active_till, returns_ledger, discount_audit',
  },
  {
    moduleEn: '80mm Thermal Receipt',
    moduleAr: 'إيصال الطباعة الحرارية',
    reactSource: 'OrdersView (Thermal Preview)',
    djangoTarget: 'templates/receipts/thermal_80mm.html',
    bsClasses: '.tb-thermal-paper, @media print',
    contextKeys: 'order, totals, is_reprint',
  },
];

export const DjangoKitView: React.FC<DjangoKitViewProps> = ({ locale, theme }) => {
  const isAr = locale === 'ar';
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFileId, setSelectedFileId] = useState<string>(DJANGO_BUNDLE_FILES[0].id);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('code');
  const [copiedFileId, setCopiedFileId] = useState<string | null>(null);
  const [zipDownloaded, setZipDownloaded] = useState(false);

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return DJANGO_BUNDLE_FILES.filter((file) => {
      if (groupFilter !== 'all' && file.group !== groupFilter) return false;
      if (!q) return true;
      return (
        file.path.toLowerCase().includes(q) ||
        file.title.toLowerCase().includes(q) ||
        file.titleAr.toLowerCase().includes(q)
      );
    });
  }, [groupFilter, searchQuery]);

  const activeFile: DjangoBundleFile = useMemo(
    () => DJANGO_BUNDLE_FILES.find((f) => f.id === selectedFileId) ?? DJANGO_BUNDLE_FILES[0],
    [selectedFileId]
  );

  const activeLines = useMemo(() => activeFile.content.split('\n'), [activeFile.content]);

  const handleCopyFile = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedFileId(activeFile.id);
      window.setTimeout(() => setCopiedFileId(null), 1800);
    } catch {
      // Fallback copy via temporary textarea
      const ta = document.createElement('textarea');
      ta.value = activeFile.content;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedFileId(activeFile.id);
      window.setTimeout(() => setCopiedFileId(null), 1800);
    }
  };

  const handleDownloadSingleFile = () => {
    const mime =
      activeFile.language === 'css'
        ? 'text/css;charset=utf-8'
        : activeFile.language === 'js'
        ? 'application/javascript;charset=utf-8'
        : activeFile.language === 'html'
        ? 'text/html;charset=utf-8'
        : 'text/markdown;charset=utf-8';
    const blob = new Blob([activeFile.content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.path.split('/').pop() ?? 'tallybox-file.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = () => {
    const zipBytes = buildZipArchive(
      DJANGO_BUNDLE_FILES.map((file) => ({
        path: file.path,
        content: file.content,
      }))
    );
    const buffer = zipBytes.buffer.slice(
      zipBytes.byteOffset,
      zipBytes.byteOffset + zipBytes.byteLength
    ) as ArrayBuffer;
    const blob = new Blob([buffer], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tallybox-django-bs5-kit.zip';
    a.click();
    URL.revokeObjectURL(url);
    setZipDownloaded(true);
    window.setTimeout(() => setZipDownloaded(false), 2400);
  };

  const groupLabels: { id: GroupFilter; label: string }[] = [
    { id: 'all', label: isAr ? 'الكل' : 'All' },
    { id: 'static', label: isAr ? 'الأصول' : 'CSS/JS' },
    { id: 'layout', label: isAr ? 'الأساس' : 'Layout' },
    { id: 'pages', label: isAr ? 'الشاشات' : 'Views' },
    { id: 'docs', label: isAr ? 'الدليل' : 'Docs' },
  ];

  const renderBootstrapPreview = () => {
    const previewTitle = isAr ? activeFile.titleAr : activeFile.title;
    return (
      <div className="p-4 lg:p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--tb-ln)] pb-3">
          <div>
            <div className="text-sm font-bold text-[var(--tb-tx)]">{previewTitle}</div>
            <div className="text-xs text-[var(--tb-mu)]">
              {isAr
                ? `معاينة بصرية بنظام Bootstrap 5.3 — الوضع الحالي: ${theme === 'dark' ? 'داكن' : 'فاتح'} (${isAr ? 'RTL' : 'LTR'})`
                : `Bootstrap 5.3 structural preview — Active mode: ${theme === 'dark' ? 'Dark' : 'Light'} (${isAr ? 'RTL' : 'LTR'})`}
            </div>
          </div>
          <span className="font-mono-num text-xs text-[var(--tb-mu)]" dir="ltr">
            {activeFile.path}
          </span>
        </div>

        {/* Token Swatches (when static CSS selected) */}
        {activeFile.group === 'static' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { name: '--tb-bg', hex: theme === 'dark' ? '#0B1215' : '#F5F7F6', label: isAr ? 'الخلفية' : 'Canvas' },
                { name: '--tb-s1', hex: theme === 'dark' ? '#111A1E' : '#FFFFFF', label: isAr ? 'البطاقات' : 'Surface 1' },
                { name: '--tb-ac', hex: theme === 'dark' ? '#10B981' : '#059669', label: isAr ? 'اللون الأساسي' : 'Primary Accent' },
                { name: '--tb-ng', hex: theme === 'dark' ? '#FB7185' : '#DC2626', label: isAr ? 'الإلغاء والمرتجع' : 'Danger / Void' },
              ].map((sw) => (
                <div
                  key={sw.name}
                  className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] p-3 flex items-center gap-3"
                >
                  <span
                    className="h-9 w-9 rounded-lg border border-[var(--tb-ln)] shrink-0"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{sw.label}</div>
                    <div className="font-mono-num text-[11px] text-[var(--tb-mu)] truncate" dir="ltr">
                      {sw.name} · {sw.hex}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] p-4">
              <div className="text-xs font-semibold text-[var(--tb-mu)] mb-3">
                {isAr ? 'معاينة مكونات Bootstrap 5 المربوطة بالمتغيرات' : 'Token-Mapped Bootstrap 5 Controls'}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  className="px-4 min-h-[38px] rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                >
                  .tb-btn-primary
                </button>
                <button
                  type="button"
                  className="px-4 min-h-[38px] rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-xs font-medium"
                >
                  .btn-outline-secondary
                </button>
                <span className="font-mono-num text-sm font-bold text-emerald-600 dark:text-emerald-400" dir="ltr">
                  7,114.17 EGP (.tb-kpi-value)
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Base Layout / Partials Preview */}
        {activeFile.group === 'layout' && (
          <div className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-[190px_1fr] min-h-[260px]">
              <div className="border-b md:border-b-0 md:border-e border-[var(--tb-ln)] bg-[var(--tb-s1)] p-3 space-y-2">
                <div className="flex items-center gap-2 pb-2 border-b border-[var(--tb-ln)]">
                  <span className="h-7 w-7 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center justify-center">
                    TB
                  </span>
                  <span className="text-xs font-bold">TallyBox</span>
                </div>
                <div className="text-[11px] font-semibold text-[var(--tb-mu)] pt-1">
                  {isAr ? 'التشغيل والخدمة' : 'Front of House'}
                </div>
                <div className="rounded-lg bg-emerald-600/12 text-emerald-600 dark:text-emerald-400 px-2.5 py-1.5 text-xs font-semibold">
                  {isAr ? 'لوحة القيادة' : 'Dashboard'}
                </div>
                <div className="px-2.5 py-1 text-xs text-[var(--tb-mu)]">
                  {isAr ? 'نقطة البيع' : 'Point of Sale'}
                </div>
                <div className="px-2.5 py-1 text-xs text-[var(--tb-mu)]">
                  {isAr ? 'الطلبات والمطبخ' : 'Orders & KDS'}
                </div>
              </div>
              <div className="flex flex-col">
                <div className="h-12 px-4 border-b border-[var(--tb-ln)] bg-[var(--tb-s1)] flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--tb-mu)]">
                    _topbar.html · Zamalek Flagship
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold">
                    {isAr ? 'فتح نقطة البيع' : 'Open POS'}
                  </span>
                </div>
                <div className="p-4 text-xs text-[var(--tb-mu)] flex-1 flex items-center justify-center border border-dashed border-[var(--tb-ln)] m-3 rounded-lg">
                  {'{% block content %}{% endblock %}'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Thermal Receipt Preview */}
        {activeFile.id === 'thermal-receipt-html' && (
          <div className="flex justify-center py-2">
            <div
              dir="ltr"
              className="w-[302px] max-w-full rounded-lg border border-dashed border-slate-300 bg-white text-slate-900 p-4 font-mono-num text-xs space-y-2 shadow-xs"
            >
              <div className="text-center border-b border-slate-200 pb-2">
                <div className="font-bold text-sm">TALLYBOX HOSPITALITY</div>
                <div className="text-[11px] text-slate-600">Zamalek Flagship · 2026-12-12 19:45</div>
                <div className="text-[11px] font-bold mt-1">[ REPRINT / نسخة مكررة ]</div>
              </div>
              <div className="flex justify-between text-[11px]">
                <span>Order: TB-1042</span>
                <span>INV-2048</span>
              </div>
              <div className="border-y border-slate-200 py-2 space-y-1">
                <div className="flex justify-between">
                  <span>2x Wagyu Smash Burger</span>
                  <span>590.00</span>
                </div>
                <div className="flex justify-between">
                  <span>1x Iced Spanish Latte</span>
                  <span>110.00</span>
                </div>
              </div>
              <div className="space-y-0.5 text-[11px]">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>700.00</span>
                </div>
                <div className="flex justify-between">
                  <span>VAT (14%)</span>
                  <span>98.00</span>
                </div>
                <div className="flex justify-between font-bold text-xs border-t border-slate-200 pt-1 mt-1">
                  <span>TOTAL</span>
                  <span>798.00 EGP</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Module Pages Preview */}
        {activeFile.group === 'pages' && activeFile.id !== 'thermal-receipt-html' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              {
                label: isAr ? 'صافي المبيعات' : 'Net sales',
                val: '7,114.17 EGP',
                tone: 'text-emerald-600 dark:text-emerald-400',
              },
              {
                label: isAr ? 'متوسط الفاتورة' : 'Average check',
                val: '1,778.54 EGP',
                tone: 'text-[var(--tb-tx)]',
              },
              {
                label: isAr ? 'المرتجعات والإلغاءات' : 'Returns & voids',
                val: '2,628.50 EGP',
                tone: 'text-rose-600 dark:text-rose-400',
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] p-3.5"
              >
                <div className="text-xs text-[var(--tb-mu)] mb-1">{card.label}</div>
                <div className={`font-mono-num text-lg font-bold ${card.tone}`} dir="ltr">
                  {card.val}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Docs Preview */}
        {activeFile.group === 'docs' && (
          <div className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] p-4 text-xs text-[var(--tb-tx)] space-y-2 leading-relaxed">
            <div className="font-semibold text-sm">
              {isAr
                ? 'خطوات الدمج في مستودع sheriffawzyaziz-byte/TallyBox-APP'
                : 'Drop-in Integration Steps for sheriffawzyaziz-byte/TallyBox-APP'}
            </div>
            <p className="text-[var(--tb-mu)]">
              {isAr
                ? 'انسخ مجلدي static/ و templates/ إلى جذر مشروع Django، ثم تأكد من تفعيل LocaleMiddleware لدعم التبديل التلقائي بين العربية والإنجليزية.'
                : 'Copy static/ and templates/ into your Django project root, ensure LocaleMiddleware is active for automatic RTL/LTR Bootstrap switching, and map {% url %} tags to your urls.py names.'}
            </p>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Studio Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl lg:text-2xl font-bold tracking-tight text-[var(--tb-tx)]">
            {isAr ? 'حزمة تكامل Django و Bootstrap 5' : 'Django & Bootstrap 5 Integration Kit'}
          </h1>
          <p className="text-sm text-[var(--tb-mu)] mt-1">
            {isAr
              ? 'ملفات CSS وقوالب HTML جاهزة للدمج المباشر في مستودع TallyBox-APP مع دعم الوضع الليلي والاتجاه RTL.'
              : 'Ready-to-drop CSS tokens, base layouts, and module templates for sheriffawzyaziz-byte/TallyBox-APP with Dark Mode & RTL.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadZip}
            className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            {zipDownloaded ? <Check className="h-4 w-4" /> : <FolderArchive className="h-4 w-4" />}
            <span>
              {zipDownloaded
                ? isAr
                  ? 'تم تنزيل الحزمة'
                  : 'Bundle Downloaded'
                : isAr
                ? `تنزيل الحزمة كاملة (ZIP · ${DJANGO_BUNDLE_FILES.length})`
                : `Download ZIP (${DJANGO_BUNDLE_FILES.length} files)`}
            </span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)] gap-4 items-start">
        {/* Left: File Explorer */}
        <section
          aria-label={isAr ? 'ملفات الحزمة' : 'Bundle files'}
          className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-3 space-y-3"
        >
          <div className="relative">
            <Search className="h-4 w-4 text-[var(--tb-mu)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isAr ? 'ابحث في الملفات...' : 'Filter bundle files...'}
              aria-label={isAr ? 'ابحث في الملفات' : 'Filter bundle files'}
              className="w-full ps-9 pe-3 min-h-[40px] rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-sm text-[var(--tb-tx)] placeholder:text-[var(--tb-mu)]"
            />
          </div>

          <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-[var(--tb-s2)]">
            {groupLabels.map((grp) => (
              <button
                key={grp.id}
                type="button"
                onClick={() => setGroupFilter(grp.id)}
                className={`px-1.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap text-center ${
                  groupFilter === grp.id
                    ? 'bg-[var(--tb-s1)] text-[var(--tb-tx)] shadow-xs font-semibold'
                    : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                }`}
              >
                {grp.label}
              </button>
            ))}
          </div>

          <div className="space-y-1 max-h-[540px] overflow-y-auto pe-0.5">
            {filteredFiles.map((file) => {
              const active = file.id === activeFile.id;
              const lineCount = file.content.split('\n').length;
              return (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => setSelectedFileId(file.id)}
                  className={`w-full text-start rounded-xl px-3 py-2.5 border transition-colors min-h-[44px] ${
                    active
                      ? 'border-emerald-500/60 bg-emerald-600/10 text-[var(--tb-tx)]'
                      : 'border-transparent hover:bg-[var(--tb-s2)] text-[var(--tb-tx)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0">
                      {file.language === 'markdown' ? (
                        <FileText className="h-4 w-4 text-[var(--tb-mu)] shrink-0" />
                      ) : (
                        <FileCode2
                          className={`h-4 w-4 shrink-0 ${
                            active ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--tb-mu)]'
                          }`}
                        />
                      )}
                      <span className="text-xs font-semibold truncate">
                        {isAr ? file.titleAr : file.title}
                      </span>
                    </span>
                    <span className="font-mono-num text-[11px] text-[var(--tb-mu)] shrink-0">
                      {lineCount}L
                    </span>
                  </div>
                  <div
                    className="font-mono-num text-[11px] text-[var(--tb-mu)] truncate mt-1 ps-6"
                    dir="ltr"
                  >
                    {file.path}
                  </div>
                </button>
              );
            })}

            {filteredFiles.length === 0 && (
              <div className="py-8 text-center text-xs text-[var(--tb-mu)]">
                {isAr ? 'لا توجد ملفات مطابقة للبحث.' : 'No matching bundle files.'}
              </div>
            )}
          </div>
        </section>

        {/* Right: Code / Preview / Mapping Inspector */}
        <section
          aria-label={isAr ? 'عارض الملف' : 'File Inspector'}
          className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-hidden min-w-0"
        >
          {/* Inspector Toolbar */}
          <div className="p-4 border-b border-[var(--tb-ln)] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[var(--tb-tx)] truncate">
                {isAr ? activeFile.titleAr : activeFile.title}
              </h2>
              <div className="font-mono-num text-xs text-[var(--tb-mu)] mt-0.5 truncate" dir="ltr">
                {activeFile.path}
              </div>
              <p className="text-xs text-[var(--tb-mu)] mt-1">
                {isAr ? activeFile.summaryAr : activeFile.summary}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--tb-s2)]">
                <button
                  type="button"
                  onClick={() => setInspectorTab('code')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    inspectorTab === 'code'
                      ? 'bg-[var(--tb-s1)] text-[var(--tb-tx)] shadow-xs font-semibold'
                      : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>{isAr ? 'الكود' : 'Code'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('preview')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    inspectorTab === 'preview'
                      ? 'bg-[var(--tb-s1)] text-[var(--tb-tx)] shadow-xs font-semibold'
                      : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{isAr ? 'معاينة BS5' : 'BS5 Preview'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('mapping')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    inspectorTab === 'mapping'
                      ? 'bg-[var(--tb-s1)] text-[var(--tb-tx)] shadow-xs font-semibold'
                      : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>{isAr ? 'ربط القوالب' : 'Mapping'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyFile}
                className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-[var(--tb-ln)] text-xs font-semibold hover:bg-[var(--tb-s2)] transition-colors whitespace-nowrap"
              >
                {copiedFileId === activeFile.id ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>
                  {copiedFileId === activeFile.id
                    ? isAr
                      ? 'تم النسخ'
                      : 'Copied'
                    : isAr
                    ? 'نسخ'
                    : 'Copy'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleDownloadSingleFile}
                className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-[var(--tb-ln)] text-xs font-semibold hover:bg-[var(--tb-s2)] transition-colors whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{isAr ? 'تنزيل الملف' : 'Download'}</span>
              </button>
            </div>
          </div>

          {/* Inspector Body */}
          {inspectorTab === 'code' && (
            <div className="bg-[var(--tb-bg)] overflow-auto max-h-[580px] p-4" dir="ltr">
              <table className="w-full border-collapse font-mono-num text-xs leading-6">
                <tbody>
                  {activeLines.map((line, idx) => (
                    <tr key={idx} className="hover:bg-[var(--tb-s2)]/40">
                      <td className="select-none pe-4 text-end text-[var(--tb-mu)] w-10 align-top">
                        {idx + 1}
                      </td>
                      <td className="whitespace-pre text-[var(--tb-tx)]">{line || ' '}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {inspectorTab === 'preview' && renderBootstrapPreview()}

          {inspectorTab === 'mapping' && (
            <div className="p-4 overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--tb-ln)] text-[var(--tb-mu)]">
                    <th className="py-2.5 pe-4 text-start font-semibold">
                      {isAr ? 'الوحدة' : 'Module'}
                    </th>
                    <th className="py-2.5 pe-4 text-start font-semibold">
                      {isAr ? 'قالب Django المستهدف' : 'Target Django Template'}
                    </th>
                    <th className="py-2.5 pe-4 text-start font-semibold">
                      {isAr ? 'فئات Bootstrap 5' : 'Key BS5 Classes'}
                    </th>
                    <th className="py-2.5 text-start font-semibold">
                      {isAr ? 'متغيرات Context المطلوبة' : 'Required Context Keys'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tb-ln)]">
                  {TEMPLATE_MAPPING_ROWS.map((row) => (
                    <tr key={row.djangoTarget} className="hover:bg-[var(--tb-s2)]/40">
                      <td className="py-3 pe-4 font-semibold text-[var(--tb-tx)] whitespace-nowrap">
                        {isAr ? row.moduleAr : row.moduleEn}
                      </td>
                      <td className="py-3 pe-4 font-mono-num text-emerald-600 dark:text-emerald-400" dir="ltr">
                        {row.djangoTarget}
                      </td>
                      <td className="py-3 pe-4 font-mono-num text-[var(--tb-mu)]" dir="ltr">
                        {row.bsClasses}
                      </td>
                      <td className="py-3 font-mono-num text-[var(--tb-mu)]" dir="ltr">
                        {row.contextKeys}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
