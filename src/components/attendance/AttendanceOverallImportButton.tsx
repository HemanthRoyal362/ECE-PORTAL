import React, { useCallback, useMemo, useState } from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Upload, ListChecks } from 'lucide-react';
import AttendanceOverallImportDialog from './AttendanceOverallImportDialog';
import AttendanceOverallSummaryTable from './AttendanceOverallSummaryTable';
import { AttendanceOverallImportResponse, AttendanceOverallSummaryFilters } from '@/api/attendanceOverall';

const buildSummaryFilters = (
  response: AttendanceOverallImportResponse | null,
): AttendanceOverallSummaryFilters | undefined => {
  if (!response || !response.metadata) {
    return undefined;
  }

  const filters: AttendanceOverallSummaryFilters = {};
  const { metadata } = response;

  if (typeof metadata.classId === 'number') {
    filters.classId = metadata.classId;
  }

  if (typeof metadata.subjectId === 'number') {
    filters.subjectId = metadata.subjectId;
  }

  if (typeof metadata.year === 'number') {
    filters.year = metadata.year;
  }

  if (typeof metadata.semester === 'number') {
    filters.semester = metadata.semester;
  }

  if (typeof metadata.section === 'string') {
    filters.section = metadata.section;
  }

  if (typeof metadata.department === 'string') {
    filters.department = metadata.department;
  }

  if (typeof metadata.subjectCode === 'string') {
    filters.subjectCode = metadata.subjectCode;
  }

  if (typeof metadata.reportingPeriodStart === 'string') {
    filters.reportingPeriodStart = metadata.reportingPeriodStart;
  }

  if (typeof metadata.reportingPeriodEnd === 'string') {
    filters.reportingPeriodEnd = metadata.reportingPeriodEnd;
  }

  return Object.keys(filters).length > 0 ? filters : undefined;
};

type AttendanceOverallImportButtonProps = Omit<ButtonProps, 'onClick' | 'children'>;

interface AttendanceOverallImportButtonExtendedProps extends AttendanceOverallImportButtonProps {
  defaultYear?: string;
  defaultSection?: string;
  defaultSemester?: string;
}

const AttendanceOverallImportButton: React.FC<AttendanceOverallImportButtonExtendedProps> = ({
  className,
  variant = 'outline',
  size,
  style,
  defaultYear,
  defaultSection,
  defaultSemester,
  ...buttonProps
}) => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [lastResponse, setLastResponse] = useState<AttendanceOverallImportResponse | null>(null);

  const summaryFilters = useMemo(() => buildSummaryFilters(lastResponse), [lastResponse]);

  const handleImportSuccess = useCallback((response: AttendanceOverallImportResponse) => {
    setLastResponse(response);
    setDialogOpen(false);
    setSummaryOpen(true);
  }, []);

  return (
    <>
      <Button
        variant={variant}
        size={size}
        className={className}
        style={style}
        aria-label="Upload attendance"
        onClick={() => setDialogOpen(true)}
        {...buttonProps}
      >
        <Upload className="h-4 w-4" />
        <span>Upload</span>
      </Button>

      <AttendanceOverallImportDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSuccess={handleImportSuccess}
        defaultYear={defaultYear}
        defaultSection={defaultSection}
        defaultSemester={defaultSemester}
      />

      <Dialog open={summaryOpen} onOpenChange={setSummaryOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Overall Attendance Summary</DialogTitle>
            <DialogDescription>
              Review the processed attendance overview from the latest import.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <ListChecks className="h-4 w-4" />
              <span>
                Showing imported attendance overview
                {summaryFilters ? ' filtered by uploaded metadata.' : ' for the most recent records.'}
              </span>
            </div>
            <AttendanceOverallSummaryTable filters={summaryFilters} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default AttendanceOverallImportButton;
