import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import {
  User,
  Mail,
  Phone,
  Calendar,
  GraduationCap,
  ArrowLeft
} from 'lucide-react';
import ResumeBuilder from './ResumeBuilder';
import { useAuth } from '@/contexts/AuthContext';
import ResumeView from './ResumeView';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import { useParams, useNavigate } from 'react-router-dom';
import loaderMp4 from '@/Assets/loader.mp4';

// ECE theme colors
const THEME = {
  bgBeige: '#fbf4ea',
  accent: '#8b0000',
  cardBg: 'bg-white',
  cardShadow: 'shadow-lg',
  textMuted: 'text-gray-600'
};

type ResumePayload = React.ComponentProps<typeof ResumeView>['resumeData'];

type StudentSubject = {
  id: string;
  name: string;
  code: string;
  credits: number;
  type: string;
  marks: number;
  attendance: number;
  totalClasses: number | null;
  attendedClasses: number | null;
  attendancePercentage: number | null;
  reportingPeriodStart: string | null;
  reportingPeriodEnd: string | null;
};

type SemesterRecord = {
  semester: string;
  sgpa: number;
  cgpa: number;
};

type AttendanceHistoryEntry = {
  month: string;
  attendance: number;
};

type StudentProfileData = {
  id: string;
  name: string;
  email: string;
  rollNumber: string;
  phone?: string | null;
  year: number;
  semester: number;
  section: string;
  profileImage?: string | null;
  dateOfBirth?: string | null;
  address?: string | null;
  parentContact?: string | null;
  bloodGroup?: string | null;
  admissionYear?: number | null;
  currentSubjects: StudentSubject[];
  semesterRecords: SemesterRecord[];
  attendanceHistory: AttendanceHistoryEntry[];
  currentGPA: number;
  attendance: number;
  cgpa?: number;
  attendancePercentage?: number;
  [key: string]: unknown;
};

const formatPercentage = (value: number | null | undefined) => {
  if (value === null || value === undefined) {
    return 'N/A';
  }

  return `${new Intl.NumberFormat(undefined, {
    maximumFractionDigits: value % 1 === 0 ? 0 : 2
  }).format(value)}%`;
};

const formatReportingPeriod = (start: string | null, end: string | null) => {
  if (!start && !end) {
    return 'Reporting period unavailable';
  }

  const formatter = new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });

  const toLabel = (value: string | null) => {
    if (!value) {
      return null;
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return null;
    }

    return formatter.format(date);
  };

  const startLabel = toLabel(start);
  const endLabel = toLabel(end);

  if (startLabel && endLabel) {
    return `${startLabel} – ${endLabel}`;
  }

  if (startLabel) {
    return `${startLabel} onwards`;
  }

  if (endLabel) {
    return `Until ${endLabel}`;
  }

  return 'Reporting period unavailable';
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getFirstAvailableValue = (record: Record<string, unknown>, keys: string[]) => {
  for (const key of keys) {
    if (key in record) {
      return record[key];
    }
  }
  return undefined;
};

const toNumber = (value: unknown, fallback = 0) => {
  const numberValue = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numberValue) ? numberValue : fallback;
};

const toNullableNumber = (value: unknown) => {
  if (value === null || value === undefined) {
    return null;
  }

  const numberValue = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
};

const toStringValue = (value: unknown, fallback = '') => {
  if (typeof value === 'string') {
    return value;
  }

  if (value === null || value === undefined) {
    return fallback;
  }

  return String(value);
};

const toNullableString = (value: unknown) => {
  if (value === null || value === undefined) {
    return null;
  }

  return typeof value === 'string' ? value : String(value);
};

