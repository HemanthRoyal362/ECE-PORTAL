import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import {
  MessageSquare,
  Search,
  BriefcaseBusiness,
  GraduationCap,
  MapPin,
  Handshake,
  UserRound,
  Mail,
  Phone,
  Link as LinkIcon,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useChat } from '@/contexts/ChatContext';
import { useProfileImageSrc } from '@/hooks/useProfileImageSrc';
import {
  fetchAlumniDirectory,
  fetchAlumniProfile,
  createMentorshipRequest,
  type AlumniDirectoryItem,
  type AlumniProfile,
} from '@/lib/alumniApi';

interface AlumniCardProps {
  item: AlumniDirectoryItem;
  isStudent: boolean;
  requesting: boolean;
  onChat: (id: number) => void;
  onRequestMentorship: (id: number) => void;
  onOpenProfile: (item: AlumniDirectoryItem) => void;
}

const THEME = {
  bgBeige: '#fbf4ea',
  accent: '#8b0000',
  accentHover: '#7a0000',
};

function formatMonthYear(month?: string | null, year?: number | null) {
  if (!month && !year) return null;
  const monthName = month
    ? new Date(2000, Math.max(0, Number(month) - 1), 1).toLocaleString('en-US', { month: 'long' })
    : null;
  if (monthName && year) return `${monthName} ${year}`;
  return year ? String(year) : monthName;
}

function formatPeriod(
  startMonth?: string | null,
  startYear?: number | null,
  endMonth?: string | null,
  endYear?: number | null,
  ongoing?: boolean
) {
  const start = formatMonthYear(startMonth, startYear) || 'Start date not set';
  const end = ongoing ? 'Present' : formatMonthYear(endMonth, endYear) || 'Present';
  return `${start} - ${end}`;
}

