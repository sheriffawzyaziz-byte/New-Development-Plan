import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  SlidersHorizontal,
  Send,
  AlertCircle,
  X,
  Check,
  Utensils,
  Lock,
  ShoppingBag,
} from 'lucide-react';
import type {
  CashierUser,
  DiningTable,
  DiscountRule,
  FamilyCategory,
  Locale,
  MajorCategory,
  MenuItem,
  ModifierGroup,
  OrderLineItem,
  OrderType,
  RestaurantOrder,
  SelectedModifier,
  TillSession,
} from '../types/tallybox';
import {
  computeLineUnitTotal,
  computeOrderTotals,
  formatMoney,
  requiresManagerApproval,
} from '../lib/tallyboxEngine';
import { t } from '../lib/i18n';

interface PosViewProps {
  locale: Locale;
  activeBranchId: string;
  activeCashier: CashierUser;
  cashiers: CashierUser[];
  hasOpenTill: TillSession | undefined;
  majorCategories: MajorCategory[];
  familyCategories: FamilyCategory[];
  menuItems: MenuItem[];
  modifierGroups: ModifierGroup[];
  discounts: DiscountRule[];
  tables: DiningTable[];
  openOrders: RestaurantOrder[];
  preselectedTableId: string | null;
  addingToOrder: RestaurantOrder | null;
  onCancelAddToOrder: () => void;
  onOpenTillScreen: () => void;
  onSubmitOrder: (payload: {
    orderType: OrderType;
    tableId?: string;
    guestCount?: number;
    customerName?: string;
    deliveryAddress?: string;
    notes?: string;
    discountId: string;
    discountName?: string;
    discountPercentage: number;
    items: OrderLineItem[];
  }) => string;
  onAddItemsToExistingOrder: (orderId: string, items: OrderLineItem[]) => void;
  onRequestPayment: (orderId: string) => void;
}

