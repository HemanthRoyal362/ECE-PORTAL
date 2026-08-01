import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import {
  fetchMentorshipRequests,
  updateMentorshipRequest,
  getGoogleConnectionStatus,
  scheduleMeet,
  type MentorshipRequest,
} from '@/lib/alumniApi';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { CalendarClock, Check, CheckCheck, Clock, Handshake, Loader2, MessageSquareText, Send, UserRound, Video, X } from 'lucide-react';
import { formatISTDateTime } from '@/utils/date';

const statusOptions = ['all', 'pending', 'accepted', 'rejected', 'cancelled', 'completed'] as const;

const formatStatus = (value: string) =>
  value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());

const formatDateTime = (value?: string | null) => {
  if (!value) return null;
  const formatted = formatISTDateTime(value, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return formatted || null;
};

const statusConfig: Record<string, { badge: string; icon: React.ReactNode; accent: string; dot: string }> = {
  accepted: {
    badge: 'rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-emerald-700 font-bold text-[11px] uppercase tracking-wider',
    icon: <Check className="h-3 w-3" />,
    accent: 'border-l-emerald-500',
    dot: 'bg-emerald-500',
  },
  rejected: {
    badge: 'rounded-full border border-red-200 bg-red-50 px-3 py-1 text-red-600 font-bold text-[11px] uppercase tracking-wider',
    icon: <X className="h-3 w-3" />,
    accent: 'border-l-red-400',
    dot: 'bg-red-400',
  },
  cancelled: {
    badge: 'rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-gray-500 font-bold text-[11px] uppercase tracking-wider',
    icon: <X className="h-3 w-3" />,
    accent: 'border-l-gray-300',
    dot: 'bg-gray-400',
  },
  completed: {
    badge: 'rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-blue-700 font-bold text-[11px] uppercase tracking-wider',
    icon: <CheckCheck className="h-3 w-3" />,
    accent: 'border-l-blue-500',
    dot: 'bg-blue-500',
  },
  pending: {
    badge: 'rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-amber-700 font-bold text-[11px] uppercase tracking-wider',
    icon: <Clock className="h-3 w-3" />,
    accent: 'border-l-amber-400',
    dot: 'bg-amber-400 animate-pulse',
  },
};

const getStatusConfig = (value: string) => statusConfig[value] || statusConfig.pending;

const getInitials = (name: string) => name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

const filterTriggerClass = 'h-10 border-gray-200 bg-gray-50 text-[13px] font-semibold text-gray-700';
const noteInputClass = 'h-11 border-gray-200 bg-gray-50 text-[13px] font-medium text-gray-700';

const RequestSkeleton: React.FC = () => (
  <div className="rounded-[1.5rem] border border-gray-100 bg-white p-4 shadow-sm sm:p-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="space-y-2">
        <Skeleton className="h-5 w-48 bg-gray-100" />
        <Skeleton className="h-4 w-72 bg-gray-50" />
      </div>
      <Skeleton className="h-7 w-24 rounded-full bg-gray-100" />
    </div>
    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Skeleton className="h-14 rounded-2xl bg-gray-50" />
      <Skeleton className="h-14 rounded-2xl bg-gray-50" />
    </div>
    <div className="mt-4 grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_auto]">
      <Skeleton className="h-11 rounded-xl bg-gray-100" />
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-10 w-24 rounded-xl bg-gray-100" />
        <Skeleton className="h-10 w-24 rounded-xl bg-gray-100" />
      </div>
    </div>
  </div>
);

const AlumniMentorship: React.FC = () => {
  const { user } = useAuth();
  const [rows, setRows] = useState<MentorshipRequest[]>([]);
  const [status, setStatus] = useState<(typeof statusOptions)[number]>('all');
  const [loading, setLoading] = useState(false);
  const [scheduleNotes, setScheduleNotes] = useState<Record<number, string>>({});
  const [meetModalOpen, setMeetModalOpen] = useState(false);
  const [meetTarget, setMeetTarget] = useState<MentorshipRequest | null>(null);
  const [meetDate, setMeetDate] = useState('');
  const [meetTime, setMeetTime] = useState('');
  const [meetDuration, setMeetDuration] = useState('60');
  const [meetTopic, setMeetTopic] = useState('');
  const [meetLoading, setMeetLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const payload = await fetchMentorshipRequests(status === 'all' ? undefined : status);
      setRows(Array.isArray(payload) ? payload : []);
    } catch (error) {
      toast.error((error as Error).message || 'Failed to load mentorship requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [status]);

  const updateStatus = async (id: number, nextStatus: string) => {
    try {
      await updateMentorshipRequest(id, {
        status: nextStatus,
        scheduleNotes: scheduleNotes[id] || undefined,
      });
      toast.success('Mentorship request updated');
      await load();
    } catch (error) {
      toast.error((error as Error).message || 'Failed to update mentorship request');
    }
  };

  const openScheduleModal = async (item: MentorshipRequest) => {
    try {
      const status = await getGoogleConnectionStatus();
      if (!status.connected) {
        toast.error('Please connect your Google account first in Settings > Integrations.');
        return;
      }
    } catch {
      toast.error('Could not check Google account status.');
      return;
    }
    setMeetTarget(item);
    setMeetDate('');
    setMeetTime('');
    setMeetDuration('60');
    setMeetTopic(`Mentorship Session with ${item.studentName}`);
    setMeetModalOpen(true);
  };

  const handleScheduleMeet = async () => {
    if (!meetTarget || !meetDate || !meetTime) {
      toast.error('Please fill in date and time.');
      return;
    }
    setMeetLoading(true);
    try {
      await scheduleMeet(meetTarget.id, {
        date: meetDate,
        time: meetTime,
        duration: Number(meetDuration),
        topic: meetTopic,
      });
      toast.success('Google Meet scheduled! The student will receive an email invite.');
      setMeetModalOpen(false);
      await load();
    } catch (error) {
      toast.error((error as Error).message || 'Failed to schedule meeting');
    } finally {
      setMeetLoading(false);
    }
  };

  const role = String(user?.role || '').toLowerCase();
  const canActAsAlumni = role === 'alumni' || role === 'admin' || role === 'hod';
  const canActAsStudent = role === 'student';

  return (
    <div className="min-h-screen w-full px-4 py-6 sm:px-6 md:px-8" style={{ backgroundColor: '#fbf4ea' }}>
      <div className="mx-auto max-w-[1400px]">
        <Card className="overflow-hidden rounded-[1.5rem] border border-gray-100 bg-white shadow-sm">
          <CardHeader className="border-b border-gray-100 bg-gray-50/30">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-[#8b0000]">
                  <Handshake className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <CardTitle className="text-xl font-black text-[#5f2d1d]">Mentorship Requests</CardTitle>
                  <CardDescription className="text-sm text-gray-500">
                    Review requests, update the lifecycle, and keep students informed with response notes.
                  </CardDescription>
                </div>
              </div>

              <div className="w-full lg:w-56">
                <Select value={status} onValueChange={(value) => setStatus(value as (typeof statusOptions)[number])}>
                  <SelectTrigger className={filterTriggerClass}>
                    <SelectValue placeholder="Filter by status" />
                  </SelectTrigger>
                  <SelectContent>
                    {statusOptions.map((option) => (
                      <SelectItem key={option} value={option}>
                        {option === 'all' ? 'All statuses' : formatStatus(option)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-5 sm:p-6">
            {loading && (
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {[0, 1, 2, 3].map((item) => (
                  <RequestSkeleton key={item} />
                ))}
              </div>
            )}

            {!loading && rows.length === 0 && (
              <Card className="overflow-hidden rounded-[1.5rem] border border-dashed border-gray-200 bg-gray-50/50 shadow-none">
                <CardContent className="py-12 text-center">
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#a46a54]">No Requests</p>
                  <p className="mt-3 text-base font-medium text-[#5f2d1d]">No mentorship requests found.</p>
                  <p className="mt-2 text-sm text-gray-500">Try switching the status filter or wait for new requests.</p>
                </CardContent>
              </Card>
            )}

            {!loading && rows.length > 0 && (
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {rows.map((item) => {
                const isPending = item.status === 'pending';
                const createdAt = formatDateTime(item.createdAt);
                const respondedAt = formatDateTime(item.respondedAt);
                const sc = getStatusConfig(item.status);

                return (
                  <div
                    key={item.id}
                    className={`group relative overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition-all hover:shadow-md border-l-4 ${sc.accent}`}
                  >
                    {/* Header */}
                    <div className="flex flex-col gap-4 p-5 pb-0 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3.5">
                        <Avatar className="h-11 w-11 rounded-xl border-2 border-gray-100 shadow-sm">
                          <AvatarFallback className="rounded-xl bg-gradient-to-br from-[#8b0000] to-[#c0392b] text-sm font-black text-white">
                            {getInitials(item.studentName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[15px] font-extrabold text-gray-900 truncate">{item.studentName}</span>
                            <Send className="h-3 w-3 text-gray-300 rotate-[-30deg] flex-shrink-0" />
                            <span className="text-[15px] font-extrabold text-gray-900 truncate">{item.alumniName}</span>
                          </div>
                          <p className="mt-0.5 text-xs text-gray-400 flex items-center gap-1.5">
                            <CalendarClock className="h-3 w-3" />
                            {createdAt || 'Date not available'}
                          </p>
                        </div>
                      </div>

                      <Badge className={sc.badge}>
                        <span className="flex items-center gap-1.5">
                          <span className={`h-1.5 w-1.5 rounded-full ${sc.dot}`} />
                          {formatStatus(item.status)}
                        </span>
                      </Badge>
                    </div>

                    {/* Message */}
                    <div className="px-5 pt-4">
                      <div className="rounded-xl bg-gray-50 px-4 py-3 border border-gray-100/80">
                        <p className="text-[13px] leading-relaxed text-gray-600 italic">
                          "{item.message || 'No message was added to this request.'}"
                        </p>
                      </div>
                    </div>

                    {/* Response info */}
                    {respondedAt && (
                      <div className="mx-5 mt-3 flex items-center gap-2 text-xs text-gray-400">
                        <UserRound className="h-3 w-3" />
                        <span>Responded {respondedAt}{item.respondedByName ? ` by ${item.respondedByName}` : ''}</span>
                      </div>
                    )}

                    {/* Google Meet link */}
                    {item.meetLink && (
                      <div className="mx-5 mt-3 rounded-lg bg-emerald-50/60 border border-emerald-100 px-4 py-3">
                        <div className="flex items-center justify-between gap-3 flex-wrap">
                          <div>
                            <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                              <Video className="h-3.5 w-3.5" />
                              Google Meet Scheduled
                            </p>
                            <p className="mt-1 text-[13px] text-emerald-800">
                              {item.meetingTopic && <span className="font-medium">{item.meetingTopic} &middot; </span>}
                              {item.scheduledAt ? formatDateTime(item.scheduledAt) : ''}
                              {item.scheduledDurationMinutes ? ` (${item.scheduledDurationMinutes} min)` : ''}
                            </p>
                          </div>
                          <a
                            href={item.meetLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition-colors"
                          >
                            <Video className="h-3.5 w-3.5" />
                            Join Meet
                          </a>
                        </div>
                      </div>
                    )}

                    {/* Schedule Notes (existing) */}
                    {item.scheduleNotes && !scheduleNotes[item.id] && (
                      <div className="mx-5 mt-3 rounded-lg bg-blue-50/60 border border-blue-100 px-3 py-2">
                        <p className="text-xs font-semibold text-blue-600 flex items-center gap-1.5">
                          <MessageSquareText className="h-3 w-3" />
                          Note
                        </p>
                        <p className="mt-0.5 text-[13px] text-blue-800">{item.scheduleNotes}</p>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end sm:justify-between">
                      <div className="flex-1 min-w-0">
                        <Input
                          className="h-10 rounded-xl border-gray-200 bg-gray-50/80 text-[13px] font-medium text-gray-700 placeholder:text-gray-400 focus:border-[#8b0000]/30 focus:ring-[#8b0000]/10"
                          placeholder="Add schedule or response notes..."
                          value={scheduleNotes[item.id] ?? item.scheduleNotes ?? ''}
                          onChange={(e) =>
                            setScheduleNotes((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                        />
                      </div>

                      <div className="flex flex-wrap gap-2 flex-shrink-0">
                        {canActAsAlumni && (
                          <>
                            <Button
                              size="sm"
                              className="h-9 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-40"
                              onClick={() => updateStatus(item.id, 'accepted')}
                              disabled={!isPending}
                            >
                              <Check className="mr-1 h-3.5 w-3.5" />
                              Accept
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-9 rounded-xl border-red-200 bg-red-50 px-4 text-xs font-bold text-red-600 hover:bg-red-100 hover:text-red-700 disabled:opacity-40"
                              onClick={() => updateStatus(item.id, 'rejected')}
                              disabled={!isPending}
                            >
                              <X className="mr-1 h-3.5 w-3.5" />
                              Reject
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-9 rounded-xl border-blue-200 bg-blue-50 px-4 text-xs font-bold text-blue-600 hover:bg-blue-100 hover:text-blue-700 disabled:opacity-40"
                              onClick={() => updateStatus(item.id, 'completed')}
                              disabled={item.status !== 'accepted'}
                            >
                              <CheckCheck className="mr-1 h-3.5 w-3.5" />
                              Complete
                            </Button>
                            {item.status === 'accepted' && !item.meetLink && (
                              <Button
                                size="sm"
                                className="h-9 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
                                onClick={() => openScheduleModal(item)}
                              >
                                <Video className="mr-1 h-3.5 w-3.5" />
                                Schedule Meet
                              </Button>
                            )}
                          </>
                        )}

                        {canActAsStudent && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-9 rounded-xl border-red-200 bg-red-50 px-4 text-xs font-bold text-red-600 hover:bg-red-100 hover:text-red-700 disabled:opacity-40"
                            onClick={() => updateStatus(item.id, 'cancelled')}
                            disabled={!isPending}
                          >
                            <X className="mr-1 h-3.5 w-3.5" />
                            Cancel Request
                          </Button>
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

      {/* Schedule Meet Modal */}
      <Dialog open={meetModalOpen} onOpenChange={setMeetModalOpen}>
        <DialogContent className="rounded-[1.5rem] border border-[#f1d6c6] bg-white p-0 sm:max-w-md">
          <DialogHeader className="border-b border-[#f5e7dd] bg-[linear-gradient(135deg,#fff7f2_0%,#fff1e7_100%)] px-6 py-5 text-left">
            <DialogTitle className="flex items-center gap-2 text-xl font-black tracking-tight text-[#8b0000]">
              <Video className="h-5 w-5" />
              Schedule Google Meet
            </DialogTitle>
            <DialogDescription className="text-sm font-medium text-[#8f5530]">
              {meetTarget ? `Create a meeting with ${meetTarget.studentName}. They will receive a calendar invite via email.` : 'Schedule a meeting.'}
            </DialogDescription>
          </DialogHeader>
          <div className="px-6 py-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-widest text-gray-400">Date</Label>
                <Input
                  type="date"
                  value={meetDate}
                  onChange={(e) => setMeetDate(e.target.value)}
                  className="rounded-xl border-gray-200 bg-gray-50 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-widest text-gray-400">Time</Label>
                <Input
                  type="time"
                  value={meetTime}
                  onChange={(e) => setMeetTime(e.target.value)}
                  className="rounded-xl border-gray-200 bg-gray-50 text-sm"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-widest text-gray-400">Duration</Label>
              <Select value={meetDuration} onValueChange={setMeetDuration}>
                <SelectTrigger className="rounded-xl border-gray-200 bg-gray-50 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="30">30 minutes</SelectItem>
                  <SelectItem value="60">1 hour</SelectItem>
                  <SelectItem value="90">1.5 hours</SelectItem>
                  <SelectItem value="120">2 hours</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-widest text-gray-400">Topic / Agenda</Label>
              <Textarea
                value={meetTopic}
                onChange={(e) => setMeetTopic(e.target.value)}
                placeholder="What will this session cover?"
                className="min-h-[80px] resize-none rounded-xl border-gray-200 bg-gray-50 text-sm"
                maxLength={200}
              />
            </div>
          </div>
          <DialogFooter className="border-t border-[#f5e7dd] px-6 py-4">
            <Button variant="outline" className="rounded-xl border-[#e3c7ba]" onClick={() => setMeetModalOpen(false)}>
              Cancel
            </Button>
            <Button
              className="rounded-xl bg-emerald-600 hover:bg-emerald-700"
              onClick={handleScheduleMeet}
              disabled={meetLoading || !meetDate || !meetTime}
            >
              {meetLoading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Video className="mr-1.5 h-4 w-4" />}
              {meetLoading ? 'Scheduling...' : 'Schedule Meet'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AlumniMentorship;
