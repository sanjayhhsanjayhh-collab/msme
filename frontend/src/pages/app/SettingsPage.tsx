import React, { useEffect, useState } from 'react';
import { Building2, Save } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { BusinessCategory } from '../../types';
import { BUSINESS_TYPES, INDIAN_STATES } from '../../utils/format';

export function SettingsPage() {
  const { business, refreshAuth } = useAuth();
  const { showToast } = useToast();
  const [categories, setCategories] = useState<BusinessCategory[]>([]);

  const [name, setName] = useState(business?.name || '');
  const [businessType, setBusinessType] = useState(business?.businessType || BUSINESS_TYPES[0]);
  const [address, setAddress] = useState(business?.address || '');
  const [gstin, setGstin] = useState(business?.gstin || '');
  const [state, setState] = useState(business?.state || 'Maharashtra');
  const [categoryName, setCategoryName] = useState(business?.categoryName || '');
  const [fyStart, setFyStart] = useState(String(business?.financialYearStartMonth || 4));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get<BusinessCategory[]>('/public/business-categories')
      .then((list) => setCategories(list))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (business) {
      setName(business.name);
      setBusinessType(business.businessType);
      setAddress(business.address);
      setGstin(business.gstin || '');
      setState(business.state);
      setCategoryName(business.categoryName);
      setFyStart(String(business.financialYearStartMonth || 4));
    }
  }, [business]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/auth/business', {
        name,
        businessType,
        address,
        gstin: gstin.trim() || null,
        state,
        categoryName,
        financialYearStartMonth: Number(fyStart),
      });
      await refreshAuth();
      showToast('Business profile updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-teal-400">
          <Building2 className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-xl font-extrabold text-navy-900">Business Profile Settings</h2>
          <p className="text-xs text-slate-500">
            Update your enterprise details used on PDF invoices and reports
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Business Name *</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Business Type</label>
            <select
              value={businessType}
              onChange={(e) => setBusinessType(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            >
              {BUSINESS_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Category</label>
            <select
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Address *</label>
          <input
            required
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              GSTIN (Optional)
            </label>
            <input
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              placeholder="27ABCDE1234F1Z5"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm uppercase"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">State</label>
            <select
              value={state}
              onChange={(e) => setState(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            >
              {INDIAN_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              FY Start Month
            </label>
            <select
              value={fyStart}
              onChange={(e) => setFyStart(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            >
              <option value="4">April (India FY)</option>
              <option value="1">January (Calendar)</option>
            </select>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Business Profile'}
          </button>
        </div>
      </form>
    </div>
  );
}