const parseStudentSubject = (rawSubject: unknown): StudentSubject => {
  if (!isRecord(rawSubject)) {
    return {
      id: '',
      name: 'Unknown Subject',
      code: '',
      credits: 0,
      type: '',
      marks: 0,
      attendance: 0,
      totalClasses: null,
      attendedClasses: null,
      attendancePercentage: null,
      reportingPeriodStart: null,
      reportingPeriodEnd: null,
    };
  }

  const subjectId = getFirstAvailableValue(rawSubject, ['id', 'subjectId', 'subject_id']);
  const attendancePercentageSource = toNullableNumber(
    getFirstAvailableValue(rawSubject, ['attendancePercentage', 'attendance_percentage'])
  );
  const attendanceValueSource = toNullableNumber(
    getFirstAvailableValue(rawSubject, ['attendance'])
  );

  const attendancePercentage =
    attendancePercentageSource !== null && attendancePercentageSource !== undefined
      ? Number.parseFloat(attendancePercentageSource.toFixed(2))
      : attendanceValueSource !== null && attendanceValueSource !== undefined
        ? Number.parseFloat(attendanceValueSource.toFixed(2))
        : null;

  const totalClasses = toNullableNumber(
    getFirstAvailableValue(rawSubject, ['totalClasses', 'total_classes'])
  );
  const attendedClasses = toNullableNumber(
    getFirstAvailableValue(rawSubject, ['attendedClasses', 'attended_classes'])
  );
  const marksValue = toNumber(getFirstAvailableValue(rawSubject, ['marks']), 0);
  const attendanceValue =
    attendanceValueSource !== null && attendanceValueSource !== undefined
      ? Number.parseFloat(attendanceValueSource.toFixed(2))
      : attendancePercentage !== null && attendancePercentage !== undefined
        ? Number.parseFloat(attendancePercentage.toFixed(2))
        : 0;

  return {
    id: toStringValue(subjectId, ''),
    name: toStringValue(getFirstAvailableValue(rawSubject, ['name']), 'Unknown Subject'),
    code: toStringValue(getFirstAvailableValue(rawSubject, ['code']), ''),
    credits: toNumber(getFirstAvailableValue(rawSubject, ['credits']), 0),
    type: toStringValue(getFirstAvailableValue(rawSubject, ['type']), ''),
    marks: Math.round(marksValue),
    attendance: attendanceValue,
    totalClasses,
    attendedClasses,
    attendancePercentage,
    reportingPeriodStart: toNullableString(
      getFirstAvailableValue(rawSubject, ['reportingPeriodStart', 'reporting_period_start'])
    ),
    reportingPeriodEnd: toNullableString(
      getFirstAvailableValue(rawSubject, ['reportingPeriodEnd', 'reporting_period_end'])
    ),
  };
};

const parseStudentSubjects = (input: unknown): StudentSubject[] => {
  if (!Array.isArray(input)) {
    return [];
  }

  return input.map(parseStudentSubject);
};

const parseSemesterRecords = (input: unknown): SemesterRecord[] => {
  if (!Array.isArray(input)) {
    return [];
  }

  return input
    .map(record => {
      if (!isRecord(record)) {
        return null;
      }

      return {
        semester: toStringValue(getFirstAvailableValue(record, ['semester']), ''),
        sgpa: toNumber(getFirstAvailableValue(record, ['sgpa']), 0),
        cgpa: toNumber(getFirstAvailableValue(record, ['cgpa']), 0),
      };
    })
    .filter((record): record is SemesterRecord => record !== null);
};

const parseAttendanceHistory = (input: unknown): AttendanceHistoryEntry[] => {
  if (!Array.isArray(input)) {
    return [];
  }

  return input
    .map(entry => {
      if (!isRecord(entry)) {
        return null;
      }

      return {
        month: toStringValue(getFirstAvailableValue(entry, ['month']), ''),
        attendance: toNumber(getFirstAvailableValue(entry, ['attendance']), 0),
      };
    })
    .filter((entry): entry is AttendanceHistoryEntry => entry !== null);
};

const isResumePayload = (value: unknown): value is ResumePayload => {
  if (!isRecord(value)) {
    return false;
  }

  const personalInfo = getFirstAvailableValue(value, ['personalInfo']);
  return isRecord(personalInfo);
};

