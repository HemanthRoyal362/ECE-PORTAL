import React from 'react';
import * as XLSX from 'xlsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselPrevious,
  CarouselNext,
  type CarouselApi,
} from '@/components/ui/carousel';
import { Calendar, Users, Search, Filter, Download, CheckCircle, XCircle, Save, RotateCcw } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useMediaQuery } from 'usehooks-ts';
import { useLocation } from 'react-router-dom';
import { useToast } from '@/components/ui/use-toast';
import loaderMp4 from '@/Assets/loader.mp4';
import { getAttendanceSeverity } from '@/utils/attendanceBadges';
import AttendanceOverallImportButton from './AttendanceOverallImportButton';

const MIN_LOADER_TIME = 1500; // milliseconds

interface AttendanceStudent {
  id: string;
  name: string;
  rollNumber: number;
  idNumber: string | null;
  present: boolean | null;
  attendancePercentage: number;
  autoPresentRemark?: string | null;
  autoPresentSources?: string[];
}

interface ExtraClass {
  id: string;
  subject_id: string;
  class_id: string;
  date: string;
  start_time: string;
  end_time: string;
  subject_name: string;
  semester?: string;
}

interface ClassOption {
  id: string;
  year: number;
  semester: number;
  section: string;
}

interface AutoPresentStudent {
  studentId: number;
  sources: string[];
  internships: string[];
  extracurriculars: string[];
  medicalLeaves?: string[];
  remark: string;
}

const apiBase = import.meta.env.VITE_API_URL || '/api';

// ECE Theme colors matching UserManagement
const THEME = {
  bgBeige: '#fbf4ea',
  accent: '#8b0000',
  accentHover: '#a52a2a',
  cardBg: 'bg-white',
  cardShadow: 'shadow-lg',
  textMuted: 'text-gray-600'
};

// Attendance-specific colors (keeping functional color coding)
const ATTENDANCE_COLORS = {
  present: '#10b981', // Green for present
  absent: '#ef4444', // Red for absent
  warning: '#f59e0b', // Amber for warning
  neutral: '#6b7280', // Gray for neutral
  lightPresent: '#f0fdf4', // Light green background
  lightAbsent: '#fef2f2', // Light red background
  lightWarning: '#fffbeb', // Light amber background
};

const formatIdNumber = (value?: string | null) => {
  if (!value) return '—';
  const str = String(value);
  if (!str) return '—';
  return str.charAt(0).toUpperCase() + str.slice(1);
};

const normalizeAttendancePercentage = (value: number) => {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return 0;
  return Number(numericValue.toFixed(2));
};

const formatAttendancePercentage = (value: number) =>
  normalizeAttendancePercentage(value).toFixed(2);