function formatAchievementType(type?: string | null) {
  if (!type) return 'Achievement';
  return type
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

const DirectorySkeletonCard: React.FC = () => (
  <div className="rounded-[1.25rem] border border-gray-200 bg-white p-5 shadow-sm">
    <div className="mb-4 flex items-start gap-4">
      <Skeleton className="h-12 w-12 rounded-xl bg-gray-100" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-5 w-3/4 bg-gray-100" />
        <Skeleton className="h-4 w-1/2 bg-gray-50" />
      </div>
    </div>
    <div className="mb-4 space-y-3">
      <Skeleton className="h-10 w-full rounded-lg bg-gray-50" />
      <Skeleton className="h-10 w-full rounded-lg bg-gray-50" />
    </div>
    <div className="flex gap-2">
      <Skeleton className="h-8 w-16 rounded-full bg-gray-50" />
      <Skeleton className="h-8 w-16 rounded-full bg-gray-50" />
    </div>
    <div className="mt-4 flex gap-2 border-t border-gray-100 pt-4">
      <Skeleton className="h-9 flex-1 rounded-xl bg-gray-100" />
      <Skeleton className="h-9 flex-1 rounded-xl bg-gray-100" />
    </div>
  </div>
);

const AlumniCard: React.FC<AlumniCardProps> = ({
  item,
  isStudent,
  requesting,
  onChat,
  onRequestMentorship,
  onOpenProfile,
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
    <div
      className="relative flex h-full cursor-pointer flex-col overflow-hidden rounded-[1.25rem] border border-gray-200 bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)] transition-shadow hover:shadow-[0_4px_20px_rgba(0,0,0,0.05)] focus:outline-none focus:ring-2 focus:ring-[#8b0000]/20"
      role="button"
      tabIndex={0}
      onClick={() => onOpenProfile(item)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpenProfile(item);
        }
      }}
    >
      <div className={`absolute left-0 right-0 top-0 h-1 ${item.isAvailableForMentoring ? 'bg-emerald-500' : 'bg-gray-300'}`} />

      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <Avatar className="h-12 w-12 shrink-0 rounded-xl border border-gray-100/50 bg-gray-50">
            {avatar ? <AvatarImage src={avatar} className="object-cover" /> : null}
            <AvatarFallback className="rounded-xl bg-[#fff1eb] text-sm font-semibold text-[#8b0000]">
              {initials}
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h3 className="truncate text-lg font-bold tracking-tight text-gray-900">{item.name}</h3>
              <Badge
                className={`shrink-0 whitespace-nowrap px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider shadow-none ${
                  item.isAvailableForMentoring
                    ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-50'
                    : 'bg-gray-100 text-gray-500 hover:bg-gray-100'
                }`}
              >
                {item.isAvailableForMentoring ? 'Mentor' : 'Busy'}
              </Badge>
            </div>
            <p
              className="mt-0.5 truncate text-[13px] font-medium text-gray-500"
              title={`${item.position || 'Alumni'}${item.company ? ` @ ${item.company}` : ''}`}
            >
              {item.position || 'Alumni'}
              {item.company ? <span className="text-gray-400"> | {item.company}</span> : ''}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-gray-100 bg-gray-50/50 p-3">
          <div className="flex flex-col space-y-2 text-[13px]">
            <div className="flex items-center gap-3">
              <GraduationCap className="h-4 w-4 shrink-0 text-gray-400" />
              <div className="flex flex-col">
                <span className="mb-0.5 text-[10px] font-bold uppercase tracking-[0.1em] leading-none text-gray-400">Education</span>
                <span className="truncate font-semibold leading-none text-gray-700">
                  {item.department || 'ECE'}
                  {item.graduationYear ? ` '${String(item.graduationYear).slice(-2)}` : ''}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <MapPin className="h-4 w-4 shrink-0 text-gray-400" />
              <div className="flex flex-col">
                <span className="mb-0.5 text-[10px] font-bold uppercase tracking-[0.1em] leading-none text-gray-400">Location</span>
                <span className="truncate font-semibold leading-none text-gray-700" title={item.location || undefined}>
                  {item.location || '-'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Phone className="h-4 w-4 shrink-0 text-gray-400" />
              <div className="min-w-0 flex-1 flex flex-col">
                <span className="mb-0.5 text-[10px] font-bold uppercase tracking-[0.1em] leading-none text-gray-400">Phone</span>
                <span className="truncate font-semibold leading-none text-gray-700" title={item.phone || undefined}>
                  {item.phone || '-'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Mail className="h-4 w-4 shrink-0 text-gray-400" />
              <div className="min-w-0 flex-1 flex flex-col">
                <span className="mb-0.5 text-[10px] font-bold uppercase tracking-[0.1em] leading-none text-gray-400">Email</span>
                <span className="truncate font-semibold leading-none text-gray-700" title={item.email || undefined}>
                  {item.email || '-'}
                </span>
              </div>
            </div>

            {item.yearsExperience ? (
              <div className="flex items-center gap-3">
                <BriefcaseBusiness className="h-4 w-4 shrink-0 text-gray-400" />
                <div className="flex flex-col">
                  <span className="mb-0.5 text-[10px] font-bold uppercase tracking-[0.1em] leading-none text-gray-400">Experience</span>
                  <span className="font-semibold leading-none text-gray-700">{item.yearsExperience} yrs</span>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {item.skills?.length > 0 ? (
          <div className="mt-auto flex flex-wrap gap-1.5">
            {item.skills.slice(0, 4).map((skill) => (
              <Badge
                key={`${item.id}-${skill}`}
                variant="secondary"
                className="rounded-md border-transparent bg-gray-100 px-2 py-0 text-[11px] font-medium text-gray-600 transition-colors hover:bg-gray-200"
                title={skill}
              >
                {skill}
              </Badge>
            ))}
            {item.skills.length > 4 ? (
              <Badge variant="secondary" className="rounded-md border-transparent bg-gray-50 px-2 py-0 text-[11px] font-medium text-gray-400">
                +{item.skills.length - 4}
              </Badge>
            ) : null}
          </div>
        ) : (
          <div className="mt-auto" />
        )}

        <div className="mt-2 flex items-center gap-2 border-t border-gray-100/80 pt-4">
          <Button
            variant="outline"
            className="h-9 flex-1 rounded-lg border-gray-200 bg-white text-xs font-bold text-gray-700 shadow-sm shadow-gray-200/20 hover:bg-gray-50 hover:text-gray-900"
            onClick={(event) => {
              event.stopPropagation();
              onChat(item.id);
            }}
          >
            <MessageSquare className="mr-1.5 h-3.5 w-3.5 text-gray-500" />
            Chat
          </Button>
          {isStudent && item.isAvailableForMentoring ? (
            <Button
              className="h-9 flex-1 rounded-lg bg-[#8b0000] text-xs font-bold text-white shadow-sm shadow-[#8b0000]/20 hover:bg-[#7a0000]"
              onClick={(event) => {
                event.stopPropagation();
                onRequestMentorship(item.id);
              }}
              disabled={requesting}
            >
              <Handshake className="mr-1.5 h-3.5 w-3.5" />
              {requesting ? 'Wait...' : 'Mentorship'}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
};

const AlumniDirectory: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { openDirectChat } = useChat();
  const [rows, setRows] = useState<AlumniDirectoryItem[]>([]);
  const [search, setSearch] = useState('');
  const [mentoringOnly, setMentoringOnly] = useState(false);
  const [graduationYear, setGraduationYear] = useState('all');
  const [loading, setLoading] = useState(false);
  const [requestingId, setRequestingId] = useState<number | null>(null);
  const [selectedAlumni, setSelectedAlumni] = useState<AlumniDirectoryItem | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<AlumniProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [mentorshipModalOpen, setMentorshipModalOpen] = useState(false);
  const [mentorshipAlumniId, setMentorshipAlumniId] = useState<number | null>(null);
  const [mentorshipNote, setMentorshipNote] = useState('');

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

  const handleMentorshipRequest = (alumniId: number) => {
    if (user?.role !== 'student') return;
    setMentorshipAlumniId(alumniId);
    setMentorshipNote('');
    setMentorshipModalOpen(true);
  };

  const sendMentorshipRequest = async () => {
    if (!mentorshipAlumniId) return;
    setRequestingId(mentorshipAlumniId);
    try {
      await createMentorshipRequest({
        alumniId: mentorshipAlumniId,
        message: mentorshipNote.trim() || undefined,
      });
      toast.success('Mentorship request sent');
      setMentorshipModalOpen(false);
    } catch (error) {
      toast.error((error as Error).message || 'Failed to send mentorship request');
    } finally {
      setRequestingId(null);
    }
  };

  const handleOpenProfile = async (item: AlumniDirectoryItem) => {
    setSelectedAlumni(item);
    setSelectedProfile(null);
    setProfileLoading(true);
    try {
      const profile = await fetchAlumniProfile(item.id);
      setSelectedProfile(profile);
    } catch (error) {
      toast.error((error as Error).message || 'Failed to load alumni profile');
    } finally {
      setProfileLoading(false);
    }
  };

  const handleCloseProfile = () => {
    setSelectedAlumni(null);
    setSelectedProfile(null);
    setProfileLoading(false);
  };

  const modalProfile = selectedProfile || selectedAlumni;
  const modalAvatar = useProfileImageSrc(modalProfile?.profileImage || undefined);
  const modalInitials =
    modalProfile?.name
      ?.split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'AL';
  const hasProfileContent = Boolean(selectedProfile);
  const fieldOfStudy = selectedProfile?.fieldOfStudy || null;
  const educationEntries = selectedProfile?.educationEntries || [];
  const experienceEntries = selectedProfile?.experienceEntries || [];
  const achievementEntries = selectedProfile?.achievementEntries || [];
  const educationItems = selectedProfile?.education || [];
  const achievementItems = selectedProfile?.achievements || [];
  const workExperienceItems = selectedProfile?.workExperience || [];
  const hasSkillsOrDomains = Boolean(modalProfile?.skills?.length || modalProfile?.domains?.length);
  const hasLinks = Boolean(modalProfile?.linkedin || modalProfile?.github || modalProfile?.website);

  return (
    <div className="min-h-screen w-full px-4 py-6 sm:px-6 md:px-8" style={{ background: THEME.bgBeige }}>
      <div className="mx-auto max-w-[1400px] space-y-6">
        <Card className="overflow-hidden rounded-[1.5rem] border-0 bg-white shadow-lg">
          <CardHeader className="flex flex-col gap-4 border-b border-gray-100 pb-5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-col gap-1.5">
              <CardTitle className="text-xl font-black tracking-tight text-[#8b0000] sm:text-2xl">
                Alumni Directory
              </CardTitle>
              <p className="text-[13px] font-medium text-gray-500">
                {loading ? 'Refreshing...' : `Showing ${rows.length} verified alumni profiles.`}
              </p>
            </div>

            <div className="flex w-full shrink-0 flex-wrap items-center gap-3 md:flex-nowrap xl:w-auto">
              <div className="relative flex-1 md:w-[240px] md:flex-none">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  className="h-10 rounded-xl border-gray-200 bg-gray-50/50 pl-9 text-[13px] font-medium transition-colors hover:bg-white focus:bg-white"
                  placeholder="Search name, role, company..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div className="w-full shrink-0 sm:w-auto md:w-[160px]">
                <Select value={graduationYear} onValueChange={setGraduationYear}>
                  <SelectTrigger className="h-10 rounded-xl border-gray-200 bg-white text-[13px] font-semibold text-gray-700">
                    <SelectValue placeholder="Year" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Years</SelectItem>
                    {yearOptions.map((year) => (
                      <SelectItem key={year} value={String(year)}>
                        {year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Button
                variant={mentoringOnly ? 'default' : 'outline'}
                className={`h-10 shrink-0 rounded-xl px-4 text-[13px] font-bold transition-colors ${
                  mentoringOnly
                    ? 'border-transparent bg-[#8b0000] text-white shadow-[0_2px_10px_rgba(139,0,0,0.2)] hover:bg-[#7a0000]'
                    : 'border-gray-200 bg-white text-gray-700 shadow-sm hover:bg-gray-50'
                }`}
                onClick={() => setMentoringOnly((prev) => !prev)}
              >
                {mentoringOnly ? 'Mentors Only: ON' : 'Mentors Only'}
              </Button>

              {user?.role === 'student' ? <div className="mx-1 hidden h-8 w-px bg-gray-200 lg:block" /> : null}

              {user?.role === 'student' ? (
                <Button
                  variant="outline"
                  className="h-10 shrink-0 rounded-xl border-[#fde8e6] bg-[#fff5f4] text-[13px] font-bold text-[#8b0000] hover:bg-[#fde8e6] xl:ml-1"
                  onClick={() => navigate('/dashboard/contact-alumni')}
                >
                  Student Hub
                </Button>
              ) : null}
            </div>
          </CardHeader>

          <CardContent className="bg-gray-50/30 p-4 sm:p-6">
            {loading ? (
              <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-5 xl:grid-cols-4">
                {[0, 1, 2, 3, 4, 5, 6, 7].map((item) => (
                  <DirectorySkeletonCard key={item} />
                ))}
              </div>
            ) : null}

            {!loading && rows.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-white py-16 text-center">
                <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gray-50 text-gray-400">
                  <UserRound className="h-8 w-8" />
                </div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-gray-500">No Alumni Found</p>
                <p className="mt-3 text-lg font-bold text-gray-700">No matches for your filters</p>
                <p className="mx-auto mt-2 max-w-sm text-sm text-gray-500">
                  Try clearing some filters or searching with a broader keyword to see more results.
                </p>

                {search || mentoringOnly || graduationYear !== 'all' ? (
                  <Button
                    variant="outline"
                    className="mt-6 h-9 rounded-lg border-gray-200 text-xs font-bold"
                    onClick={() => {
                      setSearch('');
                      setMentoringOnly(false);
                      setGraduationYear('all');
                    }}
                  >
                    Clear All Filters
                  </Button>
                ) : null}
              </div>
            ) : null}

            {!loading && rows.length > 0 ? (
              <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-5 xl:grid-cols-4">
                {rows.map((item) => (
                  <AlumniCard
                    key={item.id}
                    item={item}
                    isStudent={user?.role === 'student'}
                    requesting={requestingId === item.id}
                    onChat={(id) => {
                      const alumni = rows.find((r) => r.id === id);
                      openDirectChat(id, alumni?.name || 'Alumni');
                    }}
                    onRequestMentorship={handleMentorshipRequest}
                    onOpenProfile={handleOpenProfile}
                  />
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Dialog open={Boolean(selectedAlumni)} onOpenChange={(open) => { if (!open) handleCloseProfile(); }}>
        <DialogContent className="max-h-[85vh] w-[calc(100vw-2rem)] max-w-2xl overflow-y-auto rounded-[1.5rem] border border-[#f1d6c6] bg-white p-0">
          <DialogHeader className="border-b border-[#f5e7dd] bg-[linear-gradient(135deg,#fff7f2_0%,#fff1e7_100%)] px-6 py-5 text-left">
            <DialogTitle className="text-2xl font-black tracking-tight text-[#8b0000]">Alumni Profile</DialogTitle>
            <DialogDescription className="text-sm font-medium text-[#8f5530]">
              Verified alumni details and mentoring information.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 px-6 py-5">
            {modalProfile ? (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <Avatar className="h-20 w-20 rounded-2xl border-4 border-white shadow-md">
                  {modalAvatar ? <AvatarImage src={modalAvatar} className="object-cover" /> : null}
                  <AvatarFallback className="rounded-2xl bg-[#fff1eb] text-2xl font-black text-[#8b0000]">
                    {modalInitials}
                  </AvatarFallback>
                </Avatar>

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-2xl font-black tracking-tight text-gray-900">{modalProfile.name}</h3>
                      <p className="text-sm font-semibold text-gray-500">
                        {modalProfile.position || 'Alumni'}
                        {modalProfile.company ? ` | ${modalProfile.company}` : ''}
                      </p>
                    </div>
                    <Badge className={`${modalProfile.isAvailableForMentoring ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'} border-0 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em]`}>
                      {modalProfile.isAvailableForMentoring ? 'Available for mentoring' : 'Currently unavailable'}
                    </Badge>
                  </div>

                  {modalProfile.bio ? <p className="text-sm leading-6 text-gray-600">{modalProfile.bio}</p> : null}
                </div>
              </div>
            ) : null}

            {profileLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-24 w-full rounded-2xl bg-gray-100" />
                <Skeleton className="h-24 w-full rounded-2xl bg-gray-100" />
                <Skeleton className="h-24 w-full rounded-2xl bg-gray-100" />
              </div>
            ) : null}

            {!profileLoading && modalProfile ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-gray-100 bg-white p-4">
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">Professional Details</p>
                    <div className="mt-3 grid gap-3 text-sm text-gray-700">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-400">Company</p>
                        <p className="mt-1 font-semibold text-gray-900">{modalProfile.company || 'Not provided'}</p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-400">Position</p>
                        <p className="mt-1 font-semibold text-gray-900">{modalProfile.position || 'Not provided'}</p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-400">Experience</p>
                        <p className="mt-1 font-semibold text-gray-900">{modalProfile.yearsExperience ? `${modalProfile.yearsExperience} years` : 'Not provided'}</p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-400">Field of Study</p>
                        <p className="mt-1 font-semibold text-gray-900">{fieldOfStudy || 'Not provided'}</p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-gray-100 bg-gray-50/70 p-4">
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">Contact</p>
                    <div className="mt-3 grid gap-3 text-sm text-gray-700">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-400">Location</p>
                        <p className="mt-1 font-semibold text-gray-900">{modalProfile.location || 'Not provided'}</p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-400">Phone</p>
                        <p className="mt-1 font-semibold text-gray-900">{modalProfile.phone || 'Not provided'}</p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-400">Email</p>
                        <p className="mt-1 break-all font-semibold text-gray-900">{modalProfile.email || 'Not provided'}</p>
                      </div>
                    </div>
                  </div>
                </div>

                {(hasProfileContent || modalProfile.bio) ? (
                  <div className="rounded-2xl border border-gray-100 bg-white p-4">
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">About</p>
                    <p className="mt-3 text-sm leading-7 text-gray-700">{modalProfile.bio || 'Not provided'}</p>
                  </div>
                ) : null}

                <div className="rounded-2xl border border-gray-100 bg-white p-4">
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">Education</p>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-400">Department</p>
                      <p className="mt-1 font-semibold text-gray-900">{modalProfile.department || 'Not provided'}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-400">Graduation Year</p>
                      <p className="mt-1 font-semibold text-gray-900">{modalProfile.graduationYear || 'Not provided'}</p>
                    </div>
                  </div>
                  {educationEntries.length ? (
                    <div className="mt-4 space-y-3">
                      {educationEntries.map((entry) => (
                        <div key={entry.id} className="rounded-xl bg-gray-50 px-4 py-3">
                          <div className="flex flex-col gap-1">
                            <p className="font-semibold text-gray-900">
                              {entry.degree} in {entry.fieldOfStudy}
                            </p>
                            <p className="text-sm font-medium text-gray-700">{entry.institution}</p>
                            <p className="text-sm text-gray-500">
                              {formatPeriod(entry.startMonth, entry.startYear, entry.endMonth, entry.endYear, entry.isCurrentlyStudying)}
                            </p>
                            {entry.grade ? <p className="text-sm text-gray-600">Grade: {entry.grade}</p> : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : educationItems.length ? (
                    <ul className="mt-4 space-y-2 text-sm text-gray-700">
                      {educationItems.map((entry) => (
                        <li key={entry} className="rounded-xl bg-gray-50 px-3 py-2">{entry}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>

                {experienceEntries.length ? (
                  <div className="rounded-2xl border border-gray-100 bg-white p-4">
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">Work Experience</p>
                    <div className="mt-3 space-y-3 text-sm text-gray-700">
                      {experienceEntries.map((experience) => (
                        <div key={experience.id} className="rounded-xl bg-gray-50 px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-gray-900">{experience.title}</p>
                            {experience.isCurrentRole ? (
                              <Badge className="border-0 bg-[#fff5f4] text-[#8b0000]">Current Role</Badge>
                            ) : null}
                          </div>
                          <p className="mt-1 font-medium text-gray-700">{experience.company}</p>
                          <p className="mt-1 text-gray-500">
                            {formatPeriod(experience.startMonth, experience.startYear, experience.endMonth, experience.endYear, experience.isCurrentRole)}
                          </p>
                          {(experience.location || experience.locationType) ? (
                            <p className="mt-1 text-gray-500">
                              {[experience.location, experience.locationType?.replace('_', ' ')].filter(Boolean).join(' | ')}
                            </p>
                          ) : null}
                          {experience.description ? (
                            <p className="mt-2 leading-6 text-gray-600">{experience.description}</p>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : workExperienceItems.length ? (
                  <div className="rounded-2xl border border-gray-100 bg-white p-4">
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">Work Experience</p>
                    <ul className="mt-3 space-y-2 text-sm text-gray-700">
                      {workExperienceItems.map((experience) => (
                        <li key={experience} className="rounded-xl bg-gray-50 px-3 py-2">{experience}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {achievementEntries.length ? (
                  <div className="rounded-2xl border border-gray-100 bg-white p-4">
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">Achievements</p>
                    <div className="mt-3 space-y-3 text-sm text-gray-700">
                      {achievementEntries.map((achievement) => (
                        <div key={achievement.id} className="rounded-xl bg-gray-50 px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-gray-900">{achievement.title}</p>
                            <Badge className="border-0 bg-[#fff5f4] text-[#8b0000]">
                              {formatAchievementType(achievement.type)}
                            </Badge>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-gray-500">
                            {achievement.organization ? <span>{achievement.organization}</span> : null}
                            {achievement.year ? <span>{achievement.year}</span> : null}
                          </div>
                          {achievement.description ? (
                            <p className="mt-2 leading-6 text-gray-600">{achievement.description}</p>
                          ) : null}
                          {achievement.link ? (
                            <a
                              className="mt-2 inline-flex break-all text-[#8b0000] hover:underline"
                              href={achievement.link}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {achievement.link}
                            </a>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : achievementItems.length ? (
                  <div className="rounded-2xl border border-gray-100 bg-white p-4">
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">Achievements</p>
                    <ul className="mt-3 space-y-2 text-sm text-gray-700">
                      {achievementItems.map((achievement) => (
                        <li key={achievement} className="rounded-xl bg-gray-50 px-3 py-2">{achievement}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {hasSkillsOrDomains ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {modalProfile.skills?.length ? (
                      <div className="rounded-2xl border border-gray-100 bg-white p-4">
                        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">Skills</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {modalProfile.skills.map((skill) => (
                            <Badge key={skill} variant="secondary" className="border-0 bg-gray-100 text-gray-700">
                              {skill}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {modalProfile.domains?.length ? (
                      <div className="rounded-2xl border border-gray-100 bg-white p-4">
                        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">Domains</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {modalProfile.domains.map((domain) => (
                            <Badge key={domain} variant="secondary" className="border-0 bg-[#fff5f4] text-[#8b0000]">
                              {domain}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {hasLinks ? (
                  <div className="rounded-2xl border border-gray-100 bg-white p-4">
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">Links</p>
                    <div className="mt-3 flex flex-col gap-2 text-sm">
                      {modalProfile.linkedin ? (
                        <a className="flex items-center gap-2 break-all text-[#8b0000] hover:underline" href={modalProfile.linkedin} target="_blank" rel="noreferrer">
                          <LinkIcon className="h-4 w-4" />
                          {modalProfile.linkedin}
                        </a>
                      ) : null}
                      {modalProfile.github ? (
                        <a className="flex items-center gap-2 break-all text-[#8b0000] hover:underline" href={modalProfile.github} target="_blank" rel="noreferrer">
                          <LinkIcon className="h-4 w-4" />
                          {modalProfile.github}
                        </a>
                      ) : null}
                      {modalProfile.website ? (
                        <a className="flex items-center gap-2 break-all text-[#8b0000] hover:underline" href={modalProfile.website} target="_blank" rel="noreferrer">
                          <LinkIcon className="h-4 w-4" />
                          {modalProfile.website}
                        </a>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={mentorshipModalOpen} onOpenChange={setMentorshipModalOpen}>
        <DialogContent className="rounded-[1.5rem] border border-[#f1d6c6] bg-white p-0 sm:max-w-md">
          <DialogHeader className="border-b border-[#f5e7dd] bg-[linear-gradient(135deg,#fff7f2_0%,#fff1e7_100%)] px-6 py-5 text-left">
            <DialogTitle className="flex items-center gap-2 text-xl font-black tracking-tight text-[#8b0000]">
              <Handshake className="h-5 w-5" />
              Request Mentorship
            </DialogTitle>
            <DialogDescription className="text-sm font-medium text-[#8f5530]">
              Send a mentorship request to this alumni. You can add an optional note.
            </DialogDescription>
          </DialogHeader>
          <div className="px-6 py-5 space-y-3">
            <Label className="text-xs font-bold uppercase tracking-widest text-gray-400">Note (optional)</Label>
            <Textarea
              value={mentorshipNote}
              onChange={(e) => setMentorshipNote(e.target.value)}
              placeholder="Introduce yourself, mention your interests, or ask a specific question..."
              className="min-h-[100px] resize-none rounded-xl border-gray-200 bg-gray-50 text-sm focus:border-[#8b0000] focus:ring-[#8b0000]/20"
              maxLength={500}
            />
            <p className="text-right text-xs text-gray-400">{mentorshipNote.length}/500</p>
          </div>
          <DialogFooter className="border-t border-[#f5e7dd] px-6 py-4">
            <Button variant="outline" className="rounded-xl border-[#e3c7ba]" onClick={() => setMentorshipModalOpen(false)}>
              Cancel
            </Button>
            <Button
              className="rounded-xl bg-[#8b0000] hover:bg-[#760000]"
              onClick={sendMentorshipRequest}
              disabled={requestingId !== null}
            >
              <Handshake className="mr-1.5 h-4 w-4" />
              {requestingId !== null ? 'Sending...' : 'Send Request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AlumniDirectory;
