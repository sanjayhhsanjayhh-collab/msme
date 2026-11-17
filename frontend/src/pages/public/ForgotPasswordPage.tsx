import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Info, MailCheck } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

export function ForgotPasswordPage() {
  const { showToast } = useToast();
  const [result, setResult] = useState<{ message: string; emailConfigured: boolean } | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string }>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: { email: string }) => {
    try {
      const res = await api.post<{ message: string; emailConfigured: boolean }>(
        '/auth/forgot-password',
        values
      );
      setResult(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Request failed.', 'error');
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-140px)] items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-extrabold text-navy-900">Reset Your Password</h1>
        <p className="mt-1 text-sm text-slate-500">
          Enter your registered email address to request a password reset token.
        </p>

        {result ? (
          <div className="mt-6 space-y-4">
            <div
              className={`rounded-xl border p-4 text-sm ${
                result.emailConfigured
                  ? 'border-teal-200 bg-teal-50 text-teal-900'
                  : 'border-amber-200 bg-amber-50 text-amber-950'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {result.emailConfigured ? (
                  <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal-600" />
                ) : (
                  <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                )}
                <p>{result.message}</p>
              </div>
            </div>
            <Link
              to="/reset-password"
              className="block w-full rounded-xl bg-navy-900 px-4 py-2.5 text-center text-sm font-semibold text-white"
            >
              Have a reset token? Enter it here
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
              <input
                type="email"
                {...register('email')}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                placeholder="you@business.com"
              />
              {errors.email && (
                <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {isSubmitting ? 'Processing...' : 'Request Password Reset'}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-slate-600">
          <Link to="/login" className="font-semibold text-blue-600 hover:underline">
            Back to Login
          </Link>
        </p>
      </div>
    </div>
  );
}

