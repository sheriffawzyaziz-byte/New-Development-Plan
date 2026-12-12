import React, { useMemo, useState } from 'react';
import {
  ChefHat,
  QrCode,
  Layers,
  Eye,
  Plus,
  Minus,
  Check,
  Sparkles,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import type {
  DigitalMenuTheme,
  DiningTable,
  FamilyCategory,
  Locale,
  MajorCategory,
  MenuItem,
  OrderLineItem,
  RawMaterialSku,
} from '../types/tallybox';
import { computeRecipeCosting, formatMoney } from '../lib/tallyboxEngine';

interface MenuStudioViewProps {
  locale: Locale;
  activeBranchId: string;
  majorCategories: MajorCategory[];
  familyCategories: FamilyCategory[];
  menuItems: MenuItem[];
  skus: RawMaterialSku[];
  tables: DiningTable[];
  canViewCosts: boolean;
  initialPreviewTableId: string | null;
  onToggleItemAvailability: (itemId: string) => void;
  onToggleDigitalPublish: (itemId: string) => void;
  onReorderFamily: (familyId: string, direction: 'up' | 'down') => void;
  onSubmitQrGuestOrder: (tableId: string, items: OrderLineItem[]) => void;
}

export const MenuStudioView: React.FC<MenuStudioViewProps> = ({
  locale,
  activeBranchId,
  majorCategories,
  familyCategories,
  menuItems,
  skus,
  tables,
  canViewCosts,
  initialPreviewTableId,
  onToggleItemAvailability,
  onToggleDigitalPublish,
  onReorderFamily,
  onSubmitQrGuestOrder,
}) => {
  const isAr = locale === 'ar';
  const [activeTab, setActiveTab] = useState<'catalog' | 'recipes' | 'studio'>(
    initialPreviewTableId ? 'studio' : 'catalog'
  );
  const [studioTheme, setStudioTheme] = useState<DigitalMenuTheme>('obsidian');
  const [publishedVersion, setPublishedVersion] = useState(1);
  const [draftDirty, setDraftDirty] = useState(false);

  const branchTables = useMemo(
    () => tables.filter((tb) => tb.branchId === activeBranchId),
    [tables, activeBranchId]
  );
  const [previewTableId, setPreviewTableId] = useState<string>(
    initialPreviewTableId ?? branchTables[0]?.id ?? tables[0]?.id ?? ''
  );

  // Interactive Guest QR Basket inside the Digital Menu Preview
  const [guestBasket, setGuestBasket] = useState<Record<string, number>>({});
  const [qrOrderConfirmation, setQrOrderConfirmation] = useState<string | null>(null);

  const sortedFamilies = useMemo(
    () => [...familyCategories].sort((a, b) => a.sortOrder - b.sortOrder),
    [familyCategories]
  );

  const publishedItems = useMemo(
    () => menuItems.filter((m) => m.isAvailable && m.publishedInDigitalMenu),
    [menuItems]
  );

  const guestTotal = useMemo(() => {
    let sum = 0;
    for (const [itemId, qty] of Object.entries(guestBasket)) {
      const found = menuItems.find((m) => m.id === itemId);
      if (found) sum += found.price * qty;
    }
    return sum;
  }, [guestBasket, menuItems]);

  const guestCount = Object.values(guestBasket).reduce((s, q) => s + q, 0);

  const handlePlaceGuestQrOrder = () => {
    const lines: OrderLineItem[] = [];
    for (const [itemId, qty] of Object.entries(guestBasket)) {
      if (qty <= 0) continue;
      const item = menuItems.find((m) => m.id === itemId);
      if (!item) continue;
      lines.push({
        id: `qr-${Date.now()}-${item.id}`,
        menuItemId: item.id,
        name: item.name,
        nameAr: item.nameAr,
        unitPrice: item.price,
        quantity: qty,
        modifiers: [],
        note: '',
        status: 'pending',
        printerStation: item.printerStation,
      });
    }
    if (lines.length === 0) return;
    onSubmitQrGuestOrder(previewTableId, lines);
    setGuestBasket({});
    setQrOrderConfirmation(
      isAr
        ? 'تم إرسال طلب QR إلى طابور مراجعة الكاشير بنجاح!'
        : 'QR guest order sent to the cashier review queue!'
    );
    setTimeout(() => setQrOrderConfirmation(null), 4000);
  };

  const previewShellClasses =
    studioTheme === 'obsidian'
      ? 'bg-[#0B1215] text-[#EEF4F2] border-[#23333A]'
      : studioTheme === 'stone'
      ? 'bg-[#F8F6F1] text-[#1C1917] border-[#E7E5E4]'
      : 'bg-[#121620] text-[#F1F5F9] border-[#293042]';

  const previewCardClasses =
    studioTheme === 'stone'
      ? 'bg-white border-[#E7E5E4] text-[#1C1917]'
      : 'bg-white/5 border-white/10 text-white';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {isAr ? 'القائمة والوصفات واستوديو QR' : 'Menu, Recipes & Digital Studio'}
          </h1>
          <p className="mt-1 text-xs text-[var(--tb-mu)]">
            {majorCategories.length} {isAr ? 'أقسام رئيسية' : 'major categories'} ·{' '}
            {familyCategories.length} {isAr ? 'فئات فرعية' : 'family categories'} ·{' '}
            {menuItems.length} {isAr ? 'أصناف' : 'items'}
          </p>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="inline-flex items-center p-1 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)]">
          {(
            [
              { id: 'catalog', label: isAr ? 'الأصناف والفئات' : 'Menu Catalog', icon: Layers },
              { id: 'recipes', label: isAr ? 'الوصفات والتكلفة' : 'Recipes & Cost', icon: ChefHat },
              { id: 'studio', label: isAr ? 'استوديو المنيو الرقمي' : 'Digital QR Studio', icon: QrCode },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Catalog & Category Hierarchy */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          {majorCategories.map((major) => {
            const families = sortedFamilies.filter((f) => f.majorCategoryId === major.id);
            return (
              <section
                key={major.id}
                className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-hidden"
              >
                <div className="px-5 py-3.5 border-b border-[var(--tb-ln)] bg-[var(--tb-s2)]/50 flex items-center justify-between">
                  <h2 className="text-sm font-bold">{isAr ? major.nameAr : major.name}</h2>
                  <span className="text-xs text-[var(--tb-mu)]">
                    {families.length} {isAr ? 'فئات' : 'families'}
                  </span>
                </div>

                <div className="divide-y divide-[var(--tb-ln)]">
                  {families.map((family) => {
                    const items = menuItems.filter((m) => m.familyCategoryId === family.id);
                    return (
                      <div key={family.id} className="p-5 space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold text-[var(--tb-tx)]">
                            {isAr ? family.nameAr : family.name}
                          </h3>
                          <span className="font-mono-num text-xs text-[var(--tb-mu)]">
                            {items.length} {isAr ? 'أصناف' : 'items'}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                          {items.map((item) => (
                            <div
                              key={item.id}
                              className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)]/50 p-3.5 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-semibold truncate">
                                  {isAr ? item.nameAr : item.name}
                                </div>
                                <div className="text-xs text-[var(--tb-mu)] font-mono-num mt-0.5">
                                  {item.sku} · {formatMoney(item.price)}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => onToggleItemAvailability(item.id)}
                                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                                  item.isAvailable
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {item.isAvailable
                                  ? isAr
                                    ? 'متاح'
                                    : 'Available'
                                  : isAr
                                  ? 'غير متاح'
                                  : "86'd"}
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* TAB 2: Recipe Costing & Margins */}
      {activeTab === 'recipes' && (
        <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--tb-ln)] flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold">
                {isAr ? 'تحليل تكلفة الوصفات والهامش' : 'Recipe Costing & Margin Matrix'}
              </h2>
              <p className="text-xs text-[var(--tb-mu)] mt-0.5">
                {isAr
                  ? 'يتم خصم المكونات تلقائياً من المخزون عند تحصيل كل فاتورة.'
                  : 'Ingredients deduct automatically from branch inventory upon invoice settlement.'}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--tb-s2)]/60 text-xs text-[var(--tb-mu)]">
                <tr>
                  <th className="text-start font-semibold px-5 py-3">{isAr ? 'الصنف' : 'Menu item'}</th>
                  <th className="text-start font-semibold px-4 py-3">{isAr ? 'المكونات' : 'Recipe ingredients'}</th>
                  <th className="text-end font-semibold px-4 py-3">{isAr ? 'سعر البيع' : 'Menu price'}</th>
                  <th className="text-end font-semibold px-4 py-3">{isAr ? 'تكلفة الوصفة' : 'Recipe cost'}</th>
                  <th className="text-end font-semibold px-4 py-3">{isAr ? 'نسبة التكلفة' : 'Food cost %'}</th>
                  <th className="text-end font-semibold px-5 py-3">{isAr ? 'هامش الربح' : 'Gross margin'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--tb-ln)]">
                {menuItems.map((item) => {
                  const costing = computeRecipeCosting(item, skus);
                  return (
                    <tr key={item.id} className="hover:bg-[var(--tb-s2)]/40">
                      <td className="px-5 py-3.5 font-semibold">
                        {isAr ? item.nameAr : item.name}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[var(--tb-mu)]">
                        {item.recipe.length === 0
                          ? isAr
                            ? 'لم تُربط مكونات'
                            : 'No recipe linked'
                          : item.recipe
                              .map((r) => {
                                const sku = skus.find((s) => s.id === r.skuId);
                                return sku
                                  ? `${isAr ? sku.nameAr : sku.name} (${r.quantity} ${sku.unit})`
                                  : r.skuId;
                              })
                              .join(' · ')}
                      </td>
                      <td className="px-4 py-3.5 text-end font-mono-num">
                        {formatMoney(item.price)}
                      </td>
                      <td className="px-4 py-3.5 text-end font-mono-num text-[var(--tb-mu)]">
                        {canViewCosts ? formatMoney(costing.ingredientCost) : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-end font-mono-num">
                        {canViewCosts ? (
                          <span
                            className={`font-semibold ${
                              costing.foodCostPercent > 35
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {costing.foodCostPercent.toFixed(1)}%
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-end font-mono-num font-bold">
                        {canViewCosts ? formatMoney(costing.grossMargin) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: Digital Menu Studio & Live Customer QR Preview */}
      {activeTab === 'studio' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Studio Configuration */}
          <section className="xl:col-span-6 rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">
                  {isAr ? 'إعدادات المنيو الرقمي' : 'Digital Menu Studio'}
                </h2>
                <p className="text-xs text-[var(--tb-mu)] mt-0.5">
                  {isAr
                    ? `الإصدار المنشور v${publishedVersion} · خصص المظهر والترتيب ثم انشر.`
                    : `Published release v${publishedVersion} · Arrange items & preview table QR.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPublishedVersion((v) => v + 1);
                  setDraftDirty(false);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{draftDirty ? (isAr ? 'نشر التعديلات' : 'Publish Changes') : (isAr ? 'منشور' : 'Published')}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="studio-theme-select" className="block text-xs font-semibold mb-1.5">
                  {isAr ? 'سمة قائمة العملاء' : 'Customer menu theme'}
                </label>
                <select
                  id="studio-theme-select"
                  value={studioTheme}
                  onChange={(e) => {
                    setStudioTheme(e.target.value as DigitalMenuTheme);
                    setDraftDirty(true);
                  }}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-sm font-medium"
                >
                  <option value="obsidian">Obsidian Emerald (Signature)</option>
                  <option value="stone">Warm Stone (Daylight)</option>
                  <option value="bistro">Midnight Bistro</option>
                </select>
              </div>

              <div>
                <label htmlFor="studio-table-select" className="block text-xs font-semibold mb-1.5">
                  {isAr ? 'طاولة المعاينة' : 'Preview table QR'}
                </label>
                <select
                  id="studio-table-select"
                  value={previewTableId}
                  onChange={(e) => setPreviewTableId(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-sm font-medium"
                >
                  {branchTables.map((tb) => (
                    <option key={tb.id} value={tb.id}>
                      {tb.name} ({tb.capacity} seats)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Category Ordering & Item Visibility */}
            <div className="divide-y divide-[var(--tb-ln)] border-t border-[var(--tb-ln)]">
              {sortedFamilies.map((fam) => {
                const famItems = menuItems.filter((m) => m.familyCategoryId === fam.id);
                if (famItems.length === 0) return null;
                return (
                  <div key={fam.id} className="py-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--tb-tx)]">
                        {isAr ? fam.nameAr : fam.name}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onReorderFamily(fam.id, 'up');
                            setDraftDirty(true);
                          }}
                          aria-label={`Move ${fam.name} up`}
                          className="h-7 w-7 flex items-center justify-center rounded-lg hover:bg-[var(--tb-s2)]"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onReorderFamily(fam.id, 'down');
                            setDraftDirty(true);
                          }}
                          aria-label={`Move ${fam.name} down`}
                          className="h-7 w-7 flex items-center justify-center rounded-lg hover:bg-[var(--tb-s2)]"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="divide-y divide-[var(--tb-ln)]/50">
                      {famItems.map((item) => (
                        <div
                          key={item.id}
                          className="py-2 flex items-center justify-between gap-3"
                        >
                          <span className="text-xs font-medium truncate">
                            {isAr ? item.nameAr : item.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onToggleDigitalPublish(item.id);
                              setDraftDirty(true);
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                              item.publishedInDigitalMenu
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : 'bg-[var(--tb-s2)] text-[var(--tb-mu)]'
                            }`}
                          >
                            {item.publishedInDigitalMenu && <Check className="h-3 w-3" />}
                            <span>
                              {item.publishedInDigitalMenu
                                ? isAr
                                  ? 'ظاهر بالـ QR'
                                  : 'Visible'
                                : isAr
                                ? 'مخفي'
                                : 'Hidden'}
                            </span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right: Live Interactive Customer QR Menu Simulation */}
          <section className="xl:col-span-6 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--tb-mu)]">
                <Eye className="h-4 w-4 text-emerald-500" />
                <span>
                  {isAr
                    ? 'معاينة حية لطلب الضيف عبر QR (جرّب إرسال طلب)'
                    : 'Live Customer QR Menu Preview (Try placing an order)'}
                </span>
              </div>
              <span className="font-mono-num text-xs text-[var(--tb-mu)]">
                {branchTables.find((tb) => tb.id === previewTableId)?.name ?? 'T1'}
              </span>
            </div>

            {qrOrderConfirmation && (
              <div
                role="status"
                className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
              >
                {qrOrderConfirmation}
              </div>
            )}

            <div className={`rounded-3xl border p-5 shadow-xl space-y-5 ${previewShellClasses}`}>
              <header className="text-center space-y-1 pb-4 border-b border-current/10">
                <div className="text-xs font-semibold text-emerald-500">TallyBox Bistro</div>
                <h3 className="text-xl font-bold">
                  {isAr ? 'قائمة الطعام الرقمية' : 'Table Digital Menu'}
                </h3>
                <p className="text-xs opacity-70">
                  {isAr ? 'طاولة' : 'Table'}{' '}
                  {branchTables.find((tb) => tb.id === previewTableId)?.name ?? 'T1'} ·{' '}
                  {isAr ? 'اطلب مباشرة للمطبخ' : 'Direct table ordering'}
                </p>
              </header>

              <div className="space-y-4 max-h-[480px] overflow-y-auto pe-1">
                {sortedFamilies.map((fam) => {
                  const famItems = publishedItems.filter((m) => m.familyCategoryId === fam.id);
                  if (famItems.length === 0) return null;
                  return (
                    <div key={fam.id} className="space-y-2.5">
                      <h4 className="text-xs font-bold opacity-80">
                        {isAr ? fam.nameAr : fam.name}
                      </h4>
                      <div className="space-y-2.5">
                        {famItems.map((item) => {
                          const qty = guestBasket[item.id] ?? 0;
                          return (
                            <div
                              key={item.id}
                              className={`rounded-2xl border p-3 flex items-center gap-3 ${previewCardClasses}`}
                            >
                              {item.imageUrl && (
                                <img
                                  src={item.imageUrl}
                                  alt={isAr ? item.nameAr : item.name}
                                  referrerPolicy="no-referrer"
                                  className="h-16 w-16 rounded-xl object-cover shrink-0"
                                />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-bold truncate">
                                  {isAr ? item.nameAr : item.name}
                                </div>
                                <p className="text-[11px] opacity-70 line-clamp-2 mt-0.5">
                                  {isAr ? item.descriptionAr : item.description}
                                </p>
                                <div className="font-mono-num text-xs font-bold text-emerald-500 mt-1">
                                  {item.price.toFixed(0)} EGP
                                </div>
                              </div>

                              <div className="shrink-0">
                                {qty === 0 ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setGuestBasket((prev) => ({ ...prev, [item.id]: 1 }))
                                    }
                                    className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                                  >
                                    {isAr ? 'إضافة' : 'Add'}
                                  </button>
                                ) : (
                                  <div className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 px-1 py-0.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setGuestBasket((prev) => ({
                                          ...prev,
                                          [item.id]: Math.max(0, (prev[item.id] ?? 0) - 1),
                                        }))
                                      }
                                      className="h-7 w-7 flex items-center justify-center rounded-lg"
                                    >
                                      <Minus className="h-3 w-3" />
                                    </button>
                                    <span className="font-mono-num text-xs font-bold w-4 text-center">
                                      {qty}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setGuestBasket((prev) => ({
                                          ...prev,
                                          [item.id]: (prev[item.id] ?? 0) + 1,
                                        }))
                                      }
                                      className="h-7 w-7 flex items-center justify-center rounded-lg"
                                    >
                                      <Plus className="h-3 w-3" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {guestCount > 0 && (
                <button
                  type="button"
                  onClick={handlePlaceGuestQrOrder}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-between"
                >
                  <span>
                    {isAr ? `إرسال طلب QR (${guestCount})` : `Send QR Order (${guestCount})`}
                  </span>
                  <span className="font-mono-num">{formatMoney(guestTotal)}</span>
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
