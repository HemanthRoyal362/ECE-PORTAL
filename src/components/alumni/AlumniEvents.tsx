import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import {
  createAlumniEvent,
  fetchAlumniEvents,
  updateAlumniEvent,
  rsvpAlumniEvent,
  type AlumniEvent,
} from '@/lib/alumniApi';
import { CalendarClock, CalendarDays, Link2, MapPin, Users } from 'lucide-react';
import {
  alumniFieldLabelClass,
  alumniInputClass,
  alumniTextareaClass,
} from '@/components/alumni/alumniTheme';
import { formatISTDateTime } from '@/utils/date';

const eventStatusOptions = ['published', 'draft', 'cancelled'] as const;

const formatStatus = (value: string) =>
  value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());

const formatDateTime = (value?: string | null) => {
  if (!value) return 'Not specified';
  return (
    formatISTDateTime(value, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }) || 'Not specified'
  );
};

const eventSelectTriggerClass =
  'h-10 rounded-xl border-gray-200 bg-gray-50 text-[13px] font-semibold text-gray-700';

const statusBadgeClass = (value: string) => {
  switch (value) {
    case 'published':
      return 'rounded-full border border-[#d7e9d9] bg-[#f3fcf4] px-3 py-1 text-[#1f6b36]';
    case 'draft':
      return 'rounded-full border border-[#d8e7f8] bg-[#eef6ff] px-3 py-1 text-[#275ea3]';
    case 'cancelled':
      return 'rounded-full border border-[#f2d1d1] bg-[#fff1f1] px-3 py-1 text-[#9d2020]';
    default:
      return 'rounded-full border border-[#ead6c8] bg-[#fff6f1] px-3 py-1 text-[#8b0000]';
  }
};

const EventSkeleton: React.FC = () => (
  <div className="rounded-[1.5rem] border border-gray-100 bg-white p-4 shadow-sm sm:p-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="space-y-2">
        <Skeleton className="h-5 w-56 bg-gray-100" />
        <Skeleton className="h-4 w-72 bg-gray-50" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-7 w-20 rounded-full bg-gray-100" />
        <Skeleton className="h-7 w-20 rounded-full bg-gray-100" />
      </div>
    </div>
    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
      {[0, 1, 2].map((item) => (
        <Skeleton key={item} className="h-16 rounded-2xl bg-gray-50" />
      ))}
    </div>
    <div className="mt-4 flex flex-wrap gap-2">
      {[0, 1, 2].map((item) => (
        <Skeleton key={item} className="h-10 w-28 rounded-xl bg-gray-100" />
      ))}
    </div>
  </div>
);

