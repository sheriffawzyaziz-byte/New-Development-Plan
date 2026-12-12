import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Download,
  FileSpreadsheet,
  History,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import type {
  Locale,
  PurchaseOrder,
  PurchaseOrderItem,
  RawMaterialSku,
  StocktakeSession,
  WasteReason,
  WasteRecord,
} from '../types/tallybox';
import {
  buildInventoryCsv,
  buildStocktakeCsv,
  computeStocktakeVariances,
  formatMoney,
  roundMoney,
} from '../lib/tallyboxEngine';

interface InventoryViewProps {
  locale: Locale;
  activeBranchId: string;
  skus: RawMaterialSku[];
  purchaseOrders: PurchaseOrder[];
  stocktakeSessions: StocktakeSession[];
  wasteRecords: WasteRecord[];
  canViewCosts: boolean;
  activeCashierName: string;
  onAdjustStock: (skuId: string, mode: 'restock' | 'waste' | 'set', qty: number) => void;
  onApplyStocktake: (
    counts: Record<string, number | undefined>,
    notes: string,
    auditorName: string
  ) => void;
  onCreatePurchaseOrder: (payload: {
    supplierName: string;
    expectedDate: string;
    notes?: string;
    items: PurchaseOrderItem[];
  }) => void;
  onReceivePurchaseOrder: (poId: string) => void;
  onRecordWaste: (
    skuId: string,
    quantity: number,
    reason: WasteReason,
    notes?: string
  ) => void;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  locale,
  activeBranchId,
  skus,
  purchaseOrders,
  stocktakeSessions,
  wasteRecords,
  canViewCosts,
  activeCashierName,
  onAdjustStock,
  onApplyStocktake,
  onCreatePurchaseOrder,
  onReceivePurchaseOrder,
  onRecordWaste,
}) => {
  const isAr = locale === 'ar';
  const [activeTab, setActiveTab] = useState<'stock' | 'stocktake' | 'purchases' | 'waste'>('stock');

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Branch scoped data
  const branchSkus = useMemo(
    () => skus.filter((s) => s.branchId === activeBranchId),
    [skus, activeBranchId]
  );

  const branchPOs = useMemo(
    () => purchaseOrders.filter((po) => po.branchId === activeBranchId),
    [purchaseOrders, activeBranchId]
  );

  const branchStocktakes = useMemo(
    () => stocktakeSessions.filter((st) => st.branchId === activeBranchId),
    [stocktakeSessions, activeBranchId]
  );

  const branchWaste = useMemo(
    () => wasteRecords.filter((w) => w.branchId === activeBranchId),
    [wasteRecords, activeBranchId]
  );

  // TAB 1: STOCK ON HAND STATE
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [lowOnly, setLowOnly] = useState(false);

  // Single SKU quick adjust modal
  const [adjustingSku, setAdjustingSku] = useState<RawMaterialSku | null>(null);
  const [adjustMode, setAdjustMode] = useState<'restock' | 'waste' | 'set'>('restock');
  const [adjustQty, setAdjustQty] = useState('5');

  const categories = useMemo(() => {
    const set = new Set(branchSkus.map((s) => s.category));
    return ['all', ...Array.from(set)];
  }, [branchSkus]);

  const filteredSkus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return branchSkus.filter((sku) => {
      if (lowOnly && sku.balance > sku.minStock) return false;
      if (selectedCategory !== 'all' && sku.category !== selectedCategory) return false;
      if (q) {
        const hay = `${sku.name} ${sku.nameAr} ${sku.code} ${sku.supplierName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [branchSkus, lowOnly, selectedCategory, searchQuery]);

  const lowCount = branchSkus.filter((s) => s.balance <= s.minStock).length;
  const totalValuation = useMemo(
    () => roundMoney(branchSkus.reduce((sum, s) => sum + s.balance * s.wacCost, 0)),
    [branchSkus]
  );

  // TAB 2: PHYSICAL STOCKTAKE STATE
  const [physicalCounts, setPhysicalCounts] = useState<Record<string, number | undefined>>({});
  const [stocktakeNotes, setStocktakeNotes] = useState('');
  const [auditorNameInput, setAuditorNameInput] = useState(activeCashierName);
  const [showApplyConfirmModal, setShowApplyConfirmModal] = useState(false);
  const [selectedPastSession, setSelectedPastSession] = useState<StocktakeSession | null>(null);

  const liveStocktakeVariances = useMemo(
    () => computeStocktakeVariances(branchSkus, physicalCounts),
    [branchSkus, physicalCounts]
  );

  const handleFillWithBookBalances = () => {
    const filled: Record<string, number> = {};
    for (const sku of branchSkus) {
      filled[sku.id] = sku.balance;
    }
    setPhysicalCounts(filled);
    showToast(isAr ? 'تمت تعبئة مسودة الجرد بأرصدة النظام الدفترية' : 'Worksheet prefilled with current book balances');
  };

  const handleClearCounts = () => {
    setPhysicalCounts({});
    showToast(isAr ? 'تم مسح مسودة الجرد' : 'Stocktake worksheet cleared');
  };

  const handleCountChange = (skuId: string, valStr: string) => {
    if (valStr.trim() === '') {
      setPhysicalCounts((prev) => {
        const next = { ...prev };
        delete next[skuId];
        return next;
      });
      return;
    }
    const parsed = Number.parseFloat(valStr);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      setPhysicalCounts((prev) => ({ ...prev, [skuId]: parsed }));
    }
  };

  const handleCommitStocktake = () => {
    onApplyStocktake(physicalCounts, stocktakeNotes, auditorNameInput);
    setShowApplyConfirmModal(false);
    setPhysicalCounts({});
    setStocktakeNotes('');
    showToast(
      isAr
        ? 'تم اعتماد الجرد الفعلي وتسوية أرصدة المخزون بنجاح'
        : 'Physical stocktake reconciled and applied successfully'
    );
  };

  // TAB 3: PURCHASE ORDERS STATE
  const [poFilterStatus, setPoFilterStatus] = useState<'all' | 'ordered' | 'received' | 'draft'>('all');
  const [showCreatePoModal, setShowCreatePoModal] = useState(false);
  const [viewingPo, setViewingPo] = useState<PurchaseOrder | null>(null);

  // Create PO form state
  const [poSupplierName, setPoSupplierName] = useState('');
  const [poExpectedDate, setPoExpectedDate] = useState('2026-12-15');
  const [poNotes, setPoNotes] = useState('');
  const [poLineItems, setPoLineItems] = useState<PurchaseOrderItem[]>([
    {
      skuId: branchSkus[0]?.id ?? 'sku-wagyu',
      skuCode: branchSkus[0]?.code ?? 'RM-101',
      skuName: branchSkus[0]?.name ?? 'Australian Wagyu Chuck',
      skuNameAr: branchSkus[0]?.nameAr ?? 'لحم واجيو أسترالي',
      quantity: 10,
      unit: branchSkus[0]?.unit ?? 'kg',
      unitPrice: branchSkus[0]?.wacCost ?? 620,
    },
  ]);

  const filteredPOs = useMemo(() => {
    if (poFilterStatus === 'all') return branchPOs;
    return branchPOs.filter((po) => po.status === poFilterStatus);
  }, [branchPOs, poFilterStatus]);

  const handleAddPoLine = () => {
    const defaultSku = branchSkus[0];
    if (!defaultSku) return;
    setPoLineItems((prev) => [
      ...prev,
      {
        skuId: defaultSku.id,
        skuCode: defaultSku.code,
        skuName: defaultSku.name,
        skuNameAr: defaultSku.nameAr,
        quantity: 5,
        unit: defaultSku.unit,
        unitPrice: defaultSku.wacCost,
      },
    ]);
  };

  const handleRemovePoLine = (index: number) => {
    setPoLineItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handlePoLineSkuChange = (index: number, skuId: string) => {
    const sku = branchSkus.find((s) => s.id === skuId);
    if (!sku) return;
    setPoLineItems((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? {
              ...item,
              skuId: sku.id,
              skuCode: sku.code,
              skuName: sku.name,
              skuNameAr: sku.nameAr,
              unit: sku.unit,
              unitPrice: sku.wacCost,
            }
          : item
      )
    );
  };

  const handlePoLineFieldChange = (
    index: number,
    field: 'quantity' | 'unitPrice',
    val: number
  ) => {
    setPoLineItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: Math.max(0, val) } : item))
    );
  };

  const handleSavePurchaseOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!poSupplierName.trim()) {
      alert(isAr ? 'يرجى إدخال اسم المورد' : 'Please provide a supplier name');
      return;
    }
    if (poLineItems.length === 0) {
      alert(isAr ? 'يرجى إضافة صنف واحد على الأقل' : 'Please add at least one line item');
      return;
    }

    onCreatePurchaseOrder({
      supplierName: poSupplierName.trim(),
      expectedDate: poExpectedDate,
      notes: poNotes.trim() || undefined,
      items: poLineItems,
    });

    setShowCreatePoModal(false);
    setPoSupplierName('');
    setPoNotes('');
    showToast(isAr ? 'تم إنشاء أمر الشراء بنجاح' : 'Purchase order created successfully');
  };

  const handleConfirmReceivePo = (poId: string) => {
    onReceivePurchaseOrder(poId);
    setViewingPo(null);
    showToast(
      isAr
        ? 'تم استلام البضاعة وتحديث أرصدة المخزون ومتوسط التكلفة WAC'
        : 'Goods received, inventory balances & WAC updated successfully'
    );
  };

  // TAB 4: WASTE & SPOILAGE STATE
  const [showLogWasteModal, setShowLogWasteModal] = useState(false);
  const [wasteSkuId, setWasteSkuId] = useState<string>(branchSkus[0]?.id ?? '');
  const [wasteQtyInput, setWasteQtyInput] = useState('1');
  const [wasteReasonInput, setWasteReasonInput] = useState<WasteReason>('expired');
  const [wasteNotesInput, setWasteNotesInput] = useState('');

  const totalWasteLoss = useMemo(
    () => roundMoney(branchWaste.reduce((sum, w) => sum + w.totalLoss, 0)),
    [branchWaste]
  );

  const selectedWasteSku = branchSkus.find((s) => s.id === wasteSkuId) ?? branchSkus[0];
  const calculatedWasteLoss = useMemo(() => {
    if (!selectedWasteSku) return 0;
    const q = Number.parseFloat(wasteQtyInput);
    if (!Number.isFinite(q) || q <= 0) return 0;
    return roundMoney(q * selectedWasteSku.wacCost);
  }, [selectedWasteSku, wasteQtyInput]);

  const handleSaveWasteRecord = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number.parseFloat(wasteQtyInput);
    if (!Number.isFinite(qty) || qty <= 0) {
      alert(isAr ? 'يرجى إدخال كمية صحيحة' : 'Please enter a valid quantity');
      return;
    }
    onRecordWaste(wasteSkuId, qty, wasteReasonInput, wasteNotesInput);
    setShowLogWasteModal(false);
    setWasteQtyInput('1');
    setWasteNotesInput('');
    showToast(
      isAr
        ? 'تم تسجيل الهالك وخصم الكمية من رصيد المخزون'
        : 'Waste event logged and stock balance deducted'
    );
  };

  // Quick single adjustment submit
  const handleSubmitSingleAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingSku) return;
    const val = Number.parseFloat(adjustQty);
    if (!Number.isFinite(val) || val < 0) return;
    onAdjustStock(adjustingSku.id, adjustMode, val);
    setAdjustingSku(null);
    showToast(isAr ? 'تم تعديل رصيد المادة بنجاح' : 'Stock level updated');
  };

  // CSV download helpers
  const handleDownloadInventoryCsv = () => {
    const csvContent = buildInventoryCsv(branchSkus, canViewCosts);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tallybox-inventory-${activeBranchId}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(isAr ? 'تم تصدير ملف المخزون بنجاح' : 'Inventory CSV downloaded');
  };

  const handleDownloadStocktakeCsv = () => {
    const csvContent = buildStocktakeCsv(liveStocktakeVariances.items, 'ACTIVE-STOCKTAKE');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tallybox-stocktake-${activeBranchId}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(isAr ? 'تم تصدير مسودة الجرد بنجاح' : 'Stocktake worksheet CSV downloaded');
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 end-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl bg-emerald-600 text-white shadow-xl text-sm font-semibold animate-in fade-in slide-in-from-bottom-2">
          <Check className="h-4 w-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header and 4-Tab Navigation */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {isAr ? 'إدارة المخزون وسلسلة التوريد' : 'Inventory & Supply Chain'}
          </h1>
          <p className="mt-1 text-xs text-[var(--tb-mu)]">
            {branchSkus.length} {isAr ? 'مادة خام مسجلة بالفرع' : 'raw-material items'} ·{' '}
            <span className={lowCount > 0 ? 'text-amber-600 dark:text-amber-400 font-semibold' : ''}>
              {lowCount} {isAr ? 'تنبيه نقص في الحد الأدنى' : 'below par level'}
            </span>
            {canViewCosts && (
              <>
                {' '}· {isAr ? 'إجمالي تقييم المخزون:' : 'Valuation:'}{' '}
                <span className="font-mono-num font-semibold text-[var(--tb-tx)]">
                  {formatMoney(totalValuation)}
                </span>
              </>
            )}
          </p>
        </div>

        {/* 4 Workspace Tabs */}
        <div className="inline-flex flex-wrap items-center p-1 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)]">
          <button
            type="button"
            onClick={() => setActiveTab('stock')}
            className={`px-3 min-h-[38px] rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              activeTab === 'stock'
                ? 'bg-emerald-600 text-white'
                : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
            }`}
          >
            <PackagePlus className="h-3.5 w-3.5" />
            <span>{isAr ? 'أرصدة المخزون' : 'Stock & Par'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('stocktake')}
            className={`px-3 min-h-[38px] rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              activeTab === 'stocktake'
                ? 'bg-emerald-600 text-white'
                : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            <span>{isAr ? 'الجرد الفعلي' : 'Physical Stocktake'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('purchases')}
            className={`px-3 min-h-[38px] rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              activeTab === 'purchases'
                ? 'bg-emerald-600 text-white'
                : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
            }`}
          >
            <Truck className="h-3.5 w-3.5" />
            <span>{isAr ? 'أوامر الشراء' : 'Purchase Orders'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('waste')}
            className={`px-3 min-h-[38px] rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              activeTab === 'waste'
                ? 'bg-emerald-600 text-white'
                : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{isAr ? 'الهدر والفاقد' : 'Waste Log'}</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: STOCK ON HAND & PAR LEVELS */}
      {/* ========================================================================= */}
      {activeTab === 'stock' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="flex flex-1 flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[var(--tb-mu)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isAr
                      ? 'ابحث باسم المادة، الكود، المورد...'
                      : 'Search SKU, code, supplier...'
                  }
                  className="w-full min-h-[42px] ps-10 pe-4 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-sm"
                />
              </div>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-xs font-medium"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'all' ? (isAr ? 'جميع الفئات' : 'All Categories') : cat}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setLowOnly((v) => !v)}
                className={`min-h-[42px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
                  lowOnly
                    ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-[var(--tb-ln)] bg-[var(--tb-s1)] text-[var(--tb-tx)] hover:bg-[var(--tb-s2)]'
                }`}
              >
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                <span>{isAr ? `نقص المخزون (${lowCount})` : `Low stock (${lowCount})`}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleDownloadInventoryCsv}
              className="min-h-[42px] px-4 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] hover:bg-[var(--tb-s2)] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              <span>{isAr ? 'تصدير المخزون CSV' : 'Export Inventory CSV'}</span>
            </button>
          </div>

          <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--tb-s2)]/60 text-xs text-[var(--tb-mu)]">
                  <tr>
                    <th className="text-start font-semibold px-5 py-3">
                      {isAr ? 'المادة الخام' : 'Ingredient'}
                    </th>
                    <th className="text-start font-semibold px-4 py-3">
                      {isAr ? 'المورد' : 'Supplier'}
                    </th>
                    <th className="text-end font-semibold px-4 py-3">
                      {isAr ? 'الرصيد الحالي' : 'On hand'}
                    </th>
                    <th className="text-end font-semibold px-4 py-3">
                      {isAr ? 'الحد الأدنى' : 'Par level'}
                    </th>
                    {canViewCosts && (
                      <>
                        <th className="text-end font-semibold px-4 py-3">
                          {isAr ? 'متوسط التكلفة' : 'WAC'}
                        </th>
                        <th className="text-end font-semibold px-4 py-3">
                          {isAr ? 'قيمة الرصيد' : 'Asset Value'}
                        </th>
                      </>
                    )}
                    <th className="text-end font-semibold px-5 py-3">
                      {isAr ? 'إجراء' : 'Action'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tb-ln)]">
                  {filteredSkus.length === 0 ? (
                    <tr>
                      <td colSpan={canViewCosts ? 7 : 5} className="px-5 py-8 text-center text-sm text-[var(--tb-mu)]">
                        {isAr ? 'لا توجد أصناف مطابقة للبحث' : 'No items match the filter criteria.'}
                      </td>
                    </tr>
                  ) : (
                    filteredSkus.map((sku) => {
                      const isLow = sku.balance <= sku.minStock;
                      const lineAssetVal = roundMoney(sku.balance * sku.wacCost);
                      return (
                        <tr key={sku.id} className="hover:bg-[var(--tb-s2)]/40 transition-colors">
                          <td className="px-5 py-3.5">
                            <div className="font-semibold text-sm">
                              {isAr ? sku.nameAr : sku.name}
                            </div>
                            <div className="text-[11px] text-[var(--tb-mu)] font-mono-num mt-0.5">
                              {sku.code} · {sku.category}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[var(--tb-mu)]">
                            {sku.supplierName}
                          </td>
                          <td className="px-4 py-3.5 text-end font-mono-num font-bold">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-xs ${
                                isLow
                                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold'
                                  : 'text-[var(--tb-tx)]'
                              }`}
                            >
                              {sku.balance} {sku.unit}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-end font-mono-num text-xs text-[var(--tb-mu)]">
                            {sku.minStock} {sku.unit}
                          </td>
                          {canViewCosts && (
                            <>
                              <td className="px-4 py-3.5 text-end font-mono-num text-xs">
                                {formatMoney(sku.wacCost)}
                              </td>
                              <td className="px-4 py-3.5 text-end font-mono-num text-xs font-semibold">
                                {formatMoney(lineAssetVal)}
                              </td>
                            </>
                          )}
                          <td className="px-5 py-3.5 text-end">
                            <button
                              type="button"
                              onClick={() => {
                                setAdjustingSku(sku);
                                setAdjustMode('restock');
                                setAdjustQty('5');
                              }}
                              className="min-h-[34px] px-3 rounded-lg border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                            >
                              <PackagePlus className="h-3.5 w-3.5 text-emerald-500" />
                              <span>{isAr ? 'تعديل' : 'Adjust'}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: PHYSICAL STOCKTAKE (الجرد الفعلي ومطابقة العجز والزيادة) */}
      {/* ========================================================================= */}
      {activeTab === 'stocktake' && (
        <div className="space-y-6">
          {/* Stocktake KPI Banner */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)]">
              <span className="text-[11px] font-semibold text-[var(--tb-mu)] uppercase tracking-wider block">
                {isAr ? 'الأصناف المعدودة' : 'Counted Items'}
              </span>
              <div className="mt-1 text-xl font-bold font-mono-num">
                {liveStocktakeVariances.countedItemsCount} / {branchSkus.length}
              </div>
              <span className="text-[11px] text-[var(--tb-mu)]">
                {liveStocktakeVariances.balancedCount} {isAr ? 'صنف مطابق' : 'balanced'}
              </span>
            </div>

            <div className="p-4 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)]">
              <span className="text-[11px] font-semibold text-[var(--tb-mu)] uppercase tracking-wider block">
                {isAr ? 'أصناف العجز' : 'Short Items'}
              </span>
              <div className="mt-1 text-xl font-bold font-mono-num text-rose-600 dark:text-rose-400">
                {liveStocktakeVariances.shortCount} {isAr ? 'صنف' : 'items'}
              </div>
              <span className="text-[11px] text-rose-500 font-mono-num">
                -{formatMoney(liveStocktakeVariances.totalShortValue)}
              </span>
            </div>

            <div className="p-4 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)]">
              <span className="text-[11px] font-semibold text-[var(--tb-mu)] uppercase tracking-wider block">
                {isAr ? 'أصناف الفائض' : 'Surplus Items'}
              </span>
              <div className="mt-1 text-xl font-bold font-mono-num text-cyan-600 dark:text-cyan-400">
                {liveStocktakeVariances.overCount} {isAr ? 'صنف' : 'items'}
              </div>
              <span className="text-[11px] text-cyan-500 font-mono-num">
                +{formatMoney(liveStocktakeVariances.totalOverValue)}
              </span>
            </div>

            <div className="p-4 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)]">
              <span className="text-[11px] font-semibold text-[var(--tb-mu)] uppercase tracking-wider block">
                {isAr ? 'صافي فرق الجرد' : 'Net Variance'}
              </span>
              <div
                className={`mt-1 text-xl font-bold font-mono-num ${
                  liveStocktakeVariances.netVarianceValue < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : liveStocktakeVariances.netVarianceValue > 0
                    ? 'text-cyan-600 dark:text-cyan-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {liveStocktakeVariances.netVarianceValue > 0 ? '+' : ''}
                {formatMoney(liveStocktakeVariances.netVarianceValue)}
              </div>
              <span className="text-[11px] text-[var(--tb-mu)]">
                {liveStocktakeVariances.netVarianceValue === 0
                  ? isAr ? 'مطابق تماماً' : 'Perfect match'
                  : liveStocktakeVariances.netVarianceValue < 0
                  ? isAr ? 'عجز مالي' : 'Financial deficit'
                  : isAr ? 'فائض مالي' : 'Financial surplus'}
              </span>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleFillWithBookBalances}
                className="min-h-[40px] px-3.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s2)]/60 hover:bg-[var(--tb-s2)] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <ClipboardList className="h-3.5 w-3.5 text-emerald-500" />
                <span>{isAr ? 'تعبئة بالرصيد الدفتري' : 'Fill with book balances'}</span>
              </button>

              <button
                type="button"
                onClick={handleClearCounts}
                className="min-h-[40px] px-3.5 rounded-xl border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-xs font-semibold text-[var(--tb-mu)] inline-flex items-center gap-1.5"
              >
                <X className="h-3.5 w-3.5" />
                <span>{isAr ? 'إعادة ضبط العد' : 'Clear worksheet'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadStocktakeCsv}
                className="min-h-[40px] px-3.5 rounded-xl border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{isAr ? 'تصدير مسودة الجرد CSV' : 'Export Worksheet CSV'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowApplyConfirmModal(true)}
              className="min-h-[42px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{isAr ? 'اعتماد الجرد وتسوية الأرصدة' : 'Reconcile & Apply Stocktake'}</span>
            </button>
          </div>

          {/* Worksheet Table */}
          <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--tb-s2)]/60 text-xs text-[var(--tb-mu)]">
                  <tr>
                    <th className="text-start font-semibold px-5 py-3">
                      {isAr ? 'المادة والكود' : 'Ingredient & Code'}
                    </th>
                    <th className="text-end font-semibold px-4 py-3">
                      {isAr ? 'الرصيد الدفتري' : 'Book Balance'}
                    </th>
                    <th className="text-center font-semibold px-4 py-3 min-w-[140px]">
                      {isAr ? 'الكمية الفعلية (العد)' : 'Counted Qty'}
                    </th>
                    <th className="text-end font-semibold px-4 py-3">
                      {isAr ? 'فرق الكمية' : 'Variance Qty'}
                    </th>
                    {canViewCosts && (
                      <th className="text-end font-semibold px-4 py-3">
                        {isAr ? 'قيمة الفرق (EGP)' : 'Variance EGP'}
                      </th>
                    )}
                    <th className="text-center font-semibold px-5 py-3">
                      {isAr ? 'الحالة' : 'Status'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tb-ln)]">
                  {liveStocktakeVariances.items.map((item) => {
                    const countedVal = physicalCounts[item.skuId];
                    const isEntered = countedVal !== undefined;

                    return (
                      <tr
                        key={item.skuId}
                        className={`transition-colors ${
                          item.status === 'short'
                            ? 'bg-rose-500/5 hover:bg-rose-500/10'
                            : item.status === 'over'
                            ? 'bg-cyan-500/5 hover:bg-cyan-500/10'
                            : 'hover:bg-[var(--tb-s2)]/40'
                        }`}
                      >
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-sm">
                            {isAr ? item.nameAr : item.name}
                          </div>
                          <div className="text-[11px] text-[var(--tb-mu)] font-mono-num mt-0.5">
                            {item.skuCode} · {item.unit}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-end font-mono-num font-semibold">
                          {item.bookBalance} {item.unit}
                        </td>

                        {/* Interactive Count Input */}
                        <td className="px-4 py-3.5 text-center">
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              value={isEntered ? String(countedVal) : ''}
                              placeholder={String(item.bookBalance)}
                              onChange={(e) => handleCountChange(item.skuId, e.target.value)}
                              className="w-24 min-h-[38px] text-center px-2 rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num font-bold text-sm focus:border-emerald-500 focus:outline-none"
                            />
                            <span className="text-xs text-[var(--tb-mu)]">{item.unit}</span>
                          </div>
                        </td>

                        {/* Variance Qty */}
                        <td className="px-4 py-3.5 text-end font-mono-num font-bold">
                          <span
                            className={
                              item.status === 'short'
                                ? 'text-rose-600 dark:text-rose-400'
                                : item.status === 'over'
                                ? 'text-cyan-600 dark:text-cyan-400'
                                : 'text-[var(--tb-mu)]'
                            }
                          >
                            {item.varianceQty > 0 ? `+${item.varianceQty}` : item.varianceQty}{' '}
                            {item.unit}
                          </span>
                        </td>

                        {/* Variance EGP */}
                        {canViewCosts && (
                          <td className="px-4 py-3.5 text-end font-mono-num font-semibold text-xs">
                            <span
                              className={
                                item.status === 'short'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : item.status === 'over'
                                  ? 'text-cyan-600 dark:text-cyan-400'
                                  : 'text-[var(--tb-mu)]'
                              }
                            >
                              {item.varianceValue > 0 ? `+${item.varianceValue}` : item.varianceValue}{' '}
                              EGP
                            </span>
                          </td>
                        )}

                        {/* Status Badge */}
                        <td className="px-5 py-3.5 text-center">
                          {item.status === 'balanced' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                              <Check className="h-3 w-3" />
                              <span>{isAr ? 'مطابق' : 'Balanced'}</span>
                            </span>
                          ) : item.status === 'short' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-400">
                              <AlertTriangle className="h-3 w-3" />
                              <span>{isAr ? 'عجز' : 'Short'}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-cyan-500/15 text-cyan-700 dark:text-cyan-400">
                              <span>{isAr ? 'فائض' : 'Over'}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Past Stocktake Sessions History */}
          <section className="space-y-3">
            <h2 className="text-base font-bold flex items-center gap-2">
              <History className="h-4 w-4 text-emerald-500" />
              <span>{isAr ? 'سجل جلسات الجرد المعتمدة السابقة' : 'Past Stocktake Audit Sessions'}</span>
            </h2>

            {branchStocktakes.length === 0 ? (
              <div className="p-6 rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-center text-sm text-[var(--tb-mu)]">
                {isAr ? 'لا توجد جلسات جرد سابقة مسجلة' : 'No previous stocktake sessions recorded.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {branchStocktakes.map((st) => (
                  <div
                    key={st.id}
                    className="p-4 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] space-y-2 hover:border-emerald-500/50 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num font-bold text-sm text-[var(--tb-tx)]">
                        {st.sessionNumber}
                      </span>
                      <span className="text-xs text-[var(--tb-mu)] font-mono-num">
                        {st.createdAt.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>

                    <div className="text-xs text-[var(--tb-mu)]">
                      {isAr ? 'المدقق:' : 'Auditor:'} <strong className="text-[var(--tb-tx)]">{st.auditorName}</strong>
                      {st.notes && ` · ${st.notes}`}
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-[var(--tb-ln)] text-xs">
                      <span className="text-[var(--tb-mu)]">
                        {st.items.length} {isAr ? 'أصناف مفحوصة' : 'items checked'} ({st.shortCount} {isAr ? 'عجز' : 'short'})
                      </span>
                      <span
                        className={`font-mono-num font-bold ${
                          st.totalVarianceValue < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {formatMoney(st.totalVarianceValue)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Confirm Apply Stocktake Modal */}
          {showApplyConfirmModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-lg rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-6 shadow-2xl space-y-5">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-base font-bold">
                      {isAr ? 'تأكيد اعتماد نتائج الجرد الفعلي' : 'Confirm & Apply Stocktake Reconciliation'}
                    </h2>
                    <p className="text-xs text-[var(--tb-mu)] mt-0.5">
                      {isAr
                        ? 'سيتم تحديث أرصدة المخزون الفعلية في النظام ومطابقة الفروقات المالية'
                        : 'Actual inventory balances will be adjusted to match counted numbers.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowApplyConfirmModal(false)}
                    className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-[var(--tb-s2)] text-xs text-center">
                  <div>
                    <span className="text-[var(--tb-mu)] block">{isAr ? 'العجز' : 'Short'}</span>
                    <strong className="text-rose-500 font-mono-num text-sm">
                      {liveStocktakeVariances.shortCount}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[var(--tb-mu)] block">{isAr ? 'المطابق' : 'Balanced'}</span>
                    <strong className="text-emerald-500 font-mono-num text-sm">
                      {liveStocktakeVariances.balancedCount}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[var(--tb-mu)] block">{isAr ? 'الصافي' : 'Net Total'}</span>
                    <strong className="font-mono-num text-sm text-[var(--tb-tx)]">
                      {formatMoney(liveStocktakeVariances.netVarianceValue)}
                    </strong>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-[var(--tb-tx)]">
                      {isAr ? 'اسم مسؤول الجرد / المدقق' : 'Auditor / Shift Manager Name'}
                    </label>
                    <input
                      type="text"
                      value={auditorNameInput}
                      onChange={(e) => setAuditorNameInput(e.target.value)}
                      className="w-full min-h-[40px] px-3.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1 text-[var(--tb-tx)]">
                      {isAr ? 'ملاحظات جلسة الجرد' : 'Audit Session Notes'}
                    </label>
                    <textarea
                      rows={2}
                      value={stocktakeNotes}
                      onChange={(e) => setStocktakeNotes(e.target.value)}
                      placeholder={
                        isAr
                          ? 'أسباب العجز أو ملاحظات دورية...'
                          : 'Reasons for variance, shift comments...'
                      }
                      className="w-full p-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs resize-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowApplyConfirmModal(false)}
                    className="min-h-[40px] px-4 rounded-xl border border-[var(--tb-ln)] text-xs font-semibold"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCommitStocktake}
                    className="min-h-[40px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Check className="h-4 w-4" />
                    <span>{isAr ? 'اعتماد وتسوية الأرصدة الآن' : 'Commit & Reconcile Now'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: PURCHASE ORDERS (أوامر الشراء والموردين) */}
      {/* ========================================================================= */}
      {activeTab === 'purchases' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)]">
              {(
                [
                  { id: 'all', label: isAr ? 'الكل' : 'All' },
                  { id: 'ordered', label: isAr ? 'بانتظار التوريد' : 'Ordered' },
                  { id: 'received', label: isAr ? 'مستلم' : 'Received' },
                  { id: 'draft', label: isAr ? 'مسودة' : 'Draft' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPoFilterStatus(tab.id)}
                  className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold transition-colors ${
                    poFilterStatus === tab.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowCreatePoModal(true)}
              className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'إنشاء أمر شراء جديد' : 'New Purchase Order'}</span>
            </button>
          </div>

          <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--tb-s2)]/60 text-xs text-[var(--tb-mu)]">
                  <tr>
                    <th className="text-start font-semibold px-5 py-3">
                      {isAr ? 'أمر الشراء' : 'PO Number'}
                    </th>
                    <th className="text-start font-semibold px-4 py-3">
                      {isAr ? 'المورد' : 'Supplier'}
                    </th>
                    <th className="text-start font-semibold px-4 py-3">
                      {isAr ? 'تاريخ التوريد' : 'Expected'}
                    </th>
                    <th className="text-start font-semibold px-4 py-3">
                      {isAr ? 'الحالة' : 'Status'}
                    </th>
                    <th className="text-end font-semibold px-4 py-3">
                      {isAr ? 'الإجمالي' : 'Total'}
                    </th>
                    <th className="text-end font-semibold px-5 py-3">
                      {isAr ? 'إجراء' : 'Action'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tb-ln)]">
                  {filteredPOs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-sm text-[var(--tb-mu)]">
                        {isAr ? 'لا توجد أوامر شراء مطابقة' : 'No purchase orders found.'}
                      </td>
                    </tr>
                  ) : (
                    filteredPOs.map((po) => (
                      <tr key={po.id} className="hover:bg-[var(--tb-s2)]/40 transition-colors">
                        <td className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() => setViewingPo(po)}
                            className="font-mono-num font-bold text-sm text-emerald-600 dark:text-emerald-400 hover:underline text-start"
                          >
                            {po.poNumber}
                          </button>
                          <div className="text-[11px] text-[var(--tb-mu)]">
                            {po.itemsCount} {isAr ? 'أصناف' : 'items'}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-medium">{po.supplierName}</td>
                        <td className="px-4 py-3.5 font-mono-num text-xs text-[var(--tb-mu)]">
                          {po.expectedDate}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold capitalize">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] ${
                              po.status === 'received'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                : po.status === 'ordered'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                : 'bg-[var(--tb-s2)] text-[var(--tb-mu)]'
                            }`}
                          >
                            {po.status === 'received'
                              ? isAr ? 'تم الاستلام' : 'Received'
                              : po.status === 'ordered'
                              ? isAr ? 'بانتظار التوريد' : 'Ordered'
                              : isAr ? 'مسودة' : 'Draft'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-end font-mono-num font-semibold">
                          {formatMoney(po.totalAmount)}
                        </td>
                        <td className="px-5 py-3.5 text-end">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setViewingPo(po)}
                              className="min-h-[34px] px-2.5 rounded-lg border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-xs font-medium"
                            >
                              {isAr ? 'عرض' : 'Details'}
                            </button>

                            {po.status !== 'received' ? (
                              <button
                                type="button"
                                onClick={() => handleConfirmReceivePo(po.id)}
                                className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                <Truck className="h-3.5 w-3.5" />
                                <span>{isAr ? 'استلام' : 'Receive'}</span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>{isAr ? 'مستلم' : 'Done'}</span>
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* View PO Details Drawer / Modal */}
          {viewingPo && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-xl rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-6 shadow-2xl space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-base font-bold font-mono-num">
                      {viewingPo.poNumber} · {viewingPo.supplierName}
                    </h2>
                    <p className="text-xs text-[var(--tb-mu)] mt-0.5">
                      {isAr ? 'تاريخ التوريد المتوقع:' : 'Expected Date:'} {viewingPo.expectedDate}
                      {viewingPo.receivedAt && ` · ${isAr ? 'تم الاستلام في:' : 'Received:'} ${viewingPo.receivedAt.slice(0, 16).replace('T', ' ')}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewingPo(null)}
                    className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="rounded-xl border border-[var(--tb-ln)] overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-[var(--tb-s2)]/80 text-[var(--tb-mu)]">
                      <tr>
                        <th className="text-start px-3 py-2 font-semibold">{isAr ? 'الصنف' : 'Item'}</th>
                        <th className="text-end px-3 py-2 font-semibold">{isAr ? 'الكمية' : 'Qty'}</th>
                        <th className="text-end px-3 py-2 font-semibold">{isAr ? 'سعر الوحدة' : 'Unit Price'}</th>
                        <th className="text-end px-3 py-2 font-semibold">{isAr ? 'الإجمالي' : 'Subtotal'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--tb-ln)]">
                      {(viewingPo.items ?? []).map((line, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 font-medium">
                            {isAr ? line.skuNameAr ?? line.skuName : line.skuName}
                          </td>
                          <td className="px-3 py-2 text-end font-mono-num">
                            {line.quantity} {line.unit}
                          </td>
                          <td className="px-3 py-2 text-end font-mono-num">
                            {formatMoney(line.unitPrice)}
                          </td>
                          <td className="px-3 py-2 text-end font-mono-num font-semibold">
                            {formatMoney(line.quantity * line.unitPrice)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-[var(--tb-s2)]/50 font-bold border-t border-[var(--tb-ln)]">
                      <tr>
                        <td colSpan={3} className="px-3 py-2 text-end">{isAr ? 'إجمالي أمر الشراء:' : 'PO Total:'}</td>
                        <td className="px-3 py-2 text-end font-mono-num text-sm text-emerald-600 dark:text-emerald-400">
                          {formatMoney(viewingPo.totalAmount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {viewingPo.notes && (
                  <p className="text-xs text-[var(--tb-mu)] bg-[var(--tb-s2)] p-3 rounded-xl">
                    <strong>{isAr ? 'ملاحظات:' : 'Notes:'}</strong> {viewingPo.notes}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setViewingPo(null)}
                    className="min-h-[38px] px-4 rounded-xl border border-[var(--tb-ln)] text-xs font-semibold"
                  >
                    {isAr ? 'إغلاق' : 'Close'}
                  </button>

                  {viewingPo.status !== 'received' && (
                    <button
                      type="button"
                      onClick={() => handleConfirmReceivePo(viewingPo.id)}
                      className="min-h-[38px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Truck className="h-4 w-4" />
                      <span>{isAr ? 'استلام البضاعة وتحديث WAC' : 'Receive PO & Update WAC'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Create Purchase Order Modal */}
          {showCreatePoModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-2xl rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-6 shadow-2xl space-y-4 my-8">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-base font-bold">
                      {isAr ? 'إنشاء أمر شراء وتوريد جديد' : 'Create New Purchase Order'}
                    </h2>
                    <p className="text-xs text-[var(--tb-mu)] mt-0.5">
                      {isAr
                        ? 'إضافة أصناف المواد الخام مع أسعار التوريد لحساب متوسط التكلفة WAC تلقائياً'
                        : 'Define raw material lines to restock and update weighted average cost.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCreatePoModal(false)}
                    className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form onSubmit={handleSavePurchaseOrder} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {isAr ? 'اسم المورد' : 'Supplier Name'}
                      </label>
                      <input
                        type="text"
                        required
                        value={poSupplierName}
                        onChange={(e) => setPoSupplierName(e.target.value)}
                        placeholder={isAr ? 'مثال: شركة وادي النيل للحوم' : 'e.g. Nile Valley Meats'}
                        className="w-full min-h-[40px] px-3.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {isAr ? 'تاريخ التوريد المتوقع' : 'Expected Delivery Date'}
                      </label>
                      <input
                        type="date"
                        required
                        value={poExpectedDate}
                        onChange={(e) => setPoExpectedDate(e.target.value)}
                        className="w-full min-h-[40px] px-3.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs"
                      />
                    </div>
                  </div>

                  {/* Line Items Builder */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--tb-tx)]">
                        {isAr ? 'أصناف أمر الشراء' : 'Purchase Order Line Items'}
                      </span>
                      <button
                        type="button"
                        onClick={handleAddPoLine}
                        className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{isAr ? 'إضافة صنف آخر' : 'Add another item'}</span>
                      </button>
                    </div>

                    <div className="rounded-xl border border-[var(--tb-ln)] overflow-hidden">
                      <div className="divide-y divide-[var(--tb-ln)] max-h-56 overflow-y-auto">
                        {poLineItems.map((line, idx) => (
                          <div key={idx} className="p-3 grid grid-cols-12 gap-2 items-center bg-[var(--tb-bg)]/40">
                            <div className="col-span-5">
                              <select
                                value={line.skuId}
                                onChange={(e) => handlePoLineSkuChange(idx, e.target.value)}
                                className="w-full min-h-[36px] px-2.5 rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-xs"
                              >
                                {branchSkus.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {isAr ? s.nameAr : s.name} ({s.unit})
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="col-span-3">
                              <div className="relative">
                                <input
                                  type="number"
                                  step="0.1"
                                  min="0.1"
                                  value={line.quantity}
                                  onChange={(e) =>
                                    handlePoLineFieldChange(idx, 'quantity', Number.parseFloat(e.target.value) || 0)
                                  }
                                  className="w-full min-h-[36px] px-2 text-center rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-s1)] font-mono-num text-xs font-bold"
                                />
                                <span className="absolute end-1.5 top-1/2 -translate-y-1/2 text-[10px] text-[var(--tb-mu)]">
                                  {line.unit}
                                </span>
                              </div>
                            </div>

                            <div className="col-span-3">
                              <div className="relative">
                                <input
                                  type="number"
                                  step="1"
                                  min="0"
                                  value={line.unitPrice}
                                  onChange={(e) =>
                                    handlePoLineFieldChange(idx, 'unitPrice', Number.parseFloat(e.target.value) || 0)
                                  }
                                  className="w-full min-h-[36px] px-2 text-end rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-s1)] font-mono-num text-xs"
                                />
                                <span className="absolute end-1.5 top-1/2 -translate-y-1/2 text-[10px] text-[var(--tb-mu)]">
                                  EGP
                                </span>
                              </div>
                            </div>

                            <div className="col-span-1 text-center">
                              {poLineItems.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemovePoLine(idx)}
                                  className="h-7 w-7 rounded flex items-center justify-center text-rose-500 hover:bg-rose-500/10"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="p-3 bg-[var(--tb-s2)] border-t border-[var(--tb-ln)] flex justify-between items-center text-xs font-bold">
                        <span>{isAr ? 'إجمالي أمر الشراء التقريبي:' : 'Estimated Order Total:'}</span>
                        <span className="font-mono-num text-sm text-emerald-600 dark:text-emerald-400">
                          {formatMoney(
                            poLineItems.reduce((s, it) => s + it.quantity * it.unitPrice, 0)
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {isAr ? 'ملاحظات أو تعليمات تسليم' : 'Delivery Instructions / Notes'}
                    </label>
                    <textarea
                      rows={2}
                      value={poNotes}
                      onChange={(e) => setPoNotes(e.target.value)}
                      placeholder={isAr ? 'تعليمات التخزين، الموعد المناسب...' : 'Storage instructions...'}
                      className="w-full p-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs resize-none"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowCreatePoModal(false)}
                      className="min-h-[40px] px-4 rounded-xl border border-[var(--tb-ln)] text-xs font-semibold"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      className="min-h-[40px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      {isAr ? 'حفظ وإصدار أمر الشراء' : 'Save & Issue Purchase Order'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: WASTE & SPOILAGE LOG (سجل الهدر والتالف) */}
      {/* ========================================================================= */}
      {activeTab === 'waste' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs text-[var(--tb-mu)]">
                {isAr ? 'إجمالي الخسارة المالية المسجلة بسبب الهدر:' : 'Total recorded spoilage loss:'}{' '}
                <strong className="text-rose-600 dark:text-rose-400 font-mono-num">
                  {formatMoney(totalWasteLoss)}
                </strong>
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowLogWasteModal(true)}
              className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-2"
            >
              <Trash2 className="h-4 w-4" />
              <span>{isAr ? 'تسجيل هدر جديد' : 'Log Waste Event'}</span>
            </button>
          </div>

          <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--tb-s2)]/60 text-xs text-[var(--tb-mu)]">
                  <tr>
                    <th className="text-start font-semibold px-5 py-3">
                      {isAr ? 'التاريخ والوقت' : 'Date & Time'}
                    </th>
                    <th className="text-start font-semibold px-4 py-3">
                      {isAr ? 'المادة الخام' : 'Ingredient'}
                    </th>
                    <th className="text-end font-semibold px-4 py-3">
                      {isAr ? 'الكمية المهدرة' : 'Wasted Qty'}
                    </th>
                    <th className="text-end font-semibold px-4 py-3">
                      {isAr ? 'الخسارة المالية' : 'Financial Loss'}
                    </th>
                    <th className="text-start font-semibold px-4 py-3">
                      {isAr ? 'السبب' : 'Reason'}
                    </th>
                    <th className="text-start font-semibold px-5 py-3">
                      {isAr ? 'المسؤول والملاحظات' : 'Recorded By & Notes'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tb-ln)]">
                  {branchWaste.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-sm text-[var(--tb-mu)]">
                        {isAr ? 'لا توجد حوادث هدر مسجلة' : 'No waste logs recorded for this branch.'}
                      </td>
                    </tr>
                  ) : (
                    branchWaste.map((w) => (
                      <tr key={w.id} className="hover:bg-[var(--tb-s2)]/40 transition-colors">
                        <td className="px-5 py-3.5 font-mono-num text-xs text-[var(--tb-mu)]">
                          {w.recordedAt.slice(0, 16).replace('T', ' ')}
                        </td>
                        <td className="px-4 py-3.5 font-semibold">
                          {isAr ? w.skuNameAr : w.skuName}
                        </td>
                        <td className="px-4 py-3.5 text-end font-mono-num font-bold text-rose-600 dark:text-rose-400">
                          -{w.quantity} {w.unit}
                        </td>
                        <td className="px-4 py-3.5 text-end font-mono-num font-semibold text-rose-600 dark:text-rose-400">
                          -{formatMoney(w.totalLoss)}
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <span className="inline-block px-2.5 py-1 rounded bg-rose-500/10 text-rose-700 dark:text-rose-300 font-semibold">
                            {w.reason === 'expired'
                              ? isAr ? 'منتهي الصلاحية' : 'Expired'
                              : w.reason === 'prep_error'
                              ? isAr ? 'خطأ تحضير / تشغيل' : 'Prep Error'
                              : w.reason === 'spillage'
                              ? isAr ? 'انسكاب وتلف' : 'Spillage'
                              : isAr ? 'فحص جودة' : 'Inspection'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[var(--tb-mu)]">
                          <strong className="text-[var(--tb-tx)]">{w.recordedBy}</strong>
                          {w.notes && ` · ${w.notes}`}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Log Waste Modal */}
          {showLogWasteModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-md rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-6 shadow-2xl space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-base font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
                      <Trash2 className="h-5 w-5" />
                      <span>{isAr ? 'تسجيل هدر وفاقد تشغيلي' : 'Record Waste & Spoilage'}</span>
                    </h2>
                    <p className="text-xs text-[var(--tb-mu)] mt-0.5">
                      {isAr
                        ? 'يتم خصم الكمية تلقائياً من رصيد المخزون وحساب التكلفة'
                        : 'Stock balance will be deducted and cost attributed.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowLogWasteModal(false)}
                    className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveWasteRecord} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {isAr ? 'المادة الخام' : 'Ingredient / SKU'}
                    </label>
                    <select
                      value={wasteSkuId}
                      onChange={(e) => setWasteSkuId(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs font-semibold"
                    >
                      {branchSkus.map((s) => (
                        <option key={s.id} value={s.id}>
                          {isAr ? s.nameAr : s.name} ({isAr ? 'الرصيد:' : 'Stock:'} {s.balance} {s.unit})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {isAr
                          ? `الكمية التالفة (${selectedWasteSku?.unit ?? ''})`
                          : `Wasted Qty (${selectedWasteSku?.unit ?? ''})`}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={wasteQtyInput}
                        onChange={(e) => setWasteQtyInput(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num font-bold text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {isAr ? 'سبب الهدر' : 'Reason'}
                      </label>
                      <select
                        value={wasteReasonInput}
                        onChange={(e) => setWasteReasonInput(e.target.value as WasteReason)}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs"
                      >
                        <option value="expired">{isAr ? 'منتهي الصلاحية' : 'Expired'}</option>
                        <option value="prep_error">{isAr ? 'خطأ تحضير / تشغيل' : 'Prep Error'}</option>
                        <option value="spillage">{isAr ? 'انسكاب وتلف' : 'Spillage'}</option>
                        <option value="quality_inspection">{isAr ? 'فحص جودة' : 'Inspection'}</option>
                      </select>
                    </div>
                  </div>

                  {canViewCosts && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs flex justify-between items-center">
                      <span className="text-rose-700 dark:text-rose-300 font-semibold">
                        {isAr ? 'الخسارة المالية التقديرية:' : 'Estimated Financial Loss:'}
                      </span>
                      <strong className="font-mono-num text-sm text-rose-700 dark:text-rose-300">
                        -{formatMoney(calculatedWasteLoss)}
                      </strong>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {isAr ? 'تفاصيل الواقعة أو السبب' : 'Incident Details / Reason'}
                    </label>
                    <textarea
                      rows={2}
                      value={wasteNotesInput}
                      onChange={(e) => setWasteNotesInput(e.target.value)}
                      placeholder={isAr ? 'مثال: سقط من لوح التقطيع...' : 'e.g. Dropped during kitchen rush...'}
                      className="w-full p-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs resize-none"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowLogWasteModal(false)}
                      className="min-h-[40px] px-4 rounded-xl border border-[var(--tb-ln)] text-xs font-semibold"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      className="min-h-[40px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>{isAr ? 'تسجيل وخصم الرصيد' : 'Log Waste & Deduct'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Quick Adjust Single SKU Modal */}
      {adjustingSku && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stock-adjust-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h2 id="stock-adjust-title" className="text-base font-bold">
                  {isAr ? adjustingSku.nameAr : adjustingSku.name}
                </h2>
                <p className="text-xs text-[var(--tb-mu)] font-mono-num mt-0.5">
                  {isAr ? 'الرصيد الحالي:' : 'Current:'} {adjustingSku.balance} {adjustingSku.unit}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustingSku(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitSingleAdjustment} className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'restock', label: isAr ? 'إضافة وارد' : 'Restock (+)' },
                    { id: 'waste', label: isAr ? 'هالك تشغيلي' : 'Waste (-)' },
                    { id: 'set', label: isAr ? 'جرد فعلي' : 'Stocktake (=)' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setAdjustMode(m.id)}
                    className={`min-h-[40px] rounded-xl border text-xs font-semibold transition-colors ${
                      adjustMode === m.id
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'border-[var(--tb-ln)] hover:bg-[var(--tb-s2)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="adjust-qty-input" className="block text-xs font-semibold mb-1.5">
                  {isAr ? `الكمية (${adjustingSku.unit})` : `Quantity (${adjustingSku.unit})`}
                </label>
                <input
                  id="adjust-qty-input"
                  type="number"
                  step="0.01"
                  min="0"
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-base font-bold"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustingSku(null)}
                  className="min-h-[40px] px-4 rounded-xl border border-[var(--tb-ln)] text-xs font-semibold"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  {isAr ? 'حفظ التعديل' : 'Apply adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
