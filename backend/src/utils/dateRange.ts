export type DatePreset =
  | 'this_month'
  | 'last_month'
  | 'last_3_months'
  | 'this_financial_year'
  | 'custom'
  | 'all';

export interface ResolvedDateRange {
  preset: DatePreset;
  startDate: Date | null;
  endDate: Date | null;
  label: string;
}

export function resolveDateRange(
  presetParam?: string,
  customStart?: string,
  customEnd?: string,
  fyStartMonth: number = 4,
  now: Date = new Date()
): ResolvedDateRange {
  const preset = (presetParam || 'this_month') as DatePreset;
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-indexed

  if (preset === 'all') {
    return { preset: 'all', startDate: null, endDate: null, label: 'All Time' };
  }

  if (preset === 'last_month') {
    const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
    const end = new Date(year, month, 0, 23, 59, 59, 999);
    const label = start.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    return { preset: 'last_month', startDate: start, endDate: end, label };
  }

  if (preset === 'last_3_months') {
    const start = new Date(year, month - 2, 1, 0, 0, 0, 0);
    const end = new Date(year, month + 1, 0, 23, 59, 59, 999);
    return { preset: 'last_3_months', startDate: start, endDate: end, label: 'Last 3 Months' };
  }

  if (preset === 'this_financial_year') {
    const fyZeroBased = Math.max(0, Math.min(11, fyStartMonth - 1));
    const fyStartYear = month >= fyZeroBased ? year : year - 1;
    const start = new Date(fyStartYear, fyZeroBased, 1, 0, 0, 0, 0);
    const end = new Date(fyStartYear + 1, fyZeroBased, 0, 23, 59, 59, 999);
    return {
      preset: 'this_financial_year',
      startDate: start,
      endDate: end,
      label: `FY ${fyStartYear}-${String(fyStartYear + 1).slice(-2)}`,
    };
  }

  if (preset === 'custom' && customStart && customEnd) {
    const start = new Date(customStart);
    start.setHours(0, 0, 0, 0);
    const end = new Date(customEnd);
    end.setHours(23, 59, 59, 999);
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
      return {
        preset: 'custom',
        startDate: start,
        endDate: end,
        label: `${start.toISOString().slice(0, 10)} to ${end.toISOString().slice(0, 10)}`,
      };
    }
  }

  // Default: this_month
  const start = new Date(year, month, 1, 0, 0, 0, 0);
  const end = new Date(year, month + 1, 0, 23, 59, 59, 999);
  const label = start.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  return { preset: 'this_month', startDate: start, endDate: end, label };
}

export function buildPrismaDateFilter(startDate: Date | null, endDate: Date | null) {
  if (!startDate && !endDate) return undefined;
  const filter: { gte?: Date; lte?: Date } = {};
  if (startDate) filter.gte = startDate;
  if (endDate) filter.lte = endDate;
  return filter;
}

