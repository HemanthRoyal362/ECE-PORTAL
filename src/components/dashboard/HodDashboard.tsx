import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  Users,
  GraduationCap,
  BookOpen,
  FileText,
  Calendar,
  Clock3,
  AlertCircle,
  Crown,
  BarChart3,
  ChevronRight,
  Activity,
  ClipboardCheck,
  Megaphone,
  Zap,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useAuth } from '@/contexts/AuthContext';
import { useProfileImageSrc } from '@/hooks/useProfileImageSrc';
import loaderMp4 from '@/Assets/loader.mp4';
import { formatISTDateTime, getISTHour } from '@/utils/date';
import { StaggerContainer, StaggerItem, CountUp, PageTransition } from '@/components/ui/animations';

interface RealtimeResponse {
  generatedAt: string;
  overview: {
    totalStudents: number;
    totalProfessors: number;
    totalClasses: number;
    totalSubjects: number;
    avgAttendance: number;
    passRate: number;
    internshipApprovalRate: number;
    todayAttendance?: number;
    pendingApprovals?: number;
    activeComplaints?: number;
    departmentRank?: number;
  };
  charts: {
    yearPerformance: Array<{
      year: string;
      avgMarks: number;
      attendance: number;
      passRate: number;
    }>;
  };
  faculty?: {
    publications?: {
      total?: number;
    };
  };
}

interface RecentActivity {
  id: number;
  action: string;
  details?: string | null;
  created_at: string;
}

interface EnrollmentDatum {
  year: string;
  students: number;
}

interface ParsedActivityDetails {
  actor?: string;
  student?: string;
  subject?: string;
  exam?: string;
  previous?: string;
  next?: string;
  fromDate?: string;
  toDate?: string;
}

const pageTheme = {
  background: 'linear-gradient(135deg, #f5f8fc 0%, #fff7ed 46%, #effaf5 100%)',
  hero: 'linear-gradient(135deg, #7f1d1d 0%, #9f1239 44%, #1e3a8a 100%)',
};

const chartBarColors = ['#7f1d1d', '#1d4ed8', '#047857', '#d97706', '#7c3aed'];

const formatPercent = (value: number | null | undefined) => `${Number(value || 0).toFixed(0)}%`;

const clampPercent = (value: number | null | undefined) => {
  const numericValue = Number(value ?? 0);
  if (!Number.isFinite(numericValue)) return 0;
  return Math.min(100, Math.max(0, numericValue));
};

const formatYearLabel = (value: string | number | null | undefined) => {
  const year = String(value ?? '').trim();
  if (!year) return 'Unknown';
  if (year === '1') return '1st Year';
  if (year === '2') return '2nd Year';
  if (year === '3') return '3rd Year';
  if (year === '4') return '4th Year';
  return `Year ${year}`;
};

