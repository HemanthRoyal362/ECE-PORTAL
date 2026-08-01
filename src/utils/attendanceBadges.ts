export type AttendanceSeverity = 'good' | 'warning' | 'critical';

interface SeverityOptions {
  goodThreshold?: number;
  warningThreshold?: number;
}

interface ClassOptions extends SeverityOptions {
  palette?: 'solid' | 'soft';
}

export interface AttendanceBadgeMeta {
  variant: 'default' | 'secondary' | 'destructive';
  label: string;
  color: string;
}

const DEFAULT_THRESHOLDS: Required<SeverityOptions> = {
  goodThreshold: 85,
  warningThreshold: 75,
};

const SOFT_PALETTE = {
  good: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300',
  warning: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300',
  critical: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300',
} as const;

const SOLID_PALETTE = {
  good: 'bg-green-600 text-white',
  warning: 'bg-yellow-600 text-white',
  critical: 'bg-red-600 text-white',
} as const;

const LABELS: Record<AttendanceSeverity, AttendanceBadgeMeta['label']> = {
  good: 'Good',
  warning: 'Warning',
  critical: 'Critical',
};

const VARIANTS: Record<AttendanceSeverity, AttendanceBadgeMeta['variant']> = {
  good: 'default',
  warning: 'secondary',
  critical: 'destructive',
};

const COLORS: Record<AttendanceSeverity, AttendanceBadgeMeta['color']> = {
  good: '#22c55e',
  warning: '#eab308',
  critical: '#ef4444',
};

export const getAttendanceSeverity = (
  percentage: number,
  options: SeverityOptions = {}
): AttendanceSeverity => {
  const { goodThreshold, warningThreshold } = { ...DEFAULT_THRESHOLDS, ...options };

  if (percentage >= goodThreshold) return 'good';
  if (percentage >= warningThreshold) return 'warning';
  return 'critical';
};

export const getAttendanceBadgeClass = (
  percentage: number,
  options: ClassOptions = {}
): string => {
  const severity = getAttendanceSeverity(percentage, options);
  const palette = options.palette === 'solid' ? SOLID_PALETTE : SOFT_PALETTE;

  return palette[severity];
};

export const getAttendanceBadgeMeta = (
  percentage: number,
  options: SeverityOptions = {}
): AttendanceBadgeMeta => {
  const severity = getAttendanceSeverity(percentage, options);

  return {
    variant: VARIANTS[severity],
    label: LABELS[severity],
    color: COLORS[severity],
  };
};
