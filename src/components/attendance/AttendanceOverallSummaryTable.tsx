import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AttendanceOverallSummary,
  AttendanceOverallSummaryFilters,
  fetchAttendanceOverallSummary,
} from '@/api/attendanceOverall';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { AlertCircle, Loader2, RotateCcw } from 'lucide-react';
import { Badge, type BadgeProps } from '@/components/ui/badge';

interface AttendanceOverallSummaryTableProps {
  filters?: AttendanceOverallSummaryFilters;
}

const columns = [
  { key: 'student', label: 'Student' },
  { key: 'subject', label: 'Subject' },
  { key: 'totals', label: 'Total Classes' },
  { key: 'attended', label: 'Attended' },
  { key: 'percentage', label: 'Attendance %' },
  { key: 'reportingPeriod', label: 'Reporting Period' },
];

const formatStudent = (summary: AttendanceOverallSummary) => {
  const roll = summary.student.rollNumber ? ` (${summary.student.rollNumber})` : '';
  return `${summary.student.name}${roll}`;
};

const formatSubject = (summary: AttendanceOverallSummary) => {
  const code = summary.subject.code ? `${summary.subject.code} – ` : '';
  return `${code}${summary.subject.name}`;
};

const formatPercentage = (value: number | null) => {
  if (value === null || Number.isNaN(value)) {
    return '—';
  }

  return `${value.toFixed(2)}%`;
};

const resolveBadgeVariant = (value: number | null): BadgeProps['variant'] => {
  if (typeof value !== 'number') {
    return 'secondary';
  }

  if (value >= 75) {
    return 'default';
  }

  if (value >= 60) {
    return 'secondary';
  }

  return 'destructive';
};

const formatReportingPeriod = (summary: AttendanceOverallSummary) => {
  const { reportingPeriodStart, reportingPeriodEnd } = summary;

  if (!reportingPeriodStart && !reportingPeriodEnd) {
    return '—';
  }

  if (reportingPeriodStart && reportingPeriodEnd) {
    if (reportingPeriodStart === reportingPeriodEnd) {
      return new Date(reportingPeriodStart).toLocaleDateString();
    }

    return `${new Date(reportingPeriodStart).toLocaleDateString()} – ${new Date(reportingPeriodEnd).toLocaleDateString()}`;
  }

  if (reportingPeriodStart) {
    return `From ${new Date(reportingPeriodStart).toLocaleDateString()}`;
  }

  return `Until ${new Date(reportingPeriodEnd as string).toLocaleDateString()}`;
};

const AttendanceOverallSummaryTable: React.FC<AttendanceOverallSummaryTableProps> = ({ filters }) => {
  const [data, setData] = useState<AttendanceOverallSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const hasFilters = useMemo(() => !!filters && Object.keys(filters).length > 0, [filters]);

  const loadSummary = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetchAttendanceOverallSummary(filters ?? {});
      setData(response.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch summary.');
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-foreground">Imported Overview</h3>
          <p className="text-sm text-muted-foreground">
            {hasFilters
              ? 'Results filtered using the metadata captured during import.'
              : 'Showing the latest available overall attendance summary.'}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadSummary} disabled={loading}>
          <RotateCcw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin mb-2" />
          <p className="text-sm">Fetching attendance summary…</p>
        </div>
      ) : error ? (
        <div className="flex items-center gap-2 rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4" />
          <span>{error}</span>
        </div>
      ) : data.length === 0 ? (
        <div className="rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          No attendance overview data is available yet.
        </div>
      ) : (
        <ScrollArea className="max-h-[400px] rounded-md border">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                {columns.map((column) => (
                  <TableHead key={column.key} className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {column.label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((summary) => (
                <TableRow key={`${summary.student.id}-${summary.subject.id}`} className="text-sm">
                  <TableCell className="font-medium">{formatStudent(summary)}</TableCell>
                  <TableCell>{formatSubject(summary)}</TableCell>
                  <TableCell>{summary.totalClasses ?? '—'}</TableCell>
                  <TableCell>{summary.attendedClasses ?? '—'}</TableCell>
                  <TableCell>
                    <Badge variant={resolveBadgeVariant(summary.attendancePercentage)} className="font-medium">
                      {formatPercentage(summary.attendancePercentage)}
                    </Badge>
                  </TableCell>
                  <TableCell>{formatReportingPeriod(summary)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      )}
    </div>
  );
};

export default AttendanceOverallSummaryTable;
