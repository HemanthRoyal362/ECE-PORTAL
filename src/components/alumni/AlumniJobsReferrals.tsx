import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import {
  createAlumniJob,
  fetchAlumniJobs,
  updateAlumniJob,
  type AlumniJob,
} from '@/lib/alumniApi';
import {
  BriefcaseBusiness,
  CalendarClock,
  Clock,
  MapPin,
} from 'lucide-react';
import {
  alumniFieldLabelClass,
  alumniInputClass,
  alumniTextareaClass,
} from '@/components/alumni/alumniTheme';
import { formatISTDate } from '@/utils/date';

const actionSelectClass =
  'h-10 rounded-xl border-gray-200 bg-gray-50 text-[13px] font-semibold text-gray-700';
const jobStatusOptions = ['published', 'paused', 'closed', 'draft'] as const;

const formatStatus = (value: string) =>
  value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());

const formatTimestampDate = (value?: string | null) => {
  if (!value) return 'Not specified';
  return (
    formatISTDate(value, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }) || 'Not specified'
  );
};

const formatCalendarDate = (value?: string | null) => {
  if (!value) return 'Not specified';

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  return (
    formatISTDate(value, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }) || 'Not specified'
  );
};

const statusBadgeClass = (value: string) => {
  switch (value) {
    case 'published':
    case 'accepted':
      return 'rounded-full border border-[#d7e9d9] bg-[#f3fcf4] px-3 py-1 text-[#1f6b36]';
    case 'in_review':
    case 'paused':
      return 'rounded-full border border-[#fff0c7] bg-[#fff9e7] px-3 py-1 text-[#8a5a00]';
    case 'closed':
    case 'rejected':
      return 'rounded-full border border-[#f2d1d1] bg-[#fff1f1] px-3 py-1 text-[#9d2020]';
    case 'draft':
      return 'rounded-full border border-[#d8e7f8] bg-[#eef6ff] px-3 py-1 text-[#275ea3]';
    default:
      return 'rounded-full border border-[#ead6c8] bg-[#fff6f1] px-3 py-1 text-[#8b0000]';
  }
};

const JobSkeleton: React.FC = () => (
  <div className="rounded-[1.5rem] border border-gray-100 bg-white p-4 shadow-sm sm:p-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="space-y-2">
        <Skeleton className="h-5 w-48 bg-gray-100" />
        <Skeleton className="h-4 w-36 bg-gray-50" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-7 w-24 rounded-full bg-gray-100" />
        <Skeleton className="h-7 w-24 rounded-full bg-gray-100" />
      </div>
    </div>
    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
      {[0, 1, 2].map((item) => (
        <Skeleton key={item} className="h-16 rounded-2xl bg-gray-50" />
      ))}
    </div>
    <Skeleton className="mt-4 h-16 rounded-2xl bg-gray-50" />
  </div>
);

