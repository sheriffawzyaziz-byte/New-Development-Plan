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
  UserPlus,
  Tag,
  Award,
} from 'lucide-react';
import type {
  CashierUser,
  Customer,
  CustomerTier,
  DiningTable,
  DiscountRule,
  FamilyCategory,
  Locale,
  MajorCategory,
  MenuItem,
  ModifierGroup,
  OrderLineItem,
  OrderType,
  PromoCode,
  RestaurantOrder,
  SelectedModifier,
  TillSession,
} from '../types/tallybox';
import {
  computeLineUnitTotal,
  computeLoyaltyPointsEarned,
  computeMaxRedeemablePoints,
  computeOrderTotals,
  formatMoney,
  requiresManagerApproval,
  roundMoney,
  validateAndApplyPromoCode,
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
  customers: Customer[];
  promoCodes: PromoCode[];
  preselectedTableId: string | null;
  addingToOrder: RestaurantOrder | null;
  onCancelAddToOrder: () => void;
  onOpenTillScreen: () => void;
  onQuickAddCustomer: (payload: {
    name: string;
    nameAr?: string;
    phone: string;
    tier: CustomerTier;
  }) => Customer;
  onSubmitOrder: (payload: {
    orderType: OrderType;
    tableId?: string;
    guestCount?: number;
    customerId?: string;
    customerName?: string;
    customerPhone?: string;
    customerTier?: CustomerTier;
    deliveryAddress?: string;
    notes?: string;
    discountId: string;
    discountName?: string;
    discountPercentage: number;
    promoCodeId?: string;
    promoCodeText?: string;
    promoDiscountAmount?: number;
    pointsRedeemed?: number;
    pointsDiscountAmount?: number;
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
  customers,
  promoCodes,
  preselectedTableId,
  addingToOrder,
  onCancelAddToOrder,
  onOpenTillScreen,
  onQuickAddCustomer,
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
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);

  // Quick-add customer modal state
  const [quickAddModalOpen, setQuickAddModalOpen] = useState(false);
  const [quickCustName, setQuickCustName] = useState('');
  const [quickCustNameAr, setQuickCustNameAr] = useState('');
  const [quickCustPhone, setQuickCustPhone] = useState('');
  const [quickCustTier, setQuickCustTier] = useState<CustomerTier>('bronze');
  const [quickCustError, setQuickCustError] = useState('');

  // Promo code & loyalty redemption state
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const [promoFeedback, setPromoFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [pointsToRedeemInput, setPointsToRedeemInput] = useState<string>('0');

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

  const selectedCustomer = useMemo(
    () => (selectedCustomerId ? customers.find((c) => c.id === selectedCustomerId) ?? null : null),
    [customers, selectedCustomerId]
  );

  const customerSearchMatches = useMemo(() => {
    const q = customerName.trim().toLowerCase();
    if (!q) return customers.slice(0, 4);
    return customers
      .filter((c) => {
        const hay = `${c.name} ${c.nameAr ?? ''} ${c.phone}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 5);
  }, [customers, customerName]);

  const activeDiscount = discounts.find((d) => d.id === selectedDiscountId) ?? discounts[0];
  const baseTotals = useMemo(
    () => computeOrderTotals(cartLines, activeDiscount?.percentage ?? 0, 0),
    [cartLines, activeDiscount]
  );

  const promoEvaluation = useMemo(() => {
    if (!appliedPromoCode) return null;
    const promoObj = promoCodes.find(
      (p) => p.code.toUpperCase() === appliedPromoCode.toUpperCase() && p.isActive
    );
    const res = validateAndApplyPromoCode(baseTotals.taxableAmount, appliedPromoCode, promoCodes);
    return {
      ...res,
      promoObj,
    };
  }, [appliedPromoCode, baseTotals.taxableAmount, promoCodes]);

  const appliedPromoDiscount = promoEvaluation?.isValid ? promoEvaluation.discountAmount : 0;

  const maxRedeemablePoints = useMemo(() => {
    if (!selectedCustomer) return 0;
    const preTaxRemaining = Math.max(0, baseTotals.taxableAmount - appliedPromoDiscount);
    return computeMaxRedeemablePoints(selectedCustomer.pointsBalance, preTaxRemaining);
  }, [selectedCustomer, baseTotals.taxableAmount, appliedPromoDiscount]);

  const parsedRedeemPts = Math.max(0, Math.floor(Number.parseInt(pointsToRedeemInput, 10) || 0));
  const effectivePointsRedeemed = selectedCustomer
    ? Math.min(parsedRedeemPts, maxRedeemablePoints)
    : 0;
  const pointsDiscountAmount = roundMoney(effectivePointsRedeemed); // 1 point = 1 EGP

  const totals = useMemo(
    () =>
      computeOrderTotals(
        cartLines,
        activeDiscount?.percentage ?? 0,
        roundMoney(appliedPromoDiscount + pointsDiscountAmount)
      ),
    [cartLines, activeDiscount, appliedPromoDiscount, pointsDiscountAmount]
  );

  const estimatedEarnedPoints = useMemo(() => {
    if (!selectedCustomer || totals.total <= 0) return 0;
    return computeLoyaltyPointsEarned(totals.total, selectedCustomer.tier);
  }, [selectedCustomer, totals.total]);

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

  const handleApplyPromo = () => {
    const cleaned = promoInput.trim().toUpperCase();
    if (!cleaned) {
      setPromoFeedback({
        ok: false,
        text: isAr ? 'أدخل كود الخصم أولاً' : 'Enter a promo code first',
      });
      return;
    }
    const res = validateAndApplyPromoCode(baseTotals.taxableAmount, cleaned, promoCodes);
    if (!res.isValid) {
      setAppliedPromoCode(null);
      setPromoFeedback({
        ok: false,
        text: isAr ? `الكود ${cleaned} غير صالح أو لم يبلغ الحد الأدنى` : res.message,
      });
      return;
    }
    setAppliedPromoCode(cleaned);
    setPromoFeedback({
      ok: true,
      text: isAr
        ? `تم تطبيق ${cleaned} (-${formatMoney(res.discountAmount)})`
        : `${cleaned} applied (-${formatMoney(res.discountAmount)})`,
    });
  };

  const handleClearPromo = () => {
    setAppliedPromoCode(null);
    setPromoInput('');
    setPromoFeedback(null);
  };

  const handleAttachCustomer = (cust: Customer) => {
    setSelectedCustomerId(cust.id);
    setCustomerName(cust.name);
    setCustomerDropdownOpen(false);
    setPointsToRedeemInput('0');
  };

  const handleDetachCustomer = () => {
    setSelectedCustomerId(null);
    setCustomerName('');
    setPointsToRedeemInput('0');
  };

  const handleSaveQuickCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCustName.trim() || !quickCustPhone.trim()) {
      setQuickCustError(
        isAr ? 'يرجى إدخال اسم العميل ورقم الهاتف' : 'Please enter guest name and phone number'
      );
      return;
    }
    const created = onQuickAddCustomer({
      name: quickCustName.trim(),
      nameAr: quickCustNameAr.trim() || undefined,
      phone: quickCustPhone.trim(),
      tier: quickCustTier,
    });
    handleAttachCustomer(created);
    setQuickAddModalOpen(false);
    setQuickCustName('');
    setQuickCustNameAr('');
    setQuickCustPhone('');
    setQuickCustTier('bronze');
    setQuickCustError('');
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
      customerId: selectedCustomer?.id,
      customerName: selectedCustomer ? selectedCustomer.name : customerName.trim() || undefined,
      customerPhone: selectedCustomer?.phone,
      customerTier: selectedCustomer?.tier,
      deliveryAddress: orderType === 'delivery' ? deliveryAddress.trim() || undefined : undefined,
      notes: orderNotes.trim() || undefined,
      discountId: activeDiscount.id,
      discountName: activeDiscount.percentage > 0 ? activeDiscount.name : undefined,
      discountPercentage: activeDiscount.percentage,
      promoCodeId: appliedPromoDiscount > 0 ? promoEvaluation?.promoObj?.id : undefined,
      promoCodeText: appliedPromoDiscount > 0 ? promoEvaluation?.promoObj?.code : undefined,
      promoDiscountAmount: appliedPromoDiscount > 0 ? appliedPromoDiscount : undefined,
      pointsRedeemed: effectivePointsRedeemed > 0 ? effectivePointsRedeemed : undefined,
      pointsDiscountAmount: pointsDiscountAmount > 0 ? pointsDiscountAmount : undefined,
      items: cartLines,
    });

    setCartLines([]);
    setSelectedCustomerId(null);
    setCustomerName('');
    setPromoInput('');
    setAppliedPromoCode(null);
    setPromoFeedback(null);
    setPointsToRedeemInput('0');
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

      {/* Scrollable Ticket Body: Order Context + Cart Lines */}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
        {/* Order Context Controls */}
        {!addingToOrder && (
          <div className="p-3.5 border-b border-[var(--tb-ln)] space-y-2.5 bg-[var(--tb-s2)]/40 shrink-0">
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
                  className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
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
                    className="w-full min-h-[38px] px-2.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-xs font-semibold"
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
                  <div className="flex items-center justify-between min-h-[38px] px-1.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)]">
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
                  className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-xs"
                />
              </div>
            )}

            {/* CRM Customer Lookup & Quick Add */}
            <div className="relative">
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="pos-customer-search" className="block text-[11px] font-medium text-[var(--tb-mu)]">
                  {t(locale, 'customerOptional')}
                </label>
                {!selectedCustomer && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickCustError('');
                      setQuickAddModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap"
                  >
                    <UserPlus className="h-3 w-3" />
                    <span>{t(locale, 'quickAddCustomer')}</span>
                  </button>
                )}
              </div>

              {selectedCustomer ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/8">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--tb-tx)] truncate">
                      {isAr ? selectedCustomer.nameAr || selectedCustomer.name : selectedCustomer.name}
                    </div>
                    <div className="text-[11px] text-[var(--tb-mu)] font-mono-num flex items-center gap-1.5">
                      <span>{selectedCustomer.phone}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize font-semibold text-emerald-600 dark:text-emerald-400">
                        {selectedCustomer.tier}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[var(--tb-tx)]">
                        {selectedCustomer.pointsBalance} {isAr ? 'نقطة' : 'pts'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleDetachCustomer}
                    aria-label={isAr ? 'إلغاء ربط العميل' : 'Detach customer'}
                    className="h-7 w-7 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:text-rose-500 hover:bg-rose-500/10 shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div>
                  <input
                    id="pos-customer-search"
                    type="text"
                    value={customerName}
                    onFocus={() => setCustomerDropdownOpen(true)}
                    onBlur={() => setTimeout(() => setCustomerDropdownOpen(false), 180)}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      setCustomerDropdownOpen(true);
                    }}
                    placeholder={t(locale, 'findCustomerPlaceholder')}
                    className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-xs"
                  />
                  {customerDropdownOpen && customerSearchMatches.length > 0 && (
                    <div
                      role="listbox"
                      aria-label={isAr ? 'نتائج البحث عن العملاء' : 'Customer matches'}
                      className="absolute z-20 inset-x-0 mt-1 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] shadow-xl divide-y divide-[var(--tb-ln)] max-h-48 overflow-y-auto"
                    >
                      {customerSearchMatches.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleAttachCustomer(c);
                          }}
                          className="w-full px-3 py-2 text-start hover:bg-[var(--tb-s2)] flex items-center justify-between gap-2 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--tb-tx)] truncate">
                              {isAr ? c.nameAr || c.name : c.name}
                            </div>
                            <div className="text-[11px] font-mono-num text-[var(--tb-mu)]">
                              {c.phone} · <span className="capitalize">{c.tier}</span>
                            </div>
                          </div>
                          <span className="font-mono-num text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                            {c.pointsBalance} {isAr ? 'نقطة' : 'pts'}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Discount Rule & Promo Code */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="pos-discount-select" className="block text-[11px] font-medium text-[var(--tb-mu)] mb-1">
                  {t(locale, 'discountType')}
                </label>
                <select
                  id="pos-discount-select"
                  value={selectedDiscountId}
                  onChange={(e) => handleSelectDiscount(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-xs font-medium"
                >
                  {discounts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {isAr ? d.nameAr : d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pos-promo-input" className="block text-[11px] font-medium text-[var(--tb-mu)] mb-1">
                  {t(locale, 'promoCodeLabel')}
                </label>
                {appliedPromoCode ? (
                  <div className="min-h-[38px] px-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-between gap-1.5">
                    <span className="font-mono-num text-xs font-bold text-emerald-700 dark:text-emerald-300 truncate">
                      {appliedPromoCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleClearPromo}
                      aria-label={t(locale, 'removePromo')}
                      className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline shrink-0"
                    >
                      {t(locale, 'removePromo')}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <input
                      id="pos-promo-input"
                      type="text"
                      value={promoInput}
                      onChange={(e) => {
                        setPromoInput(e.target.value.toUpperCase());
                        if (promoFeedback) setPromoFeedback(null);
                      }}
                      placeholder="WELCOME10"
                      className="w-full min-w-0 min-h-[38px] px-2.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] font-mono-num text-xs uppercase"
                    />
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      className="min-h-[38px] px-2.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] hover:bg-[var(--tb-s2)] text-xs font-semibold shrink-0"
                    >
                      {t(locale, 'applyPromo')}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {promoFeedback && (
              <div
                className={`text-[11px] font-medium flex items-center gap-1.5 ${
                  promoFeedback.ok && (!promoEvaluation || promoEvaluation.isValid)
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-500'
                }`}
              >
                <Tag className="h-3 w-3 shrink-0" />
                <span>
                  {appliedPromoCode && promoEvaluation && !promoEvaluation.isValid
                    ? promoEvaluation.message
                    : appliedPromoCode && promoEvaluation && promoEvaluation.isValid
                    ? isAr
                      ? `تم تطبيق ${appliedPromoCode} (-${formatMoney(appliedPromoDiscount)})`
                      : `${appliedPromoCode} applied (-${formatMoney(appliedPromoDiscount)})`
                    : promoFeedback.text}
                </span>
              </div>
            )}

            {/* Loyalty Points Redemption (when CRM customer has points & cart has items) */}
            {selectedCustomer && selectedCustomer.pointsBalance > 0 && cartLines.length > 0 && (
              <div className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[var(--tb-tx)] flex items-center gap-1.5">
                    <Award className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                    <span className="truncate">{t(locale, 'redeemPointsLabel')}</span>
                  </div>
                  <div className="text-[11px] text-[var(--tb-mu)] font-mono-num">
                    {isAr
                      ? `متاح: ${maxRedeemablePoints} نقطة · 1 نقطة = 1 EGP`
                      : `Max: ${maxRedeemablePoints} pts (1 pt = 1 EGP)`}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    id="pos-redeem-points"
                    type="number"
                    min={0}
                    max={maxRedeemablePoints}
                    value={effectivePointsRedeemed}
                    onChange={(e) => setPointsToRedeemInput(e.target.value)}
                    aria-label={t(locale, 'redeemPointsLabel')}
                    className="w-16 min-h-[34px] px-2 rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-xs font-bold text-center"
                  />
                  <button
                    type="button"
                    onClick={() => setPointsToRedeemInput(String(maxRedeemablePoints))}
                    className="min-h-[34px] px-2 rounded-lg border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-[11px] font-semibold"
                  >
                    {isAr ? 'أقصى' : 'Max'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Order Lines List */}
        <div className="flex-1 p-3.5 space-y-2.5">
          {cartLines.length === 0 ? (
            <div className="h-full min-h-[140px] flex flex-col items-center justify-center text-center px-4">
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
      </div>

      {/* Ticket Summary & Fire/Pay Actions */}
      <div className="p-4 border-t border-[var(--tb-ln)] bg-[var(--tb-s1)] space-y-3 shrink-0">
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
            {appliedPromoDiscount > 0 && (
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                <span>
                  {t(locale, 'promoCodeLabel')} ({appliedPromoCode})
                </span>
                <span className="font-mono-num">-{formatMoney(appliedPromoDiscount)}</span>
              </div>
            )}
            {pointsDiscountAmount > 0 && (
              <div className="flex justify-between text-amber-600 dark:text-amber-400">
                <span>
                  {isAr ? `استبدال (${effectivePointsRedeemed} نقطة)` : `Points (${effectivePointsRedeemed} pts)`}
                </span>
                <span className="font-mono-num">-{formatMoney(pointsDiscountAmount)}</span>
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
            {selectedCustomer && estimatedEarnedPoints > 0 && (
              <div className="flex justify-between text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                <span>{t(locale, 'estimatedPointsEarned')}</span>
                <span className="font-mono-num font-bold">
                  +{estimatedEarnedPoints} {isAr ? 'نقطة' : 'pts'}
                </span>
              </div>
            )}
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
      {/* Quick-Add Customer Modal */}
      {quickAddModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-add-customer-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <h2 id="quick-add-customer-title" className="text-base font-bold">
                  {t(locale, 'quickAddCustomer')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setQuickAddModalOpen(false)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickCustomer} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="quick-cust-name" className="block text-xs font-medium text-[var(--tb-mu)] mb-1">
                    {isAr ? 'الاسم (إنجليزي)' : 'Full name (EN)'}
                  </label>
                  <input
                    id="quick-cust-name"
                    type="text"
                    required
                    value={quickCustName}
                    onChange={(e) => {
                      setQuickCustName(e.target.value);
                      setQuickCustError('');
                    }}
                    placeholder="Hany Adel"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="quick-cust-name-ar" className="block text-xs font-medium text-[var(--tb-mu)] mb-1">
                    {isAr ? 'الاسم (عربي)' : 'Name (AR)'}
                  </label>
                  <input
                    id="quick-cust-name-ar"
                    type="text"
                    value={quickCustNameAr}
                    onChange={(e) => setQuickCustNameAr(e.target.value)}
                    placeholder="هاني عادل"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="quick-cust-phone" className="block text-xs font-medium text-[var(--tb-mu)] mb-1">
                    {isAr ? 'رقم الهاتف' : 'Phone number'}
                  </label>
                  <input
                    id="quick-cust-phone"
                    type="tel"
                    required
                    value={quickCustPhone}
                    onChange={(e) => {
                      setQuickCustPhone(e.target.value);
                      setQuickCustError('');
                    }}
                    placeholder="01009876543"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="quick-cust-tier" className="block text-xs font-medium text-[var(--tb-mu)] mb-1">
                    {isAr ? 'فئة العضوية' : 'Loyalty tier'}
                  </label>
                  <select
                    id="quick-cust-tier"
                    value={quickCustTier}
                    onChange={(e) => setQuickCustTier(e.target.value as CustomerTier)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs font-semibold"
                  >
                    <option value="bronze">{isAr ? 'برونزي (1.0x)' : 'Bronze (1.0x)'}</option>
                    <option value="silver">{isAr ? 'فضي (1.25x)' : 'Silver (1.25x)'}</option>
                    <option value="gold">{isAr ? 'ذهبي (1.5x)' : 'Gold (1.5x)'}</option>
                    <option value="platinum">{isAr ? 'بلاتيني (2.0x)' : 'Platinum (2.0x)'}</option>
                  </select>
                </div>
              </div>

              {quickCustError && <p className="text-xs text-rose-500">{quickCustError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQuickAddModalOpen(false)}
                  className="px-4 min-h-[40px] rounded-xl border border-[var(--tb-ln)] text-xs font-semibold"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  {isAr ? 'حفظ وربط بالطلب' : 'Save & attach'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
