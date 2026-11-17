import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, FileSearch, Plus, Trash2, X } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ExtractedInvoiceDraft, InvoiceStatus } from '../types';
import { toInputDate } from '../utils/format';

interface OcrReviewModalProps {
  open: boolean;
  documentInfo: {
    id: string;
    originalName: string;
    ocrStatus: string;
    ocrEngine?: string;
    ocrMessage?: string;
  } | null;
  draft: ExtractedInvoiceDraft | null;
  onClose: () => void;
  onSaved: () => void;
}

export function OcrReviewModal({
  open,
  documentInfo,
  draft,
  onClose,
  onSaved,
}: OcrReviewModalProps) {
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);

  const [invoiceNumber, setInvoiceNumber] = useState(draft?.invoiceNumber || '');
  const [invoiceDate, setInvoiceDate] = useState(toInputDate(draft?.invoiceDate));
  const [dueDate, setDueDate] = useState(toInputDate(draft?.dueDate || draft?.invoiceDate));
  const [customerName, setCustomerName] = useState(
    draft?.customerName || draft?.supplierName || ''
  );
  const [customerGstin, setCustomerGstin] = useState(
    draft?.customerGstin || draft?.supplierGstin || ''
  );
  const [customerAddress, setCustomerAddress] = useState('Verified from uploaded document');
  const [paymentStatus, setPaymentStatus] = useState<InvoiceStatus>('UNPAID');
  const [paidAmount, setPaidAmount] = useState('0');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState(
    draft?.lineItems?.length
      ? draft.lineItems
      : [
          {
            description: 'Invoice Item (Verified)',
            quantity: 1,
            unitPrice: draft?.taxableAmount ?? 0,
            taxRate: 18,
          },
        ]
  );

  if (!open || !draft || !documentInfo) return null;

  const isUncertain = (field: string) => draft.uncertainFields.includes(field);

  const handleConfirmSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/invoices', {
        invoiceNumber,
        invoiceDate,
        dueDate,
        customerName,
        customerGstin: customerGstin || null,
        customerAddress,
        paymentStatus,
        paidAmount: Number(paidAmount || 0),
        notes: notes || null,
        sourceType: 'OCR_REVIEWED',
        documentId: documentInfo.id,
        items,
      });
      showToast('Reviewed invoice confirmed and saved to database.', 'success');
      onSaved();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save reviewed invoice.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-navy-950/65 p-4 backdrop-blur-xs">
      <div className="my-8 w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <FileSearch className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-navy-900">
                Review & Confirm Extracted Invoice
              </h2>
              <p className="text-xs text-slate-500">
                File: {documentInfo.originalName} • OCR Status: {documentInfo.ocrStatus} • Mode:{' '}
                {draft.extractionMode}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleConfirmSave} className="space-y-5 p-6">
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              draft.aiConfigured
                ? 'border-blue-200 bg-blue-50 text-navy-900'
                : 'border-amber-200 bg-amber-50 text-amber-950'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {draft.aiConfigured ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
              ) : (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              )}
              <div>
                <p className="font-semibold">
                  Human Verification Required Before Saving Financial Records
                </p>
                <p className="mt-0.5 text-xs opacity-90">{draft.configMessage}</p>
                {draft.uncertainFields.length > 0 && (
                  <p className="mt-1 text-xs font-semibold text-amber-900">
                    Uncertain / Missing fields highlighted in amber:{' '}
                    {draft.uncertainFields.join(', ')}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Invoice Number *
              </label>
              <input
                required
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  isUncertain('invoiceNumber')
                    ? 'border-amber-400 bg-amber-50/40'
                    : 'border-slate-300'
                }`}
                placeholder="e.g. INV-2026-001"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Invoice Date *
              </label>
              <input
                type="date"
                required
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  isUncertain('invoiceDate') ? 'border-amber-400 bg-amber-50/40' : 'border-slate-300'
                }`}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Due Date *
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  isUncertain('dueDate') ? 'border-amber-400 bg-amber-50/40' : 'border-slate-300'
                }`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Customer / Party Name *
              </label>
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  isUncertain('customerName') || isUncertain('supplierName')
                    ? 'border-amber-400 bg-amber-50/40'
                    : 'border-slate-300'
                }`}
                placeholder="Customer or Party Name"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Party GSTIN (Optional)
              </label>
              <input
                value={customerGstin}
                onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="27ABCDE1234F1Z5"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Payment Status
              </label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as InvoiceStatus)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="DRAFT">Draft</option>
                <option value="UNPAID">Unpaid</option>
                <option value="PARTIALLY_PAID">Partially Paid</option>
                <option value="PAID">Paid</option>
                <option value="OVERDUE">Overdue</option>
              </select>
            </div>

            {paymentStatus === 'PARTIALLY_PAID' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Paid Amount (INR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}

            <div className={paymentStatus === 'PARTIALLY_PAID' ? 'sm:col-span-1' : 'sm:col-span-2'}>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Billing Address *
              </label>
              <input
                required
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Extracted Line Items (Review & Edit)
              </span>
              <button
                type="button"
                onClick={() =>
                  setItems((prev) => [
                    ...prev,
                    { description: '', quantity: 1, unitPrice: 0, taxRate: 18 },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-navy-900 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" /> Add Item
              </button>
            </div>
            <div className="space-y-2">
              {items.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 items-center gap-2">
                  <input
                    required
                    value={item.description}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], description: e.target.value };
                      setItems(next);
                    }}
                    placeholder="Description"
                    className="col-span-5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={item.quantity}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], quantity: Number(e.target.value) };
                      setItems(next);
                    }}
                    placeholder="Qty"
                    className="col-span-2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={item.unitPrice}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], unitPrice: Number(e.target.value) };
                      setItems(next);
                    }}
                    placeholder="Price"
                    className="col-span-2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    required
                    value={item.taxRate}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], taxRate: Number(e.target.value) };
                      setItems(next);
                    }}
                    placeholder="Tax %"
                    className="col-span-2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                  <button
                    type="button"
                    disabled={items.length === 1}
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-1 flex justify-center rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Notes</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional verification notes"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Discard Draft
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50"
            >
              {saving ? 'Saving Verified Invoice...' : 'Confirm & Save Invoice'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

