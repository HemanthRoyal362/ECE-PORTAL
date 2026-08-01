import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  Users,
  Award,
  Calendar,
  RefreshCcw,
  Building2,
} from 'lucide-react';
import { formatISTDateTime } from '@/utils/date';

const THEME = {
  bgBeige: '#fbf4ea',
};

const CHART_COLORS = ['#8B0000', '#001F54', '#8B5E3C', '#4A5568', '#2D7D32', '#D97706', '#0F766E', '#BE123C'];

type Trend = 'up' | 'down' | 'stable';

interface OverviewPayload {
  totalStudents: number;
  totalProfessors: number;
  totalHods: number;
  totalFaculty: number;
  totalClasses: number;
  totalSubjects: number;
  avgAttendance: number;
  avgAttendanceChange: number;
  avgMarks: number;
  avgMarksChange: number;
  passRate: number;
  passRateChange: number;
  internshipApprovalRate: number;
  internshipApprovalRateChange: number;
  studentFacultyRatio: number;
}

interface AnalyticsPayload {
  generatedAt: string;
  overview: OverviewPayload;
  charts: {
    yearPerformance: Array<{ year: string; avgMarks: number; attendance: number; passRate: number }>;
    monthlyAttendance: Array<{ month: string; percentage: number }>;
    subjectPerformance: Array<{ subject: string; avgMarks: number }>;
    internshipByCompany: Array<{ company: string; approved: number }>;
  };
  faculty: {
    professors: number;
    hods: number;
    admins: number;
    totalFaculty: number;
    studentFacultyRatio: number;
    designationBreakdown: Array<{ label: string; count: number }>;
    publications: { total: number; lastYear: number };
  };
}

interface KpiCard {
  title: string;
  value: string;
  change: string;
  trend: Trend;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  bgColor: string;
}

const formatPercent = (value: number) => `${Number(value || 0).toFixed(1)}%`;
const formatChange = (value: number) => `${value >= 0 ? '+' : ''}${Number(value || 0).toFixed(1)}%`;

const getTrend = (value: number): Trend => {
  if (value > 0) return 'up';
  if (value < 0) return 'down';
  return 'stable';
};

