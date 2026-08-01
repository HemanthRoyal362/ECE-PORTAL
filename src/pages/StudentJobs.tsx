import React, { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { toast } from 'sonner';
import {
  fetchAlumniJobs,
  createReferralRequest,
  fetchReferralRequests,
  type AlumniJob,
  type ReferralRequest,
} from '@/lib/alumniApi';
import { formatISTDate } from '@/utils/date';
import {
  Briefcase,
  Building2,
  CalendarClock,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  MessageSquareText,
  Search,
  Send,
  UserRound,
} from 'lucide-react';

const formatStatus = (value: string) =>
  value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const formatTimestampDate = (value?: string | null) => {
  if (!value) return null;
  return formatISTDate(value, { day: '2-digit', month: 'short', year: 'numeric' }) || null;
};

const getInitials = (name: string) =>
  name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2);

const statusBadgeClass = (value: string) => {
  switch (value) {
    case 'accepted':
      return 'rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-emerald-700 font-bold text-[11px] uppercase tracking-wider';
    case 'in_review':
      return 'rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-amber-700 font-bold text-[11px] uppercase tracking-wider';
    case 'rejected':
      return 'rounded-full border border-red-200 bg-red-50 px-3 py-1 text-red-600 font-bold text-[11px] uppercase tracking-wider';
    case 'pending':
    default:
      return 'rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-amber-700 font-bold text-[11px] uppercase tracking-wider';
  }
};

const statusAccent: Record<string, string> = {
  pending: 'border-l-amber-400',
  in_review: 'border-l-blue-400',
  accepted: 'border-l-emerald-500',
  rejected: 'border-l-red-400',
};

const requestStatusOptions = ['all', 'pending', 'in_review', 'accepted', 'rejected'] as const;

const JobSkeleton: React.FC = () => (
  <div className="rounded-[1.5rem] border border-gray-100 bg-white p-4 shadow-sm sm:p-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="space-y-2">
        <Skeleton className="h-5 w-48 bg-gray-100" />
        <Skeleton className="h-4 w-36 bg-gray-50" />
      </div>
      <Skeleton className="h-7 w-24 rounded-full bg-gray-100" />
    </div>
    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-14 rounded-2xl bg-gray-50" />
      ))}
    </div>
    <Skeleton className="mt-4 h-16 rounded-2xl bg-gray-50" />
    <Skeleton className="mt-4 h-9 w-36 rounded-xl bg-gray-100" />
  </div>
);

const RequestSkeleton: React.FC = () => (
  <div className="rounded-[1.5rem] border border-gray-100 bg-white p-4 shadow-sm sm:p-5 border-l-4 border-l-gray-200">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="space-y-2">
        <Skeleton className="h-5 w-48 bg-gray-100" />
        <Skeleton className="h-4 w-36 bg-gray-50" />
      </div>
      <Skeleton className="h-7 w-24 rounded-full bg-gray-100" />
    </div>
    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-14 rounded-2xl bg-gray-50" />
      ))}
    </div>
  </div>
);

