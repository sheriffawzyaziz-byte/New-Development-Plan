export type Locale = 'en' | 'ar';
export type ThemeMode = 'dark' | 'light';
export type NavSectionId =
  | 'dashboard'
  | 'pos'
  | 'tables'
  | 'orders'
  | 'menu'
  | 'finance'
  | 'inventory'
  | 'crm'
  | 'staff'
  | 'django_kit';

export type OrderType = 'dine_in' | 'takeaway' | 'delivery';
export type OrderSource = 'pos' | 'qr';
export type KitchenItemStatus = 'pending' | 'queued' | 'preparing' | 'ready' | 'served' | 'voided';
export type OrderStatus =
  | 'draft'
  | 'queued'
  | 'preparing'
  | 'ready'
  | 'served'
  | 'paid'
  | 'voided'
  | 'returned';
export type PaymentMethod = 'cash' | 'card' | 'wallet';
export type PrinterStation = 'Hot Kitchen' | 'Barista Bar' | 'Pastry Station';
export type DigitalMenuTheme = 'obsidian' | 'stone' | 'bistro';

export interface StaffAttendanceRecord {
  id: string;
  staffId: string;
  staffName: string;
  branchId: string;
  clockInTime: string; // ISO or formatted
  clockOutTime?: string;
  totalHours?: number;
  status: 'clocked_in' | 'clocked_out';
  notes?: string;
}

export interface StaffMember {
  id: string;
  name: string;
  nameAr: string;
  role: 'Cashier' | 'Shift Supervisor' | 'Branch Manager' | 'Kitchen Chef' | 'Waiter';
  roleAr: string;
  pin: string;
  branchId: string;
  phone: string;
  hourlyRate: number;
  status: 'clocked_in' | 'clocked_out';
  lastClockIn?: string;
}


export type CustomerTier = 'bronze' | 'silver' | 'gold' | 'platinum';

export interface Customer {
  id: string;
  name: string;
  nameAr?: string;
  phone: string;
  email?: string;
  tier: CustomerTier;
  pointsBalance: number;
  totalSpend: number;
  ordersCount: number;
  notes?: string;
  joinedDate: string;
  favoriteItems?: string[];
  tags?: string[];
}

export interface PromoCode {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  discountType: 'percentage' | 'fixed_amount';
  discountValue: number;
  minOrderAmount?: number;
  maxDiscountAmount?: number;
  expiryDate: string;
  isActive: boolean;
  usageCount: number;
  maxUsage?: number;
}

export interface LoyaltyPointsTransaction {
  id: string;
  customerId: string;
  customerName: string;
  orderId?: string;
  type: 'earned' | 'redeemed' | 'adjusted';
  points: number;
  amountEGP?: number;
  createdAt: string;
  notes?: string;
}


export interface Branch {
  id: string;
  name: string;
  nameAr: string;
  code: string;
  city: string;
  currency: string;
  businessDate: string;
  dayStatus: 'open' | 'ready' | 'closed';
}

export interface CashierUser {
  id: string;
  name: string;
  role: 'Cashier' | 'Shift Supervisor' | 'Branch Manager';
  roleAr: string;
  pin: string;
  canApproveDiscounts: boolean;
  canOpenTill: boolean;
  canViewCosts: boolean;
}

export interface DiscountRule {
  id: string;
  name: string;
  nameAr: string;
  percentage: number;
  requiresManagerApproval: boolean;
  isComplimentary?: boolean;
}

export interface MajorCategory {
  id: string;
  name: string;
  nameAr: string;
  accentTone: string;
}

export interface FamilyCategory {
  id: string;
  majorCategoryId: string;
  name: string;
  nameAr: string;
  sortOrder: number;
}

export interface ModifierOption {
  id: string;
  name: string;
  nameAr: string;
  priceDelta: number;
  isActive: boolean;
}

export interface ModifierGroup {
  id: string;
  name: string;
  nameAr: string;
  required: boolean;
  multiSelect: boolean;
  options: ModifierOption[];
}

export interface RecipeIngredientLink {
  skuId: string;
  quantity: number;
}

export interface MenuItem {
  id: string;
  sku: string;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  familyCategoryId: string;
  price: number;
  printerStation: PrinterStation;
  modifierGroupIds: string[];
  recipe: RecipeIngredientLink[];
  isAvailable: boolean;
  isFeatured?: boolean;
  imageUrl?: string;
  isCombo?: boolean;
  comboItems?: string[];
  publishedInDigitalMenu: boolean;
  sortOrder: number;
}

export interface TableSection {
  id: string;
  branchId: string;
  name: string;
  nameAr: string;
  sortOrder: number;
}