const formatActivityTime = (value: string) => {
  return formatISTDateTime(value, {
    day: '2-digit',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

const parseActivityDetails = (details?: string | null): ParsedActivityDetails => {
  const info: ParsedActivityDetails = {};
  if (!details) return info;

  const parts = details
    .split('|')
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (parts.length === 0) return info;

  parts.forEach((part) => {
    if (/^By\s+/i.test(part)) {
      info.actor = part.replace(/^By\s+/i, '').trim();
      return;
    }
    if (/^Date\s*:/i.test(part)) {
      const datePart = part.replace(/^Date\s*:/i, '').trim();
      const [fromDate, toDate] = datePart.split('->').map((item) => item.trim());
      if (fromDate) info.fromDate = fromDate;
      if (toDate) info.toDate = toDate;
      return;
    }
    if (part.includes('->')) {
      const [previous, next] = part.split('->').map((item) => item.trim());
      if (previous) info.previous = previous;
      if (next) info.next = next;
      return;
    }
    if (/^mid/i.test(part) || /^sem/i.test(part) || /^unit/i.test(part)) {
      info.exam = part.toUpperCase();
      return;
    }
    if (!info.student && /(Roll|ID)/i.test(part)) {
      info.student = part;
      return;
    }
    if (!info.subject) {
      info.subject = part;
    }
  });

  return info;
};

const HodDashboard: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const avatarSrc = useProfileImageSrc(user?.profileImage);
  const apiBase = import.meta.env.VITE_API_URL || '/api';

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [realtime, setRealtime] = useState<RealtimeResponse | null>(null);
  const [enrollmentData, setEnrollmentData] = useState<EnrollmentDatum[]>([]);
  const [activities, setActivities] = useState<RecentActivity[]>([]);

  const getGreeting = () => {
    const hour = getISTHour();
    if (hour < 12) return 'Good Morning';
    if (hour < 16) return 'Good Afternoon';
    if (hour < 19) return 'Good Evening';
    return 'Good Night';
  };

  const fetchDashboard = useCallback(
    async (silent = false) => {
      const token = localStorage.getItem('token');
      if (!token) {
        setError('Authentication token missing.');
        setLoading(false);
        return;
      }

      if (silent) setRefreshing(true);
      else setLoading(true);

      try {
        const headers = { Authorization: `Bearer ${token}` };
        const [realtimeResponse, activityResponse, enrollmentResponse] = await Promise.all([
          fetch(`${apiBase}/analytics/realtime`, { headers }),
          fetch(`${apiBase}/analytics/activities`, { headers }),
          fetch(`${apiBase}/analytics/enrollment`, { headers }),
        ]);

        if (!realtimeResponse.ok) {
          throw new Error(`Realtime analytics failed (${realtimeResponse.status})`);
        }

        const realtimePayload = (await realtimeResponse.json()) as RealtimeResponse;
        setRealtime(realtimePayload);

        if (enrollmentResponse.ok) {
          const enrollmentPayload = (await enrollmentResponse.json()) as Array<{
            year: string | number | null;
            students: string | number | null;
          }>;
          setEnrollmentData(
            Array.isArray(enrollmentPayload)
              ? enrollmentPayload.map((item) => ({
                  year: formatYearLabel(item.year),
                  students: Number(item.students ?? 0),
                }))
              : []
          );
        } else {
          setEnrollmentData([]);
        }

        if (activityResponse.ok) {
          const activityPayload = (await activityResponse.json()) as RecentActivity[];
          setActivities(Array.isArray(activityPayload) ? activityPayload.slice(0, 8) : []);
        } else {
          setActivities([]);
        }

        setError(null);
      } catch (fetchError) {
        setError(fetchError instanceof Error ? fetchError.message : 'Unable to load dashboard data.');
      } finally {
        if (silent) setRefreshing(false);
        else setLoading(false);
      }
    },
    [apiBase]
  );

  useEffect(() => {
    if (!authLoading && user) {
      void fetchDashboard(false);
      const intervalId = window.setInterval(() => {
        void fetchDashboard(true);
      }, 30000);
      return () => window.clearInterval(intervalId);
    }
    return undefined;
  }, [authLoading, fetchDashboard, user]);

  const overview = realtime?.overview;
  const yearWiseData = enrollmentData;

  const headerStats = useMemo(
    () => [
      {
        label: "Today's Attendance",
        value: formatPercent(overview?.todayAttendance ?? overview?.avgAttendance),
        icon: Calendar,
        iconColor: 'text-cyan-200',
        valueColor: 'text-white',
        border: 'border-cyan-200/25',
      },
      {
        label: 'Pending Approvals',
        value: String(overview?.pendingApprovals ?? 0),
        description: 'Internships, activities, medical leaves',
        icon: Clock3,
        iconColor: 'text-amber-200',
        valueColor: 'text-amber-50',
        border: 'border-amber-200/25',
      },
      {
        label: 'Active Complaints',
        value: String(overview?.activeComplaints ?? 0),
        icon: AlertCircle,
        iconColor: 'text-rose-200',
        valueColor: 'text-rose-50',
        border: 'border-rose-200/25',
      },
      {
        label: 'Dept. Ranking',
        value: `#${overview?.departmentRank ?? 2}`,
        icon: Crown,
        iconColor: 'text-violet-200',
        valueColor: 'text-violet-50',
        border: 'border-violet-200/25',
      },
    ],
    [overview]
  );

  const metricCards = useMemo(
    () => [
      {
        title: 'Total Students',
        value: String(overview?.totalStudents ?? 0),
        subtitle: 'Enrolled in department',
        icon: Users,
        accentLine: 'bg-gradient-to-r from-blue-600 to-cyan-500',
        iconBg: 'bg-blue-50',
        iconColor: 'text-blue-700',
        valueColor: 'text-blue-950',
      },
      {
        title: 'Active Professors',
        value: String(overview?.totalProfessors ?? 0),
        subtitle: 'Faculty members',
        icon: GraduationCap,
        accentLine: 'bg-gradient-to-r from-emerald-600 to-teal-400',
        iconBg: 'bg-emerald-50',
        iconColor: 'text-emerald-700',
        valueColor: 'text-emerald-950',
      },
      {
        title: 'Active Classes',
        value: String(overview?.totalClasses ?? 0),
        subtitle: 'This semester',
        icon: BookOpen,
        accentLine: 'bg-gradient-to-r from-violet-600 to-fuchsia-400',
        iconBg: 'bg-violet-50',
        iconColor: 'text-violet-700',
        valueColor: 'text-violet-950',
      },
      {
        title: 'Courses',
        value: String(overview?.totalSubjects ?? 0),
        subtitle: 'Offered currently',
        icon: FileText,
        accentLine: 'bg-gradient-to-r from-amber-500 to-orange-500',
        iconBg: 'bg-amber-50',
        iconColor: 'text-amber-700',
        valueColor: 'text-amber-950',
      },
    ],
    [overview]
  );

  const quickActions = [
    {
      label: 'Mark Attendance',
      description: 'Record daily attendance',
      icon: Calendar,
      path: '/dashboard/attendance',
      iconBg: 'bg-blue-50',
      iconColor: 'text-blue-700',
      hover: 'hover:border-blue-200 hover:bg-blue-50/60',
    },
    {
      label: 'Upload Marks',
      description: 'Update exam scores',
      icon: FileText,
      path: '/dashboard/marks?tab=upload',
      iconBg: 'bg-amber-50',
      iconColor: 'text-amber-700',
      hover: 'hover:border-amber-200 hover:bg-amber-50/60',
    },
    {
      label: 'Manage Classes',
      description: 'Classes & sections',
      icon: BookOpen,
      path: '/dashboard/classes',
      iconBg: 'bg-violet-50',
      iconColor: 'text-violet-700',
      hover: 'hover:border-violet-200 hover:bg-violet-50/60',
    },
    {
      label: 'View Analytics',
      description: 'Performance insights',
      icon: BarChart3,
      path: '/dashboard/analytics',
      iconBg: 'bg-emerald-50',
      iconColor: 'text-emerald-700',
      hover: 'hover:border-emerald-200 hover:bg-emerald-50/60',
    },
    {
      label: 'Announcements',
      description: 'Post updates',
      icon: Megaphone,
      path: '/dashboard/announcements',
      iconBg: 'bg-rose-50',
      iconColor: 'text-rose-700',
      hover: 'hover:border-rose-200 hover:bg-rose-50/60',
    },
    {
      label: 'Manage Faculty',
      description: 'Faculty directory',
      icon: ClipboardCheck,
      path: '/dashboard/users',
      iconBg: 'bg-cyan-50',
      iconColor: 'text-cyan-700',
      hover: 'hover:border-cyan-200 hover:bg-cyan-50/60',
    },
  ];

  const Loader = () => (
    <div className="flex flex-col items-center justify-center min-h-[320px] py-12">
      <video
        src={loaderMp4}
        autoPlay
        loop
        muted
        playsInline
        className="w-32 h-32 object-contain mb-4 rounded-lg shadow-lg"
        aria-label="Loading animation"
      />
      <div className="font-semibold text-lg tracking-wide text-[#7f1d1d]">Loading HOD Dashboard...</div>
      <div className="text-sm mt-1 text-blue-800">Fetching real-time metrics</div>
    </div>
  );

  if (authLoading || loading) {
    return (
      <div className="flex items-center justify-center min-h-screen" style={{ background: pageTheme.background }}>
        <Loader />
      </div>
    );
  }

  const publicationCount = Number(realtime?.faculty?.publications?.total ?? 0);
  const generatedAt = realtime?.generatedAt
    ? formatISTDateTime(realtime.generatedAt, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
    : 'just now';
  const performanceRows = [
    {
      label: 'Average Attendance',
      value: clampPercent(overview?.avgAttendance),
      textColor: 'text-blue-700',
      barColor: 'bg-gradient-to-r from-blue-600 to-cyan-500',
      trackColor: 'bg-blue-50',
    },
    {
      label: 'Pass Rate',
      value: clampPercent(overview?.passRate),
      textColor: 'text-emerald-700',
      barColor: 'bg-gradient-to-r from-emerald-600 to-teal-400',
      trackColor: 'bg-emerald-50',
    },
    {
      label: 'Internship Approval',
      value: clampPercent(overview?.internshipApprovalRate),
      textColor: 'text-amber-700',
      barColor: 'bg-gradient-to-r from-amber-500 to-orange-500',
      trackColor: 'bg-amber-50',
    },
  ];

  return (
    <div className="min-h-screen px-4 sm:px-6 py-4" style={{ background: pageTheme.background }}>
    <PageTransition className="space-y-8">
      <Card className="overflow-hidden border-0 shadow-[0_18px_45px_rgba(31,41,55,0.16)]">
        <CardContent className="relative p-4 sm:p-6 text-white" style={{ background: pageTheme.hero }}>
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            <div className="flex items-start gap-3 sm:gap-4 min-w-0">
              <Avatar className="h-14 w-14 sm:h-16 sm:w-16 border-2 border-white/35 shadow-lg shrink-0">
                <AvatarImage src={avatarSrc ?? '/placeholder.svg'} alt={user?.name} />
                <AvatarFallback className="bg-white/15 text-white">
                  {user?.name?.charAt(0) || 'H'}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="text-xs tracking-[0.24em] uppercase text-amber-200 font-semibold">Head of Department</p>
                <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1 break-words">
                  {getGreeting()}, {user?.name}
                </h1>
                <p className="text-xs sm:text-sm text-white/80 mt-1">ECE Department - R.K.V College of Engineering</p>
                <p className="text-xs text-white/65 mt-2">Last sync: {generatedAt}</p>
              </div>
            </div>

            <div className="flex w-full lg:w-auto flex-col sm:flex-row gap-2">
              <Button
                variant="outline"
                className="w-full sm:w-auto border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                onClick={() => navigate('/dashboard/settings')}
              >
                Export Report
              </Button>
              <Button
                className="w-full sm:w-auto bg-amber-300 text-[#44110f] hover:bg-amber-200"
                onClick={() => navigate('/dashboard/analytics')}
              >
                Analytics Dashboard
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
            {headerStats.map((item) => (
              <div key={item.label} className={`rounded-lg border ${item.border} bg-white/10 px-4 py-3 backdrop-blur-sm`}>
                <div className="flex items-center gap-2 text-xs text-white/75">
                  <item.icon className={`h-4 w-4 ${item.iconColor}`} />
                  {item.label}
                </div>
                <div className={`text-base sm:text-lg font-semibold ${item.valueColor} mt-1`}>{item.value}</div>
                {item.description ? (
                  <p className="mt-1 text-[11px] leading-4 text-white/60">{item.description}</p>
                ) : null}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {error ? (
        <Card className="border border-red-200 bg-red-50">
          <CardContent className="py-3 text-sm text-red-700">{error}</CardContent>
        </Card>
      ) : null}

      <StaggerContainer className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {metricCards.map((metric) => (
          <StaggerItem key={metric.title}>
            <Card className="relative overflow-hidden border border-white/80 bg-white/95 shadow-[0_10px_28px_rgba(15,23,42,0.08)]">
              <div className={`absolute inset-x-0 top-0 h-1 ${metric.accentLine}`} />
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm text-slate-600 uppercase tracking-wide">{metric.title}</CardTitle>
                  <div className={`h-9 w-9 rounded-md ${metric.iconBg} flex items-center justify-center`}>
                    <metric.icon className={`h-4 w-4 ${metric.iconColor}`} />
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className={`text-3xl sm:text-4xl font-bold ${metric.valueColor}`}>
                  <CountUp end={parseInt(metric.value, 10) || 0} duration={1.2} />
                </div>
                <p className="text-xs text-slate-500 mt-1">{metric.subtitle}</p>
              </CardContent>
            </Card>
          </StaggerItem>
        ))}
      </StaggerContainer>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <Card className="overflow-hidden border border-[#dbe5ef] bg-white/95 shadow-[0_12px_32px_rgba(15,23,42,0.08)]">
          <div className="h-1 bg-gradient-to-r from-blue-600 via-cyan-500 to-emerald-500" />
          <CardHeader>
            <CardTitle className="text-blue-800 flex items-center gap-2">
              <BarChart3 className="h-5 w-5" /> Year-wise Student Distribution
            </CardTitle>
            <CardDescription>Current student count across all years</CardDescription>
          </CardHeader>
          <CardContent>
            {yearWiseData.length === 0 ? (
              <div className="h-[260px] flex items-center justify-center text-sm text-slate-500">
                No enrollment data found.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={yearWiseData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="year" stroke="#64748b" />
                  <YAxis stroke="#64748b" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid #dbe5ef',
                      backgroundColor: '#ffffff',
                    }}
                  />
                  <Bar dataKey="students" name="Students" radius={[6, 6, 0, 0]}>
                    {yearWiseData.map((entry, index) => (
                      <Cell key={`year-bar-${entry.year}`} fill={chartBarColors[index % chartBarColors.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden border border-[#dbe5ef] bg-white/95 shadow-[0_12px_32px_rgba(15,23,42,0.08)]">
          <div className="h-1 bg-gradient-to-r from-emerald-600 via-teal-400 to-amber-400" />
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-emerald-800">Academic Performance</CardTitle>
              <Badge className="bg-emerald-600 text-white border border-emerald-500">Live</Badge>
            </div>
            <CardDescription>Overall department performance metrics</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {performanceRows.map((row) => (
              <div key={row.label}>
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-slate-600">{row.label}</span>
                  <span className={`font-semibold ${row.textColor}`}>{formatPercent(row.value)}</span>
                </div>
                <div className={`h-3 w-full overflow-hidden rounded-full ${row.trackColor}`}>
                  <div className={`h-full rounded-full ${row.barColor}`} style={{ width: `${row.value}%` }} />
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Research Publications</span>
              <span className="font-semibold text-violet-700">{publicationCount}</span>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-gradient-to-r from-emerald-50 to-blue-50 px-4 py-3">
              <div className="text-sm font-semibold text-emerald-800">Department performing above average</div>
              <div className="text-xs text-emerald-700 mt-1">
                Ranking #{overview?.departmentRank ?? 2} among all departments this semester
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[2.2fr_1fr] gap-5">
        <Card className="relative overflow-hidden border border-[#dbe5ef] bg-white/95 shadow-[0_12px_32px_rgba(15,23,42,0.08)]">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#7f1d1d] via-[#be123c] to-[#f59e0b]" />
          <CardHeader className="pt-6 sm:pt-8 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-[#7f1d1d] flex items-center gap-3 text-xl sm:text-2xl">
                <span className="h-9 w-9 rounded-lg bg-rose-50 flex items-center justify-center">
                  <Activity className="h-5 w-5 text-[#be123c]" />
                </span>
                Recent Activities
              </CardTitle>
              <button
                type="button"
                className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs sm:text-sm font-semibold text-rose-700 transition hover:bg-rose-100"
                onClick={() => void fetchDashboard(true)}
                disabled={refreshing}
              >
                {refreshing ? 'Refreshing...' : `${activities.length} updates`}
              </button>
            </div>
            <CardDescription className="text-sm sm:text-base">
              Latest department activities and updates
            </CardDescription>
          </CardHeader>
          <CardContent className="pb-6 min-h-[360px] sm:min-h-[480px]">
            {activities.length === 0 ? (
              <div className="h-[260px] sm:h-[340px] flex items-center justify-center rounded-lg border border-dashed border-[#dbe5ef] text-sm text-slate-500">
                No recent activity available.
              </div>
            ) : (
              <div className="space-y-4 max-h-[360px] sm:max-h-[440px] overflow-y-auto pr-1">
                {activities.map((activityItem) => {
                  const parsed = parseActivityDetails(activityItem.details);
                  const hasMarkChange = Boolean(parsed.previous && parsed.next);

                  return (
                    <div
                      key={activityItem.id}
                      className="rounded-lg border border-[#e2e8f0] bg-white p-4 shadow-[0_4px_14px_rgba(15,23,42,0.05)]"
                    >
                      <div className="flex items-start gap-3">
                        <div className="h-11 w-11 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
                          <FileText className="h-5 w-5 text-blue-700" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-base sm:text-lg font-bold text-slate-900">{activityItem.action}</p>
                            <span className="rounded-full bg-slate-50 px-3 py-1 text-xs text-slate-500 border border-slate-200">
                              {formatActivityTime(activityItem.created_at)}
                            </span>
                          </div>

                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-700">{parsed.student || 'Student record updated'}</p>
                            {parsed.subject ? (
                              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600">
                                {parsed.subject}
                              </span>
                            ) : null}
                          </div>

                          {hasMarkChange || parsed.exam ? (
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              {parsed.exam ? (
                                <span className="rounded-md bg-violet-50 px-2 py-1 text-xs font-semibold text-violet-700">
                                  {parsed.exam}
                                </span>
                              ) : null}
                              {hasMarkChange ? (
                                <span className="rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
                                  {parsed.previous} {'->'} {parsed.next}
                                </span>
                              ) : null}
                            </div>
                          ) : null}

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                            <span className="italic">{parsed.actor ? `By ${parsed.actor}` : 'By system'}</span>
                            {parsed.fromDate || parsed.toDate ? (
                              <span>
                                {(parsed.fromDate || '-')}
                                {parsed.toDate ? ` -> ${parsed.toDate}` : ''}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden border border-[#dbe5ef] bg-white/95 shadow-[0_12px_32px_rgba(15,23,42,0.08)]">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#1d4ed8] via-[#14b8a6] to-[#f59e0b]" />
          <CardHeader className="pt-6 sm:pt-8 pb-4">
            <CardTitle className="text-blue-900 flex items-center gap-3 text-xl sm:text-2xl">
              <span className="h-9 w-9 rounded-lg bg-blue-50 flex items-center justify-center">
                <Zap className="h-5 w-5 text-blue-700" />
              </span>
              Quick Actions
            </CardTitle>
            <CardDescription className="text-sm sm:text-base">Common HOD tasks at your fingertips</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 pb-6">
            {quickActions.map((action) => (
              <button
                key={action.label}
                type="button"
                className={`w-full rounded-lg border border-[#e2e8f0] bg-white px-4 py-4 text-left transition ${action.hover}`}
                onClick={() => navigate(action.path)}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`h-10 w-10 rounded-lg ${action.iconBg} flex items-center justify-center shrink-0`}>
                      <action.icon className={`h-5 w-5 ${action.iconColor}`} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-base sm:text-lg font-semibold text-slate-900 truncate">{action.label}</p>
                      <p className="text-xs sm:text-sm text-slate-500 truncate">{action.description}</p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 text-slate-300 shrink-0" />
                </div>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>
    </PageTransition>
    </div>
  );
};

export default HodDashboard;
