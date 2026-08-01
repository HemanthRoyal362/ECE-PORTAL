import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import {
  Users,
  BookOpen,
  Calendar,
  TrendingUp,
  Clock,
  CheckCircle,
  AlertCircle,
  FileText,
  MapPin,
  Play
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell } from 'recharts';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/use-toast';
import { useProfileImageSrc } from '@/hooks/useProfileImageSrc';
import loaderMp4 from '@/Assets/loader.mp4';
import { formatISTRelative, getISTCurrentTime, getISTHour, getISTWeekday } from '@/utils/date';
import { StaggerContainer, StaggerItem, CountUp, PageTransition } from '@/components/ui/animations';

const ProfessorDashboard = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [todaySchedule, setTodaySchedule] = useState([]);
  const [loading, setLoading] = useState(true);
  const [subjectMap, setSubjectMap] = useState<Record<string, string>>({});
  const { toast } = useToast();
  const avatarSrc = useProfileImageSrc(user?.profileImage);

  const [totalStudents, setTotalStudents] = useState(0);
  const [activeClasses, setActiveClasses] = useState(0);
  const [avgAttendance, setAvgAttendance] = useState(0);
  const [pendingGrading, setPendingGrading] = useState(0);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [metricsError, setMetricsError] = useState(false);

  const apiBase = import.meta.env.VITE_API_URL || '/api';
  const THEME = {
    background: 'linear-gradient(135deg, #f8fafc 0%, #fff7ed 50%, #eefcf5 100%)',
    accent: '#8b0000',
    headerFrom: '#fff7ed',
    headerTo: '#ffe4e6',
    metricFrom: '#ffffff',
    metricTo: '#ffffff'
  };
  const themeVars = {
    '--prof-accent': THEME.accent,
    '--prof-header-from': THEME.headerFrom,
    '--prof-header-to': THEME.headerTo,
    '--prof-metric-from': THEME.metricFrom,
    '--prof-metric-to': THEME.metricTo,
  } as React.CSSProperties;
  const headerCardClassName =
    'overflow-hidden border border-[#efd8d1] bg-gradient-to-r from-[var(--prof-header-from)] to-[var(--prof-header-to)] p-4 shadow-[0_12px_32px_rgba(91,32,21,0.08)]';
  const metricCardClassName =
    'border-x border-b border-t-4 border-[#eddcd1] border-t-[var(--prof-accent)] bg-white shadow-[0_10px_26px_rgba(91,32,21,0.08)]';
  const accentOutlineButtonClassName =
    'border-[var(--prof-accent)] text-[var(--prof-accent)] hover:bg-[var(--prof-accent)] hover:text-white';
  const [classData, setClassData] = useState([]);

  const [attendanceTrend, setAttendanceTrend] = useState([]);
  const [gradingDistribution, setGradingDistribution] = useState([]);
  const [activityFeed, setActivityFeed] = useState([]);

  const getGreeting = () => {
    const hour = getISTHour();
    if (hour < 12) return 'Good Morning';
    if (hour < 16) return 'Good Afternoon';
    if (hour < 19) return 'Good Evening';
    return 'Good Night';
  };

  const [greeting, setGreeting] = useState('');

  useEffect(() => {
    const updateGreeting = () => setGreeting(getGreeting());
    updateGreeting();
    const interval = setInterval(updateGreeting, 60000);
    return () => clearInterval(interval);
  }, []);

  // Demo today's schedule
  const demoSchedule = [
    {
      id: 1,
      day: 'Monday',
      time: '08:30-09:30',
      subject: 'Data Structures',
      room: 'CS-101',
      year: 3,
      section: 'A',
      current: true
    },
    {
      id: 2,
      day: 'Monday',
      time: '10:40-11:40',
      subject: 'Database Systems',
      room: 'CS-102',
      year: 3,
      section: 'B',
      current: false
    },
    {
      id: 3,
      day: 'Monday',
      time: '13:30-14:30',
      subject: 'Operating Systems',
      room: 'CS-103',
      year: 4,
      section: 'A',
      current: false
    }
  ];

  useEffect(() => {
    if (typeof user?.id !== 'number') {
      toast({ variant: 'destructive', title: 'Invalid user ID' });
      return;
    }

    fetchTodaySchedule();
    fetchSubjects();
    fetchProfessorMetrics();
    fetchClassData();
    fetchAttendanceTrend();
    fetchGradingDistribution();
    fetchActivityFeed();
  }, [user]);

  const fetchClassData = async () => {
    try {
      const token = localStorage.getItem('token');
      if (typeof user?.id !== 'number') {
        toast({ variant: 'destructive', title: 'Invalid user ID' });
        return;
      }
      const response = await fetch(`${apiBase}/professors/${String(user.id)}/classes`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      if (response.ok) {
        const data = await response.json();
        setClassData(data);
      } else {
        setClassData([]);
      }
    } catch (error) {
      console.error('Error fetching class data:', error);
      setClassData([]);
    }
  };

  const fetchProfessorMetrics = async () => {
    try {
      const token = localStorage.getItem('token');
      if (typeof user?.id !== 'number') {
        toast({ variant: 'destructive', title: 'Invalid user ID' });
        return;
      }
      const response = await fetch(`${apiBase}/professors/${String(user.id)}/dashboard`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      if (response.ok) {
        const data = await response.json();
        setTotalStudents(data.totalStudents ?? 0);
        setActiveClasses(data.activeClasses ?? 0);
        setAvgAttendance(data.avgAttendance ?? 0);
        setPendingGrading(data.pendingGrading ?? 0);
      } else {
        setMetricsError(true);
      }
    } catch (error) {
      console.error('Error fetching professor metrics:', error);
      setMetricsError(true);
    } finally {
      setMetricsLoading(false);
    }
  };

  const fetchAttendanceTrend = async () => {
    try {
      const token = localStorage.getItem('token');
      if (typeof user?.id !== 'number') {
        toast({ variant: 'destructive', title: 'Invalid user ID' });
        return;
      }
      const response = await fetch(`${apiBase}/professors/${String(user.id)}/attendance-trend?weeks=5`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      if (response.ok) {
        const data = await response.json();
        setAttendanceTrend(data);
      } else {
        setAttendanceTrend([]);
      }
    } catch (error) {
      console.error('Error fetching attendance trend:', error);
      setAttendanceTrend([]);
    }
  };

  const fetchGradingDistribution = async () => {
    try {
      const token = localStorage.getItem('token');
      if (typeof user?.id !== 'number') {
        toast({ variant: 'destructive', title: 'Invalid user ID' });
        return;
      }
      const response = await fetch(`${apiBase}/professors/${String(user.id)}/grading-distribution`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      if (response.ok) {
        const data = await response.json();
        setGradingDistribution(data);
      } else {
        setGradingDistribution([]);
      }
    } catch (error) {
      console.error('Error fetching grading distribution:', error);
      setGradingDistribution([]);
    }
  };

  const fetchActivityFeed = async () => {
    try {
      const token = localStorage.getItem('token');
      if (typeof user?.id !== 'number') {
        toast({ variant: 'destructive', title: 'Invalid user ID' });
        return;
      }
      const response = await fetch(`${apiBase}/professors/${String(user.id)}/activity-feed`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      if (response.ok) {
        const data = await response.json();
        setActivityFeed(data);
      } else {
        setActivityFeed([]);
      }
    } catch (error) {
      console.error('Error fetching activity feed:', error);
      setActivityFeed([]);
    }
  };

  const fetchTodaySchedule = async () => {
    try {
      const token = localStorage.getItem('token');
      const today = getISTWeekday('long', 'en-US');
      
      if (typeof user?.id !== 'number') {
        toast({ variant: 'destructive', title: 'Invalid user ID' });
        setTodaySchedule(demoSchedule);
        return;
      }
      const response = await fetch(
        `${apiBase}/timetable?facultyId=${String(user.id)}&day=${today}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        }
      );
      
      if (response.ok) {
        const schedule = await response.json();
        setTodaySchedule(schedule);
      } else {
        // Use demo data if API fails
        setTodaySchedule(demoSchedule);
      }
    } catch (error) {
      console.error('Error fetching schedule:', error);
      // Use demo data on error
      setTodaySchedule(demoSchedule);
    } finally {
      setLoading(false);
    }
  };

  const fetchSubjects = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${apiBase}/subjects`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      if (response.ok) {
        const data = await response.json();
        const map: Record<string, string> = data.reduce(
          (acc: Record<string, string>, subj: { id: string; name: string }) => {
            acc[subj.name] = subj.id;
            return acc;
          },
          {}
        );
        setSubjectMap(map);
      }
    } catch (error) {
      console.error('Error fetching subjects:', error);
    }
  };

  const getCurrentTime = () => {
    return getISTCurrentTime();
  };

  const isCurrentClass = (timeSlot) => {
    const currentTime = getCurrentTime();
    const [startTime] = timeSlot.split('-');
    return currentTime >= startTime && currentTime <= timeSlot.split('-')[1];
  };

  const handleClassClick = (classItem) => {
    const subjectId = subjectMap[classItem.subject] || classItem.subject;
    navigate(
      `/dashboard/attendance?time=${encodeURIComponent(
        classItem.time
      )}&subjectId=${subjectId}&year=${classItem.year}&section=${classItem.section}`
    );
  };

  const formatActivityTime = (time: string) =>
    formatISTRelative(time, { addSuffix: true });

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
      <div className="font-semibold text-lg tracking-wide text-[#8b0000]">Loading Dashboard...</div>
      <div className="text-sm mt-1 text-[#a52a2a]">Fetching your dashboard data, please wait</div>
    </div>
  );

  if (authLoading || !user?.id || loading) {
    return (
      <div className="flex items-center justify-center min-h-screen" style={{ background: THEME.background }}>
        <Loader />
      </div>
    );
  }

  return (
    <div
      className="min-h-screen px-4 py-4 sm:px-6 md:px-6 lg:px-8"
      style={{ ...themeVars, background: THEME.background }}
    >
      <PageTransition className="space-y-6">
      {/* Header */}
      <Card className={headerCardClassName}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar className="h-12 w-12 border-2 border-white shadow-sm">
              <AvatarImage src={avatarSrc ?? '/placeholder.svg'} alt={user?.name} />
              <AvatarFallback style={{ backgroundColor: THEME.accent, color: '#fff' }}>
                {user?.name?.split(' ').map((n) => n[0]).join('')}
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="flex flex-col sm:flex-row sm:items-baseline">
                <h1
                  className="text-3xl font-bold"
                  style={{ color: THEME.accent }}
                >
                  {greeting}
                </h1>
                <p
                  className="text-xl sm:ml-2 sm:mt-0 mt-1 block sm:inline"
                  style={{ color: THEME.accent }}
                >
                  {user?.name}
                </p>
              </div>
              <p className="text-sm lg:text-base mt-1 lg:mt-2 text-stone-700">
                Manage your classes and track student performance
              </p>
            </div>
          </div>
          <div className="hidden sm:flex sm:flex-row gap-2 mt-4 sm:mt-0">
            <Button
              variant="outline"
              size="sm"
              className={`text-xs lg:text-sm ${accentOutlineButtonClassName}`}
            >
              <FileText className="mr-1 lg:mr-2 h-3 w-3 lg:h-4 lg:w-4" />
              Export Report
            </Button>
            <Button
              size="sm"
              className="text-xs lg:text-sm"
              style={{ backgroundColor: THEME.accent, color: '#fff' }}
            >
              <TrendingUp className="mr-1 lg:mr-2 h-3 w-3 lg:h-4 lg:w-4" />
              Analytics
            </Button>
          </div>
        </div>
      </Card>

      {/* Key Metrics */}
      <StaggerContainer className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StaggerItem>
        <Card className={metricCardClassName}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle
              className="text-xs lg:text-sm font-medium"
              style={{ color: THEME.accent }}
            >
              Total Students
            </CardTitle>
            <Users className="h-3 w-3 lg:h-4 lg:w-4" style={{ color: THEME.accent }} />
          </CardHeader>
          <CardContent>
            <div className="text-xl lg:text-2xl font-bold text-gray-900">
              {metricsLoading ? '...' : metricsError ? 'N/A' : <CountUp end={totalStudents} duration={1.2} />}
            </div>
            <p className="text-xs text-stone-500">
              {metricsLoading ? '...' : metricsError ? 'N/A' : `Across ${activeClasses} classes`}
            </p>
          </CardContent>
        </Card>
        </StaggerItem>

        <StaggerItem>
        <Card className={metricCardClassName}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle
              className="text-sm font-medium"
              style={{ color: THEME.accent }}
            >
              Active Classes
            </CardTitle>
            <BookOpen className="h-4 w-4" style={{ color: THEME.accent }} />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-gray-900">
              {metricsLoading ? '...' : metricsError ? 'N/A' : <CountUp end={activeClasses} duration={1.2} />}
            </div>
            <p className="text-xs text-stone-500">
              {metricsLoading || metricsError ? '' : 'This semester'}
            </p>
          </CardContent>
        </Card>
        </StaggerItem>

        <StaggerItem>
        <Card className={metricCardClassName}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle
              className="text-sm font-medium"
              style={{ color: THEME.accent }}
            >
              Avg Attendance
            </CardTitle>
            <Calendar className="h-4 w-4" style={{ color: THEME.accent }} />
          </CardHeader>
          <CardContent>
            {metricsLoading ? (
              <div className="text-2xl font-bold text-gray-900">...</div>
            ) : metricsError ? (
              <div className="text-2xl font-bold text-gray-900">N/A</div>
            ) : (
              <>
                <div className="text-2xl font-bold text-gray-900"><CountUp end={avgAttendance} duration={1.2} />%</div>
                <Progress value={avgAttendance} className="mt-2" />
                <p className="text-xs mt-1">
                  <span
                    className={
                      avgAttendance >= 80
                        ? 'text-stone-600'
                        : 'text-[var(--prof-accent)]'
                    }
                  >
                    {avgAttendance >= 80 ? 'Good' : 'Needs attention'}
                  </span>
                </p>
              </>
            )}
          </CardContent>
        </Card>
        </StaggerItem>

        <StaggerItem>
        <Card className={metricCardClassName}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle
              className="text-sm font-medium"
              style={{ color: THEME.accent }}
            >
              Pending Grading
            </CardTitle>
            <Clock className="h-4 w-4" style={{ color: THEME.accent }} />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-gray-900">
              {metricsLoading ? '...' : metricsError ? 'N/A' : <CountUp end={pendingGrading} duration={1.2} />}
            </div>
            <p className="text-xs text-stone-500">
              {metricsLoading || metricsError ? '' : 'Assignments to grade'}
            </p>
          </CardContent>
        </Card>
        </StaggerItem>
      </StaggerContainer>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6">
        {/* Class Performance */}
        <Card className={metricCardClassName}>
          <CardHeader>
            <CardTitle style={{ color: THEME.accent }}>Class Performance</CardTitle>
            <CardDescription className="text-muted-foreground">
              Average scores and attendance by class
            </CardDescription>
          </CardHeader>
          <CardContent>
            {classData.length > 0 ? (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={classData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" />
                  <YAxis stroke="hsl(var(--muted-foreground))" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '6px'
                    }}
                  />
                  <Bar dataKey="avgScore" fill={THEME.accent} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[250px] flex items-center justify-center text-muted-foreground">
                No class data available
              </div>
            )}
          </CardContent>
        </Card>

        {/* Attendance Trend */}
        <Card className={metricCardClassName}>
          <CardHeader>
            <CardTitle style={{ color: THEME.accent }}>Attendance Trend</CardTitle>
            <CardDescription className="text-muted-foreground">
              Weekly attendance across all classes
            </CardDescription>
          </CardHeader>
          <CardContent>
            {attendanceTrend.length > 0 ? (
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={attendanceTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="week" stroke="hsl(var(--muted-foreground))" />
                  <YAxis domain={[70, 100]} stroke="hsl(var(--muted-foreground))" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '6px'
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="attendance"
                    stroke={THEME.accent}
                    strokeWidth={3}
                    dot={{ fill: THEME.accent, strokeWidth: 2, r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[250px] flex items-center justify-center text-muted-foreground">
                No attendance trend available
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Today's Schedule and Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
        {/* Today's Schedule */}
        <Card className={`lg:col-span-2 ${metricCardClassName}`}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2" style={{ color: THEME.accent }}>
              <Clock className="h-5 w-5" style={{ color: THEME.accent }} />
              Today's Schedule
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              Your classes for today
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <div
                  className="animate-spin rounded-full h-8 w-8 border-b-2"
                  style={{ borderColor: THEME.accent }}
                ></div>
              </div>
            ) : todaySchedule.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Calendar className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No classes scheduled for today</p>
              </div>
            ) : (
              <div className="space-y-3">
                {todaySchedule.map((classItem) => {
                  const isCurrent = isCurrentClass(classItem.time);
                  return (
                    <div
                      key={classItem.id}
                      className="p-4 rounded-lg border cursor-pointer transition-all hover:shadow-md"
                      style={
                        isCurrent
                          ? { backgroundColor: THEME.accent + '1a', borderColor: THEME.accent }
                          : { backgroundColor: '#f5f5f4', borderColor: '#d6d3d1' }
                      }
                      onClick={() => handleClassClick(classItem)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <h4 className="font-semibold text-stone-700">{classItem.subject}</h4>
                            {isCurrent && (
                              <Badge
                                variant="default"
                                style={{ backgroundColor: THEME.accent, color: '#fff' }}
                              >
                                <Play className="h-3 w-3 mr-1" />
                                Live
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-4 text-sm text-stone-600">
                            <span className="flex items-center gap-1">
                              <Clock className="h-4 w-4" />
                              {classItem.time}
                            </span>
                            <span className="flex items-center gap-1">
                              <MapPin className="h-4 w-4" />
                              {classItem.room}
                            </span>
                            <Badge variant="outline">
                              {classItem.year}-{classItem.section}
                            </Badge>
                          </div>
                        </div>
                        <Button
                          variant={isCurrent ? 'default' : 'outline'}
                          size="sm"
                          className={
                            isCurrent
                              ? ''
                              : accentOutlineButtonClassName
                          }
                          style={
                            isCurrent
                              ? { backgroundColor: THEME.accent, color: '#fff' }
                              : undefined
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            handleClassClick(classItem);
                          }}
                        >
                          {isCurrent ? 'Mark Attendance' : 'View Class'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card className={metricCardClassName}>
          <CardHeader>
            <CardTitle style={{ color: THEME.accent }}>Quick Actions</CardTitle>
            <CardDescription className="text-muted-foreground">
              Common teaching tasks
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 lg:space-y-3">
            <Button
              className="w-full justify-start text-xs lg:text-sm h-8 lg:h-10"
              variant="default"
              style={{ backgroundColor: THEME.accent, color: '#fff' }}
              onClick={() => navigate('/dashboard/attendance')}
            >
              <Calendar className="h-3 w-3 lg:h-4 lg:w-4 mr-1 lg:mr-2" />
              Mark Attendance
            </Button>
            <Button
              className={`w-full justify-start text-xs lg:text-sm h-8 lg:h-10 ${accentOutlineButtonClassName}`}
              variant="outline"
              onClick={() => navigate('/dashboard/marks?tab=upload')}
            >
              <FileText className="h-3 w-3 lg:h-4 lg:w-4 mr-1 lg:mr-2" />
              Upload Marks
            </Button>
            <Button
              className={`w-full justify-start text-xs lg:text-sm h-8 lg:h-10 ${accentOutlineButtonClassName}`}
              variant="outline"
            >
              <TrendingUp className="h-3 w-3 lg:h-4 lg:w-4 mr-1 lg:mr-2" />
              Performance Reports
            </Button>
            <Button
              className={`w-full justify-start text-xs lg:text-sm h-8 lg:h-10 ${accentOutlineButtonClassName}`}
              variant="outline"
            >
              <BookOpen className="h-3 w-3 lg:h-4 lg:w-4 mr-1 lg:mr-2" />
              Course Materials
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activities */}
      <Card className={metricCardClassName}>
        <CardHeader>
          <CardTitle style={{ color: THEME.accent }}>Recent Activities</CardTitle>
          <CardDescription className="text-muted-foreground">
            Latest updates from your classes
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activityFeed.length > 0 ? (
              activityFeed.map((activity) => (
                <div
                  key={activity.id}
                  className="flex items-center gap-3 lg:gap-4 p-2 lg:p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
                >
                  <div
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: THEME.accent }}
                  />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-stone-700">{activity.action}</p>
                    <p className="text-xs text-muted-foreground">{activity.details}</p>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {formatActivityTime(activity.time)}
                  </span>
                </div>
              ))
            ) : (
              <div className="md:col-span-2 text-center text-muted-foreground py-8">
                No recent activity available
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Class Details */}
      <Card className={metricCardClassName}>
          <CardHeader>
            <CardTitle style={{ color: THEME.accent }}>Class Overview</CardTitle>
            <CardDescription className="text-muted-foreground">
              Detailed information about your classes
            </CardDescription>
          </CardHeader>
          <CardContent>
            {classData.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
                {classData.map((classItem, index) => (
                  <div key={index} className="p-3 lg:p-4 rounded-lg bg-muted/30 hover:bg-muted/40 transition-colors">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-semibold text-stone-700">{classItem.name}</h4>
                      <Badge variant="secondary" className="text-xs">
                        {classItem.students} students
                      </Badge>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Avg Score:</span>
                        <span className="font-medium text-stone-700">{classItem.avgScore}%</span>
                      </div>
                      <Progress value={classItem.avgScore} className="h-2" />
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Attendance:</span>
                        <span
                          className={`font-medium ${
                            classItem.attendance >= 80
                              ? 'text-stone-600'
                              : 'text-[var(--prof-accent)]'
                          }`}
                        >
                          {classItem.attendance}%
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center text-muted-foreground">No classes found</div>
            )}
          </CardContent>
        </Card>
      </PageTransition>
    </div>
  );
};

export default ProfessorDashboard;
