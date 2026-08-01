import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useProfileImageSrc } from '@/hooks/useProfileImageSrc';
import { toast } from 'sonner';
import {
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  CalendarDays,
  ChevronRight,
  Handshake,
  MapPin,
  Network,
  UserRound,
  Users,
} from 'lucide-react';
import {
  fetchAlumniSummary,
  fetchMentorshipRequests,
  fetchAlumniJobs,
  fetchAlumniEvents,
  type AlumniSummary,
  type MentorshipRequest,
  type AlumniJob,
  type AlumniEvent,
} from '@/lib/alumniApi';
import { formatISTDateTime, getISTHour } from '@/utils/date';
import { StaggerContainer, StaggerItem, CountUp, PageTransition, FadeIn } from '@/components/ui/animations';

const THEME = {
  pageBg: '#ffffff',
  accent: '#8b0000',
  accentMuted: '#b56a47',
  subtitle: '#60708a',
  cardBorder: '#eddcd1',
  cardShadow: '0 18px 42px rgba(91, 32, 21, 0.08)',
};

const metricCards = [
  {
    key: 'mentorshipRequestsCount',
    label: 'Mentorship Requests',
    icon: Users,
    iconColor: 'text-blue-700',
    iconBg: 'bg-blue-50',
  },
  {
    key: 'jobsCount',
    label: 'Jobs Posted',
    icon: BriefcaseBusiness,
    iconColor: 'text-emerald-700',
    iconBg: 'bg-emerald-50',
  },
  {
    key: 'referralRequestsCount',
    label: 'Referral Requests',
    icon: Handshake,
    iconColor: 'text-amber-700',
    iconBg: 'bg-amber-50',
  },
  {
    key: 'eventsCount',
    label: 'Events',
    icon: CalendarDays,
    iconColor: 'text-violet-700',
    iconBg: 'bg-violet-50',
  },
  {
    key: 'contributionsCount',
    label: 'Contributions',
    icon: Network,
    iconColor: 'text-rose-700',
    iconBg: 'bg-rose-50',
  },
] as const;

const quickActions = [
  {
    label: 'My Profile',
    description: 'Update your alumni profile',
    path: '/dashboard/alumni/profile',
    icon: UserRound,
    iconColor: 'text-[#8b0000]',
    iconBg: 'bg-[#fff1eb]',
  },
  {
    label: 'Mentorship',
    description: 'Review student requests',
    path: '/dashboard/alumni/mentorship',
    icon: Handshake,
    iconColor: 'text-[#b56a47]',
    iconBg: 'bg-[#fff3ea]',
  },
  {
    label: 'Jobs & Referrals',
    description: 'Post and manage opportunities',
    path: '/dashboard/alumni/jobs',
    icon: BriefcaseBusiness,
    iconColor: 'text-[#0f766e]',
    iconBg: 'bg-[#ecfdf5]',
  },
  {
    label: 'Events',
    description: 'Create or manage events',
    path: '/dashboard/alumni/events',
    icon: CalendarDays,
    iconColor: 'text-[#7c3aed]',
    iconBg: 'bg-[#f5f3ff]',
  },
  {
    label: 'Network / Contributions',
    description: 'Track your support initiatives',
    path: '/dashboard/alumni/network',
    icon: Network,
    iconColor: 'text-[#be123c]',
    iconBg: 'bg-[#fff1f2]',
  },
] as const;

const formatDateTime = (value?: string | null) => {
  if (!value) return 'Date not available';
  return (
    formatISTDateTime(value, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }) || 'Date not available'
  );
};

const formatStatus = (status?: string | null) => {
  if (!status) return 'Unknown';
  return status.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
};

const AlumniDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [summary, setSummary] = useState<AlumniSummary | null>(null);
  const [mentorships, setMentorships] = useState<MentorshipRequest[]>([]);
  const [jobs, setJobs] = useState<AlumniJob[]>([]);
  const [events, setEvents] = useState<AlumniEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const pendingMentorships = useMemo(
    () => mentorships.filter((item) => item.status === 'pending').slice(0, 5),
    [mentorships]
  );

  const firstName = useMemo(() => {
    const name = String(user?.name || 'Alumni').trim();
    return name.split(/\s+/)[0] || 'Alumni';
  }, [user?.name]);

  const fullName = useMemo(() => {
    const name = String(user?.name || 'Alumni').trim();
    return name || 'Alumni';
  }, [user?.name]);

  const greeting = useMemo(() => {
    const hour = getISTHour();
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  }, []);

  const initials = useMemo(() => {
    const parts = fullName.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'AL';
    return parts
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
  }, [fullName]);

  const avatarSrc = useProfileImageSrc(user?.profileImage);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [summaryData, mentorshipData, jobData, eventData] = await Promise.all([
          fetchAlumniSummary(),
          fetchMentorshipRequests(),
          fetchAlumniJobs(),
          fetchAlumniEvents(),
        ]);
        setSummary(summaryData);
        setMentorships(Array.isArray(mentorshipData) ? mentorshipData : []);
        setJobs(Array.isArray(jobData) ? jobData.slice(0, 5) : []);
        setEvents(Array.isArray(eventData) ? eventData.slice(0, 5) : []);
      } catch (error) {
        toast.error((error as Error).message || 'Failed to load alumni dashboard');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  return (
    <PageTransition>
    <div
      className="min-h-full space-y-6 px-4 py-6 sm:px-6 md:px-0"
      style={{ backgroundColor: THEME.pageBg }}
    >
      

      <Card
        className="hidden overflow-hidden rounded-[2rem] border-0 md:block"
        style={{
          boxShadow: '0 20px 46px rgba(91, 32, 21, 0.10)',
          background: 'linear-gradient(135deg, #b56a47 0%, #8b0000 52%, #c9805e 100%)',
        }}
      >
        <CardContent className="px-5 py-6 sm:px-8 sm:py-8">
          <div className="flex flex-col items-center gap-6 sm:flex-row sm:gap-8">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-white/95 shadow-lg ring-4 ring-white/35">
              <Avatar className="h-[5.15rem] w-[5.15rem] rounded-full bg-[#fde7df]">
                {avatarSrc ? <AvatarImage src={avatarSrc} alt={fullName} className="object-cover" /> : null}
                <AvatarFallback className="rounded-full bg-[#fde7df] text-2xl font-black text-[#8b0000]">
                  {initials}
                </AvatarFallback>
              </Avatar>
            </div>

            <div className="flex-1 text-center sm:text-left">
              <h2 className="text-3xl font-black tracking-tight text-white sm:text-[2.5rem]">
                {greeting}, {fullName.toUpperCase()}!
              </h2>
              <p className="mt-3 text-base italic text-white/90 sm:text-xl">
                "Success is the sum of small efforts, repeated day in and day out."
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card
        className="overflow-hidden rounded-[1.55rem] border-0 md:hidden"
        style={{
          boxShadow: '0 16px 34px rgba(91, 32, 21, 0.10)',
          background: 'linear-gradient(135deg, #b56a47 0%, #8b0000 52%, #c9805e 100%)',
        }}
      >
        <CardContent className="px-4 py-5">
          <div className="flex items-center gap-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-white/95 shadow-lg ring-4 ring-white/35">
              <Avatar className="h-[4.25rem] w-[4.25rem] rounded-full bg-[#fde7df]">
                {avatarSrc ? <AvatarImage src={avatarSrc} alt={fullName} className="object-cover" /> : null}
                <AvatarFallback className="rounded-full bg-[#fde7df] text-xl font-black text-[#8b0000]">
                  {initials}
                </AvatarFallback>
              </Avatar>
            </div>

            <div className="min-w-0 flex-1 text-center">
              <h2 className="text-[1.8rem] font-black leading-tight text-white">
                {greeting},
              </h2>
              <p className="mt-1 text-[1.8rem] font-black leading-tight text-white">
                {fullName.toUpperCase()}!
              </p>
              <p className="mt-2 text-sm font-medium text-white/90">
                Welcome back <span className="ml-1">👋</span>
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <StaggerContainer className="grid grid-cols-2 gap-3 md:hidden">
        {metricCards.map((metric, index) => {
          const Icon = metric.icon;
          const value = summary ? Number(summary[metric.key] || 0) : 0;
          return (
            <StaggerItem key={`mobile-${metric.key}`}>
            <Card
              className={`rounded-[1.1rem] border bg-white ${index === metricCards.length - 1 ? 'col-span-2' : ''}`}
              style={{
                boxShadow: '0 14px 28px rgba(91, 32, 21, 0.10)',
                borderColor: THEME.cardBorder,
              }}
            >
              <CardContent className="px-4 py-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="max-w-[8rem] text-sm font-semibold leading-5 text-slate-600">
                    {metric.label}
                  </p>
                  <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${metric.iconBg}`}>
                    <Icon className={`h-4.5 w-4.5 ${metric.iconColor}`} />
                  </div>
                </div>
                <div className="mt-6 text-center">
                  {loading ? (
                    <Skeleton className="mx-auto h-8 w-16" />
                  ) : (
                    <p className="text-4xl font-black" style={{ color: THEME.accent }}><CountUp end={value} duration={1.2} /></p>
                  )}
                  <p className="mt-2 text-sm text-slate-500">{metric.label}</p>
                </div>
              </CardContent>
            </Card>
            </StaggerItem>
          );
        })}
      </StaggerContainer>

      <StaggerContainer className="hidden grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5 md:grid">
        {metricCards.map((metric) => {
          const Icon = metric.icon;
          const value = summary ? Number(summary[metric.key] || 0) : 0;
          return (
            <StaggerItem key={metric.key}>
            <Card
              className="rounded-2xl border bg-white transition-all hover:-translate-y-0.5"
              style={{ borderColor: THEME.cardBorder, boxShadow: THEME.cardShadow }}
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-slate-600">
                  {metric.label}
                </CardTitle>
                <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${metric.iconBg}`}>
                  <Icon className={`h-5 w-5 ${metric.iconColor}`} />
                </div>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <>
                    <Skeleton className="h-9 w-20" />
                    <Skeleton className="mt-3 h-4 w-28" />
                  </>
                ) : (
                  <>
                    <div className="text-4xl font-black" style={{ color: THEME.accent }}><CountUp end={value} duration={1.2} /></div>
                    <p className="mt-2 text-sm text-slate-500">{metric.label}</p>
                  </>
                )}
              </CardContent>
            </Card>
            </StaggerItem>
          );
        })}
      </StaggerContainer>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card className="overflow-hidden rounded-2xl border bg-white" style={{ borderColor: THEME.cardBorder, boxShadow: THEME.cardShadow }}>
          <CardHeader className="border-b bg-white" style={{ borderColor: THEME.cardBorder }}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-xl font-black text-[#8b0000]">Pending Mentorship Requests</CardTitle>
                <CardDescription className="text-sm text-slate-600">
                  Review the latest students waiting for your mentorship response.
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="justify-start rounded-xl text-[#8b0000] hover:bg-[#fff1eb] hover:text-[#8b0000] sm:justify-center"
                onClick={() => navigate('/dashboard/alumni/mentorship')}
              >
                Open Module <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 p-5 sm:p-6">
            {loading && (
              <div className="space-y-3">
                {[0, 1, 2].map((row) => (
                  <div key={row} className="rounded-xl border p-4" style={{ borderColor: THEME.cardBorder }}>
                    <Skeleton className="h-5 w-40" />
                    <Skeleton className="mt-3 h-4 w-full" />
                    <Skeleton className="mt-2 h-4 w-4/5" />
                  </div>
                ))}
              </div>
            )}

            {!loading && pendingMentorships.length === 0 && (
              <div className="rounded-xl border border-dashed bg-[#fffaf6] px-5 py-8 text-center" style={{ borderColor: THEME.cardBorder }}>
                <p className="text-base font-semibold text-[#8b0000]">No pending mentorship requests</p>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  New student requests will appear here once they are submitted.
                </p>
              </div>
            )}

            {pendingMentorships.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border bg-white p-4"
                style={{ borderColor: THEME.cardBorder }}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-900">{item.studentName}</p>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#b56a47]">
                      {item.studentEmail}
                    </p>
                  </div>
                  <Badge className="w-fit rounded-full bg-[#fff1eb] text-[#8b0000] hover:bg-[#fff1eb]">
                    {formatStatus(item.status)}
                  </Badge>
                </div>

                <p className="mt-4 text-sm leading-6 text-slate-600">
                  {item.message || 'No message provided by the student.'}
                </p>

                <div className="mt-4 flex flex-wrap gap-3 text-xs font-medium text-slate-500">
                  <span className="rounded-full bg-[#fff5ef] px-3 py-1">
                    Requested {formatDateTime(item.createdAt)}
                  </span>
                  {item.scheduleNotes ? (
                    <span className="rounded-full bg-[#fff5ef] px-3 py-1">
                      Notes available
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="overflow-hidden rounded-2xl border bg-white" style={{ borderColor: THEME.cardBorder, boxShadow: THEME.cardShadow }}>
          <CardHeader className="border-b bg-white" style={{ borderColor: THEME.cardBorder }}>
            <CardTitle className="text-xl font-black text-[#8b0000]">Latest Jobs & Events</CardTitle>
            <CardDescription className="text-sm text-slate-600">
              The most recent opportunities and alumni events from your current dashboard data.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6 p-5 sm:p-6">
            {loading && (
              <div className="space-y-5">
                <div className="space-y-3">
                  <Skeleton className="h-5 w-32" />
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
                <div className="space-y-3">
                  <Skeleton className="h-5 w-32" />
                  <Skeleton className="h-16 w-full" />
                </div>
              </div>
            )}

            {!loading && jobs.length === 0 && events.length === 0 && (
              <div className="rounded-xl border border-dashed bg-[#fffaf6] px-5 py-8 text-center" style={{ borderColor: THEME.cardBorder }}>
                <p className="text-base font-semibold text-[#8b0000]">No jobs or events yet</p>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Post a new opportunity or create an event to start building alumni activity.
                </p>
              </div>
            )}

            {jobs.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fff1eb] text-[#8b0000]">
                      <BriefcaseBusiness className="h-4 w-4" />
                    </div>
                    <h3 className="font-semibold text-slate-900">Latest Jobs</h3>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="rounded-xl text-[#8b0000] hover:bg-[#fff1eb] hover:text-[#8b0000]"
                    onClick={() => navigate('/dashboard/alumni/jobs')}
                  >
                    Open <ArrowRight className="ml-1 h-4 w-4" />
                  </Button>
                </div>

                <div className="space-y-3">
                  {jobs.slice(0, 3).map((job) => (
                    <div
                      key={`job-${job.id}`}
                      className="rounded-xl border bg-white p-4"
                      style={{ borderColor: THEME.cardBorder }}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1">
                          <p className="font-semibold text-slate-900">{job.title}</p>
                          <div className="flex flex-wrap gap-2 text-xs font-medium text-slate-500">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#fff5ef] px-3 py-1">
                              <Building2 className="h-3.5 w-3.5" />
                              {job.company}
                            </span>
                            {job.location ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#fff5ef] px-3 py-1">
                                <MapPin className="h-3.5 w-3.5" />
                                {job.location}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        {job.referralOpen && (
                          <Badge className="w-fit rounded-full bg-[#ecfdf5] text-emerald-700 hover:bg-[#ecfdf5]">
                            Referrals Open
                          </Badge>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {events.length > 0 && (
              <div className="space-y-3 border-t border-[#f0dfd5] pt-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f5f3ff] text-violet-700">
                      <CalendarDays className="h-4 w-4" />
                    </div>
                    <h3 className="font-semibold text-slate-900">Upcoming Events</h3>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="rounded-xl text-[#8b0000] hover:bg-[#fff1eb] hover:text-[#8b0000]"
                    onClick={() => navigate('/dashboard/alumni/events')}
                  >
                    Open <ArrowRight className="ml-1 h-4 w-4" />
                  </Button>
                </div>

                <div className="space-y-3">
                  {events.slice(0, 2).map((event) => (
                    <div
                      key={`event-${event.id}`}
                      className="rounded-xl border bg-white p-4"
                      style={{ borderColor: THEME.cardBorder }}
                    >
                      <p className="font-semibold text-slate-900">{event.title}</p>
                      <div className="mt-3 flex flex-wrap gap-2 text-xs font-medium text-slate-500">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#fff5ef] px-3 py-1">
                          <CalendarClock className="h-3.5 w-3.5" />
                          {formatDateTime(event.startAt)}
                        </span>
                        {event.eventMode ? (
                          <span className="rounded-full bg-[#fff5ef] px-3 py-1">{event.eventMode}</span>
                        ) : null}
                        {event.eventLocation ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#fff5ef] px-3 py-1">
                            <MapPin className="h-3.5 w-3.5" />
                            {event.eventLocation}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card
        className="overflow-hidden rounded-2xl border bg-white"
        style={{ borderColor: THEME.cardBorder, boxShadow: THEME.cardShadow }}
      >
        <CardHeader className="border-b bg-white" style={{ borderColor: THEME.cardBorder }}>
          <CardTitle className="text-xl font-black text-[#8b0000]">Quick Actions</CardTitle>
          <CardDescription className="text-sm text-slate-600">
            Jump directly into the main alumni modules without changing any underlying workflow.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6 xl:grid-cols-5">
          {quickActions.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => navigate(item.path)}
                className="group flex flex-col justify-between rounded-xl border bg-white p-4 text-left transition hover:-translate-y-0.5"
                style={{ borderColor: THEME.cardBorder, boxShadow: '0 10px 22px rgba(119,45,27,0.05)' }}
              >
                <div className="space-y-4">
                  <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${item.iconBg} ${item.iconColor}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">{item.label}</p>
                    <p className="mt-1 text-sm leading-6 text-slate-500">{item.description}</p>
                  </div>
                </div>
                <div className="mt-5 flex items-center text-sm font-semibold text-[#8b0000]">
                  Open
                  <ChevronRight className="ml-1 h-4 w-4 transition group-hover:translate-x-0.5" />
                </div>
              </button>
            );
          })}
        </CardContent>
      </Card>
    </div>
    </PageTransition>
  );
};

export default AlumniDashboard;
