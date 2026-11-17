import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2 } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Business, BusinessCategory, User } from '../../types';
import { BUSINESS_TYPES, INDIAN_STATES } from '../../utils/format';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.'),
  businessName: z.string().trim().min(2, 'Business name is required.'),
  email: z.string().trim().email('Enter a valid email address.'),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s()]{8,20}$/, 'Enter a valid phone number (8–20 digits).'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[A-Za-z]/, 'Must contain at least one letter.')
    .regex(/[0-9]/, 'Must contain at least one number.'),
  businessType: z.string().min(2, 'Select a business type.'),
  businessAddress: z.string().trim().min(5, 'Enter complete business address.'),
  gstin: z
    .string()
    .trim()
    .refine(
      (v) => !v || GSTIN_REGEX.test(v.toUpperCase()),
      'GSTIN must be 15 valid characters (e.g., 27ABCDE1234F1Z5).'
    ),
  state: z.string().min(2, 'Select state.'),
  businessCategory: z.string().min(2, 'Select a business category.'),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { setSession, refreshAuth } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<BusinessCategory[]>([]);

  useEffect(() => {
    api
      .get<BusinessCategory[]>('/public/business-categories')
      .then((list) => setCategories(list))
      .catch(() => {
        setCategories([
          { id: '1', name: 'Retail & Wholesale Trading', description: null },
          { id: '2', name: 'Manufacturing & Fabrication', description: null },
          { id: '3', name: 'Professional & Consulting Services', description: null },
        ]);
      });
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      gstin: '',
      businessType: BUSINESS_TYPES[0],
      state: 'Maharashtra',
      businessCategory: 'Retail & Wholesale Trading',
    },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    try {
      const res = await api.post<{ user: User; business: Business; csrfToken: string }>(
        '/auth/register',
        {
          ...values,
          gstin: values.gstin ? values.gstin.toUpperCase() : null,
        }
      );
      setSession(res.user, res.business, res.csrfToken);
      await refreshAuth();
      showToast('Business account created! Welcome to MSME SMARTFIN AI.', 'success');
      navigate('/app/dashboard', { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Registration failed.', 'error');
    }
  };

  return (
    <div className="bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-teal-400">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-navy-900">Create Your Business Account</h1>
            <p className="text-sm text-slate-500">
              Your business profile is provisioned automatically with full data isolation
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name *</label>
              <input
                {...register('fullName')}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Rajesh Sharma"
              />
              {errors.fullName && (
                <p className="mt-1 text-xs text-rose-600">{errors.fullName.message}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Business Name *
              </label>
              <input
                {...register('businessName')}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Sharma Precision Works"
              />
              {errors.businessName && (
                <p className="mt-1 text-xs text-rose-600">{errors.businessName.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Email Address *
              </label>
              <input
                type="email"
                {...register('email')}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="owner@company.in"
              />
              {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Phone Number *
              </label>
              <input
                {...register('phone')}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="+91 9876543210"
              />
              {errors.phone && <p className="mt-1 text-xs text-rose-600">{errors.phone.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Password *</label>
              <input
                type="password"
                {...register('password')}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Min 8 chars, include letters & numbers"
              />
              {errors.password && (
                <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Business Type *
              </label>
              <select
                {...register('businessType')}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {BUSINESS_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              {errors.businessType && (
                <p className="mt-1 text-xs text-rose-600">{errors.businessType.message}</p>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Business Address *
            </label>
            <input
              {...register('businessAddress')}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Plot 14, Industrial Estate, Sector 4"
            />
            {errors.businessAddress && (
              <p className="mt-1 text-xs text-rose-600">{errors.businessAddress.message}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                GSTIN (Optional)
              </label>
              <input
                {...register('gstin')}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="27ABCDE1234F1Z5"
              />
              {errors.gstin && <p className="mt-1 text-xs text-rose-600">{errors.gstin.message}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">State *</label>
              <select
                {...register('state')}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              {errors.state && <p className="mt-1 text-xs text-rose-600">{errors.state.message}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Business Category *
              </label>
              <select
                {...register('businessCategory')}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {errors.businessCategory && (
                <p className="mt-1 text-xs text-rose-600">{errors.businessCategory.message}</p>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-teal-600 px-6 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
          >
            {isSubmitting ? 'Creating Business Workspace...' : 'Create Account & Launch Dashboard'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-blue-600 hover:underline">
            Sign in here
          </Link>
        </p>
      </div>
    </div>
  );
}
