import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import {
  MessageSquare,
  Search,
  BriefcaseBusiness,
  GraduationCap,
  MapPin,
  Handshake,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useProfileImageSrc } from '@/hooks/useProfileImageSrc';
import { fetchAlumniDirectory, createMentorshipRequest, type AlumniDirectoryItem } from '@/lib/alumniApi';
import {
  ALUMNI_THEME,
  alumniInputClass,
  alumniPageClass,
  alumniSelectTriggerClass,
} from '@/components/alumni/alumniTheme';

interface AlumniCardProps {
  item: AlumniDirectoryItem;
  isStudent: boolean;
  requesting: boolean;
  onChat: (id: number) => void;
  onRequestMentorship: (id: number) => void;
}

const DirectorySkeletonCard: React.FC = () => (
  <Card className="overflow-hidden rounded-[1.75rem] border bg-white" style={{ borderColor: ALUMNI_THEME.cardBorder, boxShadow: ALUMNI_THEME.shellShadow }}>
    <div className="h-1.5 bg-[#8b0000]" />
    <CardHeader className="pb-3">
      <div className="flex items-start gap-4">
        <Skeleton className="h-14 w-14 rounded-2xl bg-[#f4e6de]" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-5 w-40 bg-[#f4e6de]" />
          <Skeleton className="h-4 w-52 bg-[#fbf1ec]" />
        </div>
        <Skeleton className="h-7 w-20 rounded-full bg-[#fbf1ec]" />
      </div>
    </CardHeader>
    <CardContent className="space-y-4 pt-0">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[0, 1, 2].map((item) => (
          <Skeleton
            key={item}
            className={`h-16 rounded-2xl bg-[#fbf1ec] ${item === 2 ? 'sm:col-span-2' : ''}`}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {[0, 1, 2].map((item) => (
          <Skeleton key={item} className="h-7 w-20 rounded-full bg-[#f4e6de]" />
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-10 w-28 rounded-xl bg-[#f4e6de]" />
        <Skeleton className="h-10 w-40 rounded-xl bg-[#fbf1ec]" />
      </div>
    </CardContent>
  </Card>
);

const AlumniCard: React.FC<AlumniCardProps> = ({
  item,
  isStudent,
  requesting,
  onChat,
  onRequestMentorship,
}) => {
  const avatar = useProfileImageSrc(item.profileImage || undefined);
  const initials =
    item.name
      ?.split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'AL';

  return (
    <Card className="overflow-hidden rounded-[1.75rem] border bg-white" style={{ borderColor: ALUMNI_THEME.cardBorder, boxShadow: ALUMNI_THEME.shellShadow }}>
      <div className={`h-1.5 ${item.isAvailableForMentoring ? 'bg-emerald-600' : 'bg-[#8b0000]'}`} />
      <CardHeader className="pb-3">
        <div className="flex items-start gap-4">
          <Avatar className="h-14 w-14 rounded-2xl border border-[#ead6cc] bg-[#fff4ee]">
            {avatar ? <AvatarImage src={avatar} /> : null}
            <AvatarFallback className="rounded-2xl bg-[#fff1eb] font-semibold text-[#8b0000]">
              {initials}
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0 flex-1 space-y-1">
            <CardTitle className="truncate text-lg font-black text-[#8b0000]">{item.name}</CardTitle>
            <p className="truncate text-sm font-medium text-[#60708a]">
              {item.position || 'Alumni'}
              {item.company ? ` • ${item.company}` : ''}
            </p>
          </div>

          <Badge
            className={
              item.isAvailableForMentoring
                ? 'rounded-full border border-[#d7e9d9] bg-[#f3fcf4] px-3 py-1 text-[#1f6b36]'
                : 'rounded-full border border-[#ead6c8] bg-[#fff6f1] px-3 py-1 text-[#8b0000]'
            }
          >
            {item.isAvailableForMentoring ? 'Mentor' : 'Busy'}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-0 text-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#f0dfd5] bg-[#fffaf7] px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a17564]">Graduation</p>
            <p className="mt-2 flex items-center gap-2 font-medium text-[#5f2d1d]">
              <GraduationCap className="h-4 w-4 text-[#8b0000]" />
              {item.graduationYear || '-'}
            </p>
          </div>
          <div className="rounded-2xl border border-[#f0dfd5] bg-[#fffaf7] px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a17564]">Location</p>
            <p className="mt-2 flex items-center gap-2 font-medium text-[#5f2d1d]">
              <MapPin className="h-4 w-4 text-[#8b0000]" />
              {item.location || '-'}
            </p>
          </div>
          <div className="rounded-2xl border border-[#f0dfd5] bg-[#fffaf7] px-4 py-3 sm:col-span-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a17564]">Department</p>
            <p className="mt-2 flex items-center gap-2 font-medium text-[#5f2d1d]">
              <BriefcaseBusiness className="h-4 w-4 text-[#8b0000]" />
              {item.department || 'ECE'}
              {item.yearsExperience ? ` • ${item.yearsExperience} yrs experience` : ''}
            </p>
          </div>
        </div>

        {item.skills?.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {item.skills.slice(0, 6).map((skill) => (
              <Badge
                key={`${item.id}-${skill}`}
                variant="outline"
                className="rounded-full border-[#ead6cc] bg-[#fffaf6] px-3 py-1 text-[#7a412e]"
              >
                {skill}
              </Badge>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            size="sm"
            variant="outline"
            className="h-10 rounded-xl border-[#d9b29f] bg-[#fffaf6] px-4 text-[#8b0000] hover:bg-[#fff1eb] hover:text-[#8b0000]"
            onClick={() => onChat(item.id)}
          >
            <MessageSquare className="mr-2 h-4 w-4" />
            Chat
          </Button>
          {isStudent && item.isAvailableForMentoring && (
            <Button
              size="sm"
              className="h-10 rounded-xl bg-[#8b0000] px-4 text-white hover:bg-[#760000]"
              onClick={() => onRequestMentorship(item.id)}
              disabled={requesting}
            >
              <Handshake className="mr-2 h-4 w-4" />
              {requesting ? 'Sending...' : 'Request Mentorship'}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

const AlumniDirectory: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<AlumniDirectoryItem[]>([]);
  const [search, setSearch] = useState('');
  const [mentoringOnly, setMentoringOnly] = useState(false);
  const [graduationYear, setGraduationYear] = useState('all');
  const [loading, setLoading] = useState(false);
  const [requestingId, setRequestingId] = useState<number | null>(null);

  const yearOptions = useMemo(() => {
    return Array.from(
      new Set(rows.map((item) => item.graduationYear).filter((value): value is number => Boolean(value)))
    ).sort((a, b) => b - a);
  }, [rows]);

  const load = async () => {
    setLoading(true);
    try {
      const payload = await fetchAlumniDirectory({
        search,
        mentoringOnly,
        graduationYear: graduationYear === 'all' ? undefined : graduationYear,
      });
      setRows(Array.isArray(payload) ? payload : []);
    } catch (error) {
      toast.error((error as Error).message || 'Failed to load alumni directory');
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      load();
    }, 250);
    return () => clearTimeout(timer);
  }, [search, mentoringOnly, graduationYear]);

  const handleMentorshipRequest = async (alumniId: number) => {
    if (user?.role !== 'student') return;
    setRequestingId(alumniId);
    try {
      await createMentorshipRequest({
        alumniId,
        message: 'Hi, I would like mentorship guidance.',
      });
      toast.success('Mentorship request sent');
    } catch (error) {
      toast.error((error as Error).message || 'Failed to send mentorship request');
    } finally {
      setRequestingId(null);
    }
  };

  return (
    <div className={alumniPageClass} style={{ backgroundColor: ALUMNI_THEME.pageBg }}>
      <section
        className="overflow-hidden rounded-[1.8rem] border"
        style={{ borderColor: ALUMNI_THEME.cardBorder, boxShadow: ALUMNI_THEME.shellShadow, background: ALUMNI_THEME.shellSurface }}
      >
        <div className="px-5 py-5 sm:px-6 sm:py-6" style={{ background: ALUMNI_THEME.headerSurface }}>
          <div className="flex flex-col gap-4 rounded-[1.5rem] border border-[#f1d7cb] bg-white/72 px-5 py-5 sm:px-6">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#ead6cc] bg-white/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#a36e5b]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#8b0000]" />
                  Verified Network
                </div>
                <h1 className="text-2xl font-black tracking-tight text-[#8b0000] sm:text-[2rem]">
                  Alumni Directory
                </h1>
                <p className="max-w-3xl text-sm leading-6 sm:text-[15px]" style={{ color: ALUMNI_THEME.subtitle }}>
                  Verified alumni profiles visible to students and staff across the ECE network.
                </p>
              </div>

              {user?.role === 'student' && (
                <Button
                  variant="outline"
                  className="h-10 rounded-xl border-[#d9b29f] bg-[#fffaf6] px-5 text-[#8b0000] hover:bg-[#fff1eb] hover:text-[#8b0000]"
                  onClick={() => navigate('/dashboard/contact-alumni')}
                >
                  Open Student Hub
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      <Card className="overflow-hidden rounded-[1.9rem] border bg-white" style={{ borderColor: ALUMNI_THEME.cardBorder, boxShadow: ALUMNI_THEME.strongShadow }}>
        <CardHeader className="border-b border-[#f0dfd5]" style={{ background: ALUMNI_THEME.panelSurface }}>
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/80 text-[#8b0000]">
              <SlidersHorizontal className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <CardTitle className="text-xl font-black text-[#8b0000]">Search and Filters</CardTitle>
              <CardDescription className="text-sm text-slate-600">
                Find alumni by name, role, company, skills, graduation year, or mentoring availability.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 p-5 sm:p-6 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#9c7d70]" />
            <Input
              className={`pl-9 ${alumniInputClass}`}
              placeholder="Search by name, company, role, skill..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={graduationYear} onValueChange={setGraduationYear}>
            <SelectTrigger className={alumniSelectTriggerClass}>
              <SelectValue placeholder="Graduation Year" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Graduation Years</SelectItem>
              {yearOptions.map((year) => (
                <SelectItem key={year} value={String(year)}>
                  {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            className={
              mentoringOnly
                ? 'h-11 rounded-xl border-[#8b0000] bg-[#8b0000] text-white hover:bg-[#760000] hover:text-white'
                : 'h-11 rounded-xl border-[#d9b29f] bg-[#fffaf6] text-[#8b0000] hover:bg-[#fff1eb] hover:text-[#8b0000]'
            }
            onClick={() => setMentoringOnly((prev) => !prev)}
          >
            {mentoringOnly ? 'Mentoring Only: ON' : 'Mentoring Only'}
          </Button>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2 rounded-2xl border bg-[#fffaf6] px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: ALUMNI_THEME.cardBorder }}>
        <p className="font-medium" style={{ color: ALUMNI_THEME.title }}>
          {loading ? 'Refreshing alumni directory...' : `${rows.length} alumni found`}
        </p>
        <p style={{ color: ALUMNI_THEME.subtitle }}>Use search and filters to narrow down verified alumni profiles.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {loading
          ? Array.from({ length: 4 }).map((_, index) => <DirectorySkeletonCard key={index} />)
          : rows.map((item) => (
              <AlumniCard
                key={item.id}
                item={item}
                isStudent={user?.role === 'student'}
                requesting={requestingId === item.id}
                onChat={(id) => navigate(`/dashboard/chat/user/${id}`)}
                onRequestMentorship={handleMentorshipRequest}
              />
            ))}
      </div>

      {!loading && rows.length === 0 && (
        <Card className="overflow-hidden rounded-[1.75rem] border border-dashed bg-[#fffaf7]" style={{ borderColor: ALUMNI_THEME.cardBorder, boxShadow: "0 18px 38px rgba(91,32,21,0.05)" }}>
          <CardContent className="py-12 text-center">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#a46a54]">No Matches Found</p>
            <p className="mt-3 text-base font-medium text-[#5f2d1d]">No alumni profiles matched your current filters.</p>
            <p className="mt-2 text-sm text-[#8b6a5c]">Try clearing one filter or searching with a broader keyword.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default AlumniDirectory;