export const PosView: React.FC<PosViewProps> = ({
  locale,
  activeBranchId,
  activeCashier,
  cashiers,
  hasOpenTill,
  majorCategories,
  familyCategories,
  menuItems,
  modifierGroups,
  discounts,
  tables,
  openOrders,
  preselectedTableId,
  addingToOrder,
  onCancelAddToOrder,
  onOpenTillScreen,
  onSubmitOrder,
  onAddItemsToExistingOrder,
  onRequestPayment,
}) => {
  const isAr = locale === 'ar';
  const branchTables = useMemo(
    () => tables.filter((tb) => tb.branchId === activeBranchId),
    [tables, activeBranchId]
  );

  const occupiedTableMap = useMemo(() => {
    const map = new Map<string, RestaurantOrder>();
    for (const o of openOrders) {
      if (o.branchId === activeBranchId && o.tableId && o.status !== 'paid' && o.status !== 'voided') {
        map.set(o.tableId, o);
      }
    }
    return map;
  }, [openOrders, activeBranchId]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMajorId, setSelectedMajorId] = useState<string>('all');
  const [selectedFamilyId, setSelectedFamilyId] = useState<string>('all');

  const [orderType, setOrderType] = useState<OrderType>('dine_in');
  const [tableId, setTableId] = useState<string>(
    preselectedTableId ?? branchTables.find((tb) => !occupiedTableMap.has(tb.id))?.id ?? branchTables[0]?.id ?? ''
  );
  const [guestCount, setGuestCount] = useState<number>(2);
  const [customerName, setCustomerName] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [selectedDiscountId, setSelectedDiscountId] = useState<string>('disc-none');
  const [managerApprovedForDiscountId, setManagerApprovedForDiscountId] = useState<string | null>(null);
  const [managerModalOpen, setManagerModalOpen] = useState(false);
  const [pendingDiscountId, setPendingDiscountId] = useState<string | null>(null);
  const [managerPin, setManagerPin] = useState('');
  const [managerPinError, setManagerPinError] = useState('');

  const [cartLines, setCartLines] = useState<OrderLineItem[]>([]);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  // Modifier customization drawer/modal state
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [selectedModOptionIds, setSelectedModOptionIds] = useState<string[]>([]);
  const [customLineNote, setCustomLineNote] = useState('');
  const [customLineQty, setCustomLineQty] = useState(1);

  const visibleFamilies = useMemo(() => {
    if (selectedMajorId === 'all') return familyCategories;
    return familyCategories.filter((f) => f.majorCategoryId === selectedMajorId);
  }, [familyCategories, selectedMajorId]);

  const filteredMenuItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (!item.isAvailable) return false;
      const fam = familyCategories.find((f) => f.id === item.familyCategoryId);
      if (selectedMajorId !== 'all' && fam?.majorCategoryId !== selectedMajorId) return false;
      if (selectedFamilyId !== 'all' && item.familyCategoryId !== selectedFamilyId) return false;
      if (q) {
        const hay = `${item.name} ${item.nameAr} ${item.sku}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [menuItems, familyCategories, selectedMajorId, selectedFamilyId, searchQuery]);

  const activeDiscount = discounts.find((d) => d.id === selectedDiscountId) ?? discounts[0];
  const totals = useMemo(
    () => computeOrderTotals(cartLines, activeDiscount?.percentage ?? 0),
    [cartLines, activeDiscount]
  );

  const addConfiguredLine = (
    item: MenuItem,
    modifiers: SelectedModifier[],
    note: string,
    qty: number
  ) => {
    setCartLines((prev) => {
      const modKey = modifiers
        .map((m) => m.optionId)
        .sort()
        .join('|');
      const existingIdx = prev.findIndex(
        (line) =>
          line.menuItemId === item.id &&
          line.note === note &&
          line.modifiers
            .map((m) => m.optionId)
            .sort()
            .join('|') === modKey
      );
      if (existingIdx >= 0) {
        return prev.map((line, i) =>
          i === existingIdx ? { ...line, quantity: line.quantity + qty } : line
        );
      }
      const newLine: OrderLineItem = {
        id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        menuItemId: item.id,
        name: item.name,
        nameAr: item.nameAr,
        unitPrice: item.price,
        quantity: qty,
        modifiers,
        note,
        status: 'queued',
        printerStation: item.printerStation,
      };
      return [...prev, newLine];
    });
  };

  const handleMenuItemClick = (item: MenuItem) => {
    const groups = modifierGroups.filter((g) => item.modifierGroupIds.includes(g.id));
    const hasRequired = groups.some((g) => g.required);
    if (hasRequired) {
      openCustomizer(item);
    } else {
      addConfiguredLine(item, [], '', 1);
    }
  };

  const openCustomizer = (item: MenuItem) => {
    const groups = modifierGroups.filter((g) => item.modifierGroupIds.includes(g.id));
    const defaults: string[] = [];
    for (const grp of groups) {
      if (grp.required && grp.options.length > 0) {
        defaults.push(grp.options[0].id);
      }
    }
    setCustomizingItem(item);
    setSelectedModOptionIds(defaults);
    setCustomLineNote('');
    setCustomLineQty(1);
  };

  const toggleModifierOption = (group: ModifierGroup, optionId: string) => {
    setSelectedModOptionIds((prev) => {
      if (group.multiSelect) {
        return prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId];
      }
      const groupOptionIds = new Set(group.options.map((o) => o.id));
      const filtered = prev.filter((id) => !groupOptionIds.has(id));
      return [...filtered, optionId];
    });
  };

  const handleConfirmCustomizer = () => {
    if (!customizingItem) return;
    const groups = modifierGroups.filter((g) => customizingItem.modifierGroupIds.includes(g.id));
    const chosen: SelectedModifier[] = [];
    for (const grp of groups) {
      for (const opt of grp.options) {
        if (selectedModOptionIds.includes(opt.id)) {
          chosen.push({
            optionId: opt.id,
            name: opt.name,
            nameAr: opt.nameAr,
            priceDelta: opt.priceDelta,
          });
        }
      }
    }
    addConfiguredLine(customizingItem, chosen, customLineNote.trim(), customLineQty);
    setCustomizingItem(null);
  };

  const handleSelectDiscount = (discountId: string) => {
    const disc = discounts.find((d) => d.id === discountId);
    if (requiresManagerApproval(disc, activeCashier.canApproveDiscounts) && managerApprovedForDiscountId !== discountId) {
      setPendingDiscountId(discountId);
      setManagerPin('');
      setManagerPinError('');
      setManagerModalOpen(true);
      return;
    }
    setSelectedDiscountId(discountId);
  };

  const handleConfirmManagerPin = (e: React.FormEvent) => {
    e.preventDefault();
    const validManager = cashiers.find(
      (c) => c.canApproveDiscounts && c.pin === managerPin.trim()
    );
    if (!validManager) {
      setManagerPinError(
        isAr ? 'رمز المدير غير صحيح (مثال: 1122 أو 9090)' : 'Invalid manager PIN (hint: 1122 or 9090)'
      );
      return;
    }
    if (pendingDiscountId) {
      setManagerApprovedForDiscountId(pendingDiscountId);
      setSelectedDiscountId(pendingDiscountId);
    }
    setManagerModalOpen(false);
    setPendingDiscountId(null);
  };

  const updateLineQty = (lineId: string, delta: number) => {
    setCartLines((prev) =>
      prev
        .map((line) => (line.id === lineId ? { ...line, quantity: line.quantity + delta } : line))
        .filter((line) => line.quantity > 0)
    );
  };

  const handleSendOrder = (openPaymentAfter = false) => {
    if (cartLines.length === 0) return;

    if (addingToOrder) {
      onAddItemsToExistingOrder(addingToOrder.id, cartLines);
      setCartLines([]);
      setMobileCartOpen(false);
      return;
    }

    if (!hasOpenTill) return;

    const newOrderId = onSubmitOrder({
      orderType,
      tableId: orderType === 'dine_in' ? tableId || undefined : undefined,
      guestCount: orderType === 'dine_in' ? guestCount : undefined,
      customerName: customerName.trim() || undefined,
      deliveryAddress: orderType === 'delivery' ? deliveryAddress.trim() || undefined : undefined,
      notes: orderNotes.trim() || undefined,
      discountId: activeDiscount.id,
      discountName: activeDiscount.percentage > 0 ? activeDiscount.name : undefined,
      discountPercentage: activeDiscount.percentage,
      items: cartLines,
    });

    setCartLines([]);
    setCustomerName('');
    setDeliveryAddress('');
    setOrderNotes('');
    setSelectedDiscountId('disc-none');
    setMobileCartOpen(false);

    if (openPaymentAfter) {
      onRequestPayment(newOrderId);
    }
  };

  const renderTicketContent = () => (
    <div className="flex flex-col h-full">
      {/* Ticket Header */}
      <div className="px-4 py-3.5 border-b border-[var(--tb-ln)] flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[var(--tb-tx)]">
            {addingToOrder
              ? isAr
                ? `إضافة أصناف · ${addingToOrder.orderNumber}`
                : `Add to ${addingToOrder.orderNumber}`
              : t(locale, 'currentOrder')}
          </h2>
          {addingToOrder && (
            <p className="text-xs text-[var(--tb-mu)] mt-0.5">
              {addingToOrder.tableName ? `${addingToOrder.tableName} · ` : ''}
              {isAr ? 'ستُضاف هذه الأصناف فقط للطلب' : 'New items will be fired to kitchen'}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono-num text-xs font-semibold text-[var(--tb-mu)]">
            {totals.itemCount} {isAr ? 'صنف' : 'items'}
          </span>
          {addingToOrder && (
            <button
              type="button"
              onClick={onCancelAddToOrder}
              className="text-xs font-semibold text-rose-500 hover:underline"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
          )}
        </div>
      </div>

      {/* Order Context Controls */}
      {!addingToOrder && (
        <div className="p-3.5 border-b border-[var(--tb-ln)] space-y-3 bg-[var(--tb-s2)]/40">
          {/* Segmented Order Type */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--tb-bg)] border border-[var(--tb-ln)]">
            {(
              [
                { id: 'dine_in', label: t(locale, 'dineIn') },
                { id: 'takeaway', label: t(locale, 'takeaway') },
                { id: 'delivery', label: t(locale, 'delivery') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOrderType(opt.id)}
                className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  orderType === opt.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {orderType === 'dine_in' && (
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label htmlFor="pos-table-select" className="block text-[11px] font-medium text-[var(--tb-mu)] mb-1">
                  {t(locale, 'selectTable')}
                </label>
                <select
                  id="pos-table-select"
                  value={tableId}
                  onChange={(e) => setTableId(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-xs font-semibold"
                >
                  {branchTables.map((tb) => {
                    const busy = occupiedTableMap.get(tb.id);
                    return (
                      <option key={tb.id} value={tb.id}>
                        {tb.name} ({tb.capacity} {isAr ? 'مقعد' : 'seats'}) {busy ? `· ${busy.orderNumber}` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[var(--tb-mu)] mb-1">
                  {t(locale, 'guestCount')}
                </label>
                <div className="flex items-center justify-between min-h-[40px] px-1.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)]">
                  <button
                    type="button"
                    aria-label={isAr ? 'تقليل الضيوف' : 'Decrease guests'}
                    onClick={() => setGuestCount((g) => Math.max(1, g - 1))}
                    className="h-7 w-7 flex items-center justify-center rounded-lg hover:bg-[var(--tb-s2)]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono-num text-xs font-bold">{guestCount}</span>
                  <button
                    type="button"
                    aria-label={isAr ? 'زيادة الضيوف' : 'Increase guests'}
                    onClick={() => setGuestCount((g) => Math.min(20, g + 1))}
                    className="h-7 w-7 flex items-center justify-center rounded-lg hover:bg-[var(--tb-s2)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {orderType === 'delivery' && (
            <div>
              <label htmlFor="pos-delivery-address" className="block text-[11px] font-medium text-[var(--tb-mu)] mb-1">
                {isAr ? 'عنوان التوصيل' : 'Delivery address'}
              </label>
              <input
                id="pos-delivery-address"
                type="text"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder={isAr ? 'الشارع، المبنى، الدور...' : 'Street, building, floor...'}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-xs"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="pos-customer-name" className="block text-[11px] font-medium text-[var(--tb-mu)] mb-1">
                {t(locale, 'customerOptional')}
              </label>
              <input
                id="pos-customer-name"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={isAr ? 'اسم الضيف' : 'Guest / Walk-in'}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-xs"
              />
            </div>
            <div>
              <label htmlFor="pos-discount-select" className="block text-[11px] font-medium text-[var(--tb-mu)] mb-1">
                {t(locale, 'discountType')}
              </label>
              <select
                id="pos-discount-select"
                value={selectedDiscountId}
                onChange={(e) => handleSelectDiscount(e.target.value)}
                className="w-full min-h-[40px] px-2.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-xs font-medium"
              >
                {discounts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {isAr ? d.nameAr : d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Order Lines List */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
        {cartLines.length === 0 ? (
          <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center px-4">
            <Utensils className="h-8 w-8 text-[var(--tb-mu)]/50 mb-2" />
            <p className="text-xs text-[var(--tb-mu)] max-w-[220px]">
              {t(locale, 'emptyCartPrompt')}
            </p>
          </div>
        ) : (
          cartLines.map((line) => {
            const unitTotal = computeLineUnitTotal(line.unitPrice, line.modifiers);
            const lineSum = unitTotal * line.quantity;
            return (
              <div
                key={line.id}
                className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)]/60 p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--tb-tx)] truncate">
                      {isAr ? line.nameAr : line.name}
                    </div>
                    {line.modifiers.length > 0 && (
                      <div className="text-[11px] text-[var(--tb-mu)] mt-0.5">
                        {line.modifiers.map((m) => (isAr ? m.nameAr : m.name)).join(' · ')}
                      </div>
                    )}
                    {line.note && (
                      <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">
                        {isAr ? 'ملاحظة:' : 'Note:'} {line.note}
                      </div>
                    )}
                  </div>
                  <span className="font-mono-num text-sm font-bold shrink-0">
                    {lineSum.toFixed(2)}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-0.5">
                    <button
                      type="button"
                      onClick={() => updateLineQty(line.id, -1)}
                      aria-label={`Decrease quantity for ${line.name}`}
                      className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-[var(--tb-s2)]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-mono-num text-xs font-bold w-7 text-center">
                      {line.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateLineQty(line.id, 1)}
                      aria-label={`Increase quantity for ${line.name}`}
                      className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-[var(--tb-s2)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCartLines((prev) => prev.filter((l) => l.id !== line.id))}
                    aria-label={`Remove ${line.name}`}
                    className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Ticket Summary & Fire/Pay Actions */}
      <div className="p-4 border-t border-[var(--tb-ln)] bg-[var(--tb-s1)] space-y-3">
        {!addingToOrder && (
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-[var(--tb-mu)]">
              <span>{t(locale, 'subtotal')}</span>
              <span className="font-mono-num">{formatMoney(totals.subtotal)}</span>
            </div>
            {totals.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                <span>
                  {t(locale, 'discount')} ({activeDiscount.percentage}%)
                </span>
                <span className="font-mono-num">-{formatMoney(totals.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-[var(--tb-mu)]">
              <span>{t(locale, 'vat')}</span>
              <span className="font-mono-num">{formatMoney(totals.vatAmount)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[var(--tb-ln)] text-base font-bold text-[var(--tb-tx)]">
              <span>{t(locale, 'total')}</span>
              <span className="font-mono-num">{formatMoney(totals.total)}</span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            disabled={cartLines.length === 0 || (!addingToOrder && !hasOpenTill)}
            onClick={() => handleSendOrder(false)}
            className={`min-h-[46px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:pointer-events-none text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
              addingToOrder || orderType === 'dine_in' ? 'sm:col-span-2' : ''
            }`}
          >
            <Send className="h-4 w-4" />
            <span>
              {addingToOrder
                ? isAr
                  ? 'إضافة الأصناف للطلب'
                  : 'Add items to order'
                : t(locale, 'sendToKitchen')}
            </span>
          </button>

          {!addingToOrder && orderType !== 'dine_in' && (
            <button
              type="button"
              disabled={cartLines.length === 0 || !hasOpenTill}
              onClick={() => handleSendOrder(true)}
              className="min-h-[46px] px-4 rounded-xl border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600/10 disabled:opacity-40 disabled:pointer-events-none text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span>{t(locale, 'takePayment')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Open Till Guard Alert */}
      {!addingToOrder && !hasOpenTill && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-sm font-medium text-amber-800 dark:text-amber-200">
            <AlertCircle className="h-5 w-5 shrink-0 text-amber-500" />
            <span>{t(locale, 'noOpenTillWarning')}</span>
          </div>
          <button
            type="button"
            onClick={onOpenTillScreen}
            className="px-4 min-h-[40px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold whitespace-nowrap"
          >
            {t(locale, 'openTillNow')}
          </button>
        </div>
      )}

      {/* Split Workspace: Menu Grid + Fixed Ticket Rail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Menu Browser */}
        <section
          aria-label={isAr ? 'قائمة الطعام' : 'Menu browser'}
          className="lg:col-span-7 xl:col-span-8 rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-4 space-y-4"
        >
          {/* Search + Major Category Bar */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="h-4 w-4 text-[var(--tb-mu)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(locale, 'searchMenuPlaceholder')}
                aria-label={t(locale, 'searchMenuPlaceholder')}
                className="w-full min-h-[44px] ps-10 pe-4 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-sm text-[var(--tb-tx)] placeholder:text-[var(--tb-mu)]"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedMajorId('all');
                  setSelectedFamilyId('all');
                }}
                className={`px-3.5 min-h-[40px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  selectedMajorId === 'all'
                    ? 'bg-emerald-600 text-white'
                    : 'border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                }`}
              >
                {t(locale, 'allCategories')}
              </button>
              {majorCategories.map((maj) => (
                <button
                  key={maj.id}
                  type="button"
                  onClick={() => {
                    setSelectedMajorId(maj.id);
                    setSelectedFamilyId('all');
                  }}
                  className={`px-3.5 min-h-[40px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    selectedMajorId === maj.id
                      ? 'bg-emerald-600 text-white'
                      : 'border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                  }`}
                >
                  {isAr ? maj.nameAr : maj.name}
                </button>
              ))}
            </div>
          </div>

          {/* Family Category Sub-Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedFamilyId('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                selectedFamilyId === 'all'
                  ? 'bg-[var(--tb-s2)] text-[var(--tb-tx)] font-semibold'
                  : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
              }`}
            >
              {isAr ? 'كل الأصناف' : 'All items'}
            </button>
            {visibleFamilies.map((fam) => (
              <button
                key={fam.id}
                type="button"
                onClick={() => setSelectedFamilyId(fam.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  selectedFamilyId === fam.id
                    ? 'bg-[var(--tb-s2)] text-[var(--tb-tx)] font-semibold'
                    : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                }`}
              >
                {isAr ? fam.nameAr : fam.name}
              </button>
            ))}
          </div>

          {/* Menu Item Grid */}
          {filteredMenuItems.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--tb-mu)]">
              {isAr ? 'لا توجد أصناف مطابقة للبحث.' : 'No menu items match this filter.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredMenuItems.map((item) => {
                const fam = familyCategories.find((f) => f.id === item.familyCategoryId);
                const hasMods = item.modifierGroupIds.length > 0;
                return (
                  <div
                    key={item.id}
                    className="group rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-bg)]/60 hover:border-emerald-500/60 transition-colors flex flex-col justify-between overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => handleMenuItemClick(item)}
                      className="text-start flex-1 p-3.5 flex items-center gap-3 focus:outline-none"
                    >
                      {item.imageUrl && (
                        <div className="h-16 w-16 rounded-xl overflow-hidden bg-[var(--tb-s2)] shrink-0">
                          <img
                            src={item.imageUrl}
                            alt={isAr ? item.nameAr : item.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 flex flex-col justify-between h-full">
                        <div>
                          <div className="text-[11px] text-[var(--tb-mu)] truncate">
                            {isAr ? fam?.nameAr : fam?.name}
                          </div>
                          <h3 className="mt-0.5 text-sm font-bold text-[var(--tb-tx)] leading-snug line-clamp-2">
                            {isAr ? item.nameAr : item.name}
                          </h3>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="font-mono-num text-sm font-bold text-emerald-600 dark:text-emerald-400">
                            {item.price.toFixed(2)} <span className="text-[11px] font-normal">EGP</span>
                          </span>
                          <span className="text-[11px] font-medium text-[var(--tb-mu)]">
                            {item.isCombo ? (isAr ? 'كومبو' : 'Combo') : item.sku}
                          </span>
                        </div>
                      </div>
                    </button>

                    {hasMods && (
                      <div className="px-3.5 py-1.5 border-t border-[var(--tb-ln)]/60 flex items-center justify-between text-[11px] text-[var(--tb-mu)]">
                        <span>{item.printerStation}</span>
                        <button
                          type="button"
                          onClick={() => openCustomizer(item)}
                          className="inline-flex items-center gap-1 font-semibold hover:text-emerald-600 dark:hover:text-emerald-400 min-h-[30px]"
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                          <span>{isAr ? 'تخصيص وإضافات' : 'Customize / Note'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Desktop Ticket Rail */}
        <aside
          aria-label={t(locale, 'currentOrder')}
          className="hidden lg:block lg:col-span-5 xl:col-span-4 rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] lg:sticky lg:top-[76px] h-[calc(100vh-100px)] overflow-hidden"
        >
          {renderTicketContent()}
        </aside>
      </div>

      {/* Mobile Floating Cart Trigger */}
      <div className="lg:hidden fixed bottom-20 inset-x-4 z-30">
        <button
          type="button"
          onClick={() => setMobileCartOpen(true)}
          className="w-full min-h-[48px] px-4 rounded-2xl bg-emerald-600 text-white shadow-lg flex items-center justify-between font-semibold text-sm"
        >
          <span className="inline-flex items-center gap-2">
            <ShoppingBag className="h-4 w-4" />
            <span>
              {t(locale, 'currentOrder')} ({totals.itemCount})
            </span>
          </span>
          <span className="font-mono-num">{formatMoney(totals.total)}</span>
        </button>
      </div>

      {/* Mobile Ticket Sheet */}
      {mobileCartOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end bg-black/60">
          <div className="bg-[var(--tb-s1)] rounded-t-3xl h-[85vh] flex flex-col overflow-hidden">
            <div className="px-4 py-2 border-b border-[var(--tb-ln)] flex justify-end">
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                className="h-9 px-3 rounded-lg text-xs font-semibold text-[var(--tb-mu)]"
              >
                {isAr ? 'إغلاق' : 'Close'}
              </button>
            </div>
            <div className="flex-1 min-h-0">{renderTicketContent()}</div>
          </div>
        </div>
      )}

      {/* Item Modifier & Note Modal */}
      {customizingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modifier-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-6 shadow-xl max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="modifier-modal-title" className="text-lg font-bold">
                  {isAr ? customizingItem.nameAr : customizingItem.name}
                </h2>
                <p className="font-mono-num text-sm text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
                  {formatMoney(customizingItem.price)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomizingItem(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="h-9 w-9 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modifierGroups
              .filter((g) => customizingItem.modifierGroupIds.includes(g.id))
              .map((group) => (
                <fieldset key={group.id} className="space-y-2">
                  <legend className="text-xs font-bold text-[var(--tb-tx)] mb-1">
                    {isAr ? group.nameAr : group.name}{' '}
                    <span className="font-normal text-[var(--tb-mu)]">
                      · {group.required ? (isAr ? 'إجباري' : 'Required') : isAr ? 'اختياري' : 'Optional'}
                    </span>
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {group.options.map((opt) => {
                      const active = selectedModOptionIds.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleModifierOption(group, opt.id)}
                          className={`min-h-[44px] px-3 py-2 rounded-xl border text-start flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'border-emerald-500 bg-emerald-500/10 text-[var(--tb-tx)]'
                              : 'border-[var(--tb-ln)] hover:bg-[var(--tb-s2)]'
                          }`}
                        >
                          <span className="text-xs font-medium inline-flex items-center gap-2">
                            <span
                              className={`h-4 w-4 rounded flex items-center justify-center border ${
                                active
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'border-[var(--tb-ln)]'
                              }`}
                            >
                              {active && <Check className="h-3 w-3" />}
                            </span>
                            {isAr ? opt.nameAr : opt.name}
                          </span>
                          {opt.priceDelta > 0 && (
                            <span className="font-mono-num text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                              +{opt.priceDelta}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              ))}

            <div>
              <label htmlFor="item-kitchen-note" className="block text-xs font-semibold mb-1.5">
                {isAr ? 'ملاحظات للمطبخ' : 'Kitchen preparation note'}
              </label>
              <textarea
                id="item-kitchen-note"
                rows={2}
                value={customLineNote}
                onChange={(e) => setCustomLineNote(e.target.value)}
                placeholder={isAr ? 'مثال: بدون صوص، درجة التسوية...' : 'e.g. Well done, sauce on side...'}
                className="w-full px-3 py-2 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-sm"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--tb-ln)]">
              <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--tb-ln)] p-1">
                <button
                  type="button"
                  onClick={() => setCustomLineQty((q) => Math.max(1, q - 1))}
                  className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-[var(--tb-s2)]"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="font-mono-num text-sm font-bold w-6 text-center">
                  {customLineQty}
                </span>
                <button
                  type="button"
                  onClick={() => setCustomLineQty((q) => q + 1)}
                  className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-[var(--tb-s2)]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleConfirmCustomizer}
                className="px-5 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
              >
                {isAr ? 'إضافة للطلب' : 'Add to order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manager Approval Modal for Restricted Discounts */}
      {managerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="manager-approval-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-6 shadow-xl">
            <div className="flex items-center gap-2.5 mb-2">
              <Lock className="h-5 w-5 text-amber-500" />
              <h2 id="manager-approval-title" className="text-base font-bold">
                {isAr ? 'اعتماد المدير مطلوب' : 'Manager approval required'}
              </h2>
            </div>
            <p className="text-xs text-[var(--tb-mu)] mb-4">
              {isAr
                ? 'هذا الخصم أو الضيافة المجانية يتطلب إدخال رمز PIN الخاص بالمدير أو المشرف.'
                : 'Restricted discounts and 100% complimentary rules require a Shift Supervisor or Manager PIN.'}
            </p>
            <form onSubmit={handleConfirmManagerPin} className="space-y-4">
              <input
                type="password"
                inputMode="numeric"
                value={managerPin}
                onChange={(e) => {
                  setManagerPin(e.target.value);
                  setManagerPinError('');
                }}
                placeholder="Manager PIN (e.g. 1122)"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num"
              />
              {managerPinError && <p className="text-xs text-rose-500">{managerPinError}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setManagerModalOpen(false)}
                  className="px-4 min-h-[40px] rounded-xl border border-[var(--tb-ln)] text-xs font-semibold"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 min-h-[40px] rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                >
                  {isAr ? 'اعتماد' : 'Approve'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
