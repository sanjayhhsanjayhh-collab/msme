import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Edit3,
  Eye,
  FileText,
  FileUp,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api, downloadFileFromApi } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { OcrReviewModal } from '../../components/OcrReviewModal';
import { EmptyState, ErrorAlert, LoadingSpinner, StatusBadge } from '../../components/StateBlocks';
import { ExtractedInvoiceDraft, Invoice, InvoiceItem, InvoiceStatus } from '../../types';
import { formatDate, formatINR, toInputDate } from '../../utils/format';

export function InvoicesPage() {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Create/Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [saving, setSaving] = useState(false);

  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(toInputDate());
  const [dueDate, setDueDate] = useState(toInputDate());
  const [customerName, setCustomerName] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<InvoiceStatus>('UNPAID');
  const [paidAmount, setPaidAmount] = useState('0');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<InvoiceItem[]>([
    { description: '', quantity: 1, unitPrice: 0, taxRate: 18 },
  ]);

  // Detail & Delete Modals
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Invoice | null>(null);
  const [deleting, setDeleting] = useState(false);

  // OCR Upload & Review State
  const [uploadingOcr, setUploadingOcr] = useState(false);
  const [ocrResult, setOcrResult] = useState<{
    document: {
      id: string;
      originalName: string;
      ocrStatus: string;
      ocrEngine?: string;
      ocrMessage?: string;
    };
    extractedDraft: ExtractedInvoiceDraft;
  } | null>(null);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      const res = await api.get<{ invoices: Invoice[] }>(`/invoices?${params.toString()}`);
      setInvoices(res.invoices);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load invoices.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, startDate, endDate]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  const openCreateModal = () => {
    setEditingInvoice(null);
    setInvoiceNumber(`INV-${Date.now().toString().slice(-6)}`);
    setInvoiceDate(toInputDate());
    const nextDue = new Date();
    nextDue.setDate(nextDue.getDate() + 15);
    setDueDate(toInputDate(nextDue));
    setCustomerName('');
    setCustomerGstin('');
    setCustomerAddress('');
    setPaymentStatus('UNPAID');
    setPaidAmount('0');
    setNotes('');
    setItems([{ description: '', quantity: 1, unitPrice: 0, taxRate: 18 }]);
    setFormOpen(true);
  };

  const openEditModal = (inv: Invoice) => {
    setEditingInvoice(inv);
    setInvoiceNumber(inv.invoiceNumber);
    setInvoiceDate(toInputDate(inv.invoiceDate));
    setDueDate(toInputDate(inv.dueDate));
    setCustomerName(inv.customerName);
    setCustomerGstin(inv.customerGstin || '');
    setCustomerAddress(inv.customerAddress);
    setPaymentStatus(inv.paymentStatus);
    setPaidAmount(String(inv.paidAmount));
    setNotes(inv.notes || '');
    setItems(
      inv.items.length
        ? inv.items.map((it) => ({
            description: it.description,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            taxRate: it.taxRate,
          }))
        : [{ description: '', quantity: 1, unitPrice: 0, taxRate: 18 }]
    );
    setFormOpen(true);
  };

  const previewTotals = items.reduce(
    (acc, item) => {
      const taxable = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
      const tax = taxable * ((Number(item.taxRate) || 0) / 100);
      acc.subtotal += taxable;
      acc.tax += tax;
      acc.total += taxable + tax;
      return acc;
    },
    { subtotal: 0, tax: 0, total: 0 }
  );

  const handleSaveInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        invoiceNumber,
        invoiceDate,
        dueDate,
        customerName,
        customerGstin: customerGstin || null,
        customerAddress,
        paymentStatus,
        paidAmount: Number(paidAmount || 0),
        notes: notes || null,
        items,
      };
      if (editingInvoice) {
        await api.put(`/invoices/${editingInvoice.id}`, payload);
        showToast('Invoice updated successfully.', 'success');
      } else {
        await api.post('/invoices', payload);
        showToast('Invoice created successfully.', 'success');
      }
      setFormOpen(false);
      fetchInvoices();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save invoice.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.del(`/invoices/${deleteTarget.id}`);
      showToast(`Invoice #${deleteTarget.invoiceNumber} deleted.`, 'success');
      setDeleteTarget(null);
      fetchInvoices();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete invoice.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleOcrFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingOcr(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const data = await api.post<{
        document: {
          id: string;
          originalName: string;
          ocrStatus: string;
          ocrEngine?: string;
          ocrMessage?: string;
        };
        extractedDraft: ExtractedInvoiceDraft;
      }>('/invoices/upload', formData);
      setOcrResult(data);
      showToast('Document processed. Please review extracted values before saving.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to upload invoice.', 'error');
    } finally {
      setUploadingOcr(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownload = async (inv: Invoice, original = false) => {
    try {
      const url = original
        ? `/invoices/${inv.id}/download?source=original`
        : `/invoices/${inv.id}/download`;
      await downloadFileFromApi(url, `Invoice-${inv.invoiceNumber}.pdf`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Download failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-extrabold text-navy-900">Invoices & AI OCR Extraction</h2>
          <p className="text-xs text-slate-500">
            Create invoices manually or upload PDF/image bills for verified OCR extraction
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp"
            onChange={handleOcrFileUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploadingOcr}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-navy-900 bg-white px-4 py-2.5 text-xs font-bold text-navy-900 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <FileUp className="h-4 w-4 text-teal-600" />
            {uploadingOcr ? 'Running OCR Extraction...' : 'Upload Invoice (OCR)'}
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Create Invoice
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice #, customer, GSTIN..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="UNPAID">Unpaid</option>
          <option value="PARTIALLY_PAID">Partially Paid</option>
          <option value="PAID">Paid</option>
          <option value="OVERDUE">Overdue</option>
        </select>
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          aria-label="Filter from date"
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          aria-label="Filter to date"
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      {error && <ErrorAlert message={error} onRetry={fetchInvoices} />}

      {loading ? (
        <LoadingSpinner label="Loading invoices..." />
      ) : invoices.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="No invoices found"
          description="Create your first invoice manually or upload an invoice PDF/image for OCR review."
          action={
            <button
              type="button"
              onClick={openCreateModal}
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white"
            >
              + Create Invoice
            </button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Date / Due</th>
                <th className="px-4 py-3 text-right">Taxable / Tax</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-semibold text-navy-900">
                    <div>#{inv.invoiceNumber}</div>
                    <span className="text-[11px] font-normal text-slate-400">
                      {inv.sourceType === 'OCR_REVIEWED' ? 'OCR Verified' : 'Manual'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-navy-900">{inv.customerName}</div>
                    {inv.customerGstin && (
                      <div className="text-xs text-slate-500">GSTIN: {inv.customerGstin}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>Issued: {formatDate(inv.invoiceDate)}</div>
                    <div>Due: {formatDate(inv.dueDate)}</div>
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-slate-600">
                    <div>{formatINR(inv.subtotal)}</div>
                    <div>+ {formatINR(inv.taxAmount)}</div>
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-navy-900">
                    <div>{formatINR(inv.totalAmount)}</div>
                    {inv.paidAmount > 0 && inv.paidAmount < inv.totalAmount && (
                      <div className="text-[11px] font-medium text-teal-700">
                        Paid: {formatINR(inv.paidAmount)}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge value={inv.paymentStatus} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setViewingInvoice(inv)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy-900"
                        title="View Details"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(inv)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                        title="Edit Invoice"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownload(inv, false)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-teal-50 hover:text-teal-700"
                        title="Download PDF"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(inv)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                        title="Delete Invoice"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Invoice Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-navy-950/60 p-4">
          <div className="my-8 w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-lg font-bold text-navy-900">
                {editingInvoice ? `Edit Invoice #${editingInvoice.invoiceNumber}` : 'Create Invoice'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveInvoice} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Invoice Number *
                  </label>
                  <input
                    required
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Customer Name *
                  </label>
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    placeholder="Acme Traders Pvt Ltd"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Customer GSTIN (Optional)
                  </label>
                  <input
                    value={customerGstin}
                    onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
                    placeholder="27ABCDE1234F1Z5"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Customer Address *
                </label>
                <input
                  required
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="Billing address"
                />
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Line Items *</span>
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
                        placeholder="Item description"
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
                        placeholder="Unit Price"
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

              <div className="grid grid-cols-1 gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">
                <div>
                  <span className="text-xs text-slate-500">Taxable Subtotal</span>
                  <p className="text-base font-bold text-navy-900">
                    {formatINR(previewTotals.subtotal)}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Total Tax (GST)</span>
                  <p className="text-base font-bold text-navy-900">
                    {formatINR(previewTotals.tax)}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Estimated Total (Server Verified)</span>
                  <p className="text-base font-extrabold text-teal-700">
                    {formatINR(previewTotals.total)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Payment Status
                  </label>
                  <select
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as InvoiceStatus)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                      min="0.01"
                      value={paidAmount}
                      onChange={(e) => setPaidAmount(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}

                <div className={paymentStatus === 'PARTIALLY_PAID' ? 'sm:col-span-1' : 'sm:col-span-2'}>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Notes</label>
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional payment terms or remarks"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingInvoice ? 'Update Invoice' : 'Save Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Invoice Details Modal */}
      {viewingInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-xl font-extrabold text-navy-900">
                  Invoice #{viewingInvoice.invoiceNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  Issued {formatDate(viewingInvoice.invoiceDate)} • Due{' '}
                  {formatDate(viewingInvoice.dueDate)}
                </p>
              </div>
              <StatusBadge value={viewingInvoice.paymentStatus} />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">Customer</p>
                <p className="font-bold text-navy-900">{viewingInvoice.customerName}</p>
                <p className="text-slate-600">{viewingInvoice.customerAddress}</p>
                {viewingInvoice.customerGstin && (
                  <p className="text-xs text-slate-500">GSTIN: {viewingInvoice.customerGstin}</p>
                )}
              </div>
              <div className="sm:text-right">
                <p className="text-xs font-semibold uppercase text-slate-500">Amounts</p>
                <p className="text-slate-700">Subtotal: {formatINR(viewingInvoice.subtotal)}</p>
                <p className="text-slate-700">Tax: {formatINR(viewingInvoice.taxAmount)}</p>
                <p className="text-lg font-extrabold text-navy-900">
                  Total: {formatINR(viewingInvoice.totalAmount)}
                </p>
                <p className="text-xs text-teal-700">
                  Paid: {formatINR(viewingInvoice.paidAmount)}
                </p>
              </div>
            </div>

            <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 font-bold text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-left">Item</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Price</th>
                    <th className="px-3 py-2 text-right">Tax %</th>
                    <th className="px-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewingInvoice.items.map((it, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 font-medium text-navy-900">{it.description}</td>
                      <td className="px-3 py-2 text-right">{it.quantity}</td>
                      <td className="px-3 py-2 text-right">{formatINR(it.unitPrice)}</td>
                      <td className="px-3 py-2 text-right">{it.taxRate}%</td>
                      <td className="px-3 py-2 text-right font-semibold">
                        {formatINR(it.lineTotal ?? it.quantity * it.unitPrice)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-6 flex flex-wrap justify-between gap-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleDownload(viewingInvoice, false)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
                >
                  <Download className="h-4 w-4" /> Download Invoice PDF
                </button>
                {viewingInvoice.document && (
                  <button
                    type="button"
                    onClick={() => handleDownload(viewingInvoice, true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                  >
                    <Download className="h-4 w-4" /> Original Upload
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setViewingInvoice(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OCR Review Modal */}
      {ocrResult && (
        <OcrReviewModal
          key={ocrResult.document.id}
          open={Boolean(ocrResult)}
          documentInfo={ocrResult.document}
          draft={ocrResult.extractedDraft}
          onClose={() => setOcrResult(null)}
          onSaved={fetchInvoices}
        />
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Invoice?"
        description={`Are you sure you want to permanently delete Invoice #${deleteTarget?.invoiceNumber}? Dashboard calculations will update immediately.`}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