// Loader component using loader.mp4
const Loader = () => (
  <div className="flex flex-col items-center justify-center min-h-[300px] py-12">
    <video
      src={loaderMp4}
      autoPlay
      loop
      muted
      playsInline
      className="w-32 h-32 object-contain mb-4 rounded-lg shadow-lg"
      aria-label="Loading animation"
    />
    <div className="font-semibold text-lg tracking-wide text-[#8b0000]">Loading Profile...</div>
    <div className="text-sm mt-1 text-[#a52a2a]">Fetching student data, please wait</div>
  </div>
);

const StudentProfile = () => {
  const { studentId } = useParams<{ studentId: string }>();
  const { user } = useAuth();
  const id = studentId ?? user?.id;
  const [student, setStudent] = useState<StudentProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resume, setResume] = useState<ResumePayload | null>(null);
  const [loadingResume, setLoadingResume] = useState(true);
  const apiBase = import.meta.env.VITE_API_URL || '/api';
  const navigate = useNavigate();

  useEffect(() => {
    const fetchStudent = async () => {
      if (!id) return;
      try {
        setLoading(true);
        setError(null);
        const token = localStorage.getItem('token');
        const res = await fetch(`${apiBase}/students/${id}/details`, {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          }
        });
        if (!res.ok) {
          if (res.status === 404) {
            setStudent(null);
            setError('Student not found');
          } else {
            throw new Error('Failed to fetch student');
          }
        } else {
          const rawData = await res.json();

          if (!isRecord(rawData)) {
            throw new Error('Invalid student response');
          }

          const normalizedSubjects = parseStudentSubjects(rawData.currentSubjects);
          const normalizedSemesterRecords = parseSemesterRecords(rawData.semesterRecords);
          const normalizedAttendanceHistory = parseAttendanceHistory(rawData.attendanceHistory);

          setStudent({
            ...(rawData as Record<string, unknown>),
            id: toStringValue(getFirstAvailableValue(rawData, ['id']), ''),
            name: toStringValue(getFirstAvailableValue(rawData, ['name']), ''),
            email: toStringValue(getFirstAvailableValue(rawData, ['email']), ''),
            rollNumber: toStringValue(getFirstAvailableValue(rawData, ['rollNumber', 'roll_number']), ''),
            phone: toNullableString(getFirstAvailableValue(rawData, ['phone'])),
            year: toNumber(getFirstAvailableValue(rawData, ['year']), 0),
            semester: toNumber(getFirstAvailableValue(rawData, ['semester']), 0),
            section: toStringValue(getFirstAvailableValue(rawData, ['section']), ''),
            profileImage: toNullableString(getFirstAvailableValue(rawData, ['profileImage', 'profile_image'])),
            dateOfBirth: toNullableString(getFirstAvailableValue(rawData, ['dateOfBirth', 'date_of_birth'])),
            address: toNullableString(getFirstAvailableValue(rawData, ['address'])),
            parentContact: toNullableString(getFirstAvailableValue(rawData, ['parentContact', 'parent_contact'])),
            bloodGroup: toNullableString(getFirstAvailableValue(rawData, ['bloodGroup', 'blood_group'])),
            admissionYear: toNullableNumber(getFirstAvailableValue(rawData, ['admissionYear', 'admission_year'])),
            currentGPA: toNumber(getFirstAvailableValue(rawData, ['currentGPA', 'cgpa']), 0),
            attendance: toNumber(getFirstAvailableValue(rawData, ['attendance', 'attendancePercentage']), 0),
            currentSubjects: normalizedSubjects,
            semesterRecords: normalizedSemesterRecords,
            attendanceHistory: normalizedAttendanceHistory,
            cgpa: toNullableNumber(getFirstAvailableValue(rawData, ['cgpa'])) ?? undefined,
            attendancePercentage:
              toNullableNumber(getFirstAvailableValue(rawData, ['attendancePercentage'])) ?? undefined,
          });
        }
      } catch (err) {
        setError((err as Error).message);
        setStudent(null);
      } finally {
        setLoading(false);
      }
    };
    fetchStudent();
  }, [id, apiBase]);

  useEffect(() => {
    const fetchResume = async () => {
      if (!id) return;
      try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${apiBase}/resumes/${id}`, {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          }
        });
        if (res.ok) {
          const resumeResponse = await res.json();
          if (isResumePayload(resumeResponse)) {
            setResume(resumeResponse);
          } else {
            setResume(null);
          }
        } else {
          setResume(null);
        }
      } catch {
        setResume(null);
      } finally {
        setLoadingResume(false);
      }
    };
    fetchResume();
  }, [id, apiBase]);

  // Responsive tab style using Radix UI data-state for active tab
  const tabTriggerClasses =
    "flex-shrink-0 min-w-[105px] px-2 py-2 sm:px-4 sm:py-2 text-xs sm:text-base font-semibold rounded transition-all " +
    "bg-white text-[#8b0000] hover:bg-[#f3f3f3] border-b-4 border-transparent " +
    "data-[state=active]:bg-[#fde8e6] data-[state=active]:text-[#8b0000] data-[state=active]:border-b-4 data-[state=active]:border-[#8b0000]";

  if (loading) {
    return (
      <div className="min-h-screen w-full px-0 sm:px-0 py-0" style={{ background: THEME.bgBeige }}>
        <Loader />
      </div>
    );
  }

  if (error || !student) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center" style={{ background: THEME.bgBeige }}>
        <div className="text-center text-[#8b0000] text-lg">{error || 'Student not found'}</div>
      </div>
    );
  }

  const currentSubjects = student.currentSubjects || [];
  const semesterRecords = student.semesterRecords || [];
  const attendanceHistory = student.attendanceHistory || [];

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center"
      style={{ background: THEME.bgBeige }}
    >
      <div className="w-full max-w-5xl space-y-6 px-1 sm:px-2 md:px-4 py-3 sm:py-6 md:px-8">
        {/* Back Button */}
        <div className="mb-2">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 px-3 py-1 rounded-md border border-[#8b0000] text-[#8b0000] bg-white hover:bg-[#fde8e6] font-semibold transition"
            type="button"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
        </div>
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
          <Avatar className="h-16 w-16 sm:h-24 sm:w-24">
            <AvatarFallback className="bg-[#8b0000] text-white text-xl sm:text-2xl">
              {student.name.split(' ').map(n => n[0]).join('')}
            </AvatarFallback>
          </Avatar>
          <div className="space-y-2 text-center sm:text-left">
            <h1 className="text-lg sm:text-3xl font-bold text-[#8b0000] break-words">{student.name}</h1>
            <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-4 text-gray-600 text-xs sm:text-base">
              <div className="flex items-center gap-1">
                <GraduationCap className="h-4 w-4" />
                {student.rollNumber} • ECE {student.year}
                {student.year === 1 ? 'st' : student.year === 2 ? 'nd' : student.year === 3 ? 'rd' : 'th'} Year, Section {student.section}
              </div>
              <div className="flex items-center gap-1">
                <Calendar className="h-4 w-4" />
                Batch {student.admissionYear}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 justify-center sm:justify-start">
              <Badge className="bg-green-600 text-white text-xs sm:text-base">
                GPA: {student.currentGPA}
              </Badge>
              <Badge className={`${student.attendance >= 75 ? 'bg-green-600' : 'bg-red-600'} text-white text-xs sm:text-base`}>
                Attendance: {student.attendance}%
              </Badge>
            </div>
          </div>
        </div>

        {/* Responsive Tabs with horizontal scroll on mobile */}
        <Tabs defaultValue="overview" className="space-y-4">
          <div className="w-full overflow-x-auto scrollbar-thin scrollbar-thumb-[#b86b2e]/60 scrollbar-track-[#fde8e6]/40">
            <TabsList className="flex w-max min-w-full bg-[#fff6e6] rounded-lg shadow mb-2">
              <TabsTrigger value="overview" className={tabTriggerClasses}>
                Overview
              </TabsTrigger>
              <TabsTrigger value="academics" className={tabTriggerClasses}>
                Academic Records
              </TabsTrigger>
              <TabsTrigger value="attendance" className={tabTriggerClasses}>
                Attendance
              </TabsTrigger>
              <TabsTrigger value="contact" className={tabTriggerClasses}>
                Contact Info
              </TabsTrigger>
              {(user?.role === 'student' || user?.role === 'admin' || user?.role === 'professor' || user?.role === 'hod') && (
                <TabsTrigger value="resume" className={tabTriggerClasses}>
                  Resume
                </TabsTrigger>
              )}
            </TabsList>
          </div>

          {/* Animated tab content for smooth sliding */}
          <div className="relative min-h-[400px]">
            <TabsContent
              value="overview"
              className="absolute inset-0 w-full transition-all duration-300 data-[state=active]:opacity-100 data-[state=active]:translate-x-0 data-[state=inactive]:opacity-0 data-[state=inactive]:-translate-x-8 z-10"
              style={{ display: "block" }} // Ensures visibility on mobile
            >
              {/* Current Performance */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                <Card className={`${THEME.cardBg} ${THEME.cardShadow}`}>
                  <CardHeader>
                    <CardTitle className="text-[#8b0000]">Current Semester Performance</CardTitle>
                    <CardDescription className={THEME.textMuted}>Subject-wise marks and attendance</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={currentSubjects}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis dataKey="name" angle={-45} textAnchor="end" height={80} fontSize={10} stroke="#8b0000" />
                        <YAxis stroke="#8b0000" />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#fff',
                            border: '1px solid #8b0000',
                            borderRadius: '6px'
                          }}
                        />
                        <Bar dataKey="marks" fill="#8B0000" />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                <Card className={`${THEME.cardBg} ${THEME.cardShadow}`}>
                  <CardHeader>
                    <CardTitle className="text-[#8b0000]">GPA Trend</CardTitle>
                    <CardDescription className={THEME.textMuted}>Year and semester-wise academic progress</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={300}>
                      <LineChart data={semesterRecords}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis
                          dataKey="semester"
                          stroke="#8b0000"
                          label={{ value: 'Year & Semester', position: 'insideBottomRight', offset: -5 }}
                        />
                        <YAxis domain={[7, 9]} stroke="#8b0000" />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#fff',
                            border: '1px solid #8b0000',
                            borderRadius: '6px'
                          }}
                        />
                        <Line type="monotone" dataKey="cgpa" stroke="#001F54" strokeWidth={3} />
                      </LineChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </div>

              {/* Subject Details */}
              <Card className={`${THEME.cardBg} ${THEME.cardShadow}`}>
                <CardHeader>
                  <CardTitle className="text-[#8b0000]">Current Subjects</CardTitle>
                  <CardDescription className={THEME.textMuted}>Detailed performance in all subjects</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {currentSubjects.map((subject, index) => {
                      const attendanceValue =
                        subject.attendancePercentage ??
                        (typeof subject.attendance === 'number' ? subject.attendance : null);
                      const reportingPeriodLabel = formatReportingPeriod(
                        subject.reportingPeriodStart ?? null,
                        subject.reportingPeriodEnd ?? null
                      );

                      return (
                        <div
                          key={subject.id || index}
                          className="flex flex-col md:flex-row items-center justify-between p-4 border rounded-lg gap-4"
                        >
                          <div className="space-y-1 w-full md:w-auto">
                            <h4 className="font-medium">{subject.name}</h4>
                            <p className="text-sm text-gray-600">{subject.credits} Credits</p>
                            <p className="text-xs text-gray-500">Reporting Period: {reportingPeriodLabel}</p>
                          </div>
                          <div className="flex flex-col sm:flex-row items-center gap-4 w-full md:w-auto">
                            <div className="text-center">
                              <p className="text-sm text-gray-600">Marks</p>
                              <p className="text-lg font-bold">{subject.marks}%</p>
                            </div>
                            <div className="text-center">
                              <p className="text-sm text-gray-600">Attendance</p>
                              <p className="text-lg font-bold">{formatPercentage(attendanceValue)}</p>
                              {subject.totalClasses !== null && subject.attendedClasses !== null && (
                                <p className="text-xs text-gray-500">
                                  {subject.attendedClasses}/{subject.totalClasses} classes
                                </p>
                              )}
                            </div>
                            <div className="w-full md:w-32">
                              <Progress value={subject.marks} className="h-2" />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent
              value="academics"
              className="absolute inset-0 w-full transition-all duration-300 data-[state=active]:opacity-100 data-[state=active]:translate-x-0 data-[state=inactive]:opacity-0 data-[state=inactive]:translate-x-8 z-10"
            >
              <Card className={`${THEME.cardBg} ${THEME.cardShadow}`}>
                <CardHeader>
                  <CardTitle className="text-[#8b0000]">Semester Records</CardTitle>
                  <CardDescription className={THEME.textMuted}>Academic performance across all semesters</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left p-3">Year & Semester</th>
                          <th className="text-left p-3">SGPA</th>
                          <th className="text-left p-3">CGPA</th>
                          <th className="text-left p-3">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {semesterRecords.map((record, index) => (
                          <tr key={index} className="border-b">
                            <td className="p-3 font-medium">{record.semester}</td>
                            <td className="p-3">{record.sgpa}</td>
                            <td className="p-3">{record.cgpa}</td>
                            <td className="p-3">
                              <Badge className="bg-green-600 text-white">Passed</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent
              value="attendance"
              className="absolute inset-0 w-full transition-all duration-300 data-[state=active]:opacity-100 data-[state=active]:translate-x-0 data-[state=inactive]:opacity-0 data-[state=inactive]:-translate-x-8 z-10"
            >
              <Card className={`${THEME.cardBg} ${THEME.cardShadow}`}>
                <CardHeader>
                  <CardTitle className="text-[#8b0000]">Attendance Trend</CardTitle>
                  <CardDescription className={THEME.textMuted}>Monthly attendance pattern</CardDescription>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={attendanceHistory}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="month" stroke="#8b0000" />
                      <YAxis domain={[70, 100]} stroke="#8b0000" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#fff',
                          border: '1px solid #8b0000',
                          borderRadius: '6px'
                        }}
                      />
                      <Line type="monotone" dataKey="attendance" stroke="#001F54" strokeWidth={3} />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent
              value="contact"
              className="absolute inset-0 w-full transition-all duration-300 data-[state=active]:opacity-100 data-[state=active]:translate-x-0 data-[state=inactive]:opacity-0 data-[state=inactive]:translate-x-8 z-10"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                <Card className={`${THEME.cardBg} ${THEME.cardShadow}`}>
                  <CardHeader>
                    <CardTitle className="text-[#8b0000]">Personal Information</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center gap-3">
                      <Mail className="h-4 w-4 text-gray-600" />
                      <span>{student.email}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <Phone className="h-4 w-4 text-gray-600" />
                      <span>{student.phone}</span>
                    </div>
                    <div className="flex items-start gap-3">
                      <User className="h-4 w-4 text-gray-600 mt-1" />
                      <span>{student.address}</span>
                    </div>
                  </CardContent>
                </Card>

                <Card className={`${THEME.cardBg} ${THEME.cardShadow}`}>
                  <CardHeader>
                    <CardTitle className="text-[#8b0000]">Emergency Contact</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center gap-3">
                      <Phone className="h-4 w-4 text-gray-600" />
                      <span>{student.parentContact}</span>
                    </div>
                    <p className="text-sm text-gray-600">Parent/Guardian Contact</p>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
            {(user?.role === 'student' || user?.role === 'admin' || user?.role === 'professor' || user?.role === 'hod') && (
              <TabsContent
                value="resume"
                className="absolute inset-0 w-full transition-all duration-300 data-[state=active]:opacity-100 data-[state=active]:translate-x-0 data-[state=inactive]:opacity-0 data-[state=inactive]:-translate-x-8 z-10"
              >
                {user?.role === 'student' ? (
                  <ResumeBuilder />
                ) : loadingResume ? (
                  <Loader />
                ) : resume ? (
                  <ResumeView resumeData={resume} showDownload={true} />
                ) : (
                  <p className="text-center text-[#8b0000]">No resume available</p>
                )}
              </TabsContent>
            )}
          </div>
        </Tabs>
      </div>
    </div>
  );
};

export default StudentProfile;