const AlumniEvents: React.FC = () => {
  const { user } = useAuth();
  const role = String(user?.role || '').toLowerCase();
  const canCreate = role === 'alumni' || role === 'admin' || role === 'hod';
  const canManage = canCreate;
  const [events, setEvents] = useState<AlumniEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    eventType: '',
    eventMode: '',
    eventLocation: '',
    eventLink: '',
    startAt: '',
    endAt: '',
    status: 'published',
  });

  const load = async () => {
    setLoading(true);
    try {
      const payload = await fetchAlumniEvents();
      setEvents(Array.isArray(payload) ? payload : []);
    } catch (error) {
      toast.error((error as Error).message || 'Failed to load events');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submitEvent = async () => {
    if (!form.title || !form.description || !form.startAt) {
      toast.error('Title, description and start date-time are required');
      return;
    }
    setSubmitting(true);
    try {
      await createAlumniEvent({
        ...form,
        endAt: form.endAt || undefined,
      });
      toast.success('Event created');
      setForm({
        title: '',
        description: '',
        eventType: '',
        eventMode: '',
        eventLocation: '',
        eventLink: '',
        startAt: '',
        endAt: '',
        status: 'published',
      });
      await load();
    } catch (error) {
      toast.error((error as Error).message || 'Failed to create event');
    } finally {
      setSubmitting(false);
    }
  };

  const changeStatus = async (eventId: number, status: string) => {
    try {
      await updateAlumniEvent(eventId, { status });
      toast.success('Event updated');
      await load();
    } catch (error) {
      toast.error((error as Error).message || 'Failed to update event');
    }
  };

  const updateRsvp = async (eventId: number, status: 'going' | 'interested' | 'not_going') => {
    try {
      await rsvpAlumniEvent(eventId, status);
      await load();
    } catch (error) {
      toast.error((error as Error).message || 'Failed to update RSVP');
    }
  };

  return (
    <div className="min-h-screen w-full px-4 py-6 sm:px-6 md:px-8" style={{ backgroundColor: '#fbf4ea' }}>
      <div className="mx-auto max-w-[1400px] space-y-6">

      {canCreate && (
        <Card className="overflow-hidden rounded-[1.5rem] border border-gray-100 bg-white shadow-sm">
          <CardHeader className="border-b border-gray-100 bg-gray-50/30">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-[#8b0000]">
                <CalendarDays className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <CardTitle className="text-xl font-black text-[#5f2d1d]">Create Event</CardTitle>
                <CardDescription className="text-sm text-gray-500">
                  Publish alumni sessions with the right format, schedule, and RSVP availability.
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="grid grid-cols-1 gap-5 p-5 sm:p-6 md:grid-cols-2">
            <div>
              <Label className={alumniFieldLabelClass}>Title</Label>
              <Input
                className={`mt-2 ${alumniInputClass}`}
                placeholder="Event title"
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              />
            </div>
            <div>
              <Label className={alumniFieldLabelClass}>Event Type</Label>
              <Input
                className={`mt-2 ${alumniInputClass}`}
                placeholder="Webinar / Guest Talk / Networking"
                value={form.eventType}
                onChange={(e) => setForm((prev) => ({ ...prev, eventType: e.target.value }))}
              />
            </div>
            <div>
              <Label className={alumniFieldLabelClass}>Mode</Label>
              <Input
                className={`mt-2 ${alumniInputClass}`}
                placeholder="Online / Offline / Hybrid"
                value={form.eventMode}
                onChange={(e) => setForm((prev) => ({ ...prev, eventMode: e.target.value }))}
              />
            </div>
            <div>
              <Label className={alumniFieldLabelClass}>Location</Label>
              <Input
                className={`mt-2 ${alumniInputClass}`}
                placeholder="Auditorium / Online / Campus"
                value={form.eventLocation}
                onChange={(e) => setForm((prev) => ({ ...prev, eventLocation: e.target.value }))}
              />
            </div>
            <div>
              <Label className={alumniFieldLabelClass}>Meeting Link</Label>
              <Input
                className={`mt-2 ${alumniInputClass}`}
                placeholder="https://..."
                value={form.eventLink}
                onChange={(e) => setForm((prev) => ({ ...prev, eventLink: e.target.value }))}
              />
            </div>
            <div>
              <Label className={alumniFieldLabelClass}>Status</Label>
              <Select value={form.status} onValueChange={(value) => setForm((prev) => ({ ...prev, status: value }))}>
                <SelectTrigger className={`mt-2 ${eventSelectTriggerClass}`}>
                  <SelectValue placeholder="Event status" />
                </SelectTrigger>
                <SelectContent>
                  {eventStatusOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {formatStatus(option)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className={alumniFieldLabelClass}>Start Date & Time</Label>
              <Input
                type="datetime-local"
                className={`mt-2 ${alumniInputClass}`}
                value={form.startAt}
                onChange={(e) => setForm((prev) => ({ ...prev, startAt: e.target.value }))}
              />
            </div>
            <div>
              <Label className={alumniFieldLabelClass}>End Date & Time</Label>
              <Input
                type="datetime-local"
                className={`mt-2 ${alumniInputClass}`}
                value={form.endAt}
                onChange={(e) => setForm((prev) => ({ ...prev, endAt: e.target.value }))}
              />
            </div>
            <div className="md:col-span-2">
              <Label className={alumniFieldLabelClass}>Description</Label>
              <Textarea
                className={`mt-2 ${alumniTextareaClass}`}
                rows={4}
                placeholder="Describe the session, speakers, agenda, and who should attend"
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              />
            </div>
            <div className="md:col-span-2 flex flex-col gap-3 sm:flex-row sm:justify-end">
              <Button
                onClick={submitEvent}
                disabled={submitting}
                className="h-11 w-full rounded-xl bg-[#8b0000] px-6 text-white shadow-[0_14px_30px_rgba(91,32,21,0.14)] hover:bg-[#760000] sm:w-auto"
              >
                {submitting ? 'Creating...' : 'Create Event'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="overflow-hidden rounded-[1.5rem] border border-gray-100 bg-white shadow-sm">
        <CardHeader className="border-b border-gray-100 bg-gray-50/30">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-[#8b0000]">
              <Users className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <CardTitle className="text-xl font-black text-[#5f2d1d]">Events List</CardTitle>
              <CardDescription className="text-sm text-gray-500">
                Review event status, attendee interest, and update RSVP visibility with the same workflow.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 p-5 sm:p-6">
          {loading && (
            <div className="space-y-4">
              {[0, 1, 2].map((item) => (
                <EventSkeleton key={item} />
              ))}
            </div>
          )}

          {!loading && events.length === 0 && (
            <Card className="overflow-hidden rounded-[1.5rem] border border-dashed border-gray-200 bg-gray-50/50 shadow-none">
              <CardContent className="py-12 text-center">
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#a46a54]">No Events Yet</p>
                <p className="mt-3 text-base font-medium text-[#5f2d1d]">No events found.</p>
                <p className="mt-2 text-sm text-gray-500">Create an event to start engaging alumni and students.</p>
              </CardContent>
            </Card>
          )}

          {!loading &&
            events.map((event) => (
              <div
                key={event.id}
                className="rounded-[1.5rem] border border-gray-100 bg-white p-4 shadow-sm sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-lg font-black text-[#5f2314]">{event.title}</p>
                      <Badge className={statusBadgeClass(event.status)}>{formatStatus(event.status)}</Badge>
                      <Badge className="rounded-full border border-[#ead6cc] bg-[#fffaf6] px-3 py-1 text-[#7a412e]">
                        {event.goingCount} going
                      </Badge>
                    </div>
                    <p className="text-sm leading-6 text-gray-600">{event.description}</p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border border-gray-100 bg-gray-50/50 px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a17564]">Starts</p>
                    <p className="mt-2 flex items-center gap-2 font-medium text-[#5f2d1d]">
                      <CalendarClock className="h-4 w-4 text-[#8b0000]" />
                      {formatDateTime(event.startAt)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-gray-100 bg-gray-50/50 px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a17564]">Ends</p>
                    <p className="mt-2 flex items-center gap-2 font-medium text-[#5f2d1d]">
                      <CalendarClock className="h-4 w-4 text-[#8b0000]" />
                      {event.endAt ? formatDateTime(event.endAt) : 'Not specified'}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-gray-100 bg-gray-50/50 px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a17564]">Mode / Location</p>
                    <p className="mt-2 flex items-center gap-2 font-medium text-[#5f2d1d]">
                      <MapPin className="h-4 w-4 text-[#8b0000]" />
                      {event.eventMode || 'Not specified'}
                      {event.eventLocation ? ` • ${event.eventLocation}` : ''}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-gray-100 bg-gray-50/50 px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a17564]">Event Link</p>
                    <p className="mt-2 flex items-center gap-2 font-medium text-[#5f2d1d]">
                      <Link2 className="h-4 w-4 text-[#8b0000]" />
                      {event.eventLink ? 'Link added' : 'No link'}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant={event.myRsvpStatus === 'going' ? 'default' : 'outline'}
                    className={
                      event.myRsvpStatus === 'going'
                        ? 'h-10 rounded-xl bg-[#8b0000] px-4 text-white hover:bg-[#760000]'
                        : 'h-10 rounded-xl border-[#d9b29f] bg-[#fffaf6] px-4 text-[#8b0000] hover:bg-[#fff1eb] hover:text-[#8b0000]'
                    }
                    onClick={() => updateRsvp(event.id, 'going')}
                  >
                    Going
                  </Button>
                  <Button
                    size="sm"
                    variant={event.myRsvpStatus === 'interested' ? 'default' : 'outline'}
                    className={
                      event.myRsvpStatus === 'interested'
                        ? 'h-10 rounded-xl bg-[#8b0000] px-4 text-white hover:bg-[#760000]'
                        : 'h-10 rounded-xl border-[#d9b29f] bg-[#fffaf6] px-4 text-[#8b0000] hover:bg-[#fff1eb] hover:text-[#8b0000]'
                    }
                    onClick={() => updateRsvp(event.id, 'interested')}
                  >
                    Interested
                  </Button>
                  <Button
                    size="sm"
                    variant={event.myRsvpStatus === 'not_going' ? 'default' : 'outline'}
                    className={
                      event.myRsvpStatus === 'not_going'
                        ? 'h-10 rounded-xl bg-[#8b0000] px-4 text-white hover:bg-[#760000]'
                        : 'h-10 rounded-xl border-[#d9b29f] bg-[#fffaf6] px-4 text-[#8b0000] hover:bg-[#fff1eb] hover:text-[#8b0000]'
                    }
                    onClick={() => updateRsvp(event.id, 'not_going')}
                  >
                    Not Going
                  </Button>

                  {canManage && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-10 rounded-xl border-[#d7e9d9] bg-[#f3fcf4] px-4 text-[#1f6b36] hover:bg-[#eaf8ed] hover:text-[#1f6b36]"
                        onClick={() => changeStatus(event.id, 'published')}
                      >
                        Publish
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-10 rounded-xl border-[#d8e7f8] bg-[#eef6ff] px-4 text-[#275ea3] hover:bg-[#e5f2ff] hover:text-[#275ea3]"
                        onClick={() => changeStatus(event.id, 'draft')}
                      >
                        Draft
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-10 rounded-xl border-[#f2d1d1] bg-[#fff1f1] px-4 text-[#9d2020] hover:bg-[#ffe8e8] hover:text-[#9d2020]"
                        onClick={() => changeStatus(event.id, 'cancelled')}
                      >
                        Cancel
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
        </CardContent>
      </Card>
      </div>
    </div>
  );
};

export default AlumniEvents;
