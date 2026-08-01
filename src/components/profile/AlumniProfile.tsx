import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import {
  Award,
  BookMarked,
  BriefcaseBusiness,
  CalendarDays,
  Camera,
  Eye,
  Globe2,
  Handshake,
  Mail,
  PencilLine,
  Phone,
  Plus,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react';
import { useProfileImageSrc } from '@/hooks/useProfileImageSrc';
import { cacheProfileImage } from '@/lib/profileImageCache';
import {
  fetchAlumniProfile,
  updateMyAlumniProfile,
  type AlumniAchievementEntry,
  type AlumniEducationEntry,
  type AlumniExperienceEntry,
  type AlumniProfile as AlumniProfileData,
} from '@/lib/alumniApi';
import {
  ALUMNI_THEME,
  alumniFieldLabelClass,
  alumniInputClass,
  alumniPageClass,
  alumniSelectTriggerClass,
  alumniTextareaClass,
  alumniToggleRowClass,
} from '@/components/alumni/alumniTheme';

type FormState = {
  email: string;
  phone: string;
  profileImage: string;
  graduationYear: string;
  fieldOfStudy: string;
  location: string;
  bio: string;
  linkedin: string;
  github: string;
  website: string;
  yearsExperience: string;
  isAvailableForMentoring: boolean;
  profileVisibility: 'visible_to_students_staff' | 'hidden';
  contactVisibility: 'opt_in' | 'public';
  allowEmail: boolean;
  allowPhone: boolean;
  skills: string;
  domains: string;
  educationEntries: AlumniEducationEntry[];
  experienceEntries: AlumniExperienceEntry[];
  achievementEntries: AlumniAchievementEntry[];
};

type EducationDraft = {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startMonth: string;
  startYear: string;
  endMonth: string;
  endYear: string;
  isCurrentlyStudying: boolean;
  grade: string;
};

type ExperienceDraft = {
  id: string;
  title: string;
  employmentType: string;
  company: string;
  isCurrentRole: boolean;
  startMonth: string;
  startYear: string;
  endMonth: string;
  endYear: string;
  location: string;
  locationType: string;
  description: string;
};

type AchievementDraft = {
  id: string;
  type: string;
  title: string;
  organization: string;
  year: string;
  link: string;
  description: string;
};

const MONTH_OPTIONS = [
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
] as const;

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: CURRENT_YEAR - 1949 + 6 }, (_, index) => String(CURRENT_YEAR + 6 - index));
const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'internship', 'contract', 'freelance', 'founder', 'other'] as const;
const LOCATION_TYPES = ['on_site', 'hybrid', 'remote', 'other'] as const;
const ACHIEVEMENT_TYPES = ['paper_presentation', 'research_paper', 'patent', 'award', 'project', 'other'] as const;

