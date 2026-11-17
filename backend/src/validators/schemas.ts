import {
  AccountStatus,
  DocumentCategory,
  ExpenseCategory,
  InvoiceSourceType,
  InvoiceStatus,
  SupplierMatchStatus,
  TaskPriority,
  TaskStatus,
} from '@prisma/client';
import { z } from 'zod';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const optionalGstinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .optional()
  .nullable()
  .transform((val) => (val === '' || val === null ? undefined : val))
  .refine((val) => !val || GSTIN_REGEX.test(val), {
    message: 'GSTIN must be a valid 15-character Indian GSTIN (e.g., 27ABCDE1234F1Z5).',
  });

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
  businessName: z.string().trim().min(2, 'Business name is required.').max(160),
  email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
  phone: z
    .string()
    .trim()
    .min(8, 'Enter a valid phone number.')
    .max(20)
    .regex(/^[0-9+\-\s()]{8,20}$/, 'Phone number contains invalid characters.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(100)
    .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
    .regex(/[0-9]/, 'Password must contain at least one number.'),
  businessType: z.string().trim().min(2, 'Business type is required.').max(80),
  businessAddress: z.string().trim().min(5, 'Business address is required.').max(300),
  gstin: optionalGstinSchema,
  state: z.string().trim().min(2, 'State is required.').max(80),
  businessCategory: z.string().trim().min(2, 'Business category is required.').max(120),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
  password: z.string().min(1, 'Password is required.'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(20, 'Invalid reset token.'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(100)
    .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
    .regex(/[0-9]/, 'Password must contain at least one number.'),
});

export const updateBusinessProfileSchema = z.object({
  name: z.string().trim().min(2).max(160),
  businessType: z.string().trim().min(2).max(80),
  address: z.string().trim().min(5).max(300),
  gstin: optionalGstinSchema,
  state: z.string().trim().min(2).max(80),
  categoryName: z.string().trim().min(2).max(120),
  financialYearStartMonth: z.coerce.number().int().min(1).max(12).optional(),
});

export const invoiceItemSchema = z.object({
  description: z.string().trim().min(1, 'Item description is required.').max(250),
  quantity: z.coerce.number().positive('Quantity must be greater than zero.').max(1000000),
  unitPrice: z.coerce.number().min(0, 'Unit price cannot be negative.').max(1000000000),
  taxRate: z.coerce.number().min(0, 'Tax rate cannot be negative.').max(100, 'Tax rate cannot exceed 100%.'),
});

export const invoicePayloadSchema = z.object({
  invoiceNumber: z.string().trim().min(1, 'Invoice number is required.').max(64),
  invoiceDate: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid invoice date.'),
  dueDate: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid due date.'),
  customerName: z.string().trim().min(1, 'Customer name is required.').max(160),
  customerGstin: optionalGstinSchema,
  customerAddress: z.string().trim().min(2, 'Customer address is required.').max(300),
  paymentStatus: z.nativeEnum(InvoiceStatus).default(InvoiceStatus.UNPAID),
  paidAmount: z.coerce.number().min(0, 'Paid amount cannot be negative.').optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
  sourceType: z.nativeEnum(InvoiceSourceType).optional(),
  documentId: z.string().trim().optional().nullable(),
  items: z.array(invoiceItemSchema).min(1, 'At least one invoice line item is required.').max(100),
});

export const expensePayloadSchema = z.object({
  title: z.string().trim().min(2, 'Expense title is required.').max(160),
  vendorName: z.string().trim().max(160).optional().nullable(),
  expenseDate: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid expense date.'),
  category: z.nativeEnum(ExpenseCategory),
  amount: z.coerce.number().positive('Expense amount must be greater than zero.').max(1000000000),
  taxAmount: z.coerce.number().min(0).max(1000000000).optional().default(0),
  notes: z.string().trim().max(1000).optional().nullable(),
  documentId: z.string().trim().optional().nullable(),
});

export const complianceTaskPayloadSchema = z.object({
  title: z.string().trim().min(2, 'Task title is required.').max(180),
  description: z.string().trim().max(1000).optional().nullable(),
  category: z.string().trim().min(2, 'Compliance category is required.').max(100),
  dueDate: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid due date.'),
  priority: z.nativeEnum(TaskPriority).default(TaskPriority.MEDIUM),
  status: z.nativeEnum(TaskStatus).default(TaskStatus.PENDING),
  notes: z.string().trim().max(1000).optional().nullable(),
  ruleId: z.string().trim().optional().nullable(),
});

export const supplierRecordPayloadSchema = z.object({
  invoiceNumber: z.string().trim().min(1, 'Supplier invoice number is required.').max(64),
  supplierName: z.string().trim().min(2, 'Supplier name is required.').max(160),
  supplierGstin: optionalGstinSchema,
  invoiceDate: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid supplier invoice date.'),
  taxableValue: z.coerce.number().min(0).max(1000000000),
  taxAmount: z.coerce.number().min(0).max(1000000000),
  purchaseInvoiceNumber: z.string().trim().max(64).optional().nullable(),
  purchaseSupplierGstin: optionalGstinSchema,
  purchaseInvoiceDate: z
    .string()
    .optional()
    .nullable()
    .refine((val) => !val || !Number.isNaN(Date.parse(val)), 'Invalid purchase invoice date.'),
  purchaseTaxableValue: z.coerce.number().min(0).max(1000000000).optional().nullable(),
  purchaseTaxAmount: z.coerce.number().min(0).max(1000000000).optional().nullable(),
  documentId: z.string().trim().optional().nullable(),
});

export const resolveSupplierRecordSchema = z.object({
  matchStatus: z.enum([SupplierMatchStatus.RESOLVED, SupplierMatchStatus.MATCHED]).default(SupplierMatchStatus.RESOLVED),
  resolutionNotes: z.string().trim().min(2, 'Resolution notes are required.').max(500),
});

export const aiAssistantQuerySchema = z.object({
  message: z.string().trim().min(2, 'Please enter a question for the AI assistant.').max(1000),
  sessionId: z.string().trim().max(64).optional().default('default'),
  preset: z.string().trim().optional(),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
});

export const notificationPreferencesSchema = z.object({
  emailNotifications: z.boolean().optional(),
  deadlineReminders: z.boolean().optional(),
  overdueAlerts: z.boolean().optional(),
});

export const adminUserStatusSchema = z.object({
  status: z.nativeEnum(AccountStatus),
  reason: z.string().trim().max(300).optional(),
});

export const adminCategorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const adminComplianceRuleSchema = z.object({
  title: z.string().trim().min(3).max(180),
  category: z.string().trim().min(2).max(100),
  description: z.string().trim().min(5).max(1000),
  frequency: z.string().trim().min(2).max(60),
  defaultDueDay: z.coerce.number().int().min(1).max(31).optional().nullable(),
  applicableTo: z.string().trim().min(2).max(250),
  sourceName: z.string().trim().min(2).max(200),
  sourceUrl: z.string().trim().url().optional().nullable().or(z.literal('')),
  lastUpdatedDate: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid last updated date.'),
  disclaimer: z.string().trim().min(5).max(500),
  isActive: z.boolean().optional(),
});

export const contactInquirySchema = z.object({
  name: z.string().trim().min(2, 'Name is required.').max(120),
  email: z.string().trim().email('Valid email is required.'),
  businessName: z.string().trim().max(160).optional().nullable(),
  subject: z.string().trim().min(3, 'Subject is required.').max(180),
  message: z.string().trim().min(10, 'Message must be at least 10 characters.').max(2000),
});

export const documentCategorySchema = z.nativeEnum(DocumentCategory).default(DocumentCategory.OTHER);