export interface DiningTable {
  id: string;
  branchId: string;
  sectionId: string;
  name: string;
  capacity: number;
  qrCodeToken: string;
}

export interface SelectedModifier {
  optionId: string;
  name: string;
  nameAr: string;
  priceDelta: number;
}

export interface OrderLineItem {
  id: string;
  menuItemId: string;
  name: string;
  nameAr: string;
  unitPrice: number;
  quantity: number;
  modifiers: SelectedModifier[];
  note: string;
  status: KitchenItemStatus;
  printerStation: PrinterStation;
}

export interface KitchenPrinterJob {
  id: string;
  station: PrinterStation;
  status: 'printed' | 'failed' | 'queued';
  printedAt: string;
}

export interface PaymentRecord {
  id: string;
  checkId?: string;
  method: PaymentMethod;
  amount: number;
  tendered?: number;
  changeDue?: number;
  paidAt: string;
}

export type SplitMethod = 'equal' | 'percentage' | 'items';

export interface SplitCheck {
  id: string;
  label: string;
  splitMethod: SplitMethod;
  percentage?: number;
  assignedItemIds: string[];
  amountDue: number;
}

export interface RestaurantOrder {
  id: string;
  orderNumber: string;
  invoiceNumber?: string;
  branchId: string;
  source: OrderSource;
  orderType: OrderType;
  status: OrderStatus;
  tableId?: string;
  tableName?: string;
  guestCount?: number;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  customerTier?: CustomerTier;
  deliveryAddress?: string;
  notes?: string;
  discountId?: string;
  discountName?: string;
  discountPercentage: number;
  discountApprovedBy?: string;
  promoCodeId?: string;
  promoCodeText?: string;
  promoDiscountAmount?: number;
  pointsRedeemed?: number;
  pointsDiscountAmount?: number;
  pointsEarned?: number;
  waiterName: string;
  createdAt: string; // ISO timestamp
  returnedAt?: string;
  returnReason?: string;
  returnMethod?: PaymentMethod;
  returnApprovedBy?: string;
  items: OrderLineItem[];
  splitChecks?: SplitCheck[];
  payments: PaymentRecord[];
  printerJobs: KitchenPrinterJob[];
  guestCheckPrinted: boolean;
  receiptPrinted: boolean;
}


export interface TillOperation {
  id: string;
  type: 'pay_in' | 'pay_out' | 'cash_drop' | 'drawer_open';
  amount: number;
  notes: string;
  createdAt: string;
  createdBy: string;
}

export interface TillSession {
  id: string;
  branchId: string;
  cashboxName: string;
  openedBy: string;
  openedAt: string;
  closedAt?: string;
  businessDate: string;
  status: 'open' | 'closed';
  openingAmount: number;
  cashSales: number;
  cashRefunds: number;
  countedClosingAmount?: number;
  operations: TillOperation[];
}

export interface RawMaterialSku {
  id: string;
  branchId: string;
  code: string;
  name: string;
  nameAr: string;
  category: string;
  unit: 'kg' | 'g' | 'L' | 'ml' | 'pcs';
  balance: number;
  minStock: number;
  wacCost: number;
  supplierName: string;
}

export interface PurchaseOrderItem {
  skuId: string;
  skuCode?: string;
  skuName: string;
  skuNameAr?: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  branchId: string;
  supplierName: string;
  status: 'draft' | 'ordered' | 'received';
  expectedDate: string;
  totalAmount: number;
  itemsCount: number;
  items?: PurchaseOrderItem[];
  notes?: string;
  receivedAt?: string;
}

export interface StocktakeItemVariance {
  skuId: string;
  skuCode: string;
  name: string;
  nameAr: string;
  unit: string;
  bookBalance: number;
  countedBalance: number;
  varianceQty: number;
  varianceValue: number;
  wacCost: number;
  status: 'balanced' | 'over' | 'short';
}

export interface StocktakeSession {
  id: string;
  sessionNumber: string;
  branchId: string;
  createdAt: string;
  auditorName: string;
  notes?: string;
  totalVarianceValue: number;
  shortCount: number;
  overCount: number;
  balancedCount: number;
  items: StocktakeItemVariance[];
}

export type WasteReason = 'expired' | 'prep_error' | 'spillage' | 'quality_inspection';

export interface WasteRecord {
  id: string;
  branchId: string;
  skuId: string;
  skuName: string;
  skuNameAr: string;
  quantity: number;
  unit: string;
  unitCost: number;
  totalLoss: number;
  reason: WasteReason;
  notes?: string;
  recordedAt: string;
  recordedBy: string;
}

