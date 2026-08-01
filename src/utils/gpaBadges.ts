export type GpaLevel = 'high' | 'medium' | 'low';

interface GpaThresholds {
  high?: number;
  medium?: number;
}

const DEFAULT_THRESHOLDS: Required<GpaThresholds> = {
  high: 8.5,
  medium: 7,
};

const GPA_BADGE_CLASSES: Record<GpaLevel, string> = {
  high: 'bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-200',
  medium: 'bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-900/40 dark:text-amber-200',
  low: 'bg-rose-100 text-rose-800 border border-rose-200 dark:bg-rose-900/40 dark:text-rose-200',
};

export const getGpaLevel = (cgpa: number, thresholds: GpaThresholds = {}): GpaLevel => {
  const { high, medium } = { ...DEFAULT_THRESHOLDS, ...thresholds };

  if (cgpa >= high) return 'high';
  if (cgpa >= medium) return 'medium';
  return 'low';
};

export const getGpaBadgeClass = (cgpa: number, thresholds: GpaThresholds = {}): string => {
  const level = getGpaLevel(cgpa, thresholds);
  return GPA_BADGE_CLASSES[level];
};
