import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

const schema = z.object({
  token: z.string().trim().min(20, 'Enter the valid reset token.'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[A-Za-z]/, 'Must contain a letter.')
    .regex(/[0-9]/, 'Must contain a number.'),
});

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ token: string; newPassword: string }>({
    resolver: zodResolver(schema),
    defaultValues: { token: searchParams.get('token') || '' },
  });

  const onSubmit = async (values: { token: string; newPassword: string }) => {
    try {
      await api.post('/auth/reset-password', values);
      showToast('Password updated! Please log in with your new password.', 'success');
      navigate('/login');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Password reset failed.', 'error');
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-140px)] items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-extrabold text-navy-900">Set New Password</h1>
        <p className="mt-1 text-sm text-slate-500">
          Paste your password reset token and choose a strong new password.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Reset Token</label>
            <input
              {...register('token')}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono"
              placeholder="Reset token"
            />
            {errors.token && <p className="mt-1 text-xs text-rose-600">{errors.token.message}</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">New Password</label>
            <input
              type="password"
              {...register('newPassword')}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              placeholder="Min 8 chars with letters & numbers"
            />
            {errors.newPassword && (
              <p className="mt-1 text-xs text-rose-600">{errors.newPassword.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-teal-600 px-4 py-3 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            {isSubmitting ? 'Updating Password...' : 'Reset Password'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          <Link to="/login" className="font-semibold text-blue-600 hover:underline">
            Return to Login
          </Link>
        </p>
      </div>
    </div>
  );
}