const AttendanceManager: React.FC = () => {
  const {   user } = useAuth();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const initialSubject = searchParams.get('subjectId') || '';
  const initialYear = searchParams.get('year') || '1';
  const initialSection = searchParams.get('section') || 'A';
  const { toast } = useToast();
  // Access control
  const hasFullAccess = user?.role === 'admin' || user?.role === 'hod';
  const isProfessor = user?.role === 'professor';

  // Helper functions
  const getAllowedYears = () => (hasFullAccess ? ['1', '2', '3', '4'] : ['3', '4']);
  const getAllowedSections = () => (hasFullAccess ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B']);
  const getCurrentSemester = () => {
    const month = new Date().getMonth() + 1;
    return month >= 6 && month <= 11 ? '1' : '2';
  };
  const currentSemester = getCurrentSemester();
  const years = getAllowedYears();
  const sections = getAllowedSections();
  const extraSemesters = ['1', '2'];

  // State hooks
  const [selectedYear, setSelectedYear] = React.useState(initialYear);
  const [selectedSection, setSelectedSection] = React.useState(initialSection);
  const [selectedDate, setSelectedDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [subjects, setSubjects] = React.useState<{ id: string; name: string }[]>([]);
  const [selectedSubject, setSelectedSubject] = React.useState(initialSubject);
  const [searchTerm, setSearchTerm] = React.useState('');
  const [api, setApi] = React.useState<CarouselApi | null>(null);
  const [extraClasses, setExtraClasses] = React.useState<ExtraClass[]>([]);
  const [allClasses, setAllClasses] = React.useState<ClassOption[]>([]);
  const [showExtraModal, setShowExtraModal] = React.useState(false);
  const [extraSubject, setExtraSubject] = React.useState('');
  const [extraYear, setExtraYear] = React.useState(initialYear);
  const [extraSection, setExtraSection] = React.useState(initialSection);
  const [extraSemester, setExtraSemester] = React.useState(currentSemester);
  const [extraDate, setExtraDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [extraStart, setExtraStart] = React.useState('');
  const [extraEnd, setExtraEnd] = React.useState('');
  const [extraSubjects, setExtraSubjects] = React.useState<{ id: string; name: string }[]>([]);
  const [extraYears, setExtraYears] = React.useState<string[]>([]);
  const [extraSections, setExtraSections] = React.useState<string[]>([]);
  const [extraOptionsError, setExtraOptionsError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [saveStatus, setSaveStatus] = React.useState<'success' | 'error' | null>(null);
  const [fetching, setFetching] = React.useState(false);
  const [missingPopup, setMissingPopup] = React.useState<string | null>(null);
  const [savingAttendance, setSavingAttendance] = React.useState(false);

  const isDesktop = useMediaQuery('(min-width:768px)');
  const itemsPerPage = isDesktop ? 15 : 9;

  const [students, setStudents] = React.useState<AttendanceStudent[]>([]);
  const [classId, setClassId] = React.useState<string | null>(null);
  const [showExportDialog, setShowExportDialog] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [exportStartDate, setExportStartDate] = React.useState(selectedDate);
  const [exportEndDate, setExportEndDate] = React.useState(selectedDate);
  const [exportYear, setExportYear] = React.useState(selectedYear);
  const [exportSection, setExportSection] = React.useState(selectedSection);
  const [exportSubjects, setExportSubjects] = React.useState<{ id: string; name: string }[]>([]);
  const [exportSubject, setExportSubject] = React.useState(initialSubject);
  const [exportAllSubjects, setExportAllSubjects] = React.useState(false);
  const [exportDownloadAll, setExportDownloadAll] = React.useState(false);
  const [exportSortBy, setExportSortBy] = React.useState<
    'date' | 'period' | 'rollNumber' | 'studentName' | 'status' | 'subjectName'
  >('rollNumber');
  const [exportSortOrder, setExportSortOrder] = React.useState<'asc' | 'desc'>('asc');
  const [exportValidation, setExportValidation] = React.useState<string | null>(null);

  // Fetch all classes for mapping
  React.useEffect(() => {
    const fetchClasses = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${apiBase}/classes`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data: ClassOption[] = await res.json();
          setAllClasses(data);
        }
      } catch (err) {
        console.error('Error fetching classes:', err);
      }
    };
    fetchClasses();
  }, []);

  const exportYearOptions = React.useMemo(() => {
    const yearsFromClasses = Array.from(
      new Set([...allClasses.map((cls) => String(cls.year)), selectedYear])
    ).sort((a, b) => Number(a) - Number(b));

    return ['all', ...yearsFromClasses];
  }, [allClasses, selectedYear]);

  const exportSectionOptions = React.useMemo(() => {
    const filteredClasses = allClasses.filter((cls) =>
      exportYear === 'all' ? true : String(cls.year) === exportYear
    );

    const sectionsFromClasses = Array.from(
      new Set([...filteredClasses.map((cls) => cls.section), selectedSection])
    ).sort();

    return ['all', ...sectionsFromClasses];
  }, [allClasses, exportYear, selectedSection]);

  React.useEffect(() => {
    if (!exportSectionOptions.includes(exportSection)) {
      setExportSection('all');
    }
  }, [exportSection, exportSectionOptions]);

  React.useEffect(() => {
    if (!showExportDialog) return;

    if (exportYear === 'all') {
      setExportSubjects([]);
      setExportAllSubjects(true);
      setExportSubject('');
      return;
    }

    const fetchExportSubjects = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await fetch(
          `${apiBase}/subjects?year=${exportYear}&semester=${currentSemester}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!response.ok) throw new Error('Failed to fetch subjects');
        const data: { id: string; name: string }[] = await response.json();
        setExportSubjects(data);

        if (data.length === 0) {
          setExportSubject('');
          setExportAllSubjects(true);
          return;
        }

        if (!exportAllSubjects) {
          const subjectExists = data.some((subject) => subject.id === exportSubject);
          if (!subjectExists) {
            setExportSubject(data[0].id);
          }
        }
      } catch (err) {
        console.error('Error fetching export subjects:', err);
        setExportSubjects([]);
      }
    };

    fetchExportSubjects();
  }, [apiBase, currentSemester, exportAllSubjects, exportSubject, exportYear, showExportDialog]);

  // Subjects
  React.useEffect(() => {
    const fetchSubjects = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await fetch(
          `${apiBase}/subjects?year=${selectedYear}&semester=${currentSemester}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!response.ok) throw new Error('Failed to fetch subjects');
        const data: { id: string; name: string }[] = await response.json();
        setSubjects(data);
      } catch (err) {
        console.error('Error fetching subjects:', err);
      }
    };
    fetchSubjects();
  }, [selectedYear, currentSemester]);

  // Extra class year and section options
  React.useEffect(() => {
    if (!showExtraModal) return;
    const fetchExtraYears = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${apiBase}/classes`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data: { year: number }[] = await res.json();
          const yrs = Array.from(new Set(data.map((c) => c.year.toString())));
          setExtraYears(yrs);
          if (!yrs.includes(extraYear)) {
            setExtraYear(yrs[0] || '');
          }
        } else {
          setExtraOptionsError('Failed to load years');
        }
      } catch (err) {
        console.error('Error fetching years:', err);
        setExtraOptionsError('Failed to load years');
      }
    };
    fetchExtraYears();
  }, [showExtraModal]);

  React.useEffect(() => {
    if (!showExtraModal || !extraYear) return;
    const fetchExtraSections = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${apiBase}/classes/sections?year=${extraYear}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data: string[] = await res.json();
          setExtraSections(data);
          if (!data.includes(extraSection)) {
            setExtraSection(data[0] || '');
          }
        } else {
          setExtraOptionsError('Failed to load sections');
        }
      } catch (err) {
        console.error('Error fetching sections:', err);
        setExtraOptionsError('Failed to load sections');
      }
    };
    fetchExtraSections();
  }, [extraYear, showExtraModal]);

  // Subjects for extra class modal
  React.useEffect(() => {
    if (!showExtraModal) return;
    const fetchExtraSubjects = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await fetch(
          `${apiBase}/subjects?year=${extraYear}&semester=${extraSemester}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (res.ok) {
          const data: { id: string; name: string }[] = await res.json();
          setExtraSubjects(data);
        }
      } catch (err) {
        console.error('Error fetching subjects:', err);
      }
    };
    fetchExtraSubjects();
  }, [extraYear, extraSemester, showExtraModal]);

  // Convert subject name from URL to ID once subjects arrive
  React.useEffect(() => {
    if (subjects.length > 0 && selectedSubject && isNaN(Number(selectedSubject))) {
      const match = subjects.find((s) => s.name === selectedSubject);
      setSelectedSubject(match ? match.id : '');
    }
  }, [subjects, selectedSubject]);

  // Extra classes for professors
  const fetchExtraClasses = React.useCallback(async () => {
    if (!isProfessor || typeof user?.id !== 'number') return;
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(
        `${apiBase}/extra-classes?professorId=${user.id}&date=${selectedDate}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        const data: ExtraClass[] = await res.json();
        setExtraClasses(data);
      }
    } catch (err) {
      console.error('Error fetching extra classes:', err);
    }
  }, [isProfessor, user?.id, selectedDate]);

  React.useEffect(() => {
    fetchExtraClasses();
  }, [fetchExtraClasses]);

  const handleExportAttendance = React.useCallback(async () => {
    setExportValidation(null);

    if (!exportDownloadAll && exportStartDate && exportEndDate && exportStartDate > exportEndDate) {
      const message = 'Start date cannot be later than end date.';
      setExportValidation(message);
      toast({ variant: 'destructive', title: 'Invalid date range', description: message });
      return;
    }

    const subjectIdForExport = exportDownloadAll
      ? null
      : (
        exportAllSubjects || exportYear === 'all'
          ? null
          : (exportSubject || (exportYear === selectedYear ? selectedSubject : ''))
      );

    if (!exportDownloadAll && !exportAllSubjects && !subjectIdForExport) {
      const message = 'Please choose a subject to export or enable "All subjects".';
      setExportValidation(message);
      toast({ variant: 'destructive', title: 'Subject required', description: message });
      return;
    }

    try {
      setExporting(true);

      const token = localStorage.getItem('token');
      const params = new URLSearchParams();

      if (exportYear !== 'all') {
        params.set('year', exportYear);
      }

      if (exportSection !== 'all') {
        params.set('section', exportSection);
      }

      if (!exportDownloadAll) {
        if (subjectIdForExport) params.set('subjectId', String(subjectIdForExport));
        if (exportStartDate && exportEndDate) {
          params.set('startDate', exportStartDate);
          params.set('endDate', exportEndDate);
        }
      }

      const response = await fetch(`${apiBase}/attendance?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch attendance for export.');
      }

      type AttendanceExportRecord = {
        date: string;
        period?: string | number | null;
        subjectId?: string | number | null;
        subjectName?: string | null;
        subjectCode?: string | null;
        studentName?: string | null;
        rollNumber?: string | number | null;
        present?: boolean | number | null;
        markedByName?: string | null;
        markedBy?: string | number | null;
        year?: string | number | null;
        section?: string | null;
      };

      const records: AttendanceExportRecord[] = await response.json();

      if (!records || records.length === 0) {
        const message = 'No attendance records matched the selected filters.';
        setExportValidation(message);
        toast({ title: 'No records found', description: message });
        return;
      }

      type SubjectGroup = {
        name: string;
        code: string | null;
        year: string;
        section: string;
        records: AttendanceExportRecord[];
      };

      const groups = new Map<string, SubjectGroup>();
      const getSubjectName = (record: AttendanceExportRecord) => {
        const subjectId = record.subjectId ? String(record.subjectId) : null;
        if (record.subjectName) return record.subjectName;
        if (subjectId) {
          const match = exportSubjects.find((s) => s.id === subjectId) || subjects.find((s) => s.id === subjectId);
          if (match) return match.name;
        }
        return 'Unknown Subject';
      };

      const getYearValue = (record: AttendanceExportRecord) => {
        if (record.year !== null && record.year !== undefined && String(record.year).trim() !== '') {
          return String(record.year);
        }
        return exportYear === 'all' ? 'Unknown' : exportYear;
      };

      const getSectionValue = (record: AttendanceExportRecord) => {
        if (record.section && String(record.section).trim() !== '') {
          return String(record.section).toUpperCase();
        }
        return exportSection === 'all' ? 'Unknown' : exportSection;
      };

      const shouldSplitByYear = exportYear === 'all';
      const shouldSplitBySection = exportSection === 'all';
      const shouldSplitBySubject = exportDownloadAll || exportAllSubjects;

      const addToGroup = (record: AttendanceExportRecord) => {
        const yearValue = getYearValue(record);
        const sectionValue = getSectionValue(record);
        const subjectName = getSubjectName(record);
        const subjectKey = record.subjectId ? String(record.subjectId) : subjectName;

        const keyParts = [
          shouldSplitByYear ? `y:${yearValue}` : '',
          shouldSplitBySection ? `s:${sectionValue}` : '',
          shouldSplitBySubject ? `sub:${subjectKey}` : '',
        ].filter(Boolean);

        const key = keyParts.join('|') || 'default';
        if (!groups.has(key)) {
          const titleParts = [
            shouldSplitByYear ? `E${yearValue}` : '',
            shouldSplitBySection ? `Section-${sectionValue}` : '',
            shouldSplitBySubject ? subjectName : '',
          ].filter(Boolean);

          groups.set(key, {
            name: titleParts.join(' ') || subjectName,
            code: record.subjectCode ?? null,
            year: yearValue,
            section: sectionValue,
            records: [],
          });
        }
        groups.get(key)!.records.push(record);
      };

      const toTimestamp = (value?: string | null) => {
        if (!value) return 0;
        const parsed = Date.parse(value);
        return Number.isNaN(parsed) ? 0 : parsed;
      };

      const toNumber = (value?: string | number | null) => {
        if (typeof value === 'number') return value;
        const parsed = Number(value);
        return Number.isNaN(parsed) ? 0 : parsed;
      };

      const toPeriodSortValue = (value?: string | number | null) => {
        if (value === null || value === undefined) return 0;
        if (typeof value === 'number') return value;
        const text = String(value).trim().toLowerCase();
        const extraMatch = text.match(/^extra-(\d+)$/);
        if (extraMatch) return 1000 + Number(extraMatch[1]);
        const numeric = Number(text);
        return Number.isNaN(numeric) ? 0 : numeric;
      };

      const sortedRecords = [...records].sort((a, b) => {
        let left: number | string = '';
        let right: number | string = '';

        switch (exportSortBy) {
          case 'date':
            left = toTimestamp(a.date);
            right = toTimestamp(b.date);
            break;
          case 'period':
            left = toPeriodSortValue(a.period);
            right = toPeriodSortValue(b.period);
            break;
          case 'studentName':
            left = (a.studentName || '').toLowerCase();
            right = (b.studentName || '').toLowerCase();
            break;
          case 'status':
            left = (a.present ? 'present' : 'absent');
            right = (b.present ? 'present' : 'absent');
            break;
          case 'subjectName':
            left = getSubjectName(a).toLowerCase();
            right = getSubjectName(b).toLowerCase();
            break;
          case 'rollNumber':
          default:
            left = toNumber(a.rollNumber);
            right = toNumber(b.rollNumber);
            break;
        }

        if (left < right) return exportSortOrder === 'asc' ? -1 : 1;
        if (left > right) return exportSortOrder === 'asc' ? 1 : -1;

        const leftTie = toNumber(a.rollNumber);
        const rightTie = toNumber(b.rollNumber);
        if (leftTie < rightTie) return exportSortOrder === 'asc' ? -1 : 1;
        if (leftTie > rightTie) return exportSortOrder === 'asc' ? 1 : -1;
        return 0;
      });

      if (exportAllSubjects || exportDownloadAll) {
        sortedRecords.forEach(addToGroup);
      } else {
        const expectedId = subjectIdForExport ? String(subjectIdForExport) : null;
        sortedRecords
          .filter((record) => !expectedId || String(record.subjectId) === expectedId)
          .forEach(addToGroup);
      }

      if (groups.size === 0) {
        const message = 'No attendance records matched the selected subject.';
        setExportValidation(message);
        toast({ title: 'No records found', description: message });
        return;
      }

      const workbook = XLSX.utils.book_new();

      const sanitizeSheetName = (value: string) => {
        const invalidChars = new Set(['\\', '/', '?', '*', '[', ']', ':']);
        const cleaned = value
          .split('')
          .map((char) => (invalidChars.has(char) ? ' ' : char))
          .join('')
          .trim();
        if (!cleaned) return 'Attendance';
        return cleaned.substring(0, 31);
      };

      const sanitizeFilePart = (value: string) => value.replace(/[^a-zA-Z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

      let totalRows = 0;
      const usedSheetNames = new Set<string>();

      groups.forEach((group) => {
        const rows = group.records.map((record) => {
          const periodValue =
            record.period === null || record.period === undefined
              ? ''
              : typeof record.period === 'number'
                ? String(record.period)
                : record.period;
          const status = record.present ? 'Present' : 'Absent';
          return {
            Year: getYearValue(record),
            Section: getSectionValue(record),
            Date: record.date ?? '',
            Period: periodValue,
            'Subject Name': getSubjectName(record),
            'Subject Code': group.code ?? '',
            'Student Name': record.studentName ?? '',
            'Roll Number': record.rollNumber ?? '',
            Status: status,
            'Marked By': record.markedByName ?? (record.markedBy ? String(record.markedBy) : ''),
          };
        });

        totalRows += rows.length;

        const baseName = sanitizeSheetName(group.name);
        let sheetName = baseName;
        let attempt = 1;
        while (usedSheetNames.has(sheetName)) {
          sheetName = sanitizeSheetName(`${baseName}-${attempt + 1}`);
          attempt += 1;
        }
        usedSheetNames.add(sheetName);

        const worksheet = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
      });

      const filenameParts = [
        'Attendance',
        `Year${sanitizeFilePart(exportYear)}`,
        `Section${sanitizeFilePart(exportSection)}`,
      ];

      if (exportAllSubjects) {
        filenameParts.push('AllSubjects');
      } else {
        const firstGroup = groups.values().next().value as SubjectGroup | undefined;
        if (firstGroup?.name) {
          filenameParts.push(sanitizeFilePart(firstGroup.name));
        }
      }

      if (exportDownloadAll) {
        filenameParts.push('AllData');
      } else if (exportStartDate && exportEndDate) {
        if (exportStartDate === exportEndDate) {
          filenameParts.push(exportStartDate);
        } else {
          filenameParts.push(`${exportStartDate}_to_${exportEndDate}`);
        }
      }

      filenameParts.push(`SortBy${exportSortBy}`);
      filenameParts.push(exportSortOrder === 'asc' ? 'Asc' : 'Desc');

      const fileName = `${filenameParts.filter(Boolean).join('_')}.xlsx`;

      XLSX.writeFile(workbook, fileName);

      toast({
        title: 'Export complete',
        description: `Attendance exported for ${totalRows} record${totalRows === 1 ? '' : 's'}.`,
      });

      setShowExportDialog(false);
    } catch (err) {
      console.error('Error exporting attendance:', err);
      const description = err instanceof Error ? err.message : 'An unexpected error occurred while exporting attendance.';
      toast({ variant: 'destructive', title: 'Export failed', description });
      setExportValidation(description);
    } finally {
      setExporting(false);
    }
  }, [
    exportAllSubjects,
    exportDownloadAll,
    exportEndDate,
    exportSection,
    exportSortBy,
    exportSortOrder,
    exportStartDate,
    exportSubject,
    exportSubjects,
    exportYear,
    selectedSubject,
    selectedYear,
    subjects,
    toast,
  ]);

  const fetchAutoPresentStudents = React.useCallback(async () => {
    const map = new Map<string, AutoPresentStudent>();
    if (!selectedYear || !selectedSection || !selectedDate) {
      return map;
    }

    try {
      const token = localStorage.getItem('token');
      const params = new URLSearchParams({
        year: selectedYear,
        section: selectedSection,
        date: selectedDate,
      });

      const response = await fetch(`${apiBase}/attendance/auto-present?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        throw new Error('Failed to fetch auto-present students');
      }

      const rows: AutoPresentStudent[] = await response.json();
      rows.forEach((row) => {
        map.set(String(row.studentId), row);
      });
    } catch (error) {
      console.error('Error fetching auto-present students:', error);
    }

    return map;
  }, [selectedDate, selectedSection, selectedYear]);

  // Fetch attendance for current selection
  const fetchAttendance = React.useCallback(async () => {
    try {
      const token = localStorage.getItem('token');
      let url = `${apiBase}/attendance?year=${selectedYear}&section=${selectedSection}&date=${selectedDate}`;
      if (selectedSubject) url += `&subjectId=${selectedSubject}`;

      const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error('Failed to fetch attendance');

      type AttendanceRecord = {
        id: string | number;
        studentId: string | number;
        present: boolean | number;
      };

      const data: AttendanceRecord[] = await response.json();
      const autoPresentMap = await fetchAutoPresentStudents();
      const latestRecordByStudent = new Map<string, AttendanceRecord>();
      data.forEach((record) => {
        const key = String(record.studentId);
        const existing = latestRecordByStudent.get(key);
        const recordId = Number(record.id);
        const existingId = existing ? Number(existing.id) : -1;
        if (!existing || recordId > existingId) {
          latestRecordByStudent.set(key, record);
        }
      });

      setStudents((prev) =>
        prev.map((student) => {
          const record = latestRecordByStudent.get(String(student.id));
          const autoPresent = autoPresentMap.get(String(student.id));
          if (record) {
            return {
              ...student,
              present: autoPresent ? true : Boolean(record.present),
              autoPresentRemark: autoPresent?.remark || null,
              autoPresentSources: autoPresent?.sources || [],
            };
          }

          if (autoPresent) {
            return {
              ...student,
              present: true,
              autoPresentRemark: autoPresent.remark,
              autoPresentSources: autoPresent.sources,
            };
          }

          return { ...student, present: null, autoPresentRemark: null, autoPresentSources: [] };
        })
      );
    } catch (err) {
      console.error('Error fetching attendance:', err);
    }
  }, [selectedDate, selectedYear, selectedSection, selectedSubject, fetchAutoPresentStudents]);

  // Fetch classes, students, then sync attendance + summary
  React.useEffect(() => {
    const fetchData = async () => {
      try {
        const token = localStorage.getItem('token');

        // Classes
        const classRes = await fetch(`${apiBase}/classes`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!classRes.ok) throw new Error('Failed to fetch classes');

        type ClassResponse = { id: string; year: number; section: string };
        const classes: ClassResponse[] = await classRes.json();
        const cls = classes.find((c) => c.year.toString() === selectedYear && c.section === selectedSection);
        const cid = cls?.id || null;
        setClassId(cid);

        // Students
        const studentsRes = await fetch(
          `${apiBase}/students?year=${selectedYear}&section=${selectedSection}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!studentsRes.ok) throw new Error('Failed to fetch students');

        type StudentResponse = {
          id: string;
          name: string;
          rollNumber: number;
          idNumber?: string | null;
          attendancePercentage: number;
        };

        const sdata: StudentResponse[] = await studentsRes.json();
        const mapped: AttendanceStudent[] = sdata.map((s) => ({
          id: s.id,
          name: s.name,
          rollNumber: s.rollNumber,
          idNumber: s.idNumber ?? null,
          attendancePercentage: s.attendancePercentage,
          present: null,
          autoPresentRemark: null,
          autoPresentSources: [],
        }));
        mapped.sort((a, b) => a.rollNumber - b.rollNumber);
        setStudents(mapped);

        // Sync attendance immediately
        await fetchAttendance();

        // Attendance summary (per subject)
        if (cid && selectedSubject) {
          const summaryRes = await fetch(
            `${apiBase}/attendance/summary?classId=${cid}&subjectId=${selectedSubject}`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          if (summaryRes.ok) {
            type SummaryResponse = { studentId: string; attendancePercentage: number };
            const summary: SummaryResponse[] = await summaryRes.json();
            setStudents((prev) =>
              prev.map((student) => {
                const rec = summary.find((s) => String(s.studentId) === String(student.id));
                return rec
                  ? { ...student, attendancePercentage: normalizeAttendancePercentage(rec.attendancePercentage) }
                  : student;
              })
            );
          }
        }
      } catch (err) {
        console.error('Error fetching students:', err);
      }
    };

    fetchData();
  }, [selectedYear, selectedSection, selectedSubject, fetchAttendance, isProfessor]);

  // Keep carousel on first page when layout changes
  React.useEffect(() => {
    api?.scrollTo(0);
  }, [api, isDesktop, selectedYear, selectedSection, selectedSubject, selectedDate]);

  // Attendance toggles
  const toggleAttendance = (studentId: string) => {
    const student = students.find((item) => item.id === studentId);
    if (student?.autoPresentRemark) {
      toast({
        title: 'Auto-present student',
        description: student.autoPresentRemark,
      });
      setStudents((prev) =>
        prev.map((item) =>
          item.id === studentId ? { ...item, present: true } : item
        )
      );
      return;
    }

    setStudents((prev) =>
      prev.map((student) =>
        student.id === studentId
          ? { ...student, present: student.present === null ? true : !student.present }
          : student
      )
    );
  };

  const clearAttendance = (studentId: string) => {
    const student = students.find((item) => item.id === studentId);
    if (student?.autoPresentRemark) {
      toast({
        title: 'Auto-present student',
        description: student.autoPresentRemark,
      });
      setStudents((prev) =>
        prev.map((item) =>
          item.id === studentId ? { ...item, present: true } : item
        )
      );
      return;
    }

    setStudents((prev) =>
      prev.map((student) => (student.id === studentId ? { ...student, present: null } : student))
    );
  };

  const markAllPresent = () => {
    setStudents((prev) => prev.map((s) => ({ ...s, present: true })));
  };

  const markAllAbsent = () => {
    const lockedStudents = students.filter((student) => student.autoPresentRemark);
    if (lockedStudents.length) {
      toast({
        title: 'Auto-present students locked',
        description: `${lockedStudents.length} student(s) are on approved internship/extra-curricular/medical leave and remain present.`,
      });
    }

    setStudents((prev) =>
      prev.map((student) =>
        student.autoPresentRemark
          ? { ...student, present: true }
          : { ...student, present: false }
      )
    );
  };

  // Search + pagination
  const filteredStudents = students.filter(
    (student) =>
      student.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (student.idNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      student.rollNumber.toString().includes(searchTerm)
  );

  const studentChunks = React.useMemo(() => {
    const chunks: AttendanceStudent[][] = [];
    for (let i = 0; i < filteredStudents.length; i += itemsPerPage) {
      chunks.push(filteredStudents.slice(i, i + itemsPerPage));
    }
    return chunks;
  }, [filteredStudents, itemsPerPage]);

  // Summary widgets
  const presentCount = students.filter((s) => s.present === true).length;
  const absentCount = students.filter((s) => s.present === false).length;
  const attendanceRate =
    students.length > 0
      ? normalizeAttendancePercentage(
          students.reduce((sum, s) => sum + s.attendancePercentage, 0) / students.length
        )
      : 0;

  // ECE-themed loader matching UserManagement
  const EceVideoLoader: React.FC = () => (
    <div className="flex flex-col items-center justify-center min-h-[300px] py-12">
      <video
        src={loaderMp4}
        autoPlay
        loop
        muted
        playsInline
        className="w-40 h-40 object-contain mb-4 rounded-lg shadow-lg"
        aria-label="Loading animation"
      />
      <div className="font-semibold text-lg tracking-wide" style={{ color: THEME.accent }}>
        Loading Attendance...
      </div>
      <div className="text-sm mt-1 text-gray-600">Fetching attendance data, please wait</div>
    </div>
  );

  // Minimal loader timing
  React.useEffect(() => {
    const fetchAll = async () => {
      const start = Date.now();
      try {
        // Effects above fetch data individually; we just keep a graceful loader duration.
      } catch {
        setError('Failed to load attendance data');
      } finally {
        const elapsed = Date.now() - start;
        if (elapsed < MIN_LOADER_TIME) {
          setTimeout(() => setLoading(false), MIN_LOADER_TIME - elapsed);
        } else {
          setLoading(false);
        }
      }
    };
    fetchAll();
  }, []);

  // Helper: Check for missing required fields
  const getMissingFields = () => {
    const missing: string[] = [];
    if (!selectedYear) missing.push('Year');
    if (!selectedSection) missing.push('Section');
    if (!selectedSubject) missing.push('Subject');
    if (!selectedDate) missing.push('Date');
    return missing;
  };

  // Modified fetchData logic: only fetch when all required fields are selected
  React.useEffect(() => {
    const shouldFetch = selectedYear && selectedSection && selectedSubject && selectedDate;

    if (!shouldFetch) {
      const missing = getMissingFields();
      if (missing.length > 0) {
        setMissingPopup(`Please select: ${missing.join(', ')}`);
        setTimeout(() => setMissingPopup(null), 2500);
      }
      return;
    }

    const fetchData = async () => {
      setFetching(true);
      try {
        const token = localStorage.getItem('token');

        // Classes
        const classRes = await fetch(`${apiBase}/classes`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!classRes.ok) throw new Error('Failed to fetch classes');

        type ClassResponse = { id: string; year: number; section: string };
        const classes: ClassResponse[] = await classRes.json();
        const cls = classes.find((c) => c.year.toString() === selectedYear && c.section === selectedSection);
        const cid = cls?.id || null;
        setClassId(cid);

        // Students
        const studentsRes = await fetch(
          `${apiBase}/students?year=${selectedYear}&section=${selectedSection}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!studentsRes.ok) throw new Error('Failed to fetch students');

        type StudentResponse = {
          id: string;
          name: string;
          rollNumber: number;
          idNumber?: string | null;
          attendancePercentage: number;
        };

        const sdata: StudentResponse[] = await studentsRes.json();
        const mapped: AttendanceStudent[] = sdata.map((s) => ({
          id: s.id,
          name: s.name,
          rollNumber: s.rollNumber,
          idNumber: s.idNumber ?? null,
          attendancePercentage: s.attendancePercentage,
          present: null,
          autoPresentRemark: null,
          autoPresentSources: [],
        }));
        mapped.sort((a, b) => a.rollNumber - b.rollNumber);
        setStudents(mapped);

        // Sync attendance immediately
        await fetchAttendance();

        // Attendance summary (per subject)
        if (cid && selectedSubject) {
          const summaryRes = await fetch(
            `${apiBase}/attendance/summary?classId=${cid}&subjectId=${selectedSubject}`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          if (summaryRes.ok) {
            type SummaryResponse = { studentId: string; attendancePercentage: number };
            const summary: SummaryResponse[] = await summaryRes.json();
            setStudents((prev) =>
              prev.map((student) => {
                const rec = summary.find((s) => String(s.studentId) === String(student.id));
                return rec
                  ? { ...student, attendancePercentage: normalizeAttendancePercentage(rec.attendancePercentage) }
                  : student;
              })
            );
          }
        }
      } catch (err) {
        console.error('Error fetching students:', err);
      } finally {
        setFetching(false);
      }
    };

    fetchData();
    // eslint-disable-next-line
  }, [selectedYear, selectedSection, selectedSubject, selectedDate, isProfessor]);

  // Schedule extra class
  const handleScheduleExtraClass = async () => {
    try {
      const token = localStorage.getItem('token');
      let classId = allClasses.find(
        (c) => c.year.toString() === extraYear && c.section === extraSection
      )?.id;
      if (!classId) {
        const res = await fetch(`${apiBase}/classes`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data: { id: string; year: number; section: string }[] = await res.json();
          const cls = data.find((c) => c.year.toString() === extraYear && c.section === extraSection);
          classId = cls?.id;
        }
      }
      if (!classId) {
        toast({ description: 'Class not found' });
        return;
      }
      const response = await fetch(`${apiBase}/extra-classes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          subjectId: extraSubject,
          classId,
          date: extraDate,
          startTime: extraStart,
          endTime: extraEnd,
          semester: extraSemester,
        }),
      });
      if (!response.ok) throw new Error('Failed to schedule extra class');
      toast({ description: 'Extra class scheduled' });
      setShowExtraModal(false);
      setExtraSubject('');
      setExtraStart('');
      setExtraEnd('');
      setExtraSemester(currentSemester);
      fetchExtraClasses();
    } catch (err) {
      toast({ description: 'Failed to schedule extra class' });
    }
  };

  // Save Attendance Handler
  const handleSaveAttendance = async () => {
    const missing = [];
    if (!selectedYear) missing.push('Year');
    if (!selectedSection) missing.push('Section');
    if (!selectedSubject) missing.push('Subject');
    if (!selectedDate) missing.push('Date');
    if (missing.length > 0) {
      setMissingPopup(`Please select: ${missing.join(', ')}`);
      setTimeout(() => setMissingPopup(null), 2500);
      return;
    }
    setSavingAttendance(true);
    try {
      const token = localStorage.getItem('token');
      const attendanceData = students
        .filter((s) => s.present !== null)
        .map((s) => ({ studentId: Number(s.id), present: s.present }));
      const response = await fetch(`${apiBase}/attendance/bulk`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          subjectId: selectedSubject,
          date: selectedDate,
          attendanceData,
          markedBy: user?.id,
        }),
      });
      if (!response.ok) throw new Error('Failed to save attendance');
      const result = await response.json();

      setSaveStatus('success');
      setTimeout(() => setSaveStatus(null), 2000);
      if (Array.isArray(result?.autoPresentAdjustments) && result.autoPresentAdjustments.length) {
        const preview = result.autoPresentAdjustments
          .slice(0, 3)
          .map((item: { remark?: string }) => item.remark)
          .filter(Boolean)
          .join(' | ');
        const extraCount = result.autoPresentAdjustments.length > 3
          ? ` (+${result.autoPresentAdjustments.length - 3} more)`
          : '';
        toast({
          title: 'Auto-present applied',
          description: `${result.autoPresentAdjustments.length} student(s) were forced as present.${preview ? ` ${preview}${extraCount}` : ''}`,
        });
      }
      await fetchAttendance();
    } catch (err) {
      setSaveStatus('error');
      setTimeout(() => setSaveStatus(null), 2000);
    } finally {
      setSavingAttendance(false);
    }
  };

  if (loading)
    return (
      <div className="p-0 flex items-center justify-center min-h-screen" style={{ backgroundColor: THEME.bgBeige }}>
        <EceVideoLoader />
      </div>
    );
  if (error) return <div className="p-8 text-center text-red-600">{error}</div>;

  return (
    <div className="min-h-screen w-full" style={{ backgroundColor: THEME.bgBeige }}>
      <div className="mx-auto w-full max-w-7xl px-2 sm:px-4 md:px-8 py-3 sm:py-6 md:py-8 space-y-3 sm:space-y-6">
        {/* Header */}
        <Card className={`${THEME.cardBg} ${THEME.cardShadow} rounded-xl hover:shadow-xl transition-all`}>
          <CardContent className="p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
              <div className="space-y-1">
                <h1
                  className="text-xl sm:text-3xl md:text-4xl font-bold tracking-tight"
                  style={{ color: THEME.accent }}
                >
                  Attendance Management
                </h1>
                <p className="text-xs sm:text-base text-gray-600">
                  Mark and track student attendance
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
                {isProfessor && (
                  <Button
                    variant="outline"
                    className="border rounded-md px-2 py-1 text-sm sm:text-base border-gray-300 hover:bg-gray-50"
                    style={{ color: THEME.accent }}
                    onClick={() => {
                      setExtraYear(selectedYear);
                      setExtraSection(selectedSection);
                      setExtraDate(selectedDate);
                      setExtraSemester(currentSemester);
                      setExtraSubject('');
                      setExtraStart('');
                      setExtraEnd('');
                      setShowExtraModal(true);
                    }}
                  >
                    Schedule Extra Class
                  </Button>
                )}
                <Button
                  variant="outline"
                  className="border rounded-md px-2 py-1 text-sm sm:text-base border-gray-300 hover:bg-gray-50"
                  style={{ color: THEME.accent }}
                  aria-label="Download attendance"
                  onClick={() => {
                    setExportValidation(null);
                    setExportAllSubjects(false);
                    setExportDownloadAll(false);
                    setExportSubject(selectedSubject);
                    setExportStartDate(selectedDate);
                    setExportEndDate(selectedDate);
                    setExportYear(selectedYear);
                    setExportSection(selectedSection);
                    setExportSortBy('rollNumber');
                    setExportSortOrder('asc');
                    setShowExportDialog(true);
                  }}
                >
                  <Download className="h-4 w-4" />
                  <span>Download</span>
                </Button>
                <AttendanceOverallImportButton
                  className="border rounded-md px-2 py-1 text-sm sm:text-base border-gray-300 hover:bg-gray-50"
                  style={{ color: THEME.accent }}
                  defaultYear={selectedYear}
                  defaultSection={selectedSection}
                  defaultSemester={currentSemester}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Class / Subject / Date */}
        <Card className={`${THEME.cardBg} ${THEME.cardShadow} rounded-xl hover:shadow-xl transition-all`}>
          <CardContent className="p-3 sm:p-5 md:p-6">
            {isProfessor && (
              <div
                className="rounded-lg p-2 mb-3 border"
                style={{ backgroundColor: '#fff5f5', borderColor: '#fca5a5' }}
              >
                <p className="text-xs sm:text-sm" style={{ color: THEME.accent }}>
                  <strong>Professor Access:</strong> Select year, section, subject and date directly.
                </p>
              </div>
            )}

            {/* Responsive filters: 2 in a row on mobile, 4 in a row on desktop */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-4">
              <div className="space-y-1">
                <Label htmlFor="year-select" style={{ color: THEME.accent, fontSize: 13 }}>
                  Year
                </Label>
                <select
                  id="year-select"
                  value={selectedYear}
                  onChange={(e) => {
                    setSelectedYear(e.target.value);
                    setSelectedSubject('');
                  }}
                  className="w-full p-2 rounded-md text-sm border border-gray-300 bg-white focus:border-[#8b0000] focus:ring-1 focus:ring-[#8b0000]"
                  style={{ color: THEME.accent }}
                >
                  {years.map((year) => (
                    <option key={year} value={year}>
                      {year}st Year
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="section-select" style={{ color: THEME.accent, fontSize: 13 }}>
                  Section
                </Label>
                <select
                  id="section-select"
                  value={selectedSection}
                  onChange={(e) => setSelectedSection(e.target.value)}
                  className="w-full p-2 rounded-md text-sm border border-gray-300 bg-white focus:border-[#8b0000] focus:ring-1 focus:ring-[#8b0000]"
                  style={{ color: THEME.accent }}
                >
                  {sections.map((section) => (
                    <option key={section} value={section}>
                      Section {section}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1 col-span-2 md:col-span-1">
                <Label htmlFor="subject-select" style={{ color: THEME.accent, fontSize: 13 }}>
                  Subject
                </Label>
                <select
                  id="subject-select"
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  className="w-full p-2 rounded-md text-sm border border-gray-300 bg-white focus:border-[#8b0000] focus:ring-1 focus:ring-[#8b0000]"
                  style={{ color: THEME.accent }}
                >
                  <option value="">Select Subject</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="date-select" style={{ color: THEME.accent, fontSize: 13 }}>
                  Date
                </Label>
                <Input
                  id="date-select"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full text-sm border-gray-300 focus:border-[#8b0000] focus:ring-[#8b0000]"
                  style={{ color: THEME.accent }}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4 md:gap-6">
          {/* Total Students */}
          <Card className={`${THEME.cardBg} ${THEME.cardShadow} rounded-lg hover:shadow-xl transition-all transform hover:-translate-y-1`}>
            <CardContent className="p-3 sm:p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-gray-600">
                    Total Students
                  </p>
                  <p className="text-lg sm:text-2xl font-bold" style={{ color: THEME.accent }}>
                    {students.length}
                  </p>
                </div>
                <div className="p-2 rounded-lg" style={{ backgroundColor: '#e8f0fb' }}>
                  <Users className="h-6 w-6 sm:h-8 sm:w-8 text-[#345b7a]" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Present */}
          <Card className={`${THEME.cardBg} ${THEME.cardShadow} rounded-lg hover:shadow-xl transition-all transform hover:-translate-y-1`}>
            <CardContent className="p-3 sm:p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-gray-600">
                    Present
                  </p>
                  <p className="text-lg sm:text-2xl font-bold" style={{ color: ATTENDANCE_COLORS.present }}>
                    {presentCount}
                  </p>
                </div>
                <div className="p-2 rounded-lg" style={{ backgroundColor: ATTENDANCE_COLORS.lightPresent }}>
                  <CheckCircle className="h-6 w-6 sm:h-8 sm:w-8" style={{ color: ATTENDANCE_COLORS.present }} />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Absent */}
          <Card className={`${THEME.cardBg} ${THEME.cardShadow} rounded-lg hover:shadow-xl transition-all transform hover:-translate-y-1`}>
            <CardContent className="p-3 sm:p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-gray-600">
                    Absent
                  </p>
                  <p className="text-lg sm:text-2xl font-bold" style={{ color: ATTENDANCE_COLORS.absent }}>
                    {absentCount}
                  </p>
                </div>
                <div className="p-2 rounded-lg" style={{ backgroundColor: ATTENDANCE_COLORS.lightAbsent }}>
                  <XCircle className="h-6 w-6 sm:h-8 sm:w-8" style={{ color: ATTENDANCE_COLORS.absent }} />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Attendance Rate */}
          <Card className={`${THEME.cardBg} ${THEME.cardShadow} rounded-lg hover:shadow-xl transition-all transform hover:-translate-y-1`}>
            <CardContent className="p-3 sm:p-5">
              <div className="flex items-center justify-between">
                <div className="w-full">
                  <p className="text-xs font-medium text-gray-600">
                    Attendance Rate
                  </p>
                  <div className="flex items-end justify-between">
                    <p className="text-lg sm:text-2xl font-bold" style={{ color: THEME.accent }}>
                      {formatAttendancePercentage(attendanceRate)}%
                    </p>
                    <div className="p-2 rounded-lg" style={{ backgroundColor: '#fff6e6' }}>
                      <Calendar className="h-6 w-6 sm:h-8 sm:w-8 text-[#b86b2e]" />
                    </div>
                  </div>
                  <div className="mt-2 w-full bg-gray-200 rounded-full h-2">
                    <div 
                      className="h-2 rounded-full transition-all duration-300"
                      style={{ 
                        width: `${attendanceRate}%`,
                        backgroundColor: THEME.accent
                      }}
                    ></div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
        
        {/* Students */}
        <Card className={`${THEME.cardBg} ${THEME.cardShadow} rounded-xl hover:shadow-xl transition-all`}>
          <CardHeader className="pb-2 sm:pb-4">
            <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
              <div className="space-y-1">
                <CardTitle className="text-base sm:text-lg" style={{ color: THEME.accent }}>
                  Student Attendance – Year {selectedYear}, Section {selectedSection}
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm text-gray-600">
                  {selectedDate} • {subjects.find((s) => s.id === selectedSubject)?.name || 'Subject'}
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-1 sm:gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="border rounded px-2 py-1 text-xs sm:text-sm border-gray-300 hover:bg-gray-50"
                  style={{ color: ATTENDANCE_COLORS.present }}
                  onClick={markAllPresent}
                >
                  Mark All Present
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="border rounded px-2 py-1 text-xs sm:text-sm border-gray-300 hover:bg-gray-50"
                  style={{ color: ATTENDANCE_COLORS.absent }}
                  onClick={markAllAbsent}
                >
                  Mark All Absent
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-4 mt-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search students..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 h-8 sm:h-10 border border-gray-300 focus:border-[#8b0000] focus:ring-[#8b0000] bg-white text-sm"
                />
              </div>
              <Button
                variant="outline"
                size="icon"
                className="border rounded border-gray-300 hover:bg-gray-50 h-8 w-8 sm:h-10 sm:w-10"
                style={{ color: THEME.accent }}
              >
                <Filter className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>

          <CardContent className="pt-2 sm:pt-0">
            <Carousel setApi={setApi}>
              <CarouselContent>
                {studentChunks.map((chunk, index) => (
                  <CarouselItem key={index}>
                    <div className="grid grid-cols-2 xs:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-4">
                      {chunk.map((student) => {
                        const severity = getAttendanceSeverity(student.attendancePercentage);
                        const attendanceBadge = {
                          variant: severity === 'good' ? ('default' as const) : severity === 'warning' ? ('secondary' as const) : ('destructive' as const),
                          label: severity === 'good' ? 'Good' : severity === 'warning' ? 'Warning' : 'Critical',
                          color:
                            severity === 'good'
                              ? ATTENDANCE_COLORS.present
                              : severity === 'warning'
                              ? ATTENDANCE_COLORS.warning
                              : ATTENDANCE_COLORS.absent,
                        };
                        const present = student.present === true;
                        const absent = student.present === false;
                        const isAutoPresent = Boolean(student.autoPresentRemark);

                        return (
                          <Card
                            key={student.id}
                            className={[
                              'p-2 sm:p-4 border-2 transition-all cursor-pointer rounded-xl hover:shadow-md',
                              isAutoPresent
                                ? 'border-emerald-400 bg-emerald-50'
                                : '',
                              present
                                ? 'border-green-300 bg-green-50'
                                : absent
                                ? 'border-red-300 bg-red-50'
                                : 'border-gray-200 bg-white',
                            ].join(' ')}
                            onClick={() => toggleAttendance(student.id)}
                          >
                            <div className="flex items-center justify-between mb-1 sm:mb-3">
                              <Checkbox
                                checked={student.present === true}
                                onCheckedChange={() => toggleAttendance(student.id)}
                                onClick={(e) => e.stopPropagation()}
                                disabled={isAutoPresent}
                                className="data-[state=checked]:border-[#8b0000] data-[state=checked]:bg-[#8b0000]"
                              />
                              <div className="flex items-center gap-1">
                                <div
                                  className={[
                                    'w-2 h-2 rounded-full',
                                    present ? 'bg-green-500' : absent ? 'bg-red-500' : 'bg-gray-300',
                                  ].join(' ')}
                                />
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-5 w-5 text-gray-500 hover:text-[#8b0000]"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    clearAttendance(student.id);
                                  }}
                                  disabled={isAutoPresent}
                                  title="Clear"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>

                            <div className="text-center space-y-1.5">
                              <div className="text-lg sm:text-2xl font-extrabold leading-none" style={{ color: THEME.accent }}>
                                {student.rollNumber}
                              </div>
                              <p className="font-medium text-[12px] sm:text-sm text-gray-800 line-clamp-1">
                                {student.name}
                              </p>
                              <p className="text-[10px] sm:text-xs text-gray-500 font-mono break-all">
                                {formatIdNumber(student.idNumber)}
                              </p>
                              {student.autoPresentRemark && (
                                <p className="text-[10px] sm:text-xs text-emerald-700 font-medium line-clamp-2">
                                  {student.autoPresentRemark}
                                </p>
                              )}
                              <div className="flex items-center justify-between mt-1.5">
                                <span className="text-[10px] sm:text-xs font-medium" style={{ color: THEME.accent }}>
                                  {formatAttendancePercentage(student.attendancePercentage)}%
                                </span>
                                <Badge 
                                  variant={attendanceBadge.variant} 
                                  className="hidden md:inline-flex text-[10px]"
                                  style={{ 
                                    backgroundColor: attendanceBadge.color + '20',
                                    color: attendanceBadge.color,
                                    borderColor: attendanceBadge.color
                                  }}
                                >
                                  {attendanceBadge.label}
                                </Badge>
                              </div>
                            </div>
                          </Card>
                        );
                      })}
                    </div>
                  </CarouselItem>
                ))}
              </CarouselContent>

              <div className="mt-2 flex items-center justify-between">
                <CarouselPrevious className="relative left-0 border border-gray-300 hover:bg-gray-50 h-8 w-8" style={{ color: THEME.accent }} />
                <CarouselNext className="relative right-0 border border-gray-300 hover:bg-gray-50 h-8 w-8" style={{ color: THEME.accent }} />
              </div>
            </Carousel>
          </CardContent>
        </Card>

        {/* Loading popup */}
        {fetching && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-[#8b0000] text-white px-4 py-2 rounded shadow-lg flex items-center z-50 text-sm">
            <RotateCcw className="h-4 w-4 animate-spin mr-2" />
            Loading attendance data...
          </div>
        )}

        {/* Missing fields popup */}
        {missingPopup && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-red-600 text-white px-4 py-2 rounded shadow-lg flex items-center z-50 text-sm">
            <XCircle className="h-4 w-4 mr-2" />
            {missingPopup}
          </div>
        )}

        {/* Save */}
        <div className="flex justify-end mt-2">
          <Button
            size="sm"
            className="hover:brightness-95 h-9 px-6 text-sm rounded-lg flex items-center justify-center"
            style={{
              backgroundColor: THEME.accent,
              color: '#fff',
              minWidth: 120,
            }}
            onClick={handleSaveAttendance}
            disabled={saveStatus === 'success' || saveStatus === 'error' || savingAttendance}
          >
            {savingAttendance ? (
              <>
                <RotateCcw className="h-4 w-4 animate-spin mr-2" />
                Saving...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-1" />
                Save Attendance
              </>
            )}
          </Button>
        </div>

        {/* Save status popup */}
        {saveStatus === 'success' && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-green-600 text-white px-4 py-2 rounded shadow-lg flex items-center z-50 text-sm">
            <CheckCircle className="h-4 w-4 mr-2" />
            Attendance saved successfully!
          </div>
        )}
        {saveStatus === 'error' && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-red-600 text-white px-4 py-2 rounded shadow-lg flex items-center z-50 text-sm">
            <XCircle className="h-4 w-4 mr-2" />
            Failed to save attendance!
          </div>
        )}

        <Dialog
          open={showExportDialog}
          onOpenChange={(open) => {
            setShowExportDialog(open);
            if (!open) {
              setExporting(false);
              setExportValidation(null);
            } else {
              setExportStartDate(selectedDate);
              setExportEndDate(selectedDate);
              setExportSubject(selectedSubject);
              setExportAllSubjects(false);
              setExportDownloadAll(false);
              setExportYear(selectedYear);
              setExportSection(selectedSection);
              setExportSortBy('rollNumber');
              setExportSortOrder('asc');
            }
          }}
        >
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Export Attendance</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="export-year">Year</Label>
                  <select
                    id="export-year"
                    value={exportYear}
                    onChange={(e) => setExportYear(e.target.value)}
                    className="w-full p-2 rounded-md text-sm border border-gray-300 bg-white focus:border-[#8b0000] focus:ring-1 focus:ring-[#8b0000]"
                  >
                    {exportYearOptions.map((yearOption) => (
                      <option key={yearOption} value={yearOption}>
                        {yearOption === 'all' ? 'All Years' : `Year ${yearOption}`}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="export-section">Section</Label>
                  <select
                    id="export-section"
                    value={exportSection}
                    onChange={(e) => setExportSection(e.target.value)}
                    className="w-full p-2 rounded-md text-sm border border-gray-300 bg-white focus:border-[#8b0000] focus:ring-1 focus:ring-[#8b0000]"
                  >
                    {exportSectionOptions.map((sectionOption) => (
                      <option key={sectionOption} value={sectionOption}>
                        {sectionOption === 'all' ? 'All Sections' : `Section ${sectionOption}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="export-start-date">Start date</Label>
                  <Input
                    id="export-start-date"
                    type="date"
                    value={exportStartDate}
                    onChange={(e) => setExportStartDate(e.target.value)}
                    disabled={exportDownloadAll}
                    className="text-sm border-gray-300 focus:border-[#8b0000] focus:ring-[#8b0000]"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="export-end-date">End date</Label>
                  <Input
                    id="export-end-date"
                    type="date"
                    value={exportEndDate}
                    onChange={(e) => setExportEndDate(e.target.value)}
                    disabled={exportDownloadAll}
                    className="text-sm border-gray-300 focus:border-[#8b0000] focus:ring-[#8b0000]"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="export-subject">Subject</Label>
                <select
                  id="export-subject"
                  value={exportAllSubjects ? '' : exportSubject}
                  onChange={(e) => setExportSubject(e.target.value)}
                  disabled={exportAllSubjects || exportDownloadAll || exportYear === 'all'}
                  className="w-full p-2 rounded-md text-sm border border-gray-300 bg-white focus:border-[#8b0000] focus:ring-1 focus:ring-[#8b0000]"
                >
                  <option value="">Select Subject</option>
                  {exportSubjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <Checkbox
                  id="export-all-subjects"
                  checked={exportDownloadAll || exportYear === 'all' ? true : exportAllSubjects}
                  disabled={exportDownloadAll || exportYear === 'all'}
                  onCheckedChange={(checked) => {
                    const isChecked = checked === true;
                    setExportAllSubjects(isChecked);
                    if (!isChecked && !exportSubject) {
                      setExportSubject(selectedSubject);
                    }
                  }}
                />
                <Label htmlFor="export-all-subjects" className="text-sm text-gray-700">
                  Export all subjects for this class
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="export-all-data"
                  checked={exportDownloadAll}
                  onCheckedChange={(checked) => {
                    const isChecked = checked === true;
                    setExportDownloadAll(isChecked);
                    if (isChecked) {
                      setExportAllSubjects(true);
                    }
                  }}
                />
                <Label htmlFor="export-all-data" className="text-sm text-gray-700">
                  Download all attendance data (ignore subject/date filters)
                </Label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="export-sort-by">Sort by</Label>
                  <select
                    id="export-sort-by"
                    value={exportSortBy}
                    onChange={(e) =>
                      setExportSortBy(
                        e.target.value as 'date' | 'period' | 'rollNumber' | 'studentName' | 'status' | 'subjectName'
                      )
                    }
                    className="w-full p-2 rounded-md text-sm border border-gray-300 bg-white focus:border-[#8b0000] focus:ring-1 focus:ring-[#8b0000]"
                  >
                    <option value="rollNumber">Roll Number</option>
                    <option value="studentName">Student Name</option>
                    <option value="date">Date</option>
                    <option value="period">Period</option>
                    <option value="subjectName">Subject</option>
                    <option value="status">Status</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="export-sort-order">Sort order</Label>
                  <select
                    id="export-sort-order"
                    value={exportSortOrder}
                    onChange={(e) => setExportSortOrder(e.target.value as 'asc' | 'desc')}
                    className="w-full p-2 rounded-md text-sm border border-gray-300 bg-white focus:border-[#8b0000] focus:ring-1 focus:ring-[#8b0000]"
                  >
                    <option value="asc">Ascending</option>
                    <option value="desc">Descending</option>
                  </select>
                </div>
              </div>
              {exportValidation && (
                <p className="text-sm text-red-600">{exportValidation}</p>
              )}
            </div>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowExportDialog(false)}
                disabled={exporting}
              >
                Cancel
              </Button>
              <Button type="button" onClick={handleExportAttendance} disabled={exporting}>
                {exporting ? 'Exporting...' : 'Export to Excel'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog
          open={showExtraModal}
          onOpenChange={(open) => {
            setShowExtraModal(open);
            if (!open) setExtraSemester(currentSemester);
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Schedule Extra Class</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-1">
                <Label htmlFor="extra-subject">Subject</Label>
                <select
                  id="extra-subject"
                  value={extraSubject}
                  onChange={(e) => setExtraSubject(e.target.value)}
                  className="w-full p-2 rounded-md text-sm border border-gray-300 bg-white"
                >
                  <option value="">Select Subject</option>
                  {extraSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="extra-year">Year</Label>
                  <select
                    id="extra-year"
                    value={extraYear}
                    onChange={(e) => setExtraYear(e.target.value)}
                    className="w-full p-2 rounded-md text-sm border border-gray-300 bg-white"
                    disabled={extraYears.length === 0}
                  >
                    <option value="">{extraYears.length === 0 ? 'Loading...' : 'Select Year'}</option>
                    {extraYears.map((year) => (
                      <option key={year} value={year}>
                        {year}st Year
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="extra-semester">Semester</Label>
                  <select
                    id="extra-semester"
                    value={extraSemester}
                    onChange={(e) => setExtraSemester(e.target.value)}
                    className="w-full p-2 rounded-md text-sm border border-gray-300 bg-white"
                  >
                    {extraSemesters.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="extra-section">Section</Label>
                  <select
                    id="extra-section"
                    value={extraSection}
                    onChange={(e) => setExtraSection(e.target.value)}
                    className="w-full p-2 rounded-md text-sm border border-gray-300 bg-white"
                    disabled={extraSections.length === 0}
                  >
                    <option value="">{extraSections.length === 0 ? 'Select year first' : 'Select Section'}</option>
                    {extraSections.map((section) => (
                      <option key={section} value={section}>
                        {section}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {extraOptionsError && (
                <p className="text-sm text-red-600">{extraOptionsError}</p>
              )}
              <div className="space-y-1">
                <Label htmlFor="extra-date">Date</Label>
                <Input
                  id="extra-date"
                  type="date"
                  value={extraDate}
                  onChange={(e) => setExtraDate(e.target.value)}
                  className="w-full text-sm border-gray-300"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="extra-start">Start Time</Label>
                  <Input
                    id="extra-start"
                    type="time"
                    value={extraStart}
                    onChange={(e) => setExtraStart(e.target.value)}
                    className="w-full text-sm border-gray-300"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="extra-end">End Time</Label>
                  <Input
                    id="extra-end"
                    type="time"
                    value={extraEnd}
                    onChange={(e) => setExtraEnd(e.target.value)}
                    className="w-full text-sm border-gray-300"
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button onClick={handleScheduleExtraClass}>Schedule</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};

export default AttendanceManager;