const AlumniJobsReferrals: React.FC = () => {
  const { user } = useAuth();
  const role = String(user?.role || '').toLowerCase();
  const [jobs, setJobs] = useState<AlumniJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    title: '',
    company: '',
    location: '',
    jobType: '',
    experienceLevel: '',
    description: '',
    applyUrl: '',
    closesAt: '',
  });
  const [statusDraft, setStatusDraft] = useState<Record<number, string>>({});

  const canPost = role === 'alumni';
  const canManageJobs = role === 'alumni' || role === 'admin' || role === 'hod';

  const load = async () => {
    setLoading(true);
    try {
      const jobRows = await fetchAlumniJobs();
      setJobs(Array.isArray(jobRows) ? jobRows : []);
    } catch (error) {
      toast.error((error as Error).message || 'Failed to load jobs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submitJob = async () => {
    if (!form.title || !form.company || !form.description) {
      toast.error('Title, company and description are required');
      return;
    }
    setSubmitting(true);
    try {
      await createAlumniJob({
        ...form,
        closesAt: form.closesAt || undefined,
      });
      toast.success('Job posted successfully');
      setForm({
        title: '',
        company: '',
        location: '',
        jobType: '',
        experienceLevel: '',
        description: '',
        applyUrl: '',
        closesAt: '',
      });
      await load();
    } catch (error) {
      toast.error((error as Error).message || 'Failed to post job');
    } finally {
      setSubmitting(false);
    }
  };

  const updateJobStatus = async (jobId: number, status: string) => {
    try {
      await updateAlumniJob(jobId, { status });
      toast.success('Job updated');
      await load();
    } catch (error) {
      toast.error((error as Error).message || 'Failed to update job');
    }
  };

  return (
    <div className="min-h-screen w-full px-4 py-6 sm:px-6 md:px-8" style={{ backgroundColor: '#fbf4ea' }}>
      <div className="mx-auto max-w-[1400px] space-y-6">

      {canPost && (
        <Card className="overflow-hidden rounded-[1.5rem] border border-gray-100 bg-white shadow-sm">
          <CardHeader className="border-b border-gray-100 bg-gray-50/30">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-[#8b0000]">
                <BriefcaseBusiness className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <CardTitle className="text-xl font-black text-[#5f2d1d]">Post a New Job</CardTitle>
                <CardDescription className="text-sm text-gray-500">
                  Add job details clearly so students can review and apply.
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="grid grid-cols-1 gap-5 p-5 sm:p-6 md:grid-cols-2">
            <div>
              <Label className={alumniFieldLabelClass}>Job Title</Label>
              <Input
                className={`mt-2 ${alumniInputClass}`}
                placeholder="Enter job title"
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              />
            </div>
            <div>
              <Label className={alumniFieldLabelClass}>Company</Label>
              <Input
                className={`mt-2 ${alumniInputClass}`}
                placeholder="Company name"
                value={form.company}
                onChange={(e) => setForm((prev) => ({ ...prev, company: e.target.value }))}
              />
            </div>
            <div>
              <Label className={alumniFieldLabelClass}>Location</Label>
              <Input
                className={`mt-2 ${alumniInputClass}`}
                placeholder="City / State / Remote"
                value={form.location}
                onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
              />
            </div>
            <div>
              <Label className={alumniFieldLabelClass}>Job Type</Label>
              <Input
                className={`mt-2 ${alumniInputClass}`}
                placeholder="Full-time / Internship / Contract"
                value={form.jobType}
                onChange={(e) => setForm((prev) => ({ ...prev, jobType: e.target.value }))}
              />
            </div>
            <div>
              <Label className={alumniFieldLabelClass}>Experience Level</Label>
              <Input
                className={`mt-2 ${alumniInputClass}`}
                placeholder="Fresher / 2+ years / Senior"
                value={form.experienceLevel}
                onChange={(e) => setForm((prev) => ({ ...prev, experienceLevel: e.target.value }))}
              />
            </div>
            <div>
              <Label className={alumniFieldLabelClass}>Apply URL</Label>
              <Input
                className={`mt-2 ${alumniInputClass}`}
                placeholder="https://..."
                value={form.applyUrl}
                onChange={(e) => setForm((prev) => ({ ...prev, applyUrl: e.target.value }))}
              />
            </div>
            <div>
              <Label className={alumniFieldLabelClass}>Closing Date</Label>
              <Input
                type="date"
                className={`mt-2 ${alumniInputClass}`}
                value={form.closesAt}
                onChange={(e) => setForm((prev) => ({ ...prev, closesAt: e.target.value }))}
              />
            </div>
            <div className="md:col-span-2">
              <Label className={alumniFieldLabelClass}>Job Description</Label>
              <Textarea
                className={`mt-2 ${alumniTextareaClass}`}
                placeholder="Describe the role, expectations, eligibility, and process"
                rows={4}
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              />
            </div>
            <div className="md:col-span-2 flex flex-col gap-3 sm:flex-row sm:justify-end">
              <Button
                onClick={submitJob}
                disabled={submitting}
                className="h-11 w-full rounded-xl bg-[#8b0000] px-6 text-white shadow-[0_14px_30px_rgba(91,32,21,0.14)] hover:bg-[#760000] sm:w-auto"
              >
                {submitting ? 'Posting...' : 'Post Job'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="overflow-hidden rounded-[1.5rem] border border-gray-100 bg-white shadow-sm">
        <CardHeader className="border-b border-gray-100 bg-gray-50/30">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-[#8b0000]">
              <BriefcaseBusiness className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <CardTitle className="text-xl font-black text-[#5f2d1d]">Posted Jobs</CardTitle>
              <CardDescription className="text-sm text-gray-500">
                Review and manage your active job postings.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-5 sm:p-6">
          {loading && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {[0, 1, 2, 3].map((item) => (
                <JobSkeleton key={item} />
              ))}
            </div>
          )}

          {!loading && jobs.length === 0 && (
            <Card className="overflow-hidden rounded-[1.5rem] border border-dashed border-gray-200 bg-gray-50/50 shadow-none">
              <CardContent className="py-12 text-center">
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#a46a54]">No Jobs Yet</p>
                <p className="mt-3 text-base font-medium text-[#5f2d1d]">No jobs found.</p>
                <p className="mt-2 text-sm text-gray-500">Create a posting to share opportunities with students.</p>
              </CardContent>
            </Card>
          )}

          {!loading && jobs.length > 0 && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            {jobs.map((job) => {
              return (
              <div
                key={job.id}
                className="rounded-[1.5rem] border border-gray-100 bg-white p-4 shadow-sm sm:p-5 flex flex-col"
              >
                {/* Title + badges */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-[15px] font-black text-[#5f2314]">{job.title}</p>
                    <Badge className={`text-[10px] ${statusBadgeClass(job.status)}`}>{formatStatus(job.status)}</Badge>
                  </div>
                  <p className="text-sm font-medium text-gray-500">{job.company}</p>
                </div>

                {/* Info chips */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {job.location && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-gray-50 px-2 py-1 text-[11px] text-gray-600">
                      <MapPin className="h-3 w-3 text-gray-400" />{job.location}
                    </span>
                  )}
                  {job.jobType && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-gray-50 px-2 py-1 text-[11px] text-gray-600">
                      <BriefcaseBusiness className="h-3 w-3 text-gray-400" />{job.jobType}
                    </span>
                  )}
                  {job.experienceLevel && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-gray-50 px-2 py-1 text-[11px] text-gray-600">
                      <UserRound className="h-3 w-3 text-gray-400" />{job.experienceLevel}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 rounded-lg bg-gray-50 px-2 py-1 text-[11px] text-gray-600">
                    <CalendarClock className="h-3 w-3 text-gray-400" />{formatTimestampDate(job.createdAt)}
                  </span>
                  {job.closesAt && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-gray-50 px-2 py-1 text-[11px] text-gray-600">
                      <Clock className="h-3 w-3 text-gray-400" />Closes {formatCalendarDate(job.closesAt)}
                    </span>
                  )}
                </div>

                {/* Description */}
                <p className="mt-3 text-[13px] leading-relaxed text-gray-600 line-clamp-2 flex-1">{job.description}</p>

                {/* Actions row */}
                <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t border-gray-100">
                  {canManageJobs && (
                    <>
                      <Select
                        value={statusDraft[job.id] || job.status}
                        onValueChange={(value) => setStatusDraft((prev) => ({ ...prev, [job.id]: value }))}
                      >
                        <SelectTrigger className="h-8 w-28 rounded-lg border-gray-200 bg-gray-50 text-[11px] font-semibold text-gray-700">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {jobStatusOptions.map((option) => (
                            <SelectItem key={option} value={option}>
                              {formatStatus(option)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        size="sm"
                        className="h-8 rounded-lg bg-[#8b0000] px-3 text-[11px] font-bold text-white hover:bg-[#760000]"
                        onClick={() => updateJobStatus(job.id, statusDraft[job.id] || job.status)}
                      >
                        Update
                      </Button>
                    </>
                  )}
                </div>
              </div>
              );
            })}
            </div>
          )}
        </CardContent>
      </Card>
      </div>
    </div>
  );
};

export default AlumniJobsReferrals;
