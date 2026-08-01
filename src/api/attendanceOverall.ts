const apiBase = import.meta.env.VITE_API_URL || '/api';

const buildAuthHeaders = (headers: HeadersInit = {}): HeadersInit => {
  const token = localStorage.getItem('token');
  if (!token) {
    return headers;
  }

  return {
    ...headers,
    Authorization: `Bearer ${token}`,
  };
};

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

const handleJsonResponse = async <T>(response: Response): Promise<T> => {
  const payload = await parseJsonSafely(response);

  if (!response.ok) {
    const message =
      payload && typeof payload === 'object'
        ? (payload as { error?: string; message?: string }).error ||
          (payload as { error?: string; message?: string }).message ||
          response.statusText
        : response.statusText;
    throw new Error(message || 'Request failed');
  }

  if (payload === null) {
    throw new Error('Unexpected empty response from server.');
  }

  return payload as T;
};

const buildQueryString = (params: Record<string, unknown>): string => {
  const searchParams = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null) {
      return;
    }

    if (typeof value === 'string' && value.trim() === '') {
      return;
    }

    searchParams.set(key, String(value));
  });

  const query = searchParams.toString();
  return query ? `?${query}` : '';
};

export interface AttendanceOverallStudent {
  id: number;
  name: string;
  rollNumber: string | null;
  email: string | null;
}

export interface AttendanceOverallSubject {
  id: number;
  code: string;
  name: string;
}

export interface AttendanceOverallSummary {
  student: AttendanceOverallStudent;
  subject: AttendanceOverallSubject;
  totalClasses: number | null;
  attendedClasses: number | null;
  attendancePercentage: number | null;
  reportingPeriodStart: string | null;
  reportingPeriodEnd: string | null;
}

export interface AttendanceOverallSummaryResponse {
  data: AttendanceOverallSummary[];
  message?: string;
}

export interface AttendanceOverallSummaryFilters {
  classId?: number;
  year?: number;
  semester?: number;
  section?: string;
  department?: string;
  subjectId?: number;
  subjectCode?: string;
  studentId?: number;
  reportingPeriodStart?: string;
  reportingPeriodEnd?: string;
}

export type AttendanceOverallStudentSummaryFilters = Pick<
  AttendanceOverallSummaryFilters,
  'subjectId' | 'subjectCode' | 'reportingPeriodStart' | 'reportingPeriodEnd'
>;

export interface AttendanceOverallImportSummary {
  totalRows: number;
  validated: number;
  processed: number;
  inserted: number;
  updated: number;
  failed: number;
  success: number;
}

export interface AttendanceOverallImportError {
  rowNumber?: number;
  message: string;
}

export interface AttendanceOverallImportErrorReportColumn {
  key: string;
  header: string;
}

export interface AttendanceOverallImportErrorReportRow {
  rowNumber: string;
  studentEmail: string;
  idNumber?: string;
  rollNumber?: string;
  section?: string;
  subjectCode: string;
  subjectName: string;
  totalClasses: string;
  attendedClasses: string;
  attendancePercentage: string;
  error: string;
}

export interface AttendanceOverallImportErrorReport {
  generatedAt: string;
  suggestedFilename: string;
  columns: AttendanceOverallImportErrorReportColumn[];
  rows: AttendanceOverallImportErrorReportRow[];
}

export interface AttendanceOverallImportMetadata {
  uploadedBy?: number | null;
  originalName?: string;
  attemptedAt?: string;
  reportingPeriodStart?: string | null;
  reportingPeriodEnd?: string | null;
  [key: string]: unknown;
}

export interface AttendanceOverallImportResponse {
  metadata: AttendanceOverallImportMetadata;
  summary: AttendanceOverallImportSummary;
  errors: AttendanceOverallImportError[];
  errorReport: AttendanceOverallImportErrorReport | null;
}

export const importOverallAttendance = async (
  formData: FormData
): Promise<AttendanceOverallImportResponse> => {
  const response = await fetch(`${apiBase}/attendance-overall/import`, {
    method: 'POST',
    headers: buildAuthHeaders(),
    body: formData,
  });

  return handleJsonResponse<AttendanceOverallImportResponse>(response);
};

export const fetchAttendanceOverallSummary = async (
  filters: AttendanceOverallSummaryFilters = {}
): Promise<AttendanceOverallSummaryResponse> => {
  const query = buildQueryString(filters);
  const response = await fetch(`${apiBase}/attendance-overall${query}`, {
    headers: buildAuthHeaders({
      Accept: 'application/json',
    }),
  });

  return handleJsonResponse<AttendanceOverallSummaryResponse>(response);
};

export const fetchStudentAttendanceOverallSummary = async (
  studentId: number,
  filters: AttendanceOverallStudentSummaryFilters = {}
): Promise<AttendanceOverallSummaryResponse> => {
  const query = buildQueryString(filters);
  const response = await fetch(`${apiBase}/attendance-overall/student/${studentId}${query}`, {
    headers: buildAuthHeaders({
      Accept: 'application/json',
    }),
  });

  return handleJsonResponse<AttendanceOverallSummaryResponse>(response);
};
