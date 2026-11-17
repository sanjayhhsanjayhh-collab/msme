export type UserRole = 'USER' | 'ADMIN';
export type AccountStatus = 'ACTIVE' | 'SUSPENDED';

export type InvoiceStatus = 'DRAFT' | 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE';
export type ExpenseCategory =
  | 'RENT'
  | 'SALARY'
  | 'ELECTRICITY'
  | 'RAW_MATERIALS'
  | 'TRANSPORT'
  | 'EQUIPMENT'
  | 'MARKETING'
  | 'UTILITIES'
  | 'OTHER';

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type TaskStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE';
export type SupplierMatchStatus =
  | 'MATCHED'
  | 'MISMATCH'
  | 'MISSING_IN_PURCHASE'
  | 'MISSING_IN_SUPPLIER'
  | 'RESOLVED';

export interface User {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  status: AccountStatus;
  emailNotifications?: boolean;
  deadlineReminders?: boolean;
  overdueAlerts?: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
}

export interface Business {
  id: string;
  ownerId: string;
  name: string;
  businessType: string;
  address: string;
  gstin: string | null;
  state: string;
  categoryId: string | null;
  categoryName: string;
  financialYearStartMonth: number;
}

export interface Capabilities {
  aiConfigured: boolean;
  aiProvider: string;
  ocrProvider: string;
  emailConfigured: boolean;
}

export interface BusinessCategory {
  id: string;
  name: string;
  description: string | null;
  isActive?: boolean;
  _count?: { businesses: number };
}

export interface InvoiceItem {
  id?: string;
  description: string;
  quantity: number;
  unitPrice: number;
  taxableValue?: number;
  taxRate: number;
  taxAmount?: number;
  lineTotal?: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  customerName: string;
  customerGstin: string | null;
  customerAddress: string;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: InvoiceStatus;
  notes: string | null;
  sourceType: 'MANUAL' | 'OCR_REVIEWED';
  documentId: string | null;
  document?: {
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  } | null;
  items: InvoiceItem[];
  createdAt: string;
}

export interface ExtractedInvoiceDraft {
  invoiceNumber: string | null;
  invoiceDate: string | null;
  dueDate: string | null;
  supplierName: string | null;
  supplierGstin: string | null;
  customerName: string | null;
  customerGstin: string | null;
  taxableAmount: number | null;
  taxAmount: number | null;
  totalAmount: number | null;
  lineItems: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    taxRate: number;
  }>;
  confidenceByField: Record<string, 'high' | 'medium' | 'low' | 'missing'>;
  uncertainFields: string[];
  requiresReview: boolean;
  aiConfigured: boolean;
  extractionMode: string;
  configMessage: string;
}

export interface Expense {
  id: string;
  title: string;
  vendorName: string | null;
  expenseDate: string;
  category: ExpenseCategory;
  amount: number;
  taxAmount: number;
  notes: string | null;
  documentId: string | null;
  document?: {
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  } | null;
}

export interface ComplianceRule {
  id: string;
  title: string;
  category: string;
  description: string;
  frequency: string;
  defaultDueDay: number | null;
  applicableTo: string;
  sourceName: string;
  sourceUrl: string | null;
  lastUpdatedDate: string;
  disclaimer: string;
  isActive: boolean;
}

export interface ComplianceTask {
  id: string;
  title: string;
  description: string | null;
  category: string;
  dueDate: string;
  priority: TaskPriority;
  status: TaskStatus;
  notes: string | null;
  ruleId: string | null;
  completedAt: string | null;
  rule?: {
    id: string;
    title: string;
    sourceName: string;
    lastUpdatedDate: string;
  } | null;
}

export interface SupplierRecord {
  id: string;
  invoiceNumber: string;
  supplierName: string;
  supplierGstin: string | null;
  invoiceDate: string;
  taxableValue: number;
  taxAmount: number;
  totalAmount: number;
  purchaseInvoiceNumber: string | null;
  purchaseSupplierGstin: string | null;
  purchaseInvoiceDate: string | null;
  purchaseTaxableValue: number | null;
  purchaseTaxAmount: number | null;
  matchStatus: SupplierMatchStatus;
  discrepanciesJson: Array<{
    field: string;
    supplierValue: string | number | null;
    purchaseValue: string | number | null;
    message: string;
  }> | null;
  resolutionNotes: string | null;
  resolvedAt: string | null;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  emailSent: boolean;
  emailStatus: string | null;
  createdAt: string;
}