const makeId = () => {
  if (typeof globalThis !== 'undefined' && globalThis.crypto && 'randomUUID' in globalThis.crypto) {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

function toCsv(values: string[] = []) {
  return values.join(', ');
}

function toArray(value: string) {
  return value
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function toFormState(data: AlumniProfileData): FormState {
  return {
    email: data.email || '',
    phone: data.phone || '',
    profileImage: data.profileImage || '',
    graduationYear: data.graduationYear ? String(data.graduationYear) : '',
    fieldOfStudy: data.fieldOfStudy || '',
    location: data.location || '',
    bio: data.bio || '',
    linkedin: data.linkedin || '',
    github: data.github || '',
    website: data.website || '',
    yearsExperience: data.yearsExperience ? String(data.yearsExperience) : '',
    isAvailableForMentoring: Boolean(data.isAvailableForMentoring),
    profileVisibility: data.profileVisibility === 'hidden' ? 'hidden' : 'visible_to_students_staff',
    contactVisibility: data.contactVisibility === 'public' ? 'public' : 'opt_in',
    allowEmail: Boolean(data.allowEmail),
    allowPhone: Boolean(data.allowPhone),
    skills: toCsv(data.skills || []),
    domains: toCsv(data.domains || []),
    educationEntries: data.educationEntries || [],
    experienceEntries: data.experienceEntries || [],
    achievementEntries: data.achievementEntries || [],
  };
}

function createEmptyEducationDraft(): EducationDraft {
  return {
    id: makeId(),
    institution: '',
    degree: '',
    fieldOfStudy: '',
    startMonth: '',
    startYear: '',
    endMonth: '',
    endYear: '',
    isCurrentlyStudying: false,
    grade: '',
  };
}

function createEmptyExperienceDraft(): ExperienceDraft {
  return {
    id: makeId(),
    title: '',
    employmentType: '',
    company: '',
    isCurrentRole: false,
    startMonth: '',
    startYear: '',
    endMonth: '',
    endYear: '',
    location: '',
    locationType: '',
    description: '',
  };
}

function createEmptyAchievementDraft(): AchievementDraft {
  return {
    id: makeId(),
    type: 'other',
    title: '',
    organization: '',
    year: '',
    link: '',
    description: '',
  };
}

function toEducationDraft(entry: AlumniEducationEntry): EducationDraft {
  return {
    id: entry.id,
    institution: entry.institution,
    degree: entry.degree,
    fieldOfStudy: entry.fieldOfStudy,
    startMonth: entry.startMonth || '',
    startYear: entry.startYear ? String(entry.startYear) : '',
    endMonth: entry.endMonth || '',
    endYear: entry.endYear ? String(entry.endYear) : '',
    isCurrentlyStudying: Boolean(entry.isCurrentlyStudying),
    grade: entry.grade || '',
  };
}

function toExperienceDraft(entry: AlumniExperienceEntry): ExperienceDraft {
  return {
    id: entry.id,
    title: entry.title,
    employmentType: entry.employmentType,
    company: entry.company,
    isCurrentRole: Boolean(entry.isCurrentRole),
    startMonth: entry.startMonth || '',
    startYear: entry.startYear ? String(entry.startYear) : '',
    endMonth: entry.endMonth || '',
    endYear: entry.endYear ? String(entry.endYear) : '',
    location: entry.location || '',
    locationType: entry.locationType || '',
    description: entry.description || '',
  };
}

function toAchievementDraft(entry: AlumniAchievementEntry): AchievementDraft {
  return {
    id: entry.id,
    type: entry.type || 'other',
    title: entry.title,
    organization: entry.organization || '',
    year: entry.year ? String(entry.year) : '',
    link: entry.link || '',
    description: entry.description || '',
  };
}

function formatMonthYear(month?: string | null, year?: number | null) {
  if (!month && !year) return null;
  const monthLabel = MONTH_OPTIONS.find((item) => item.value === month)?.label;
  if (monthLabel && year) return `${monthLabel} ${year}`;
  return year ? String(year) : monthLabel || null;
}

function formatPeriod(startMonth?: string | null, startYear?: number | null, endMonth?: string | null, endYear?: number | null, ongoing?: boolean) {
  const start = formatMonthYear(startMonth, startYear) || 'Start date not set';
  const end = ongoing ? 'Present' : formatMonthYear(endMonth, endYear) || 'Present';
  return `${start} - ${end}`;
}

function formatAchievementType(type: string) {
  return type
    .split('_')
    .map((item) => item.charAt(0).toUpperCase() + item.slice(1))
    .join(' ');
}

const sectionCardClass = 'overflow-hidden rounded-[1.9rem] border bg-white';
const entryCardClass = 'rounded-[1.4rem] border border-[#f0dfd5] bg-[#fffaf7] p-4 shadow-[0_10px_24px_rgba(91,32,21,0.04)]';
const subtleButtonClass = 'h-10 rounded-xl border-[#e3c7ba] bg-white text-[#8b0000] hover:bg-[#fff7f2]';

const AlumniProfile: React.FC = () => {
  const { user } = useAuth();
  const apiBase = import.meta.env.VITE_API_URL || '/api';
  const [profile, setProfile] = useState<AlumniProfileData | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [educationDialogOpen, setEducationDialogOpen] = useState(false);
  const [educationDraft, setEducationDraft] = useState<EducationDraft>(createEmptyEducationDraft());
  const [experienceDialogOpen, setExperienceDialogOpen] = useState(false);
  const [experienceDraft, setExperienceDraft] = useState<ExperienceDraft>(createEmptyExperienceDraft());
  const [achievementDialogOpen, setAchievementDialogOpen] = useState(false);
  const [achievementDraft, setAchievementDraft] = useState<AchievementDraft>(createEmptyAchievementDraft());

  const verificationStatus = profile?.verificationStatus || 'pending_verification';
  const statusLabel = verificationStatus === 'approved' ? 'Approved' : 'Pending Verification';
  const mentoringLabel = form?.isAvailableForMentoring ? 'Open to Requests' : 'Mentoring Off';
  const profileVisibilityLabel = form?.profileVisibility === 'hidden' ? 'Hidden Profile' : 'Visible to Students + Staff';
  const contactVisibilityLabel = form?.contactVisibility === 'public' ? 'Public Contact' : 'Opt-in Contact';
  const profileImageSrc = useProfileImageSrc(form?.profileImage || profile?.profileImage || user?.profileImage);
  const displayName = profile?.name || user?.name || 'Alumni';
  const displayDepartment = profile?.department || user?.department || 'Department not set';
  const displayEmail = profile?.email || user?.email || 'Email not available';
  const avatarInitials = useMemo(
    () =>
      displayName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((item) => item[0]?.toUpperCase() || '')
        .join('') || 'A',
    [displayName]
  );

  useEffect(() => {
    const load = async () => {
      if (!user?.id) return;
      setLoading(true);
      try {
        const data = await fetchAlumniProfile(user.id);
        setProfile(data);
        setForm(toFormState(data));
      } catch (error) {
        toast.error((error as Error).message || 'Failed to load alumni profile');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [user?.id]);

  const currentExperience = useMemo(() => {
    if (!form?.experienceEntries.length) return null;
    return form.experienceEntries.find((entry) => entry.isCurrentRole) || form.experienceEntries[0];
  }, [form?.experienceEntries]);

  const updateForm = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const syncStoredUser = async (nextProfile: AlumniProfileData) => {
    const storedUser = localStorage.getItem('user');
    if (!storedUser) return;

    try {
      const parsed = JSON.parse(storedUser);
      const updatedUser = {
        ...parsed,
        phone: nextProfile.phone || null,
        profileImage: nextProfile.profileImage || null,
        graduationYear: nextProfile.graduationYear ?? parsed.graduationYear,
      };

      localStorage.setItem('user', JSON.stringify(updatedUser));
      if (updatedUser.profileImage) {
        await cacheProfileImage(updatedUser.profileImage);
      }
      window.dispatchEvent(new CustomEvent('auth-user-updated'));
    } catch {
      // Ignore invalid stored session payloads.
    }
  };

  const openEducationDialog = (entry?: AlumniEducationEntry) => {
    setEducationDraft(entry ? toEducationDraft(entry) : createEmptyEducationDraft());
    setEducationDialogOpen(true);
  };

  const openExperienceDialog = (entry?: AlumniExperienceEntry) => {
    setExperienceDraft(entry ? toExperienceDraft(entry) : createEmptyExperienceDraft());
    setExperienceDialogOpen(true);
  };

  const openAchievementDialog = (entry?: AlumniAchievementEntry) => {
    setAchievementDraft(entry ? toAchievementDraft(entry) : createEmptyAchievementDraft());
    setAchievementDialogOpen(true);
  };
  const saveEducationDraft = () => {
    if (!educationDraft.institution.trim() || !educationDraft.degree.trim() || !educationDraft.fieldOfStudy.trim() || !educationDraft.startYear) {
      toast.error('Education entry needs institution, degree, field of study, and start year');
      return;
    }

    const nextEntry: AlumniEducationEntry = {
      id: educationDraft.id,
      institution: educationDraft.institution.trim(),
      degree: educationDraft.degree.trim(),
      fieldOfStudy: educationDraft.fieldOfStudy.trim(),
      startMonth: educationDraft.startMonth || null,
      startYear: Number(educationDraft.startYear),
      endMonth: educationDraft.isCurrentlyStudying ? null : educationDraft.endMonth || null,
      endYear: educationDraft.isCurrentlyStudying || !educationDraft.endYear ? null : Number(educationDraft.endYear),
      isCurrentlyStudying: educationDraft.isCurrentlyStudying,
      grade: educationDraft.grade.trim() || null,
    };

    updateForm(
      'educationEntries',
      (form?.educationEntries || []).some((entry) => entry.id === nextEntry.id)
        ? (form?.educationEntries || []).map((entry) => (entry.id === nextEntry.id ? nextEntry : entry))
        : [nextEntry, ...(form?.educationEntries || [])]
    );
    setEducationDialogOpen(false);
  };

  const saveExperienceDraft = () => {
    if (!experienceDraft.title.trim() || !experienceDraft.employmentType || !experienceDraft.company.trim() || !experienceDraft.startYear) {
      toast.error('Experience entry needs title, employment type, company, and start year');
      return;
    }
    if (!experienceDraft.isCurrentRole && !experienceDraft.endYear) {
      toast.error('End year is required unless this is your current role');
      return;
    }

    const nextEntry: AlumniExperienceEntry = {
      id: experienceDraft.id,
      title: experienceDraft.title.trim(),
      employmentType: experienceDraft.employmentType,
      company: experienceDraft.company.trim(),
      isCurrentRole: experienceDraft.isCurrentRole,
      startMonth: experienceDraft.startMonth || null,
      startYear: Number(experienceDraft.startYear),
      endMonth: experienceDraft.isCurrentRole ? null : experienceDraft.endMonth || null,
      endYear: experienceDraft.isCurrentRole || !experienceDraft.endYear ? null : Number(experienceDraft.endYear),
      location: experienceDraft.location.trim() || null,
      locationType: experienceDraft.locationType || null,
      description: experienceDraft.description.trim() || null,
    };

    const existingEntries = form?.experienceEntries || [];
    const updatedEntries = existingEntries.some((entry) => entry.id === nextEntry.id)
      ? existingEntries.map((entry) => {
          if (entry.id === nextEntry.id) return nextEntry;
          if (nextEntry.isCurrentRole) return { ...entry, isCurrentRole: false };
          return entry;
        })
      : [nextEntry, ...existingEntries.map((entry) => (nextEntry.isCurrentRole ? { ...entry, isCurrentRole: false } : entry))];

    updateForm('experienceEntries', updatedEntries);
    setExperienceDialogOpen(false);
  };

  const saveAchievementDraft = () => {
    if (!achievementDraft.type || !achievementDraft.title.trim()) {
      toast.error('Achievement entry needs type and title');
      return;
    }

    const nextEntry: AlumniAchievementEntry = {
      id: achievementDraft.id,
      type: achievementDraft.type,
      title: achievementDraft.title.trim(),
      organization: achievementDraft.organization.trim() || null,
      year: achievementDraft.year ? Number(achievementDraft.year) : null,
      link: achievementDraft.link.trim() || null,
      description: achievementDraft.description.trim() || null,
    };

    updateForm(
      'achievementEntries',
      (form?.achievementEntries || []).some((entry) => entry.id === nextEntry.id)
        ? (form?.achievementEntries || []).map((entry) => (entry.id === nextEntry.id ? nextEntry : entry))
        : [nextEntry, ...(form?.achievementEntries || [])]
    );
    setAchievementDialogOpen(false);
  };

  const removeEducationEntry = (id: string) => updateForm('educationEntries', (form?.educationEntries || []).filter((entry) => entry.id !== id));
  const removeExperienceEntry = (id: string) => updateForm('experienceEntries', (form?.experienceEntries || []).filter((entry) => entry.id !== id));
  const removeAchievementEntry = (id: string) => updateForm('achievementEntries', (form?.achievementEntries || []).filter((entry) => entry.id !== id));

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const token = localStorage.getItem('token');
    if (!token) {
      toast.error('You need to log in again to upload a profile photo');
      event.target.value = '';
      return;
    }

    setUploadingImage(true);
    try {
      const body = new FormData();
      body.append('image', file);

      const response = await fetch(`${apiBase}/uploads/profile`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body,
      });

      if (!response.ok) {
        throw new Error('Failed to upload profile photo');
      }

      const payload = await response.json();
      const nextKey = String(payload?.key || '').trim();
      if (!nextKey) {
        throw new Error('Profile photo upload did not return a file key');
      }

      updateForm('profileImage', nextKey);
      toast.success('Profile photo uploaded. Save profile to apply it.');
    } catch (error) {
      toast.error((error as Error).message || 'Failed to upload profile photo');
    } finally {
      setUploadingImage(false);
      event.target.value = '';
    }
  };

  const handleSave = async () => {
    if (!form) return;
    setSaving(true);
    try {
      await updateMyAlumniProfile({
        email: form.email || null,
        phone: form.phone || null,
        profileImage: form.profileImage || null,
        graduationYear: form.graduationYear ? Number(form.graduationYear) : null,
        fieldOfStudy: form.fieldOfStudy || null,
        location: form.location || null,
        bio: form.bio || null,
        linkedin: form.linkedin || null,
        github: form.github || null,
        website: form.website || null,
        yearsExperience: form.yearsExperience ? Number(form.yearsExperience) : null,
        isAvailableForMentoring: form.isAvailableForMentoring,
        profileVisibility: form.profileVisibility,
        contactVisibility: form.contactVisibility,
        allowEmail: form.allowEmail,
        allowPhone: form.allowPhone,
        skills: toArray(form.skills),
        domains: toArray(form.domains),
        educationEntries: form.educationEntries,
        experienceEntries: form.experienceEntries,
        achievementEntries: form.achievementEntries,
      });
      toast.success('Alumni profile updated');
      const refreshed = await fetchAlumniProfile(user!.id);
      setProfile(refreshed);
      setForm(toFormState(refreshed));
      await syncStoredUser(refreshed);
    } catch (error) {
      toast.error((error as Error).message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !form) {
    return (
      <div className={alumniPageClass} style={{ backgroundColor: ALUMNI_THEME.pageBg }}>
        <section className="overflow-hidden rounded-[1.8rem] border" style={{ borderColor: ALUMNI_THEME.cardBorder, boxShadow: ALUMNI_THEME.shellShadow, background: ALUMNI_THEME.shellSurface }}>
          <div className="px-5 py-5 sm:px-6 sm:py-6" style={{ background: ALUMNI_THEME.headerSurface }}>
            <div className="space-y-4 rounded-[1.5rem] border border-[#f1d7cb] bg-white/72 px-5 py-5 sm:px-6">
              <Skeleton className="h-8 w-56 bg-white/80" />
              <Skeleton className="h-4 w-full max-w-xl bg-white/70" />
              <div className="flex flex-wrap gap-3">
                {[0, 1, 2].map((item) => <Skeleton key={item} className="h-11 w-40 rounded-full bg-white/80" />)}
              </div>
            </div>
          </div>
        </section>

        {[0, 1, 2, 3].map((item) => (
          <Card key={item} className={sectionCardClass} style={{ borderColor: ALUMNI_THEME.cardBorder, boxShadow: ALUMNI_THEME.strongShadow }}>
            <CardHeader className="border-b border-[#f0dfd5]" style={{ background: ALUMNI_THEME.panelSurface }}>
              <Skeleton className="h-6 w-48 bg-white/80" />
              <Skeleton className="h-4 w-72 bg-white/70" />
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 p-5 sm:p-6 md:grid-cols-2">
              {[0, 1, 2, 3].map((field) => <Skeleton key={field} className="h-24 w-full rounded-[1.2rem] bg-[#faf0ea]" />)}
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full px-4 sm:px-6 md:px-8 py-6" style={{ backgroundColor: '#fbf4ea' }}>
      <div className="mx-auto max-w-[1400px] space-y-6">
        <div className="flex justify-end">
          <Button
            onClick={handleSave}
            disabled={saving}
            className="h-11 rounded-xl bg-[#8b0000] px-5 text-white font-bold text-[14px] shadow-[0_4px_14px_rgba(139,0,0,0.2)] hover:bg-[#7a0000]"
          >
            {saving ? 'Saving Changes...' : 'Save Profile Changes'}
          </Button>
        </div>
        
        {/* Top Header Card: Avatar and Bio */}
        <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-6">
          
          {/* Left panel: Avatar & Name */}
          <div className="bg-white rounded-[1.5rem] border border-gray-100 flex flex-col items-center justify-center p-8 shadow-sm">
            <div className="relative mb-4">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoUpload}
              />
              <Avatar className="h-32 w-32 rounded-full border-[6px] border-[#fff1eb] shadow-sm">
                {profileImageSrc ? <AvatarImage src={profileImageSrc} className="object-cover" /> : null}
                <AvatarFallback className="bg-gray-50 text-gray-400 font-black text-3xl">
                  {avatarInitials}
                </AvatarFallback>
              </Avatar>
              <Button
                variant="outline"
                size="icon"
                className="absolute bottom-0 right-0 h-10 w-10 rounded-full border border-gray-200 bg-white text-[#8b0000] hover:bg-gray-50"
                onClick={() => photoInputRef.current?.click()}
                disabled={uploadingImage}
              >
                <Camera className="h-4 w-4" />
              </Button>
            </div>
            <h2 className="text-xl font-black text-[#5f2d1d]">{displayName}</h2>
            <Badge className={verificationStatus === 'approved' ? 'mt-2 bg-[#f3fcf4] text-[#1f6b36] border border-[#d7e9d9]' : 'mt-2 bg-[#fff6f1] text-[#8b0000] border border-[#ead6c8]'}>
              {statusLabel}
            </Badge>
          </div>

          {/* Right panel: Bio & Contact grid */}
          <div className="bg-white rounded-[1.5rem] border border-gray-100 p-6 lg:p-8 flex flex-col shadow-sm">
            <div className="flex-1 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <Label className="text-xs font-bold text-gray-400 uppercase tracking-widest">Bio</Label>
              </div>
              <Textarea
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
                className="flex-1 min-h-[120px] resize-none border-gray-200 bg-gray-50/50 rounded-xl focus-visible:ring-[#8b0000] text-[14px] p-4 text-gray-700 font-medium"
                placeholder="Tell us about yourself..."
              />
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6 pt-6 border-t border-gray-100">
              <div className="space-y-1.5 flex flex-col">
                <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-1">Phone no.</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="h-10 border-gray-200 bg-gray-50 text-[13px] font-semibold text-gray-700" placeholder="+1 234 567 890" />
              </div>
              <div className="space-y-1.5 flex flex-col">
                <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-1">Email</Label>
                <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="h-10 border-gray-200 bg-gray-50 text-[13px] font-semibold text-gray-700" placeholder="your.email@example.com" type="email" />
              </div>
              <div className="space-y-1.5 flex flex-col">
                <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-1">Dept</Label>
                <div className="h-10 border border-gray-100 bg-gray-50/50 rounded-md px-3 py-2 text-[13px] font-semibold text-gray-600 flex items-center truncate">
                  {displayDepartment}
                </div>
              </div>
              <div className="space-y-1.5 flex flex-col">
                <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-1">Batch</Label>
                <Input value={form.graduationYear} onChange={(e) => setForm({ ...form, graduationYear: e.target.value })} className="h-10 border-gray-200 bg-gray-50 text-[13px] font-semibold text-gray-700" placeholder="e.g. 2026" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
              <div className="space-y-1.5 flex flex-col">
                <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-1">LinkedIn</Label>
                <Input
                  value={form.linkedin}
                  onChange={(e) => setForm({ ...form, linkedin: e.target.value })}
                  className="h-10 border-gray-200 bg-gray-50 text-[13px] font-semibold text-gray-700"
                  placeholder="https://linkedin.com/in/..."
                />
              </div>
              <div className="space-y-1.5 flex flex-col">
                <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-1">GitHub</Label>
                <Input
                  value={form.github}
                  onChange={(e) => setForm({ ...form, github: e.target.value })}
                  className="h-10 border-gray-200 bg-gray-50 text-[13px] font-semibold text-gray-700"
                  placeholder="https://github.com/..."
                />
              </div>
              <div className="space-y-1.5 flex flex-col lg:col-span-2">
                <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-1">Skills (comma sep.)</Label>
                <Input
                  value={form.skills}
                  onChange={(e) => setForm({ ...form, skills: e.target.value })}
                  className="h-10 border-gray-200 bg-gray-50 text-[13px] font-semibold text-gray-700"
                  placeholder="React, Node.js, VLSI, Research..."
                />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Area: 2 Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          
          {/* Left Column */}
          <div className="space-y-6 flex flex-col">
            
            {/* Education Details */}
            <div className="bg-white rounded-[1.5rem] border border-gray-100 shadow-sm overflow-hidden flex flex-col shrink-0">
              <div className="flex items-center justify-between p-5 border-b border-gray-100 bg-gray-50/30">
                <h3 className="text-lg font-black text-[#5f2d1d]">Education details</h3>
                <Button variant="outline" size="sm" onClick={() => openEducationDialog()} className="h-8 w-8 rounded-full p-0 border-[#ead6cc] text-[#8b0000] hover:bg-[#fff6f1]">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="p-5 flex flex-col gap-5">
                {form.educationEntries.length === 0 ? (
                  <div className="text-center py-6 text-sm text-gray-400 font-medium bg-gray-50/50 rounded-xl border border-dashed border-gray-200">No education entries added</div>
                ) : (
                  form.educationEntries.map((edu, idx, arr) => (
                    <div key={edu.id} className="relative pl-5 group">
                      {idx !== arr.length - 1 && <div className="absolute left-[7px] top-6 bottom-[-20px] w-px bg-gray-200"></div>}
                      <div className="absolute w-3.5 h-3.5 bg-gray-200 rounded-full left-0 top-1.5 ring-4 ring-white"></div>
                      <div className="flex justify-between items-start gap-4">
                        <div>
                          <p className="font-bold text-[#5f2d1d] text-[15px]">{edu.degree} in {edu.fieldOfStudy}</p>
                          <p className="text-[13px] text-gray-600 font-medium">{edu.institution}</p>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mt-1">
                            {edu.startYear} - {edu.isCurrentlyStudying ? 'Present' : edu.endYear}
                          </p>
                        </div>
                        <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button type="button" onClick={() => openEducationDialog(edu)} className="p-1.5 text-gray-400 hover:text-gray-700 bg-gray-50 hover:bg-gray-100 rounded-md transition-colors">
                            <PencilLine className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => removeEducationEntry(edu.id)} className="p-1.5 text-red-400 hover:text-red-700 bg-red-50 hover:bg-red-100 rounded-md transition-colors">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Achievements */}
            <div className="bg-white rounded-[1.5rem] border border-gray-100 shadow-sm overflow-hidden flex flex-col shrink-0">
              <div className="flex items-center justify-between p-5 border-b border-gray-100 bg-gray-50/30">
                <h3 className="text-lg font-black text-[#5f2d1d]">Achievements</h3>
                <Button variant="outline" size="sm" onClick={() => openAchievementDialog()} className="h-8 w-8 rounded-full p-0 border-[#ead6cc] text-[#8b0000] hover:bg-[#fff6f1]">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="p-5 flex flex-col gap-4">
                {form.achievementEntries.length === 0 ? (
                  <div className="text-center py-6 text-sm text-gray-400 font-medium bg-gray-50/50 rounded-xl border border-dashed border-gray-200">No achievements added</div>
                ) : (
                  form.achievementEntries.map((ach) => (
                    <div key={ach.id} className="relative pl-5 group py-1">
                      <div className="absolute w-[3px] h-full bg-[#8b0000] left-0 top-0 rounded-full"></div>
                      <div className="flex justify-between items-start gap-4">
                        <div>
                          <p className="font-bold text-[#5f2d1d] text-[15px]">{ach.title}</p>
                          <p className="text-[13px] text-gray-600 font-medium">{ach.issuer}</p>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mt-1">{ach.date}</p>
                        </div>
                        <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button type="button" onClick={() => openAchievementDialog(ach)} className="p-1.5 text-gray-400 hover:text-gray-700 bg-gray-50 hover:bg-gray-100 rounded-md transition-colors">
                            <PencilLine className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => removeAchievementEntry(ach.id)} className="p-1.5 text-red-400 hover:text-red-700 bg-red-50 hover:bg-red-100 rounded-md transition-colors">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

          </div>

          {/* Right Column */}
          <div className="space-y-6 flex flex-col">
            
            {/* Professional Details */}
            <div className="bg-white rounded-[1.5rem] border border-gray-100 shadow-sm overflow-hidden flex flex-col shrink-0">
              <div className="flex items-center justify-between p-5 border-b border-gray-100 bg-gray-50/30">
                <h3 className="text-lg font-black text-[#5f2d1d]">Professional details</h3>
                <Button variant="outline" size="sm" onClick={() => openExperienceDialog()} className="h-8 w-8 rounded-full p-0 border-[#ead6cc] text-[#8b0000] hover:bg-[#fff6f1]">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="p-5 flex flex-col">
                {form.experienceEntries.length === 0 ? (
                  <div className="text-center py-6 text-sm text-gray-400 font-medium bg-gray-50/50 rounded-xl border border-dashed border-gray-200">No professional details added</div>
                ) : (
                  <div className="flex flex-col">
                    {[...form.experienceEntries].sort((a, b) => (1 && b.isCurrentlyWorking) - (1 && a.isCurrentlyWorking)).map((exp, index, arr) => {
                      const isCurrent = exp.isCurrentlyWorking;
                      const wasCurrent = index > 0 ? arr[index - 1].isCurrentlyWorking : false;
                      const showDivider = index > 0 && wasCurrent && !isCurrent;
                      
                      return (
                        <div key={exp.id} className="relative flex flex-col">
                          {showDivider && (
                            <div className="flex items-center gap-3 my-3">
                              <div className="h-px bg-gray-100 flex-1"></div>
                              <span className="text-[10px] font-bold uppercase tracking-widest text-[#a17564]">Previous</span>
                              <div className="h-px bg-gray-100 flex-1"></div>
                            </div>
                          )}
                          <div className={`group flex justify-between items-start p-4 rounded-xl border ${isCurrent ? 'border-[#f0dfd5] bg-[#fffaf7]' : 'border-gray-100 bg-white hover:bg-gray-50/50'} transition-colors mb-2`}>
                            <div>
                               {isCurrent && index === 0 && <span className="inline-block px-2 py-0.5 mb-1.5 rounded-full bg-[#fcebea] text-[#8b0000] text-[9px] font-bold uppercase tracking-widest">Current Job</span>}
                              <p className="font-bold text-[#5f2d1d] text-[15px]">{exp.title}</p>
                              <p className="text-[13px] text-gray-600 font-medium">{exp.company}</p>
                              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mt-1">
                                {exp.startYear} - {exp.isCurrentlyWorking ? 'Present' : exp.endYear} {exp.location ? ` • ${exp.location}` : ''}
                              </p>
                            </div>
                            <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button type="button" onClick={() => openExperienceDialog(exp)} className="p-1.5 text-gray-400 hover:text-gray-700 bg-white border border-gray-200 rounded-md transition-colors">
                                <PencilLine className="h-4 w-4" />
                              </button>
                              <button type="button" onClick={() => removeExperienceEntry(exp.id)} className="p-1.5 text-red-500 hover:text-red-700 bg-white border border-gray-200 rounded-md transition-colors">
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Visibility & Mentorship */}
            <div className="bg-white rounded-[1.5rem] border border-gray-100 shadow-sm overflow-hidden flex flex-col shrink-0">
              <div className="p-5 border-b border-gray-100 bg-gray-50/30">
                <h3 className="text-lg font-black text-[#5f2d1d]">Visibility & Mentorship</h3>
              </div>
              <div className="p-5 flex flex-col gap-6">
                
                <div className="flex items-center justify-between border-b border-gray-100 pb-5">
                  <div className="pr-4">
                    <p className="font-bold text-[#5f2d1d] text-[14px]">Mentorship Availability</p>
                    <p className="text-[12px] text-gray-500 font-medium mt-0.5">Allow students to formally request mentorship and view your guidance status.</p>
                  </div>
                  <Switch checked={form.isAvailableForMentoring} onCheckedChange={(checked) => setForm({ ...form, isAvailableForMentoring: checked })} className="shrink-0 data-[state=checked]:bg-[#8b0000]" />
                </div>
                
                <div className="flex flex-col sm:flex-row gap-4 justify-between pt-1">
                  <div className="space-y-1.5 flex-1">
                    <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-1">Profile Visibility</Label>
                    <Select value={form.profileVisibility} onValueChange={(val: any) => setForm({ ...form, profileVisibility: val })}>
                      <SelectTrigger className="h-10 border-gray-200 bg-gray-50 text-[13px] font-semibold text-gray-700">
                        <SelectValue placeholder="Visibility" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="visible_to_students_staff">Visible to Students/Staff</SelectItem>
                        <SelectItem value="hidden">Hidden</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="space-y-1.5 flex-1">
                    <Label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-1">Contact Privacy</Label>
                    <Select value={form.contactVisibility} onValueChange={(val: any) => setForm({ ...form, contactVisibility: val })}>
                      <SelectTrigger className="h-10 border-gray-200 bg-gray-50 text-[13px] font-semibold text-gray-700">
                        <SelectValue placeholder="Contact" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="public">Public Form</SelectItem>
                        <SelectItem value="opt_in">Opt-in Only</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

              </div>
            </div>

          </div>

        </div>
      </div>
      
      <Dialog open={educationDialogOpen} onOpenChange={setEducationDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-[1.5rem] border border-[#edd9d2] bg-white p-0 sm:max-w-3xl">
          <DialogHeader className="border-b border-[#f0dfd5] bg-[linear-gradient(135deg,rgba(181,106,71,0.08)_0%,rgba(139,0,0,0.04)_100%)] px-6 py-5">
            <DialogTitle className="text-2xl font-black text-[#8b0000]">Add education</DialogTitle>
            <DialogDescription className="text-sm text-slate-600">Add higher education, certifications, and academic progression details.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-5 px-6 py-5 md:grid-cols-2">
            <div className="md:col-span-2"><Label className={alumniFieldLabelClass}>School / University</Label><Input className={`mt-2 ${alumniInputClass}`} value={educationDraft.institution} onChange={(e) => setEducationDraft((prev) => ({ ...prev, institution: e.target.value }))} placeholder="Ex: Boston University" /></div>
            <div><Label className={alumniFieldLabelClass}>Degree</Label><Input className={`mt-2 ${alumniInputClass}`} value={educationDraft.degree} onChange={(e) => setEducationDraft((prev) => ({ ...prev, degree: e.target.value }))} placeholder="Ex: Master's" /></div>
            <div><Label className={alumniFieldLabelClass}>Field of Study</Label><Input className={`mt-2 ${alumniInputClass}`} value={educationDraft.fieldOfStudy} onChange={(e) => setEducationDraft((prev) => ({ ...prev, fieldOfStudy: e.target.value }))} placeholder="Ex: VLSI Design" /></div>
            <div><Label className={alumniFieldLabelClass}>Start Month</Label><Select value={educationDraft.startMonth || '__placeholder'} onValueChange={(value) => setEducationDraft((prev) => ({ ...prev, startMonth: value === '__placeholder' ? '' : value }))}><SelectTrigger className={`mt-2 ${alumniSelectTriggerClass}`}><SelectValue placeholder="Month" /></SelectTrigger><SelectContent><SelectItem value="__placeholder">Month</SelectItem>{MONTH_OPTIONS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent></Select></div>
            <div><Label className={alumniFieldLabelClass}>Start Year</Label><Select value={educationDraft.startYear || '__placeholder'} onValueChange={(value) => setEducationDraft((prev) => ({ ...prev, startYear: value === '__placeholder' ? '' : value }))}><SelectTrigger className={`mt-2 ${alumniSelectTriggerClass}`}><SelectValue placeholder="Year" /></SelectTrigger><SelectContent><SelectItem value="__placeholder">Year</SelectItem>{YEAR_OPTIONS.map((year) => <SelectItem key={year} value={year}>{year}</SelectItem>)}</SelectContent></Select></div>
            <div className="md:col-span-2 flex items-center gap-3 rounded-[1rem] border border-[#edd9d2] bg-[#fffaf7] px-4 py-3"><Checkbox checked={educationDraft.isCurrentlyStudying} onCheckedChange={(checked) => setEducationDraft((prev) => ({ ...prev, isCurrentlyStudying: Boolean(checked), endMonth: Boolean(checked) ? '' : prev.endMonth, endYear: Boolean(checked) ? '' : prev.endYear }))} /><div><p className="text-sm font-semibold text-[#5f2314]">I am currently studying here</p><p className="text-sm text-slate-600">Leave the end date open when the program is ongoing.</p></div></div>
            <div><Label className={alumniFieldLabelClass}>End Month</Label><Select value={educationDraft.endMonth || '__placeholder'} onValueChange={(value) => setEducationDraft((prev) => ({ ...prev, endMonth: value === '__placeholder' ? '' : value }))} disabled={educationDraft.isCurrentlyStudying}><SelectTrigger className={`mt-2 ${alumniSelectTriggerClass}`}><SelectValue placeholder="Month" /></SelectTrigger><SelectContent><SelectItem value="__placeholder">Month</SelectItem>{MONTH_OPTIONS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent></Select></div>
            <div><Label className={alumniFieldLabelClass}>End Year</Label><Select value={educationDraft.endYear || '__placeholder'} onValueChange={(value) => setEducationDraft((prev) => ({ ...prev, endYear: value === '__placeholder' ? '' : value }))} disabled={educationDraft.isCurrentlyStudying}><SelectTrigger className={`mt-2 ${alumniSelectTriggerClass}`}><SelectValue placeholder="Year" /></SelectTrigger><SelectContent><SelectItem value="__placeholder">Year</SelectItem>{YEAR_OPTIONS.map((year) => <SelectItem key={year} value={year}>{year}</SelectItem>)}</SelectContent></Select></div>
            <div className="md:col-span-2"><Label className={alumniFieldLabelClass}>Grade</Label><Input className={`mt-2 ${alumniInputClass}`} value={educationDraft.grade} onChange={(e) => setEducationDraft((prev) => ({ ...prev, grade: e.target.value }))} placeholder="Ex: 8.6 CGPA / Distinction" /></div>
          </div>
          <DialogFooter className="border-t border-[#f0dfd5] px-6 py-4"><Button type="button" variant="outline" className="rounded-xl border-[#e3c7ba]" onClick={() => setEducationDialogOpen(false)}>Cancel</Button><Button type="button" className="rounded-xl bg-[#8b0000] hover:bg-[#760000]" onClick={saveEducationDraft}>Save Education</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={experienceDialogOpen} onOpenChange={setExperienceDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-[1.5rem] border border-[#edd9d2] bg-white p-0 sm:max-w-3xl">
          <DialogHeader className="border-b border-[#f0dfd5] bg-[linear-gradient(135deg,rgba(181,106,71,0.08)_0%,rgba(139,0,0,0.04)_100%)] px-6 py-5">
            <DialogTitle className="text-2xl font-black text-[#8b0000]">Add experience</DialogTitle>
            <DialogDescription className="text-sm text-slate-600">Add each role separately so your current company and position stay synced automatically.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-5 px-6 py-5 md:grid-cols-2">
            <div><Label className={alumniFieldLabelClass}>Title</Label><Input className={`mt-2 ${alumniInputClass}`} value={experienceDraft.title} onChange={(e) => setExperienceDraft((prev) => ({ ...prev, title: e.target.value }))} placeholder="Ex: Design Engineer" /></div>
            <div><Label className={alumniFieldLabelClass}>Employment Type</Label><Select value={experienceDraft.employmentType || '__placeholder'} onValueChange={(value) => setExperienceDraft((prev) => ({ ...prev, employmentType: value === '__placeholder' ? '' : value }))}><SelectTrigger className={`mt-2 ${alumniSelectTriggerClass}`}><SelectValue placeholder="Please select" /></SelectTrigger><SelectContent><SelectItem value="__placeholder">Please select</SelectItem>{EMPLOYMENT_TYPES.map((type) => <SelectItem key={type} value={type}>{type.replace('_', ' ')}</SelectItem>)}</SelectContent></Select></div>
            <div className="md:col-span-2"><Label className={alumniFieldLabelClass}>Company or Organization</Label><Input className={`mt-2 ${alumniInputClass}`} value={experienceDraft.company} onChange={(e) => setExperienceDraft((prev) => ({ ...prev, company: e.target.value }))} placeholder="Ex: Microsoft" /></div>
            <div className="md:col-span-2 flex items-center gap-3 rounded-[1rem] border border-[#edd9d2] bg-[#fffaf7] px-4 py-3"><Checkbox checked={experienceDraft.isCurrentRole} onCheckedChange={(checked) => setExperienceDraft((prev) => ({ ...prev, isCurrentRole: Boolean(checked), endMonth: Boolean(checked) ? '' : prev.endMonth, endYear: Boolean(checked) ? '' : prev.endYear }))} /><div><p className="text-sm font-semibold text-[#5f2314]">I am currently working in this role</p><p className="text-sm text-slate-600">The current role will sync to your summary company and position.</p></div></div>
            <div><Label className={alumniFieldLabelClass}>Start Month</Label><Select value={experienceDraft.startMonth || '__placeholder'} onValueChange={(value) => setExperienceDraft((prev) => ({ ...prev, startMonth: value === '__placeholder' ? '' : value }))}><SelectTrigger className={`mt-2 ${alumniSelectTriggerClass}`}><SelectValue placeholder="Month" /></SelectTrigger><SelectContent><SelectItem value="__placeholder">Month</SelectItem>{MONTH_OPTIONS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent></Select></div>
            <div><Label className={alumniFieldLabelClass}>Start Year</Label><Select value={experienceDraft.startYear || '__placeholder'} onValueChange={(value) => setExperienceDraft((prev) => ({ ...prev, startYear: value === '__placeholder' ? '' : value }))}><SelectTrigger className={`mt-2 ${alumniSelectTriggerClass}`}><SelectValue placeholder="Year" /></SelectTrigger><SelectContent><SelectItem value="__placeholder">Year</SelectItem>{YEAR_OPTIONS.map((year) => <SelectItem key={year} value={year}>{year}</SelectItem>)}</SelectContent></Select></div>
            <div><Label className={alumniFieldLabelClass}>End Month</Label><Select value={experienceDraft.endMonth || '__placeholder'} onValueChange={(value) => setExperienceDraft((prev) => ({ ...prev, endMonth: value === '__placeholder' ? '' : value }))} disabled={experienceDraft.isCurrentRole}><SelectTrigger className={`mt-2 ${alumniSelectTriggerClass}`}><SelectValue placeholder="Month" /></SelectTrigger><SelectContent><SelectItem value="__placeholder">Month</SelectItem>{MONTH_OPTIONS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent></Select></div>
            <div><Label className={alumniFieldLabelClass}>End Year</Label><Select value={experienceDraft.endYear || '__placeholder'} onValueChange={(value) => setExperienceDraft((prev) => ({ ...prev, endYear: value === '__placeholder' ? '' : value }))} disabled={experienceDraft.isCurrentRole}><SelectTrigger className={`mt-2 ${alumniSelectTriggerClass}`}><SelectValue placeholder="Year" /></SelectTrigger><SelectContent><SelectItem value="__placeholder">Year</SelectItem>{YEAR_OPTIONS.map((year) => <SelectItem key={year} value={year}>{year}</SelectItem>)}</SelectContent></Select></div>
            <div><Label className={alumniFieldLabelClass}>Location</Label><Input className={`mt-2 ${alumniInputClass}`} value={experienceDraft.location} onChange={(e) => setExperienceDraft((prev) => ({ ...prev, location: e.target.value }))} placeholder="Ex: Bengaluru, India" /></div>
            <div><Label className={alumniFieldLabelClass}>Location Type</Label><Select value={experienceDraft.locationType || '__placeholder'} onValueChange={(value) => setExperienceDraft((prev) => ({ ...prev, locationType: value === '__placeholder' ? '' : value }))}><SelectTrigger className={`mt-2 ${alumniSelectTriggerClass}`}><SelectValue placeholder="Please select" /></SelectTrigger><SelectContent><SelectItem value="__placeholder">Please select</SelectItem>{LOCATION_TYPES.map((type) => <SelectItem key={type} value={type}>{type.replace('_', ' ')}</SelectItem>)}</SelectContent></Select></div>
            <div className="md:col-span-2"><Label className={alumniFieldLabelClass}>Description</Label><Textarea className={`mt-2 ${alumniTextareaClass}`} value={experienceDraft.description} onChange={(e) => setExperienceDraft((prev) => ({ ...prev, description: e.target.value }))} rows={4} placeholder="Summarize the role, team, products, or achievements in this position." /></div>
          </div>
          <DialogFooter className="border-t border-[#f0dfd5] px-6 py-4"><Button type="button" variant="outline" className="rounded-xl border-[#e3c7ba]" onClick={() => setExperienceDialogOpen(false)}>Cancel</Button><Button type="button" className="rounded-xl bg-[#8b0000] hover:bg-[#760000]" onClick={saveExperienceDraft}>Save Experience</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={achievementDialogOpen} onOpenChange={setAchievementDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-[1.5rem] border border-[#edd9d2] bg-white p-0 sm:max-w-3xl">
          <DialogHeader className="border-b border-[#f0dfd5] bg-[linear-gradient(135deg,rgba(181,106,71,0.08)_0%,rgba(139,0,0,0.04)_100%)] px-6 py-5">
            <DialogTitle className="text-2xl font-black text-[#8b0000]">Add achievement</DialogTitle>
            <DialogDescription className="text-sm text-slate-600">Capture publications, patents, presentations, awards, and standout project work.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-5 px-6 py-5 md:grid-cols-2">
            <div><Label className={alumniFieldLabelClass}>Type</Label><Select value={achievementDraft.type || 'other'} onValueChange={(value) => setAchievementDraft((prev) => ({ ...prev, type: value }))}><SelectTrigger className={`mt-2 ${alumniSelectTriggerClass}`}><SelectValue placeholder="Select type" /></SelectTrigger><SelectContent>{ACHIEVEMENT_TYPES.map((type) => <SelectItem key={type} value={type}>{formatAchievementType(type)}</SelectItem>)}</SelectContent></Select></div>
            <div><Label className={alumniFieldLabelClass}>Year</Label><Select value={achievementDraft.year || '__placeholder'} onValueChange={(value) => setAchievementDraft((prev) => ({ ...prev, year: value === '__placeholder' ? '' : value }))}><SelectTrigger className={`mt-2 ${alumniSelectTriggerClass}`}><SelectValue placeholder="Year" /></SelectTrigger><SelectContent><SelectItem value="__placeholder">Year</SelectItem>{YEAR_OPTIONS.map((year) => <SelectItem key={year} value={year}>{year}</SelectItem>)}</SelectContent></Select></div>
            <div className="md:col-span-2"><Label className={alumniFieldLabelClass}>Title</Label><Input className={`mt-2 ${alumniInputClass}`} value={achievementDraft.title} onChange={(e) => setAchievementDraft((prev) => ({ ...prev, title: e.target.value }))} placeholder="Ex: Published research paper on edge-AI accelerators" /></div>
            <div className="md:col-span-2"><Label className={alumniFieldLabelClass}>Organization / Publisher</Label><Input className={`mt-2 ${alumniInputClass}`} value={achievementDraft.organization} onChange={(e) => setAchievementDraft((prev) => ({ ...prev, organization: e.target.value }))} placeholder="Ex: IEEE / Qualcomm / IPR Office" /></div>
            <div className="md:col-span-2"><Label className={alumniFieldLabelClass}>Link</Label><Input className={`mt-2 ${alumniInputClass}`} value={achievementDraft.link} onChange={(e) => setAchievementDraft((prev) => ({ ...prev, link: e.target.value }))} placeholder="Ex: https://doi.org/..." /></div>
            <div className="md:col-span-2"><Label className={alumniFieldLabelClass}>Description</Label><Textarea className={`mt-2 ${alumniTextareaClass}`} value={achievementDraft.description} onChange={(e) => setAchievementDraft((prev) => ({ ...prev, description: e.target.value }))} rows={4} placeholder="Add context, outcome, or why this achievement matters." /></div>
          </div>
          <DialogFooter className="border-t border-[#f0dfd5] px-6 py-4"><Button type="button" variant="outline" className="rounded-xl border-[#e3c7ba]" onClick={() => setAchievementDialogOpen(false)}>Cancel</Button><Button type="button" className="rounded-xl bg-[#8b0000] hover:bg-[#760000]" onClick={saveAchievementDraft}>Save Achievement</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AlumniProfile;
