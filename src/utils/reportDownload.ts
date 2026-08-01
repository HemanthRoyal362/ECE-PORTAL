import { AttendanceOverallImportErrorReport, AttendanceOverallImportErrorReportColumn } from '@/api/attendanceOverall';

export interface CsvDownload {
  url: string;
  filename: string;
  revoke: () => void;
}

const escapeCsvValue = (value: string): string => {
  if (value.includes('"') || value.includes(',') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
};

const buildCsvLine = (values: string[]): string => values.map(escapeCsvValue).join(',');

const createCsvContent = (
  columns: AttendanceOverallImportErrorReportColumn[],
  rows: Record<string, string>[],
): string => {
  const headers = columns.map((column) => column.header);
  const lines = [buildCsvLine(headers)];

  rows.forEach((row) => {
    const lineValues = columns.map((column) => row[column.key] ?? '');
    lines.push(buildCsvLine(lineValues));
  });

  return `${lines.join('\n')}\n`;
};

export const createCsvDownloadUrl = (
  report: AttendanceOverallImportErrorReport,
): CsvDownload => {
  const csvContent = createCsvContent(report.columns, report.rows);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  return {
    url,
    filename: report.suggestedFilename || 'attendance_overall_import_errors.csv',
    revoke: () => URL.revokeObjectURL(url),
  };
};