const Analytics = () => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);

  const apiBase = import.meta.env.VITE_API_URL || '/api';
  const token = localStorage.getItem('token');

  const readJson = async <T,>(response: Response): Promise<T> => {
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      const preview = (await response.text()).slice(0, 160);
      throw new Error(`Expected JSON but received "${contentType || 'unknown'}": ${preview}`);
    }
    return response.json() as Promise<T>;
  };

  const fetchAnalytics = useCallback(async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      const response = await fetch(`${apiBase}/analytics/realtime`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (!response.ok) {
        throw new Error(`Failed to fetch analytics (${response.status})`);
      }
      const payload = await readJson<AnalyticsPayload>(response);
      setAnalytics(payload);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics');
    } finally {
      if (silent) {
        setRefreshing(false);
      } else {
        setLoading(false);
      }
    }
  }, [apiBase, token]);

  useEffect(() => {
    void fetchAnalytics(false);

    const intervalId = window.setInterval(() => {
      void fetchAnalytics(true);
    }, 30000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [fetchAnalytics]);

  const kpiData = useMemo<KpiCard[]>(() => {
    const overview = analytics?.overview;
    if (!overview) return [];

    return [
      {
        title: 'Overall Pass Rate',
        value: formatPercent(overview.passRate),
        change: formatChange(overview.passRateChange),
        trend: getTrend(overview.passRateChange),
        icon: Award,
        color: 'text-green-600',
        bgColor: 'bg-green-50',
      },
      {
        title: 'Average Attendance',
        value: formatPercent(overview.avgAttendance),
        change: formatChange(overview.avgAttendanceChange),
        trend: getTrend(overview.avgAttendanceChange),
        icon: Calendar,
        color: 'text-orange-600',
        bgColor: 'bg-orange-50',
      },
      {
        title: 'Internship Approval',
        value: formatPercent(overview.internshipApprovalRate),
        change: formatChange(overview.internshipApprovalRateChange),
        trend: getTrend(overview.internshipApprovalRateChange),
        icon: Building2,
        color: 'text-blue-600',
        bgColor: 'bg-blue-50',
      },
      {
        title: 'Student-Faculty Ratio',
        value: `1:${Number(overview.studentFacultyRatio || 0).toFixed(1)}`,
        change: `${overview.totalStudents} students`,
        trend: 'stable',
        icon: Users,
        color: 'text-purple-600',
        bgColor: 'bg-purple-50',
      },
    ];
  }, [analytics]);

  const performanceData = analytics?.charts.yearPerformance ?? [];
  const attendanceData = analytics?.charts.monthlyAttendance ?? [];
  const subjectPerformance = (analytics?.charts.subjectPerformance ?? []).map((row, index) => ({
    ...row,
    color: CHART_COLORS[index % CHART_COLORS.length],
  }));
  const internshipData = analytics?.charts.internshipByCompany ?? [];
  const facultyBreakdown = analytics?.faculty.designationBreakdown ?? [];
  const generatedAt = analytics?.generatedAt
    ? formatISTDateTime(analytics.generatedAt, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
    : null;

  const Loader = () => (
    <div className="flex flex-col items-center justify-center min-h-[200px] py-12">
      <svg className="animate-spin h-10 w-10 text-[#8b0000]" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="#8b0000" strokeWidth="4" fill="none" />
        <path className="opacity-75" fill="#8b0000" d="M4 12a8 8 0 018-8v8z" />
      </svg>
      <span className="mt-4 text-[#8b0000] font-semibold">Loading Analytics...</span>
    </div>
  );

  const EmptyState = ({ label }: { label: string }) => (
    <div className="h-[280px] flex items-center justify-center text-sm text-[#b86b2e]">
      {label}
    </div>
  );

  return (
    <div className="space-y-6 px-2 sm:px-4 md:px-8 py-4 min-h-screen" style={{ background: THEME.bgBeige }}>
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[#8b0000]">Analytics Dashboard</h1>
          <p className="text-base text-[#b86b2e]">Live ECE department insights from backend data</p>
          {generatedAt ? <p className="text-xs text-[#8b0000]/70 mt-1">Last updated: {generatedAt}</p> : null}
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="border-[#8b0000] text-[#8b0000] hover:bg-[#fde8e6]"
            onClick={() => void fetchAnalytics(true)}
            disabled={refreshing}
          >
            <RefreshCcw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing...' : 'Refresh Now'}
          </Button>
        </div>
      </div>

      {error ? (
        <Card className="border border-red-200 bg-red-50">
          <CardContent className="py-4 text-sm text-red-700">
            {error}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 xs:grid-cols-2 md:grid-cols-4 gap-4">
        {kpiData.map((kpi) => (
          <Card key={kpi.title} className="rounded-lg shadow bg-[#fff6e6] border border-[#fde8e6] w-full">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-[#8b0000]">
                {kpi.title}
              </CardTitle>
              <div className={`p-2 rounded-md ${kpi.bgColor}`}>
                <kpi.icon className={`h-4 w-4 ${kpi.color}`} />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-[#8b0000]">{kpi.value}</div>
              <p className="text-xs flex items-center">
                {kpi.trend === 'up' ? (
                  <TrendingUp className="h-3 w-3 text-green-600 mr-1" />
                ) : kpi.trend === 'down' ? (
                  <TrendingDown className="h-3 w-3 text-red-600 mr-1" />
                ) : (
                  <span className="h-3 w-3 rounded-full bg-gray-400 mr-1" />
                )}
                <span className={kpi.trend === 'down' ? 'text-red-600' : 'text-green-600'}>
                  {kpi.change}
                </span>
                <span className="text-[#b86b2e] ml-1">vs previous 30 days</span>
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {loading ? (
        <Loader />
      ) : (
        <Tabs defaultValue="academic" className="space-y-4">
          <div className="w-full overflow-x-auto scrollbar-thin scrollbar-thumb-[#b86b2e]/60 scrollbar-track-[#fde8e6]/40">
            <TabsList className="flex w-max min-w-full bg-[#fde8e6] rounded-lg shadow mb-2">
              <TabsTrigger value="academic" className="text-[#8b0000] data-[state=active]:bg-[#fff6e6] data-[state=active]:text-[#8b0000]">
                Academic Performance
              </TabsTrigger>
              <TabsTrigger value="attendance" className="text-[#8b0000] data-[state=active]:bg-[#fff6e6] data-[state=active]:text-[#8b0000]">
                Attendance Analysis
              </TabsTrigger>
              <TabsTrigger value="internships" className="text-[#8b0000] data-[state=active]:bg-[#fff6e6] data-[state=active]:text-[#8b0000]">
                Internship Statistics
              </TabsTrigger>
              <TabsTrigger value="faculty" className="text-[#8b0000] data-[state=active]:bg-[#fff6e6] data-[state=active]:text-[#8b0000]">
                Faculty Analytics
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="academic" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card className="rounded-lg shadow bg-white border border-[#fde8e6] w-full">
                <CardHeader>
                  <CardTitle className="text-[#8b0000]">Year-wise Academic Performance</CardTitle>
                  <CardDescription className="text-[#b86b2e]">Average marks by student year</CardDescription>
                </CardHeader>
                <CardContent>
                  {performanceData.length === 0 ? (
                    <EmptyState label="No academic records found." />
                  ) : (
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={performanceData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#fde8e6" />
                        <XAxis dataKey="year" stroke="#b86b2e" />
                        <YAxis stroke="#b86b2e" />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#fff6e6',
                            border: '1px solid #fde8e6',
                            borderRadius: '6px',
                            color: '#8b0000',
                          }}
                        />
                        <Bar dataKey="avgMarks" fill="#8B0000" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>

              <Card className="rounded-lg shadow bg-white border border-[#fde8e6] w-full">
                <CardHeader>
                  <CardTitle className="text-[#8b0000]">Subject-wise Performance</CardTitle>
                  <CardDescription className="text-[#b86b2e]">Average marks (%) across subjects</CardDescription>
                </CardHeader>
                <CardContent>
                  {subjectPerformance.length === 0 ? (
                    <EmptyState label="No marks data found for subjects." />
                  ) : (
                    <>
                      <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                          <Pie
                            data={subjectPerformance}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={120}
                            paddingAngle={5}
                            dataKey="avgMarks"
                          >
                            {subjectPerformance.map((entry, index) => (
                              <Cell key={`subject-cell-${entry.subject}-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#fff6e6',
                              border: '1px solid #fde8e6',
                              borderRadius: '6px',
                              color: '#8b0000',
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="grid grid-cols-2 gap-2 mt-4">
                        {subjectPerformance.map((subject) => (
                          <div key={subject.subject} className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: subject.color }} />
                            <span className="text-sm text-[#8b0000] truncate">{subject.subject}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="attendance" className="space-y-4">
            <Card className="rounded-lg shadow bg-white border border-[#fde8e6] w-full">
              <CardHeader>
                <CardTitle className="text-[#8b0000]">Monthly Attendance Trends</CardTitle>
                <CardDescription className="text-[#b86b2e]">Last 6 months department-wide attendance</CardDescription>
              </CardHeader>
              <CardContent>
                {attendanceData.length === 0 ? (
                  <EmptyState label="No attendance records found." />
                ) : (
                  <ResponsiveContainer width="100%" height={400}>
                    <AreaChart data={attendanceData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#fde8e6" />
                      <XAxis dataKey="month" stroke="#b86b2e" />
                      <YAxis stroke="#b86b2e" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#fff6e6',
                          border: '1px solid #fde8e6',
                          borderRadius: '6px',
                          color: '#8b0000',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="percentage"
                        stroke="#001F54"
                        fill="#8B0000"
                        fillOpacity={0.2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="internships" className="space-y-4">
            <Card className="rounded-lg shadow bg-white border border-[#fde8e6] w-full">
              <CardHeader>
                <CardTitle className="text-[#8b0000]">Approved Internships by Company</CardTitle>
                <CardDescription className="text-[#b86b2e]">Top companies by approved requests</CardDescription>
              </CardHeader>
              <CardContent>
                {internshipData.length === 0 ? (
                  <EmptyState label="No approved internship records found." />
                ) : (
                  <ResponsiveContainer width="100%" height={400}>
                    <BarChart data={internshipData} layout="horizontal">
                      <CartesianGrid strokeDasharray="3 3" stroke="#fde8e6" />
                      <XAxis type="number" stroke="#b86b2e" />
                      <YAxis dataKey="company" type="category" stroke="#b86b2e" width={140} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#fff6e6',
                          border: '1px solid #fde8e6',
                          borderRadius: '6px',
                          color: '#8b0000',
                        }}
                      />
                      <Bar dataKey="approved" fill="#8B5E3C" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="faculty" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="rounded-lg shadow bg-white border border-[#fde8e6] w-full">
                <CardHeader>
                  <CardTitle className="text-[#8b0000]">Faculty Distribution</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex justify-between">
                      <span className="text-[#b86b2e]">Professors</span>
                      <span className="font-bold text-[#8b0000]">{analytics?.faculty.professors ?? 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#b86b2e]">HOD Accounts</span>
                      <span className="font-bold text-[#8b0000]">{analytics?.faculty.hods ?? 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#b86b2e]">Admin Accounts</span>
                      <span className="font-bold text-[#8b0000]">{analytics?.faculty.admins ?? 0}</span>
                    </div>
                    <div className="flex justify-between border-t pt-2">
                      <span className="font-semibold text-[#b86b2e]">Student-Faculty Ratio</span>
                      <span className="font-bold text-[#8b0000]">
                        1:{Number(analytics?.faculty.studentFacultyRatio || 0).toFixed(1)}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-lg shadow bg-white border border-[#fde8e6] w-full">
                <CardHeader>
                  <CardTitle className="text-[#8b0000]">Research Publications</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex justify-between">
                      <span className="text-[#b86b2e]">Last 12 Months</span>
                      <span className="font-bold text-[#8b0000]">{analytics?.faculty.publications.lastYear ?? 0}</span>
                    </div>
                    <div className="flex justify-between border-t pt-2">
                      <span className="font-semibold text-[#b86b2e]">Total Publications</span>
                      <span className="font-bold text-[#8b0000]">{analytics?.faculty.publications.total ?? 0}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-lg shadow bg-white border border-[#fde8e6] w-full">
                <CardHeader>
                  <CardTitle className="text-[#8b0000]">Designation Breakdown</CardTitle>
                </CardHeader>
                <CardContent>
                  {facultyBreakdown.length === 0 ? (
                    <div className="text-sm text-[#b86b2e]">No designation data found.</div>
                  ) : (
                    <div className="space-y-3">
                      {facultyBreakdown.map((item) => (
                        <div key={item.label} className="flex justify-between">
                          <span className="text-[#b86b2e]">{item.label}</span>
                          <span className="font-bold text-[#8b0000]">{item.count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
};

export default Analytics;
