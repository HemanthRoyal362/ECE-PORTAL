import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';
import { createCsvDownloadUrl } from '@/utils/reportDownload';
import {
  AttendanceOverallImportError,
  AttendanceOverallImportResponse,
  importOverallAttendance,
} from '@/api/attendanceOverall';
import { getAttendanceImportErrorHint, groupAttendanceImportErrorsByMessage } from './errorUtils';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RotateCcw,
  UploadCloud,
} from 'lucide-react';
import { formatISTDateTime, getISTMonth } from '@/utils/date';

interface AttendanceOverallImportDialogProps {
  open: boolean;
  onClose: () => void;
  onReset?: () => void;
  onSuccess?: (response: AttendanceOverallImportResponse) => void;
  defaultYear?: string;
  defaultSection?: string;
  defaultSemester?: string;
}

const ACCEPTED_FILE_TYPES = ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
const apiBase = import.meta.env.VITE_API_URL || '/api';

interface TemplateSubjectOption {
  id: string;
  name: string;
  code?: string | null;
}

const parseJsonSafely = async (response: Response) => {
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }

  return null;
};

const AttendanceOverallImportDialog: React.FC<AttendanceOverallImportDialogProps> = ({
  open,
  onClose,
  onReset,
  onSuccess,
  defaultYear = '1',
  defaultSection = 'A',
  defaultSemester,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [response, setResponse] = useState<AttendanceOverallImportResponse | null>(null);
  const [errors, setErrors] = useState<AttendanceOverallImportError[]>([]);
  const [downloadLink, setDownloadLink] = useState<{ url: string; filename: string } | null>(null);
  const [reportingPeriodStart, setReportingPeriodStart] = useState('');
  const [reportingPeriodEnd, setReportingPeriodEnd] = useState('');
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [templateDownloading, setTemplateDownloading] = useState(false);
  const [templateValidationError, setTemplateValidationError] = useState<string | null>(null);
  const [templateYear, setTemplateYear] = useState(defaultYear);
  const [templateSection, setTemplateSection] = useState(defaultSection || 'all');
  const [templateAllSubjects, setTemplateAllSubjects] = useState(true);
  const [templateSubjectId, setTemplateSubjectId] = useState('');
  const [templateSubjects, setTemplateSubjects] = useState<TemplateSubjectOption[]>([]);
  const [templateSections, setTemplateSections] = useState<string[]>([]);
  const [templateSemester] = useState(() => {
    if (defaultSemester && ['1', '2'].includes(defaultSemester)) {
      return defaultSemester;
    }

    const month = getISTMonth();
    return month >= 6 && month <= 11 ? '1' : '2';
  });

  const resetState = useCallback(() => {
    setFile(null);
    setIsDragging(false);
    setIsSubmitting(false);
    setValidationError(null);
    setResponse(null);
    setErrors([]);
    setDownloadLink(null);
    setReportingPeriodStart('');
    setReportingPeriodEnd('');
    setTemplateDialogOpen(false);
    setTemplateDownloading(false);
    setTemplateValidationError(null);
    setTemplateYear(defaultYear);
    setTemplateSection(defaultSection || 'all');
    setTemplateAllSubjects(true);
    setTemplateSubjectId('');
    setTemplateSubjects([]);
    setTemplateSections([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [defaultSection, defaultYear]);

  const handleReset = useCallback(() => {
    resetState();
    onReset?.();
  }, [onReset, resetState]);

  const handleDialogClose = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        handleReset();
        onClose();
      }
    },
    [handleReset, onClose],
  );

  const validateFile = useCallback((selected: File) => {
    if (!selected.name.toLowerCase().endsWith('.xlsx')) {
      setValidationError('Only .xlsx files are supported.');
      return false;
    }

    if (selected.size <= 0) {
      setValidationError('The selected file appears to be empty.');
      return false;
    }

    const isMimeAccepted = !selected.type || ACCEPTED_FILE_TYPES.includes(selected.type);
    if (!isMimeAccepted) {
      setValidationError('Unsupported file format. Please upload an Excel (.xlsx) file.');
      return false;
    }

    return true;
  }, []);

  const handleFileSelection = useCallback(
    (selected: File | null) => {
      if (!selected) {
        return;
      }

      if (!validateFile(selected)) {
        setFile(null);
        setErrors([]);
        setResponse(null);
        setDownloadLink(null);
        return;
      }

      setValidationError(null);
      setFile(selected);
      setErrors([]);
      setResponse(null);
      setDownloadLink(null);
    },
    [validateFile],
  );

  const handleFileChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const selected = event.target.files?.[0] ?? null;
      handleFileSelection(selected);
    },
    [handleFileSelection],
  );

  const handleDragOver = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isDragging) {
      setIsDragging(true);
    }
  }, [isDragging]);

  const handleDragLeave = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setIsDragging(false);
      const selected = event.dataTransfer.files?.[0] ?? null;
      handleFileSelection(selected);
    },
    [handleFileSelection],
  );

  const handleBrowseClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const parseFilenameFromDisposition = useCallback((headerValue: string | null) => {
    if (!headerValue) return null;

    const utfMatch = headerValue.match(/filename\*=UTF-8''([^;]+)/i);
    if (utfMatch?.[1]) {
      try {
        return decodeURIComponent(utfMatch[1].trim());
      } catch {
        return utfMatch[1].trim();
      }
    }

    const plainMatch = headerValue.match(/filename="?([^";]+)"?/i);
    if (plainMatch?.[1]) {
      return plainMatch[1].trim();
    }

    return null;
  }, []);

  const buildAuthHeaders = useCallback(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      throw new Error('Please login again to continue.');
    }

    return {
      Authorization: `Bearer ${token}`,
    };
  }, []);

  const fetchTemplateSections = useCallback(async (selectedYear: string) => {
    const headers = buildAuthHeaders();

    if (selectedYear === 'all') {
      const response = await fetch(`${apiBase}/classes`, { headers });
      const payload = await parseJsonSafely(response);
      if (!response.ok) {
        const message =
          payload && typeof payload === 'object'
            ? (payload as { error?: string; message?: string }).error ||
              (payload as { error?: string; message?: string }).message ||
              'Failed to load sections.'
            : 'Failed to load sections.';
        throw new Error(message);
      }

      const sections = Array.from(
        new Set(((payload as Array<{ section?: string }>) || []).map((item) => item.section).filter(Boolean))
      ).sort() as string[];
      setTemplateSections(sections);
      return;
    }

    const response = await fetch(`${apiBase}/classes/sections?year=${encodeURIComponent(selectedYear)}`, { headers });
    const payload = await parseJsonSafely(response);
    if (!response.ok) {
      const message =
        payload && typeof payload === 'object'
          ? (payload as { error?: string; message?: string }).error ||
            (payload as { error?: string; message?: string }).message ||
            'Failed to load sections.'
          : 'Failed to load sections.';
      throw new Error(message);
    }

    const sections = Array.isArray(payload) ? payload.filter((value): value is string => typeof value === 'string') : [];
    setTemplateSections(sections);
  }, [buildAuthHeaders]);

  const fetchTemplateSubjects = useCallback(async (selectedYear: string) => {
    if (selectedYear === 'all') {
      setTemplateSubjects([]);
      setTemplateAllSubjects(true);
      setTemplateSubjectId('');
      return;
    }

    const headers = buildAuthHeaders();
    const response = await fetch(
      `${apiBase}/subjects?year=${encodeURIComponent(selectedYear)}&semester=${encodeURIComponent(templateSemester)}`,
      { headers }
    );

    const payload = await parseJsonSafely(response);
    if (!response.ok) {
      const message =
        payload && typeof payload === 'object'
          ? (payload as { error?: string; message?: string }).error ||
            (payload as { error?: string; message?: string }).message ||
            'Failed to load subjects.'
          : 'Failed to load subjects.';
      throw new Error(message);
    }

    const items = Array.isArray(payload) ? payload : [];
    const mapped = items.map((subject) => ({
      id: String(subject.id),
      name: String(subject.name || ''),
      code: subject.code ? String(subject.code) : null,
    }));

    setTemplateSubjects(mapped);

    if (mapped.length === 0) {
      setTemplateAllSubjects(true);
      setTemplateSubjectId('');
      return;
    }

    if (!templateAllSubjects) {
      const exists = mapped.some((subject) => subject.id === templateSubjectId);
      if (!exists) {
        setTemplateSubjectId(mapped[0].id);
      }
    }
  }, [buildAuthHeaders, templateAllSubjects, templateSemester, templateSubjectId]);

  useEffect(() => {
    if (!templateDialogOpen) return;

    let active = true;

    const loadTemplateOptions = async () => {
      try {
        setTemplateValidationError(null);
        await fetchTemplateSections(templateYear);
        if (!active) return;
        await fetchTemplateSubjects(templateYear);
        if (!active) return;

        if (templateYear === 'all') {
          setTemplateSection('all');
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to load template options.';
        if (active) {
          setTemplateValidationError(message);
        }
      }
    };

    loadTemplateOptions();

    return () => {
      active = false;
    };
  }, [fetchTemplateSections, fetchTemplateSubjects, templateDialogOpen, templateYear]);

  useEffect(() => {
    if (!templateDialogOpen) return;
    if (templateYear === 'all') {
      setTemplateSection('all');
      setTemplateAllSubjects(true);
      setTemplateSubjectId('');
      return;
    }

    if (templateSection !== 'all' && templateSections.length > 0 && !templateSections.includes(templateSection)) {
      setTemplateSection('all');
    }
  }, [templateDialogOpen, templateSection, templateSections, templateYear]);

  const handleDownloadTemplate = useCallback(async () => {
    try {
      setTemplateValidationError(null);

      if (!templateYear) {
        setTemplateValidationError('Please select a year.');
        return;
      }

      if (templateYear !== 'all' && !templateAllSubjects && !templateSubjectId) {
        setTemplateValidationError('Please select a subject or choose all subjects.');
        return;
      }

      const headers = buildAuthHeaders();
      const query = new URLSearchParams({
        year: templateYear,
        section: templateSection || 'all',
        semester: templateSemester,
        allSubjects: templateAllSubjects ? 'true' : 'false',
      });

      if (!templateAllSubjects && templateSubjectId) {
        query.set('subjectId', templateSubjectId);
      }

      setTemplateDownloading(true);
      const response = await fetch(`${apiBase}/attendance-overall/template?${query.toString()}`, { headers });

      if (!response.ok) {
        const payload = await parseJsonSafely(response);
        const message =
          payload && typeof payload === 'object'
            ? (payload as { error?: string; message?: string }).error ||
              (payload as { error?: string; message?: string }).message ||
              'Failed to download template.'
            : 'Failed to download template.';
        throw new Error(message);
      }

      const blob = await response.blob();
      const filename =
        parseFilenameFromDisposition(response.headers.get('content-disposition')) ||
        'attendance_template.xlsx';

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast({
        title: 'Template downloaded',
        description: 'The attendance template has been downloaded as .xlsx.',
      });

      setTemplateDialogOpen(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to download template.';
      setTemplateValidationError(message);
      toast({
        title: 'Download failed',
        description: message,
        variant: 'destructive',
      });
    } finally {
      setTemplateDownloading(false);
    }
  }, [
    buildAuthHeaders,
    parseFilenameFromDisposition,
    templateAllSubjects,
    templateSection,
    templateSemester,
    templateSubjectId,
    templateYear,
    toast,
  ]);

  const summaryItems = useMemo(() => {
    if (!response) {
      return [];
    }

    return [
      { label: 'Total Rows', value: response.summary.totalRows },
      { label: 'Validated', value: response.summary.validated },
      { label: 'Processed', value: response.summary.processed },
      { label: 'Inserted', value: response.summary.inserted },
      { label: 'Updated', value: response.summary.updated },
      { label: 'Success', value: response.summary.success },
      { label: 'Failed', value: response.summary.failed },
    ];
  }, [response]);

  const errorPreview = useMemo(() => {
    if (!errors.length) {
      return [];
    }
    return errors.slice(0, 5);
  }, [errors]);

  const groupedErrors = useMemo(() => {
    if (!response || errors.length === 0) {
      return [];
    }

    return groupAttendanceImportErrorsByMessage(errors);
  }, [errors, response]);

  const hasMoreErrors = errors.length > errorPreview.length;

  useEffect(() => {
    let csvDownload: { revoke: () => void; url: string; filename: string } | null = null;

    if (response?.errorReport && response.errorReport.rows.length > 0) {
      csvDownload = createCsvDownloadUrl(response.errorReport);
      setDownloadLink({ url: csvDownload.url, filename: csvDownload.filename });
    } else {
      setDownloadLink(null);
    }

    return () => {
      if (csvDownload) {
        csvDownload.revoke();
      }
    };
  }, [response?.errorReport]);

  const handleSubmit = useCallback(async () => {
    if (!file) {
      setValidationError('Please select a file to import.');
      return;
    }

    if (!validateFile(file)) {
      return;
    }

    if (!reportingPeriodStart || !reportingPeriodEnd) {
      setValidationError('Please select both the reporting period start and end dates.');
      return;
    }

    if (reportingPeriodStart > reportingPeriodEnd) {
      setValidationError('The reporting period start date must be on or before the end date.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('reportingPeriodStart', reportingPeriodStart);
    formData.append('reportingPeriodEnd', reportingPeriodEnd);

    try {
      setIsSubmitting(true);
      setValidationError(null);
      setErrors([]);
      setDownloadLink(null);

      const result = await importOverallAttendance(formData);
      setResponse(result);
      setErrors(result.errors ?? []);
      onSuccess?.(result);

      const message = result.summary.success > 0
        ? `Imported ${result.summary.success} row${result.summary.success === 1 ? '' : 's'} successfully.`
        : 'Import completed without successful rows.';
      toast({
        title: 'Overall attendance import complete',
        description: message,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to import attendance.';
      setValidationError(message);
      toast({
        title: 'Import failed',
        description: message,
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  }, [file, onSuccess, reportingPeriodEnd, reportingPeriodStart, toast, validateFile]);

  return (
    <Dialog open={open} onOpenChange={handleDialogClose}>
      <DialogContent className="max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 rounded-lg bg-[#fbf4ea] border-2 border-[#8b0000]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold text-[#8b0000]">
            <UploadCloud className="h-5 w-5" />
            Import Overall Attendance
          </DialogTitle>
          <DialogDescription className="flex items-start gap-2 text-[#a52a2a]">
            <FileSpreadsheet className="h-4 w-4 mt-0.5" />
            <span>
              Upload an Excel (.xlsx) workbook that keeps the two-row header structure—Email ID and Section first,
              then each subject with side-by-side CC (classes conducted) and CA (classes attended) columns.
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={cn(
              'relative flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-6 text-center transition-colors',
              isDragging ? 'border-[#a52a2a] bg-[#fde8e6]' : 'border-[#8b0000]/40 bg-[#fffaf6] hover:border-[#8b0000]'
            )}
          >
            <UploadCloud className="h-10 w-10 text-[#8b0000]" />
            <div>
              <p className="text-base font-semibold text-[#8b0000]">Drag and drop your file here</p>
              <p className="text-sm text-[#a52a2a]">or</p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={handleBrowseClick}
              className="border-[#8b0000] text-[#8b0000] hover:bg-[#fde8e6]"
              disabled={isSubmitting}
            >
              Browse files
            </Button>
            <Input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={handleFileChange}
            />
            <p className="text-xs text-[#a52a2a]">Accepted format: .xlsx (Excel Workbook)</p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {file ? (
              <div className="flex flex-col sm:flex-row sm:items-center gap-1 text-sm text-[#8b0000]">
                <span className="font-semibold">Selected:</span>
                <span className="break-all">{file.name}</span>
              </div>
            ) : (
              <span className="text-sm text-[#a52a2a]">No file selected yet.</span>
            )}
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="border-[#8b0000] text-[#8b0000] hover:bg-[#fde8e6] flex items-center gap-2"
                onClick={() => {
                  setTemplateValidationError(null);
                  setTemplateDialogOpen(true);
                }}
              >
                <Download className="h-4 w-4" />
                Download template
              </Button>
              {file && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleReset}
                  className="text-[#8b0000] hover:bg-[#fde8e6] flex items-center gap-2"
                  disabled={isSubmitting}
                >
                  <RotateCcw className="h-4 w-4" />
                  Reset
                </Button>
              )}
            </div>
          </div>
          <p className="text-xs text-[#5c3b33]">
            Need a reference?{' '}
            <button
              type="button"
              onClick={() => {
                setTemplateValidationError(null);
                setTemplateDialogOpen(true);
              }}
              className="font-semibold text-[#8b0000] underline-offset-2 hover:underline"
            >
              Download the overall attendance template
            </button>{' '}
           to review the matrix layout, sample data, and in-file formatting notes.
          </p>

          <p className="flex items-start gap-2 text-xs text-[#5c3b33]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 text-[#a52a2a]" />
            <span>
              Each subject column pair should remain as <span className="font-semibold">CC</span> = classes conducted and{' '}
              <span className="font-semibold">CA</span> = classes attended so totals can be calculated correctly.
            </span>
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="reporting-period-start" className="text-sm font-semibold text-[#8b0000]">
                Reporting period start
              </Label>
              <Input
                id="reporting-period-start"
                type="date"
                value={reportingPeriodStart}
                onChange={(event) => {
                  setReportingPeriodStart(event.target.value);
                  setValidationError(null);
                }}
                max={reportingPeriodEnd || undefined}
                disabled={isSubmitting}
                className="border-[#8b0000]/40 bg-white focus-visible:border-[#8b0000] focus-visible:ring-[#8b0000]"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reporting-period-end" className="text-sm font-semibold text-[#8b0000]">
                Reporting period end
              </Label>
              <Input
                id="reporting-period-end"
                type="date"
                value={reportingPeriodEnd}
                onChange={(event) => {
                  setReportingPeriodEnd(event.target.value);
                  setValidationError(null);
                }}
                min={reportingPeriodStart || undefined}
                disabled={isSubmitting}
                className="border-[#8b0000]/40 bg-white focus-visible:border-[#8b0000] focus-visible:ring-[#8b0000]"
              />
            </div>
          </div>

          {validationError && (
            <div className="flex items-start gap-2 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4" />
              <span>{validationError}</span>
            </div>
          )}

          {response && (
            <div className="space-y-4 rounded-lg border border-[#8b0000]/40 bg-white p-4 shadow-sm">
              <h3 className="text-lg font-semibold text-[#8b0000]">Import summary</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {summaryItems.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-md border border-[#8b0000]/40 bg-[#fffaf6] p-3 text-center"
                  >
                    <p className="text-xs uppercase tracking-wide text-[#a52a2a]">{item.label}</p>
                    <p className="text-xl font-bold text-[#8b0000]">{item.value}</p>
                  </div>
                ))}
              </div>

              {response.metadata && (
                <div className="grid gap-1 text-sm text-[#5c3b33]">
                  {response.metadata.originalName && (
                    <p>
                      <span className="font-semibold">Original file:</span> {response.metadata.originalName}
                    </p>
                  )}
                  {response.metadata.attemptedAt && (
                    <p>
                      <span className="font-semibold">Imported at:</span> {formatISTDateTime(response.metadata.attemptedAt, {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                        hour12: true,
                      })}
                    </p>
                  )}
                  {response.metadata.reportingPeriodStart && response.metadata.reportingPeriodEnd && (
                    <p>
                      <span className="font-semibold">Reporting period:</span> {response.metadata.reportingPeriodStart} – {response.metadata.reportingPeriodEnd}
                    </p>
                  )}
                </div>
              )}

              {errors.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-red-700">
                      <AlertTriangle className="h-4 w-4" /> Validation errors
                    </div>
                    <p className="text-xs text-red-700/80">
                      Showing the first {errorPreview.length} of {errors.length} error{errors.length === 1 ? '' : 's'}.
                    </p>
                  </div>
                  {groupedErrors.length > 0 && (
                    <div className="space-y-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                      <div className="space-y-1">
                        <p className="font-semibold">Top issues</p>
                        <p className="text-xs text-red-700/80">
                          Rows with these errors were skipped. Fix the highlighted students or subjects, then re-import to
                          include them in the summary.
                        </p>
                      </div>
                      <ul className="space-y-1">
                        {groupedErrors.map((group) => {
                          const hint = getAttendanceImportErrorHint(group.message);
                          return (
                            <li
                              key={group.message}
                              className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-2"
                            >
                              <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-2 sm:flex-1">
                                <span className="font-medium">
                                  {group.count} row{group.count === 1 ? '' : 's'}:
                                </span>
                                <span className="text-sm font-normal text-red-700/90 sm:flex-1">
                                  {group.message}
                                </span>
                              </div>
                              {hint && (
                                <span className="text-xs text-red-700/70 sm:ml-auto sm:max-w-sm">
                                  Hint: {hint}
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                  <ScrollArea className="max-h-48 rounded border border-red-200 bg-red-50">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-red-100">
                          <TableHead className="w-24">Row</TableHead>
                          <TableHead>Error</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {errorPreview.map((error, index) => (
                          <TableRow key={`${error.rowNumber ?? 'general'}-${index}`} className="border-b border-red-200">
                            <TableCell className="font-medium">
                              {error.rowNumber ? error.rowNumber : '—'}
                            </TableCell>
                            <TableCell className="text-sm">{error.message}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    <ScrollBar orientation="vertical" />
                  </ScrollArea>
                  {downloadLink && (
                    <div
                      className={cn(
                        'flex flex-wrap items-center gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700',
                        hasMoreErrors ? 'justify-between' : 'justify-end'
                      )}
                    >
                      {hasMoreErrors && (
                        <span>Download the full error report to review every failed row.</span>
                      )}
                      <Button
                        asChild
                        variant="outline"
                        className="border-red-300 text-red-700 hover:bg-red-100 flex items-center gap-2"
                      >
                        <a href={downloadLink.url} download={downloadLink.filename}>
                          <Download className="h-4 w-4" /> Download errors CSV
                        </a>
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:justify-between sm:gap-0">
          <div className="flex items-center gap-2 text-sm text-[#a52a2a]">
            <CheckCircle2 className="h-4 w-4 text-[#8b0000]" /> Ensure your file follows the template structure.
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleDialogClose(false)}
              className="border-[#8b0000] text-[#8b0000] hover:bg-[#fde8e6]"
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || !file}
              className="bg-[#8b0000] text-white hover:bg-[#a52a2a] flex items-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                    />
                  </svg>
                  Importing...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" /> Import
                </>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>

      <Dialog
        open={templateDialogOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setTemplateValidationError(null);
          }
          setTemplateDialogOpen(nextOpen);
        }}
      >
        <DialogContent className="sm:max-w-lg bg-[#fbf4ea] border-2 border-[#8b0000]">
          <DialogHeader>
            <DialogTitle className="text-[#8b0000]">Download Attendance Template</DialogTitle>
            <DialogDescription className="text-[#a52a2a]">
              Select filters and download a prefilled Excel template with roll numbers, ID numbers, names and hidden emails.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="template-year" className="text-[#8b0000]">Year</Label>
                <select
                  id="template-year"
                  value={templateYear}
                  onChange={(event) => setTemplateYear(event.target.value)}
                  className="w-full rounded-md border border-[#8b0000]/40 bg-white px-3 py-2 text-sm text-[#8b0000] focus:border-[#8b0000] focus:ring-1 focus:ring-[#8b0000]"
                >
                  <option value="1">Year 1</option>
                  <option value="2">Year 2</option>
                  <option value="3">Year 3</option>
                  <option value="4">Year 4</option>
                  <option value="all">All 4 Years</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="template-section" className="text-[#8b0000]">Section</Label>
                <select
                  id="template-section"
                  value={templateSection}
                  onChange={(event) => setTemplateSection(event.target.value)}
                  disabled={templateYear === 'all'}
                  className="w-full rounded-md border border-[#8b0000]/40 bg-white px-3 py-2 text-sm text-[#8b0000] focus:border-[#8b0000] focus:ring-1 focus:ring-[#8b0000] disabled:bg-[#f3ede5]"
                >
                  <option value="all">All Sections</option>
                  {templateSections.map((section) => (
                    <option key={section} value={section}>
                      Section {section}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                id="template-all-subjects"
                type="checkbox"
                checked={templateAllSubjects || templateYear === 'all'}
                disabled={templateYear === 'all'}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setTemplateAllSubjects(checked);
                  if (checked) {
                    setTemplateSubjectId('');
                  } else if (templateSubjects.length > 0) {
                    setTemplateSubjectId((prev) => prev || templateSubjects[0].id);
                  }
                }}
                className="h-4 w-4 rounded border-[#8b0000]/40 text-[#8b0000]"
              />
              <Label htmlFor="template-all-subjects" className="text-sm text-[#8b0000]">
                Include all subjects
              </Label>
            </div>

            <div className="space-y-1">
              <Label htmlFor="template-subject" className="text-[#8b0000]">Subject</Label>
              <select
                id="template-subject"
                value={templateSubjectId}
                onChange={(event) => setTemplateSubjectId(event.target.value)}
                disabled={templateAllSubjects || templateYear === 'all'}
                className="w-full rounded-md border border-[#8b0000]/40 bg-white px-3 py-2 text-sm text-[#8b0000] focus:border-[#8b0000] focus:ring-1 focus:ring-[#8b0000] disabled:bg-[#f3ede5]"
              >
                <option value="">Select subject</option>
                {templateSubjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.code ? `${subject.code} - ${subject.name}` : subject.name}
                  </option>
                ))}
              </select>
            </div>

            {templateValidationError && (
              <div className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
                {templateValidationError}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setTemplateDialogOpen(false)}
              disabled={templateDownloading}
              className="border-[#8b0000] text-[#8b0000] hover:bg-[#fde8e6]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleDownloadTemplate}
              disabled={templateDownloading}
              className="bg-[#8b0000] text-white hover:bg-[#a52a2a]"
            >
              {templateDownloading ? 'Downloading...' : 'Download .xlsx'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
};

export default AttendanceOverallImportDialog;
