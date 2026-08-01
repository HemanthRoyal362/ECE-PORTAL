import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { fetchAlumniJoinRequests, reviewAlumniJoinRequest, type AlumniJoinRequest } from '@/lib/alumniApi';
import { useAuth } from '@/contexts/AuthContext';
import {
  Building2,
  FileText,
  GraduationCap,
  Link2,
  Mail,
  MapPin,
  ShieldCheck,
  UserCheck,
  UserRound,
} from 'lucide-react';
import { formatISTDateTime } from '@/utils/date';

const statusOptions = ['all', 'pending', 'approved', 'rejected'] as const;

const THEME = {
  bgBeige: '#fbf4ea',
  accent: '#8b0000',
  accent2: '#a52a2a',
  accent3: '#b86b2e',
};

const formatStatus = (value: string) =>
  value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());

const formatDateTime = (value?: string | null) => {
  if (!value) return 'Not available';
  return (
    formatISTDateTime(value, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }) || 'Not available'
  );
};

const statusBadgeClass = (status: string) => {
  switch (status) {
    case 'approved':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'rejected':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-[#fde8e6] text-[#8b0000] border-[#f0caca]';
  }
};

const ReviewSkeleton: React.FC = () => (
  <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
    <div className="flex justify-between items-start mb-3">
      <Skeleton className="h-6 w-3/4 bg-gray-100" />
    </div>
    <Skeleton className="h-4 w-1/2 bg-gray-100 mb-4" />
    
    <div className="space-y-2 mb-4">
      <Skeleton className="h-4 w-full bg-gray-50" />
      <Skeleton className="h-4 w-full bg-gray-50" />
      <Skeleton className="h-4 w-full bg-gray-50" />
      <Skeleton className="h-4 w-full bg-gray-50" />
    </div>

    <Skeleton className="h-10 w-full mb-3 bg-gray-100 rounded-md" />
    <div className="flex gap-3">
      <Skeleton className="h-10 flex-1 bg-gray-100 rounded-md" />
      <Skeleton className="h-10 flex-1 bg-gray-100 rounded-md" />
    </div>
  </div>
);

const AlumniVerification: React.FC = () => {
  const { user } = useAuth();
  const role = String(user?.role || '').toLowerCase();
  const [rows, setRows] = useState<AlumniJoinRequest[]>([]);
  const [status, setStatus] = useState<(typeof statusOptions)[number]>('pending');
  const [loading, setLoading] = useState(false);
  const [reviewLoading, setReviewLoading] = useState<Record<number, boolean>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});

  const load = async () => {
    setLoading(true);
    try {
      const payload = await fetchAlumniJoinRequests(status === 'all' ? undefined : status);
      setRows(Array.isArray(payload) ? payload : []);
    } catch (error) {
      toast.error((error as Error).message || 'Failed to load alumni verification queue');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (role !== 'admin' && role !== 'hod') return;
    load();
  }, [status, role]);

  const review = async (id: number, nextStatus: 'approved' | 'rejected') => {
    try {
      setReviewLoading((prev) => ({ ...prev, [id]: true }));
      await reviewAlumniJoinRequest(id, {
        status: nextStatus,
        reviewNotes: reviewNotes[id] || undefined,
      });
      toast.success(`Request ${nextStatus}`);
      await load();
    } catch (error) {
      toast.error((error as Error).message || 'Failed to update request');
    } finally {
      setReviewLoading((prev) => ({ ...prev, [id]: false }));
    }
  };

  if (role !== 'admin' && role !== 'hod') {
    return (
      <div className="min-h-screen w-full px-4 sm:px-6 md:px-8 py-6" style={{ background: THEME.bgBeige }}>
        <div className="max-w-7xl mx-auto">
          <Card className="border-[#b86b2e] shadow-lg bg-white overflow-hidden text-center py-12">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fff1eb] text-[#8b0000]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <p className="mt-5 text-sm font-semibold uppercase tracking-[0.18em] text-[#a46a54]">
              Restricted Access
            </p>
            <p className="mt-3 text-base font-medium text-[#5f2d1d]">
              Only Admin and HOD users can review alumni join requests.
            </p>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full px-4 sm:px-6 md:px-8 py-6" style={{ background: THEME.bgBeige }}>
      <div className="max-w-7xl mx-auto space-y-6">
        <Card className="border-[#b86b2e] shadow-lg bg-white overflow-hidden">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-gray-100 pb-4">
            <CardTitle className="text-[#8b0000] text-xl sm:text-2xl">
              Homepage Alumni Sign Up Requests
            </CardTitle>
            
            <div className="w-48 shrink-0">
              <Select value={status} onValueChange={(value) => setStatus(value as (typeof statusOptions)[number])}>
                <SelectTrigger className="border-[#8b0000] bg-[#fde8e6] text-[#8b0000] font-semibold rounded-md">
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option === 'all' ? 'All' : formatStatus(option)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardHeader>

          <CardContent className="p-4 sm:p-6 bg-gray-50/30">
            {loading && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-5 items-start">
                {[0, 1, 2, 3, 4, 5].map((item) => (
                  <ReviewSkeleton key={item} />
                ))}
              </div>
            )}

            {!loading && rows.length === 0 && (
              <div className="py-16 text-center flex flex-col items-center justify-center bg-white rounded-xl border border-dashed border-gray-200">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gray-50 text-gray-400 mb-5">
                  <UserRound className="h-8 w-8" />
                </div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-gray-500">
                  No Requests Found
                </p>
                <p className="mt-3 text-lg font-bold text-gray-700">
                  You're all caught up!
                </p>
                <p className="mt-2 text-sm max-w-sm mx-auto text-gray-500">
                  There are no alumni sign-up requests for the selected filter. Try another status filter or wait for new submissions.
                </p>
              </div>
            )}

            {!loading && rows.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-5 items-start">
              {rows.map((row) => {
                const isPending = row.status === 'pending';

                return (
                  <div
                    key={row.id}
                    className="rounded-[1.25rem] border border-gray-200 bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)] transition-shadow hover:shadow-[0_4px_20px_rgba(0,0,0,0.05)] flex flex-col h-full relative overflow-hidden"
                  >
                    {isPending && <div className="absolute top-0 left-0 right-0 h-1 bg-amber-400"></div>}
                    {!isPending && row.status === 'approved' && <div className="absolute top-0 left-0 right-0 h-1 bg-emerald-500"></div>}
                    {!isPending && row.status === 'rejected' && <div className="absolute top-0 left-0 right-0 h-1 bg-rose-500"></div>}
                    
                    <div className="flex flex-col gap-4">
                      {/* Top Header */}
                      <div className="flex justify-between items-start">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="text-xl font-bold tracking-tight text-gray-900 leading-none">{row.name}</h3>
                            <Badge className={`${statusBadgeClass(row.status)} shadow-none font-bold tracking-wider px-2 py-0 text-[10px] uppercase`}>
                              {formatStatus(row.status)}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap items-center text-[13px] text-gray-500 gap-2 mt-1 font-medium">
                            <span className="flex items-center gap-1"><Mail className="h-3.5 w-3.5" /> {row.email}</span>
                          </div>
                          <div className="flex flex-wrap items-center text-[12px] text-gray-600 gap-x-2 gap-y-1 mt-2 bg-gray-50/80 px-2.5 py-1.5 rounded-lg w-max border border-gray-100">
                            <span className="flex items-center gap-1 font-semibold"><GraduationCap className="h-3.5 w-3.5 text-gray-400" /> {row.department} {row.graduationYear}</span>
                            <span className="text-gray-300">•</span>
                            <span className="flex items-center gap-1 font-semibold"><UserCheck className="h-3.5 w-3.5 text-gray-400" /> ID: {row.rollOrIdNumber}</span>
                          </div>
                        </div>
                        <span className="text-[11px] font-medium text-gray-400 whitespace-nowrap pt-1">
                          {formatDateTime(row.createdAt)}
                        </span>
                      </div>

                      {/* Professional Info */}
                      <div className="border border-gray-100 rounded-xl p-4 bg-gray-50/50 mt-1">
                        <h4 className="text-[11px] font-bold uppercase tracking-[0.12em] text-gray-500 mb-3 flex items-center gap-1.5">
                          Professional Details
                        </h4>
                        
                        <div className="flex flex-col space-y-2.5 text-sm">
                          <div className="flex justify-between items-center gap-4">
                            <span className="text-gray-500 font-medium whitespace-nowrap">Company</span>
                            <span className="font-semibold text-gray-800 text-right truncate" title={row.currentCompany || '-'}>{row.currentCompany || '-'}</span>
                          </div>
                          
                          <div className="flex justify-between items-center gap-4">
                            <span className="text-gray-500 font-medium whitespace-nowrap">Position</span>
                            <span className="font-semibold text-gray-800 text-right truncate" title={row.currentPosition || '-'}>{row.currentPosition || '-'}</span>
                          </div>
                          
                          <div className="flex justify-between items-center gap-4">
                            <span className="text-gray-500 font-medium whitespace-nowrap">Location</span>
                            <span className="font-semibold text-gray-800 text-right truncate" title={row.location || '-'}>{row.location || '-'}</span>
                          </div>

                          {(row.proofUrl || row.proofName) && (
                            <div className="flex justify-between items-center gap-4 pt-1">
                              <span className="text-gray-500 font-medium whitespace-nowrap">Proof</span>
                              <a
                                href={row.proofUrl || '#'}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center gap-1 text-[13px] font-bold text-red-700 hover:text-red-800 hover:underline bg-red-50 px-2 py-0.5 rounded-md transition-colors truncate max-w-[200px]"
                                title={row.proofName || 'Document'}
                              >
                                <FileText className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">{row.proofName || 'View Document'}</span>
                              </a>
                            </div>
                          )}

                          {row.linkedinUrl && (
                            <div className="flex justify-between items-center gap-4 pt-1 border-t border-gray-100/60 mt-1">
                              <span className="text-gray-500 font-medium whitespace-nowrap">LinkedIn</span>
                              <a
                                href={row.linkedinUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center gap-1.5 text-[13px] font-bold text-[#0a66c2] hover:underline"
                              >
                                <Link2 className="h-3.5 w-3.5" />
                                View Profile
                              </a>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Applicant Note */}
                      {row.note && (
                        <div className="text-[13px] text-gray-700 bg-amber-50/50 p-3 rounded-xl border border-amber-100/50 mt-1">
                          <span className="font-bold text-amber-700/70 mr-1 text-[11px] uppercase tracking-wider block mb-1">Applicant Note</span>
                          <p className="italic leading-relaxed">{row.note}</p>
                        </div>
                      )}

                      {/* Review Section */}
                      <div className="mt-2 pt-4 border-t border-gray-100/80">
                        {isPending ? (
                          <div className="flex flex-col gap-3">
                            <div className="flex items-center rounded-xl border border-gray-200 bg-white focus-within:border-gray-300 focus-within:ring-2 focus-within:ring-gray-100 transition-all overflow-hidden h-[42px] shadow-sm">
                              <div className="px-3 pl-4 py-2 bg-gray-50 border-r border-gray-200 text-xs font-bold text-gray-500 uppercase tracking-widest h-full flex items-center">
                                Review
                              </div>
                              <input
                                className="flex-1 bg-transparent px-3 py-2 text-[13px] outline-none text-gray-700 placeholder-gray-400 font-medium"
                                placeholder="Add notes..."
                                value={reviewNotes[row.id] ?? row.reviewNotes ?? ''}
                                onChange={(e) => setReviewNotes((prev) => ({ ...prev, [row.id]: e.target.value }))}
                              />
                            </div>
                            
                            <div className="flex items-center gap-2.5">
                              <Button
                                variant="outline"
                                className="flex-1 h-[42px] border-gray-300 text-gray-700 bg-white hover:bg-gray-50 hover:text-gray-900 rounded-xl font-bold text-sm shadow-sm"
                                onClick={() => review(row.id, 'rejected')}
                                disabled={Boolean(reviewLoading[row.id])}
                              >
                                {reviewLoading[row.id] ? 'Rejecting...' : 'Reject'}
                              </Button>
                              <Button
                                className="flex-1 h-[42px] bg-gray-900 text-white hover:bg-gray-800 rounded-xl font-bold text-sm shadow-sm"
                                onClick={() => review(row.id, 'approved')}
                                disabled={Boolean(reviewLoading[row.id])}
                              >
                                {reviewLoading[row.id] ? 'Approving...' : 'Approve'}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-center h-[42px] bg-gray-50/80 rounded-xl border border-gray-100 text-[13px] text-gray-500">
                            Reviewed by <strong className="mx-1 text-gray-800 font-bold">{row.reviewedByName || 'Admin'}</strong> on <span className="ml-1 font-medium">{formatDateTime(row.reviewedAt)}</span>
                          </div>
                        )}
                      </div>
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

export default AlumniVerification;