const StudentJobs: React.FC = () => {
  const [activeTab, setActiveTab] = useState('browse');

  // Browse Jobs
  const [jobs, setJobs] = useState<AlumniJob[]>([]);
  const [search, setSearch] = useState('');
  const [loadingJobs, setLoadingJobs] = useState(false);

  // My Referral Requests
  const [myRequests, setMyRequests] = useState<ReferralRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [requestStatusFilter, setRequestStatusFilter] = useState<string>('all');

  // Detail modal
  const [detailJob, setDetailJob] = useState<AlumniJob | null>(null);

  // Referral modal
  const [referralDialogJob, setReferralDialogJob] = useState<AlumniJob | null>(null);
  const [referralNote, setReferralNote] = useState('');
  const [submittingReferral, setSubmittingReferral] = useState(false);

  const requestedJobIds = useMemo(() => new Set(myRequests.map((r) => r.jobId)), [myRequests]);

  const filteredJobs = useMemo(() => {
    if (!search.trim()) return jobs;
    const q = search.toLowerCase();
    return jobs.filter((j) => j.title.toLowerCase().includes(q) || j.company.toLowerCase().includes(q));
  }, [jobs, search]);

  const filteredRequests = useMemo(() => {
    if (requestStatusFilter === 'all') return myRequests;
    return myRequests.filter((r) => r.status === requestStatusFilter);
  }, [myRequests, requestStatusFilter]);

  const loadJobs = async () => {
    setLoadingJobs(true);
    try {
      const data = await fetchAlumniJobs();
      setJobs(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to load jobs');
    } finally {
      setLoadingJobs(false);
    }
  };

  const loadMyRequests = async () => {
    setLoadingRequests(true);
    try {
      const data = await fetchReferralRequests(requestStatusFilter === 'all' ? undefined : requestStatusFilter);
      setMyRequests(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to load referral requests');
    } finally {
      setLoadingRequests(false);
    }
  };

  useEffect(() => {
    loadJobs();
    loadMyRequests();
  }, []);

  useEffect(() => {
    loadMyRequests();
  }, [requestStatusFilter]);

  const handleSubmitReferral = async () => {
    if (!referralDialogJob) return;
    setSubmittingReferral(true);
    try {
      await createReferralRequest(referralDialogJob.id, { note: referralNote || undefined });
      toast.success('Referral request sent! The alumni will be notified.');
      setReferralDialogJob(null);
      setReferralNote('');
      await loadMyRequests();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to submit referral request');
    } finally {
      setSubmittingReferral(false);
    }
  };

  return (
    <div className="min-h-screen w-full px-4 py-6 sm:px-6 md:px-8" style={{ backgroundColor: '#fbf4ea' }}>
      <div className="mx-auto max-w-[1400px] space-y-6">
        {/* Header */}
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-[#8b0000] shadow-sm border border-gray-100">
            <Briefcase className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#5f2d1d]">Jobs & Referrals</h1>
            <p className="mt-0.5 text-sm text-gray-500">Browse job openings posted by alumni and request referrals.</p>
          </div>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-2 rounded-xl bg-[#f5e1d0] border border-[#e7c9b8] p-1">
            <TabsTrigger
              value="browse"
              className="rounded-lg text-sm font-semibold text-[#8b0000]/70 data-[state=active]:bg-white data-[state=active]:text-[#8b0000] data-[state=active]:shadow-sm transition-all"
            >
              <Briefcase className="mr-1.5 h-4 w-4" />
              Browse Jobs
            </TabsTrigger>
            <TabsTrigger
              value="my-requests"
              className="rounded-lg text-sm font-semibold text-[#8b0000]/70 data-[state=active]:bg-white data-[state=active]:text-[#8b0000] data-[state=active]:shadow-sm transition-all"
            >
              <Send className="mr-1.5 h-4 w-4" />
              My Referral Requests
              {myRequests.length > 0 && (
                <span className="ml-1.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#8b0000] px-1.5 text-[10px] font-bold text-white">
                  {myRequests.length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          {/* Browse Jobs Tab */}
          <TabsContent value="browse" className="mt-4 space-y-4">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                placeholder="Search by job title or company..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-11 rounded-xl border-gray-200 bg-white pl-10 text-sm font-medium text-gray-700 shadow-sm placeholder:text-gray-400 focus:border-[#8b0000]/30 focus:ring-[#8b0000]/10"
              />
            </div>

            {/* Loading */}
            {loadingJobs && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <JobSkeleton key={i} />
                ))}
              </div>
            )}

            {/* Empty */}
            {!loadingJobs && filteredJobs.length === 0 && (
              <Card className="overflow-hidden rounded-[1.5rem] border border-dashed border-gray-200 bg-gray-50/50 shadow-none">
                <CardContent className="py-12 text-center">
                  <Briefcase className="mx-auto h-10 w-10 text-gray-300" />
                  <p className="mt-3 text-base font-medium text-[#5f2d1d]">No jobs found</p>
                  <p className="mt-1 text-sm text-gray-500">
                    {search ? 'Try a different search term.' : 'Check back later for new job postings from alumni.'}
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Job Cards */}
            {!loadingJobs && filteredJobs.length > 0 && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {filteredJobs.map((job) => (
                  <div
                    key={job.id}
                    className="group overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition-all hover:shadow-md"
                  >
                    {/* Header */}
                    <div className="flex flex-col gap-3 p-5 pb-0 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[15px] font-extrabold text-gray-900 truncate">{job.title}</h3>
                          {job.referralOpen && (
                            <Badge className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                              Referral Open
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-gray-500">
                          <Building2 className="h-3.5 w-3.5" />
                          {job.company}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <Avatar className="h-8 w-8 rounded-lg border border-gray-100">
                          <AvatarFallback className="rounded-lg bg-gradient-to-br from-[#8b0000] to-[#c0392b] text-[10px] font-black text-white">
                            {getInitials(job.alumniName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="text-right">
                          <p className="text-xs font-semibold text-gray-700">{job.alumniName}</p>
                          <p className="text-[10px] text-gray-400">{formatTimestampDate(job.createdAt)}</p>
                        </div>
                      </div>
                    </div>

                    {/* Info chips */}
                    <div className="mt-3 grid grid-cols-2 gap-2 px-5 sm:grid-cols-4">
                      {job.location && (
                        <div className="flex items-center gap-1.5 rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-600">
                          <MapPin className="h-3 w-3 text-gray-400 flex-shrink-0" />
                          <span className="truncate">{job.location}</span>
                        </div>
                      )}
                      {job.jobType && (
                        <div className="flex items-center gap-1.5 rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-600">
                          <Briefcase className="h-3 w-3 text-gray-400 flex-shrink-0" />
                          <span className="truncate">{formatStatus(job.jobType)}</span>
                        </div>
                      )}
                      {job.experienceLevel && (
                        <div className="flex items-center gap-1.5 rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-600">
                          <UserRound className="h-3 w-3 text-gray-400 flex-shrink-0" />
                          <span className="truncate">{formatStatus(job.experienceLevel)}</span>
                        </div>
                      )}
                      {job.closesAt && (
                        <div className="flex items-center gap-1.5 rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-600">
                          <Clock className="h-3 w-3 text-gray-400 flex-shrink-0" />
                          <span className="truncate">Closes {formatTimestampDate(job.closesAt)}</span>
                        </div>
                      )}
                    </div>

                    {/* Description */}
                    <div className="mt-3 px-5">
                      <p className="text-[13px] leading-relaxed text-gray-600 line-clamp-2">{job.description}</p>
                      {job.description && job.description.length > 120 && (
                        <button
                          className="mt-1 text-xs font-semibold text-[#8b0000] hover:underline"
                          onClick={() => setDetailJob(job)}
                        >
                          Read more
                        </button>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 p-5 pt-4">
                      {job.applyUrl && (
                        <a href={job.applyUrl} target="_blank" rel="noopener noreferrer">
                          <Button
                            size="sm"
                            className="h-9 rounded-xl bg-[#8b0000] px-4 text-xs font-bold text-white shadow-sm hover:bg-[#760000]"
                          >
                            <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                            Apply
                          </Button>
                        </a>
                      )}
                      {job.referralOpen && !requestedJobIds.has(job.id) && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-9 rounded-xl border-[#d9b29f] bg-[#fff8f4] px-4 text-xs font-bold text-[#8b0000] hover:bg-[#fef0e8] hover:text-[#760000]"
                          onClick={() => {
                            setReferralDialogJob(job);
                            setReferralNote('');
                          }}
                        >
                          <Send className="mr-1.5 h-3.5 w-3.5" />
                          Request Referral
                        </Button>
                      )}
                      {requestedJobIds.has(job.id) && (
                        <Badge className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700">
                          Referral Requested
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* My Referral Requests Tab */}
          <TabsContent value="my-requests" className="mt-4 space-y-4">
            {/* Filter */}
            <div className="flex justify-end">
              <div className="w-full sm:w-56">
                <Select value={requestStatusFilter} onValueChange={setRequestStatusFilter}>
                  <SelectTrigger className="h-10 rounded-xl border-gray-200 bg-white text-[13px] font-semibold text-gray-700 shadow-sm">
                    <SelectValue placeholder="Filter by status" />
                  </SelectTrigger>
                  <SelectContent>
                    {requestStatusOptions.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {opt === 'all' ? 'All statuses' : formatStatus(opt)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Loading */}
            {loadingRequests && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {[0, 1, 2].map((i) => (
                  <RequestSkeleton key={i} />
                ))}
              </div>
            )}

            {/* Empty */}
            {!loadingRequests && filteredRequests.length === 0 && (
              <Card className="overflow-hidden rounded-[1.5rem] border border-dashed border-gray-200 bg-gray-50/50 shadow-none">
                <CardContent className="py-12 text-center">
                  <Send className="mx-auto h-10 w-10 text-gray-300" />
                  <p className="mt-3 text-base font-medium text-[#5f2d1d]">No referral requests</p>
                  <p className="mt-1 text-sm text-gray-500">
                    Browse jobs and request referrals from alumni to get started.
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Request Cards */}
            {!loadingRequests && filteredRequests.length > 0 && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {filteredRequests.map((req) => (
                  <div
                    key={req.id}
                    className={`overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm border-l-4 ${statusAccent[req.status] || 'border-l-gray-300'}`}
                  >
                    {/* Header */}
                    <div className="flex flex-col gap-3 p-5 pb-0 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-extrabold text-gray-900 truncate">{req.jobTitle}</h3>
                        <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-gray-500">
                          <Building2 className="h-3.5 w-3.5" />
                          {req.jobCompany}
                        </p>
                      </div>
                      <Badge className={statusBadgeClass(req.status)}>
                        {formatStatus(req.status)}
                      </Badge>
                    </div>

                    {/* Info */}
                    <div className="mt-3 grid grid-cols-1 gap-2 px-5 sm:grid-cols-3">
                      <div className="flex items-center gap-1.5 rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-600">
                        <UserRound className="h-3 w-3 text-gray-400 flex-shrink-0" />
                        <span className="truncate">{req.alumniName}</span>
                      </div>
                      <div className="flex items-center gap-1.5 rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-600">
                        <CalendarClock className="h-3 w-3 text-gray-400 flex-shrink-0" />
                        <span className="truncate">Requested {formatTimestampDate(req.createdAt) || 'N/A'}</span>
                      </div>
                      {req.respondedAt && (
                        <div className="flex items-center gap-1.5 rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-600">
                          <Clock className="h-3 w-3 text-gray-400 flex-shrink-0" />
                          <span className="truncate">Responded {formatTimestampDate(req.respondedAt)}</span>
                        </div>
                      )}
                    </div>

                    {/* Notes */}
                    <div className="space-y-2 p-5 pt-3">
                      {req.note && (
                        <div className="rounded-xl bg-gray-50 px-4 py-3 border border-gray-100/80">
                          <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 flex items-center gap-1">
                            <MessageSquareText className="h-3 w-3" />
                            Your Note
                          </p>
                          <p className="mt-1 text-[13px] leading-relaxed text-gray-600 italic">"{req.note}"</p>
                        </div>
                      )}
                      {req.responseNote && (
                        <div className="rounded-xl bg-emerald-50/60 px-4 py-3 border border-emerald-100">
                          <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-600 flex items-center gap-1">
                            <MessageSquareText className="h-3 w-3" />
                            Alumni Response
                          </p>
                          <p className="mt-1 text-[13px] leading-relaxed text-emerald-800">"{req.responseNote}"</p>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Job Detail Dialog */}
      <Dialog open={!!detailJob} onOpenChange={(open) => !open && setDetailJob(null)}>
        <DialogContent className="rounded-[1.5rem] border border-[#f1d6c6] bg-white p-0 sm:max-w-lg">
          <DialogHeader className="border-b border-[#f5e7dd] bg-[linear-gradient(135deg,#fff7f2_0%,#fff1e7_100%)] px-6 py-5 text-left">
            <DialogTitle className="text-lg font-black tracking-tight text-[#5f2d1d]">
              {detailJob?.title}
            </DialogTitle>
            <DialogDescription className="flex items-center gap-1.5 text-sm font-medium text-[#8f5530]">
              <Building2 className="h-3.5 w-3.5" />
              {detailJob?.company}
              {detailJob?.location && <span> &middot; {detailJob.location}</span>}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto px-6 py-5">
            <div className="flex flex-wrap gap-2 mb-4">
              {detailJob?.jobType && (
                <Badge className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11px] font-semibold text-gray-600">
                  {formatStatus(detailJob.jobType)}
                </Badge>
              )}
              {detailJob?.experienceLevel && (
                <Badge className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11px] font-semibold text-gray-600">
                  {formatStatus(detailJob.experienceLevel)}
                </Badge>
              )}
              {detailJob?.closesAt && (
                <Badge className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700">
                  Closes {formatTimestampDate(detailJob.closesAt)}
                </Badge>
              )}
              {detailJob?.referralOpen && (
                <Badge className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                  Referral Open
                </Badge>
              )}
            </div>
            <p className="text-sm leading-7 text-gray-700 whitespace-pre-wrap">{detailJob?.description}</p>
            <p className="mt-4 text-xs text-gray-400">
              Posted by {detailJob?.alumniName} on {formatTimestampDate(detailJob?.createdAt)}
            </p>
          </div>
          <DialogFooter className="border-t border-[#f5e7dd] px-6 py-4">
            {detailJob?.applyUrl && (
              <a href={detailJob.applyUrl} target="_blank" rel="noopener noreferrer">
                <Button size="sm" className="rounded-xl bg-[#8b0000] px-4 text-xs font-bold text-white hover:bg-[#760000]">
                  <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                  Apply
                </Button>
              </a>
            )}
            {detailJob && detailJob.referralOpen && !requestedJobIds.has(detailJob.id) && (
              <Button
                size="sm"
                variant="outline"
                className="rounded-xl border-[#d9b29f] bg-[#fff8f4] px-4 text-xs font-bold text-[#8b0000] hover:bg-[#fef0e8]"
                onClick={() => {
                  setDetailJob(null);
                  setReferralDialogJob(detailJob);
                  setReferralNote('');
                }}
              >
                <Send className="mr-1.5 h-3.5 w-3.5" />
                Request Referral
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Referral Request Dialog */}
      <Dialog open={!!referralDialogJob} onOpenChange={(open) => !open && setReferralDialogJob(null)}>
        <DialogContent className="rounded-[1.5rem] border border-[#f1d6c6] bg-white p-0 sm:max-w-md">
          <DialogHeader className="border-b border-[#f5e7dd] bg-[linear-gradient(135deg,#fff7f2_0%,#fff1e7_100%)] px-6 py-5 text-left">
            <DialogTitle className="flex items-center gap-2 text-xl font-black tracking-tight text-[#8b0000]">
              <Send className="h-5 w-5" />
              Request Referral
            </DialogTitle>
            <DialogDescription className="text-sm font-medium text-[#8f5530]">
              {referralDialogJob
                ? `Request a referral for ${referralDialogJob.title} at ${referralDialogJob.company}`
                : 'Submit a referral request'}
            </DialogDescription>
          </DialogHeader>
          <div className="px-6 py-5 space-y-3">
            <p className="text-xs font-bold uppercase tracking-widest text-gray-400">Note (optional)</p>
            <Textarea
              value={referralNote}
              onChange={(e) => setReferralNote(e.target.value)}
              placeholder="Tell the alumni why you're a great fit for this role..."
              className="min-h-[100px] resize-none rounded-xl border-gray-200 bg-gray-50 text-sm"
              maxLength={500}
            />
            <p className="text-right text-[11px] text-gray-400">{referralNote.length}/500</p>
          </div>
          <DialogFooter className="border-t border-[#f5e7dd] px-6 py-4">
            <Button
              variant="outline"
              className="rounded-xl border-[#e3c7ba]"
              onClick={() => setReferralDialogJob(null)}
            >
              Cancel
            </Button>
            <Button
              className="rounded-xl bg-[#8b0000] hover:bg-[#760000]"
              onClick={handleSubmitReferral}
              disabled={submittingReferral}
            >
              {submittingReferral ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-1.5 h-4 w-4" />
              )}
              {submittingReferral ? 'Submitting...' : 'Submit Request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default StudentJobs;
