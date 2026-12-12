import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  ChevronRight,
  Download,
  Gift,
  History,
  Phone,
  Plus,
  Search,
  Tag,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  Customer,
  CustomerTier,
  Locale,
  LoyaltyPointsTransaction,
  PromoCode,
  RestaurantOrder,
} from '../types/tallybox';
import { formatMoney, roundMoney, validateAndApplyPromoCode } from '../lib/tallyboxEngine';

interface CrmLoyaltyViewProps {
  locale: Locale;
  activeBranchId: string;
  customers: Customer[];
  promoCodes: PromoCode[];
  loyaltyTransactions: LoyaltyPointsTransaction[];
  orders: RestaurantOrder[];
  onAddCustomer: (customerPayload: Omit<Customer, 'id' | 'joinedDate' | 'pointsBalance' | 'totalSpend' | 'ordersCount'>) => void;
  onAddPromoCode: (promoPayload: Omit<PromoCode, 'id' | 'usageCount' | 'isActive'>) => void;
  onTogglePromoActive: (promoId: string) => void;
  onAdjustLoyaltyPoints: (customerId: string, pointsDelta: number, notes: string) => void;
}

export const CrmLoyaltyView: React.FC<CrmLoyaltyViewProps> = ({
  locale,
  activeBranchId,
  customers,
  promoCodes,
  loyaltyTransactions,
  orders,
  onAddCustomer,
  onAddPromoCode,
  onTogglePromoActive,
  onAdjustLoyaltyPoints,
}) => {
  const isAr = locale === 'ar';
  const [activeTab, setActiveTab] = useState<'customers' | 'promos' | 'transactions'>('customers');

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // TAB 1: CUSTOMERS CRM STATE
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTierFilter, setSelectedTierFilter] = useState<CustomerTier | 'all'>('all');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);

  // New Customer Form State
  const [newName, setNewName] = useState('');
  const [newNameAr, setNewNameAr] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newTier, setNewTier] = useState<CustomerTier>('bronze');
  const [newNotes, setNewNotes] = useState('');

  // Points adjustment modal
  const [adjustingCust, setAdjustingCust] = useState<Customer | null>(null);
  const [adjustPtsInput, setAdjustPtsInput] = useState('50');
  const [adjustNotesInput, setAdjustNotesInput] = useState('');

  // TAB 2: PROMO CODES STATE
  const [showAddPromoModal, setShowAddPromoModal] = useState(false);
  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoName, setNewPromoName] = useState('');
  const [newPromoNameAr, setNewPromoNameAr] = useState('');
  const [newPromoType, setNewPromoType] = useState<'percentage' | 'fixed_amount'>('percentage');
  const [newPromoVal, setNewPromoVal] = useState('15');
  const [newPromoMinSpend, setNewPromoMinSpend] = useState('200');
  const [newPromoExpiry, setNewPromoExpiry] = useState('2026-12-31');

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((c) => {
      if (selectedTierFilter !== 'all' && c.tier !== selectedTierFilter) return false;
      if (q) {
        const hay = `${c.name} ${c.nameAr ?? ''} ${c.phone} ${c.email ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [customers, selectedTierFilter, searchQuery]);

  const totalPointsCirculating = useMemo(
    () => customers.reduce((sum, c) => sum + c.pointsBalance, 0),
    [customers]
  );

  const totalCrmSpend = useMemo(
    () => roundMoney(customers.reduce((sum, c) => sum + c.totalSpend, 0)),
    [customers]
  );

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim()) {
      alert(isAr ? 'يرجى إدخال اسم العميل ورقم الهاتف' : 'Please provide customer name and phone');
      return;
    }
    onAddCustomer({
      name: newName.trim(),
      nameAr: newNameAr.trim() || undefined,
      phone: newPhone.trim(),
      email: newEmail.trim() || undefined,
      tier: newTier,
      notes: newNotes.trim() || undefined,
      tags: ['New Member'],
    });
    setShowAddCustomerModal(false);
    setNewName('');
    setNewNameAr('');
    setNewPhone('');
    setNewEmail('');
    setNewNotes('');
    showToast(isAr ? 'تم إضافة العميل بنجاح ونظامه للولاء' : 'Customer created and enrolled in loyalty');
  };

  const handleSavePromoCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPromoCode.trim() || !newPromoName.trim()) {
      alert(isAr ? 'يرجى إدخال كود الخصم والاسم' : 'Please provide promo code and name');
      return;
    }
    const val = Number.parseFloat(newPromoVal);
    const minSpend = Number.parseFloat(newPromoMinSpend);
    if (!Number.isFinite(val) || val <= 0) {
      alert(isAr ? 'قيمة الخصم غير صحيحة' : 'Invalid discount value');
      return;
    }

    onAddPromoCode({
      code: newPromoCode.trim().toUpperCase(),
      name: newPromoName.trim(),
      nameAr: newPromoNameAr.trim() || newPromoName.trim(),
      discountType: newPromoType,
      discountValue: val,
      minOrderAmount: Number.isFinite(minSpend) ? minSpend : undefined,
      expiryDate: newPromoExpiry,
    });

    setShowAddPromoModal(false);
    setNewPromoCode('');
    setNewPromoName('');
    setNewPromoNameAr('');
    showToast(isAr ? 'تم إنشاء قسيمة الخصم بنجاح' : 'Promo code created successfully');
  };

  const handleCommitPointsAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingCust) return;
    const pts = Number.parseInt(adjustPtsInput, 10);
    if (!Number.isFinite(pts) || pts === 0) return;
    onAdjustLoyaltyPoints(
      adjustingCust.id,
      pts,
      adjustNotesInput.trim() || (isAr ? 'تعديل يدوي بواسطة الكاشير' : 'Manual cashier adjustment')
    );
    setAdjustingCust(null);
    setAdjustPtsInput('50');
    setAdjustNotesInput('');
    showToast(isAr ? 'تم تحديث رصيد نقاط العميل بنجاح' : 'Customer loyalty points updated');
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

      {/* Header and Workspace Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {isAr ? 'إدارة العملاء وولاء الضيوف (CRM)' : 'Customer CRM & Loyalty Program'}
          </h1>
          <p className="mt-1 text-xs text-[var(--tb-mu)]">
            {customers.length} {isAr ? 'عميل مسجل' : 'active members'} ·{' '}
            <span className="font-mono-num font-semibold text-[var(--tb-tx)]">
              {totalPointsCirculating.toLocaleString()} {isAr ? 'نقطة ولاء متداولة' : 'loyalty points circulating'}
            </span>{' '}
            · {isAr ? 'إجمالي إنفاق أعضاء الولاء:' : 'CRM Total Spend:'}{' '}
            <span className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
              {formatMoney(totalCrmSpend)}
            </span>
          </p>
        </div>

        {/* 3 Tabs */}
        <div className="inline-flex items-center p-1 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)]">
          <button
            type="button"
            onClick={() => setActiveTab('customers')}
            className={`px-3.5 min-h-[38px] rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              activeTab === 'customers'
                ? 'bg-emerald-600 text-white'
                : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>{isAr ? 'قاعدة بيانات العملاء' : 'Customer Directory'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('promos')}
            className={`px-3.5 min-h-[38px] rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              activeTab === 'promos'
                ? 'bg-emerald-600 text-white'
                : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            <span>{isAr ? 'العروض وقسائم الخصم' : 'Promo Codes & Offers'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('transactions')}
            className={`px-3.5 min-h-[38px] rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              activeTab === 'transactions'
                ? 'bg-emerald-600 text-white'
                : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>{isAr ? 'سجل نقاط الولاء' : 'Points Ledger'}</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: CUSTOMER DIRECTORY & TIER MANAGEMENT */}
      {/* ========================================================================= */}
      {activeTab === 'customers' && (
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
                      ? 'ابحث باسم العميل، رقم الهاتف، أو البريد الإلكتروني...'
                      : 'Search guest name, phone, or email...'
                  }
                  className="w-full min-h-[42px] ps-10 pe-4 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-sm"
                />
              </div>

              <select
                value={selectedTierFilter}
                onChange={(e) => setSelectedTierFilter(e.target.value as any)}
                className="min-h-[42px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-xs font-medium"
              >
                <option value="all">{isAr ? 'جميع المستويات (Tiers)' : 'All Tiers'}</option>
                <option value="bronze">{isAr ? 'برونزي (Bronze)' : 'Bronze'}</option>
                <option value="silver">{isAr ? 'فضي (Silver)' : 'Silver'}</option>
                <option value="gold">{isAr ? 'ذهبي (Gold 1.5x)' : 'Gold (1.5x)'}</option>
                <option value="platinum">{isAr ? 'بلاتيني (Platinum 2x)' : 'Platinum (2x)'}</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setShowAddCustomerModal(true)}
              className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'إضافة عميل جديد' : 'New Customer'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCustomers.map((cust) => {
              const tierBadgeColor =
                cust.tier === 'platinum'
                  ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30'
                  : cust.tier === 'gold'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                  : cust.tier === 'silver'
                  ? 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30'
                  : 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30';

              return (
                <div
                  key={cust.id}
                  className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-5 space-y-4 hover:border-emerald-500/50 transition-colors shadow-xs flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <h2 className="text-base font-bold text-[var(--tb-tx)]">
                          {isAr ? cust.nameAr ?? cust.name : cust.name}
                        </h2>
                        <div className="text-xs text-[var(--tb-mu)] font-mono-num flex items-center gap-1.5 mt-0.5">
                          <Phone className="h-3 w-3" />
                          <span>{cust.phone}</span>
                        </div>
                      </div>

                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border ${tierBadgeColor}`}>
                        {cust.tier}
                      </span>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-[var(--tb-s2)]/60 text-center">
                      <div>
                        <span className="text-[10px] text-[var(--tb-mu)] uppercase block">{isAr ? 'النقاط' : 'Points'}</span>
                        <strong className="text-sm font-mono-num text-emerald-600 dark:text-emerald-400">
                          {cust.pointsBalance}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--tb-mu)] uppercase block">{isAr ? 'الطلبات' : 'Orders'}</span>
                        <strong className="text-sm font-mono-num">{cust.ordersCount}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--tb-mu)] uppercase block">{isAr ? 'الإنفاق' : 'Spend'}</span>
                        <strong className="text-xs font-mono-num">{formatMoney(cust.totalSpend, '')}</strong>
                      </div>
                    </div>

                    {cust.tags && cust.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {cust.tags.map((tag, idx) => (
                          <span key={idx} className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[var(--tb-s2)] text-[var(--tb-mu)]">
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[var(--tb-ln)]">
                    <button
                      type="button"
                      onClick={() => setSelectedCustomer(cust)}
                      className="min-h-[34px] px-3 rounded-lg border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <span>{isAr ? 'الملف والتاريخ' : 'View Profile'}</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAdjustingCust(cust);
                        setAdjustPtsInput('50');
                        setAdjustNotesInput('');
                      }}
                      className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Gift className="h-3.5 w-3.5" />
                      <span>{isAr ? 'إدارة النقاط' : 'Adjust Points'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Customer Details Modal */}
          {selectedCustomer && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-lg rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-6 shadow-2xl space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-lg font-bold">
                      {isAr ? selectedCustomer.nameAr ?? selectedCustomer.name : selectedCustomer.name}
                    </h2>
                    <p className="text-xs text-[var(--tb-mu)] font-mono-num">
                      {selectedCustomer.phone} {selectedCustomer.email && `· ${selectedCustomer.email}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(null)}
                    className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-3 p-4 rounded-xl bg-[var(--tb-s2)] text-center">
                  <div>
                    <span className="text-xs text-[var(--tb-mu)] block">{isAr ? 'مستوى العضوية' : 'Tier'}</span>
                    <strong className="text-sm uppercase text-emerald-600 dark:text-emerald-400 font-bold">
                      {selectedCustomer.tier}
                    </strong>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--tb-mu)] block">{isAr ? 'رصيد النقاط' : 'Points'}</span>
                    <strong className="text-sm font-mono-num">{selectedCustomer.pointsBalance} pts</strong>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--tb-mu)] block">{isAr ? 'إجمالي الإنفاق' : 'Total Spend'}</span>
                    <strong className="text-xs font-mono-num">{formatMoney(selectedCustomer.totalSpend)}</strong>
                  </div>
                </div>

                {selectedCustomer.notes && (
                  <p className="text-xs text-[var(--tb-mu)] bg-[var(--tb-s2)] p-3 rounded-xl">
                    <strong>{isAr ? 'ملاحظات الكاشير والمفضلة:' : 'Notes & Preferences:'}</strong> {selectedCustomer.notes}
                  </p>
                )}

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[var(--tb-mu)] uppercase tracking-wider">
                    {isAr ? 'أحدث طلبات العميل' : 'Recent Orders & Activity'}
                  </h3>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {orders
                      .filter((o) => o.customerId === selectedCustomer.id || o.customerPhone === selectedCustomer.phone)
                      .slice(0, 5)
                      .map((ord) => (
                        <div key={ord.id} className="p-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] flex items-center justify-between text-xs">
                          <div>
                            <strong className="font-mono-num">{ord.orderNumber}</strong>
                            <span className="text-[var(--tb-mu)] ms-2">{ord.createdAt.slice(0, 16).replace('T', ' ')}</span>
                          </div>
                          <span className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
                            {formatMoney(ord.payments.reduce((s, p) => s + p.amount, 0))}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const cust = selectedCustomer;
                      setSelectedCustomer(null);
                      setAdjustingCust(cust);
                      setAdjustPtsInput('50');
                    }}
                    className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    {isAr ? 'إدارة نقاط الولاء' : 'Adjust Loyalty Points'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(null)}
                    className="min-h-[38px] px-4 rounded-xl border border-[var(--tb-ln)] text-xs font-semibold"
                  >
                    {isAr ? 'إغلاق' : 'Close'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Add New Customer Modal */}
          {showAddCustomerModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-md rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-6 shadow-2xl space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-base font-bold">
                      {isAr ? 'تسجيل عميل جديد في برنامج الولاء' : 'Register New Member'}
                    </h2>
                    <p className="text-xs text-[var(--tb-mu)] mt-0.5">
                      {isAr ? 'انضمام فوري لمستوى العضوية البرونزي' : 'Enrolls guest into Bronze loyalty tier.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddCustomerModal(false)}
                    className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveCustomer} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {isAr ? 'اسم العميل (إنجليزي)' : 'Customer Name'}
                    </label>
                    <input
                      type="text"
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g. Karim Nabil"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {isAr ? 'اسم العميل (عربي - اختياري)' : 'Arabic Name (optional)'}
                    </label>
                    <input
                      type="text"
                      value={newNameAr}
                      onChange={(e) => setNewNameAr(e.target.value)}
                      placeholder="مثال: كريم نبيل"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {isAr ? 'رقم الهاتف المحمول' : 'Phone Number'}
                    </label>
                    <input
                      type="tel"
                      required
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="010XXXXXXXX"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {isAr ? 'البريد الإلكتروني' : 'Email Address'}
                    </label>
                    <input
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="guest@example.com"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {isAr ? 'ملاحظات وتفضيلات' : 'Preferences & Notes'}
                    </label>
                    <textarea
                      rows={2}
                      value={newNotes}
                      onChange={(e) => setNewNotes(e.target.value)}
                      placeholder={isAr ? 'أطباق مفضلة، الحساسية...' : 'Allergies, seating preference...'}
                      className="w-full p-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs resize-none"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddCustomerModal(false)}
                      className="min-h-[40px] px-4 rounded-xl border border-[var(--tb-ln)] text-xs font-semibold"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      className="min-h-[40px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      {isAr ? 'حفظ وتسجيل العميل' : 'Save & Register Member'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Adjust Points Modal */}
          {adjustingCust && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-md rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-6 shadow-2xl space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-base font-bold">
                      {isAr ? 'تعديل نقاط الولاء' : 'Adjust Loyalty Points'}
                    </h2>
                    <p className="text-xs text-[var(--tb-mu)] font-mono-num mt-0.5">
                      {adjustingCust.name} · {isAr ? 'الرصيد الحالي:' : 'Current balance:'} {adjustingCust.pointsBalance} pts
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAdjustingCust(null)}
                    className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form onSubmit={handleCommitPointsAdjustment} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {isAr ? 'عدد النقاط (+ للإضافة، - للاستبدال)' : 'Points Delta (+ add, - redeem)'}
                    </label>
                    <input
                      type="number"
                      required
                      value={adjustPtsInput}
                      onChange={(e) => setAdjustPtsInput(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-base font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {isAr ? 'سبب أو ملاحظة التعديل' : 'Adjustment Notes'}
                    </label>
                    <input
                      type="text"
                      required
                      value={adjustNotesInput}
                      onChange={(e) => setAdjustNotesInput(e.target.value)}
                      placeholder={isAr ? 'مثال: تعويض تأخير الطلب' : 'e.g. Birthday gift bonus'}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setAdjustingCust(null)}
                      className="min-h-[40px] px-4 rounded-xl border border-[var(--tb-ln)] text-xs font-semibold"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      className="min-h-[40px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      {isAr ? 'تأكيد وحفظ النقاط' : 'Confirm Points Adjustment'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: PROMO CODES & OFFERS (العروض وقسائم الخصم) */}
      {/* ========================================================================= */}
      {activeTab === 'promos' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">
              {isAr ? 'قسائم التخفيض وأكواد العروض النشطة' : 'Active Promo Codes & Discounts'}
            </h2>

            <button
              type="button"
              onClick={() => setShowAddPromoModal(true)}
              className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'إنشاء كود خصم جديد' : 'New Promo Code'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {promoCodes.map((promo) => (
              <div
                key={promo.id}
                className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-5 space-y-3 shadow-xs flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="font-mono-num font-bold text-base px-3 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 tracking-wider">
                        {promo.code}
                      </span>
                      <h3 className="text-sm font-semibold mt-2">
                        {isAr ? promo.nameAr : promo.name}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => onTogglePromoActive(promo.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        promo.isActive
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {promo.isActive ? (isAr ? 'نشط' : 'Active') : (isAr ? 'موقف' : 'Inactive')}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-[var(--tb-s2)]/60 text-xs font-mono-num text-center">
                    <div>
                      <span className="text-[10px] text-[var(--tb-mu)] uppercase block">{isAr ? 'قيمة الخصم' : 'Discount'}</span>
                      <strong className="text-emerald-600 dark:text-emerald-400 font-bold">
                        {promo.discountType === 'percentage' ? `${promo.discountValue}%` : `${promo.discountValue} EGP`}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--tb-mu)] uppercase block">{isAr ? 'الحد الأدنى' : 'Min Spend'}</span>
                      <strong>{promo.minOrderAmount ? `${promo.minOrderAmount} EGP` : 'None'}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--tb-mu)] uppercase block">{isAr ? 'مرات الاستخدام' : 'Usage'}</span>
                      <strong>{promo.usageCount}</strong>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[var(--tb-ln)] text-xs text-[var(--tb-mu)] font-mono-num">
                  <span>{isAr ? 'صالح حتى:' : 'Expires:'} {promo.expiryDate}</span>
                  <button
                    type="button"
                    onClick={() => onTogglePromoActive(promo.id)}
                    className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline"
                  >
                    {promo.isActive ? (isAr ? 'إيقاف الكود' : 'Deactivate') : (isAr ? 'تفعيل الكود' : 'Activate')}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* New Promo Code Modal */}
          {showAddPromoModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-md rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-6 shadow-2xl space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-base font-bold">
                      {isAr ? 'إنشاء كود خصم أو قسيمة جديدة' : 'Create New Promo Code'}
                    </h2>
                    <p className="text-xs text-[var(--tb-mu)] mt-0.5">
                      {isAr ? 'تطبيق تلقائي عند تحصيل الحساب في نقطة البيع' : 'Applied during POS order checkout.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddPromoModal(false)}
                    className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form onSubmit={handleSavePromoCode} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {isAr ? 'رمز الكود (مثال: SUMMER20)' : 'Promo Code (e.g. SUMMER20)'}
                    </label>
                    <input
                      type="text"
                      required
                      value={newPromoCode}
                      onChange={(e) => setNewPromoCode(e.target.value)}
                      placeholder="SUMMER20"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num uppercase font-bold text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {isAr ? 'اسم العرض (إنجليزي)' : 'Promo Name'}
                    </label>
                    <input
                      type="text"
                      required
                      value={newPromoName}
                      onChange={(e) => setNewPromoName(e.target.value)}
                      placeholder="Summer 20% Off"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {isAr ? 'اسم العرض (عربي)' : 'Arabic Name'}
                    </label>
                    <input
                      type="text"
                      value={newPromoNameAr}
                      onChange={(e) => setNewPromoNameAr(e.target.value)}
                      placeholder="خصم الصيف ٢٠٪"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {isAr ? 'نوع الخصم' : 'Discount Type'}
                      </label>
                      <select
                        value={newPromoType}
                        onChange={(e) => setNewPromoType(e.target.value as any)}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs"
                      >
                        <option value="percentage">{isAr ? 'نسبة مئوية (%)' : 'Percentage (%)'}</option>
                        <option value="fixed_amount">{isAr ? 'مبلغ ثابت (EGP)' : 'Fixed Amount (EGP)'}</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {isAr ? 'قيمة الخصم' : 'Discount Value'}
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        required
                        value={newPromoVal}
                        onChange={(e) => setNewPromoVal(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-xs font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {isAr ? 'الحد الأدنى للطلب (EGP)' : 'Min Order (EGP)'}
                      </label>
                      <input
                        type="number"
                        value={newPromoMinSpend}
                        onChange={(e) => setNewPromoMinSpend(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {isAr ? 'تاريخ انتهاء الصلاحية' : 'Expiry Date'}
                      </label>
                      <input
                        type="date"
                        required
                        value={newPromoExpiry}
                        onChange={(e) => setNewPromoExpiry(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddPromoModal(false)}
                      className="min-h-[40px] px-4 rounded-xl border border-[var(--tb-ln)] text-xs font-semibold"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      className="min-h-[40px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      {isAr ? 'حفظ وإصدار الكود' : 'Save & Publish Promo'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: POINTS LEDGER (سجل نقاط الولاء) */}
      {/* ========================================================================= */}
      {activeTab === 'transactions' && (
        <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--tb-s2)]/60 text-xs text-[var(--tb-mu)]">
                <tr>
                  <th className="text-start font-semibold px-5 py-3">
                    {isAr ? 'التاريخ والوقت' : 'Timestamp'}
                  </th>
                  <th className="text-start font-semibold px-4 py-3">
                    {isAr ? 'العميل' : 'Customer'}
                  </th>
                  <th className="text-start font-semibold px-4 py-3">
                    {isAr ? 'نوع المعاملة' : 'Transaction Type'}
                  </th>
                  <th className="text-end font-semibold px-4 py-3">
                    {isAr ? 'النقاط' : 'Points'}
                  </th>
                  <th className="text-start font-semibold px-5 py-3">
                    {isAr ? 'ملاحظات' : 'Notes'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--tb-ln)]">
                {loyaltyTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-sm text-[var(--tb-mu)]">
                      {isAr ? 'لا توجد معاملات نقاط مسجلة' : 'No loyalty point transactions recorded.'}
                    </td>
                  </tr>
                ) : (
                  loyaltyTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[var(--tb-s2)]/40 transition-colors">
                      <td className="px-5 py-3.5 font-mono-num text-xs text-[var(--tb-mu)]">
                        {tx.createdAt.slice(0, 16).replace('T', ' ')}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-sm">
                        {tx.customerName}
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <span
                          className={`inline-block px-2.5 py-1 rounded font-semibold uppercase tracking-wider ${
                            tx.type === 'earned'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                              : tx.type === 'redeemed'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                              : 'bg-slate-500/15 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {tx.type === 'earned'
                            ? isAr ? 'اكتساب نقاط' : 'Earned'
                            : tx.type === 'redeemed'
                            ? isAr ? 'استبدال نقاط' : 'Redeemed'
                            : isAr ? 'تعديل إداري' : 'Adjusted'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-end font-mono-num font-bold text-sm">
                        <span
                          className={
                            tx.points > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }
                        >
                          {tx.points > 0 ? `+${tx.points}` : tx.points} pts
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[var(--tb-mu)]">
                        {tx.notes ?? '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
