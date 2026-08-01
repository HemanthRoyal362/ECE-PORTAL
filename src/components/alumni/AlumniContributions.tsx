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
  createAlumniContribution,
  fetchAlumniContributions,
  type AlumniContribution,
} from '@/lib/alumniApi';
import { Network, ShieldCheck, Sparkles } from 'lucide-react';
import {
  ALUMNI_THEME,
  alumniFieldLabelClass,
  alumniInputClass,
  alumniPageClass,
  alumniSelectTriggerClass,
  alumniTextareaClass,
} from '@/components/alumni/alumniTheme';
import { formatISTDateTime } from '@/utils/date';

const contributionTypeOptions = [
  'guest_lecture',
  'project_support',
  'internship_support',
  'webinar',
  'career_guidance',
  'other',
] as const;

const statusOptions = ['active', 'completed', 'inactive'] as const;

const formatLabel = (value: string) =>
  value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());

const statusBadgeClass = (value: string) => {
  switch (value) {
    case 'completed':
      return 'border border-[#d7e9d9] bg-[#f3fcf4] text-[#1f6b36]';
    case 'inactive':
      return 'border border-[#f2d1d1] bg-[#fff1f1] text-[#9d2020]';
    default:
      return 'border border-[#ead6c8] bg-[#fff6f1] text-[#8b0000]';
  }
};

const ContributionSkeleton: React.FC = () => (
  <div className="rounded-[1.25rem] border border-[#f0dfd5] bg-[#fffaf7] p-4 shadow-[0_10px_24px_rgba(91,32,21,0.04)]">
    <Skeleton className="h-5 w-48 bg-[#f3e4db]" />
    <Skeleton className="mt-3 h-4 w-full bg-[#fbf1ec]" />
    <Skeleton className="mt-2 h-4 w-2/3 bg-[#fbf1ec]" />
  </div>
);

const AlumniContributions: React.FC = () => {
  const { user } = useAuth();
  const role = String(user?.role || '').toLowerCase();
  const isAlumni = role === 'alumni';
  const [rows, setRows] = useState<AlumniContribution[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    contributionType: 'guest_lecture',
    title: '',
    description: '',
    status: 'active',
  });

  const load = async () => {
    setLoading(true);
    try {
      const payload = await fetchAlumniContributions();
      setRows(Array.isArray(payload) ? payload : []);
    } catch (error) {
      toast.error((error as Error).message || 'Failed to load contributions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async () => {
    if (!form.title || !form.description) {
      toast.error('Title and description are required');
      return;
    }

    setSubmitting(true);
    try {
      await createAlumniContribution(form);
      toast.success('Contribution recorded');
      setForm({
        contributionType: 'guest_lecture',
        title: '',
        description: '',
        status: 'active',
      });
      await load();
    } catch (error) {
      toast.error((error as Error).message || 'Failed to add contribution');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={alumniPageClass} style={{ backgroundColor: ALUMNI_THEME.pageBg }}>
      <section
        className="overflow-hidden rounded-[1.8rem] border"
        style={{
          borderColor: ALUMNI_THEME.cardBorder,
          boxShadow: ALUMNI_THEME.shellShadow,
          background: ALUMNI_THEME.shellSurface,
        }}
      >
        <div className="px-5 py-5 sm:px-6 sm:py-6" style={{ background: ALUMNI_THEME.headerSurface }}>
          <div className="flex flex-col gap-4 rounded-[1.5rem] border border-[#f1d7cb] bg-white/72 px-5 py-5 sm:px-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#ead6cc] bg-white/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#a36e5b]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#8b0000]" />
                Alumni Network
              </div>
              <h1 className="text-2xl font-black tracking-tight text-[#8b0000] sm:text-[2rem]">
                Network / Contributions
              </h1>
              <p className="max-w-3xl text-sm leading-6 sm:text-[15px]" style={{ color: ALUMNI_THEME.subtitle }}>
                Track guest lectures, internship support, webinars, and other alumni contributions in one place.
              </p>
            </div>
          </div>
        </div>
      </section>

      {isAlumni && (
        <Card
          className="overflow-hidden rounded-[1.9rem] border bg-white"
          style={{ borderColor: ALUMNI_THEME.cardBorder, boxShadow: ALUMNI_THEME.strongShadow }}
        >
          <CardHeader className="border-b border-[#f0dfd5]" style={{ background: ALUMNI_THEME.panelSurface }}>
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/80 text-[#8b0000]">
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <CardTitle className="text-xl font-black text-[#8b0000]">Add Contribution</CardTitle>
                <CardDescription className="text-sm text-slate-600">
                  Record the ways you are supporting students, faculty, and the alumni network.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-5 p-5 sm:p-6 md:grid-cols-2">
            <div>
              <Label className={alumniFieldLabelClass}>Contribution Type</Label>
              <Select
                value={form.contributionType}
                onValueChange={(value) => setForm((prev) => ({ ...prev, contributionType: value }))}
              >
                <SelectTrigger className={`mt-2 ${alumniSelectTriggerClass}`}>
                  <SelectValue placeholder="Select contribution type" />
                </SelectTrigger>
                <SelectContent>
                  {contributionTypeOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {formatLabel(option)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className={alumniFieldLabelClass}>Status</Label>
              <Select value={form.status} onValueChange={(value) => setForm((prev) => ({ ...prev, status: value }))}>
                <SelectTrigger className={`mt-2 ${alumniSelectTriggerClass}`}>
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {formatLabel(option)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="md:col-span-2">
              <Label className={alumniFieldLabelClass}>Title</Label>
              <Input
                className={`mt-2 ${alumniInputClass}`}
                placeholder="Contribution title"
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              />
            </div>

            <div className="md:col-span-2">
              <Label className={alumniFieldLabelClass}>Description</Label>
              <Textarea
                rows={4}
                className={`mt-2 ${alumniTextareaClass}`}
                placeholder="Describe the contribution and the support you are offering."
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              />
            </div>

            <div className="md:col-span-2 flex justify-end">
              <Button
                className="bg-[#8b0000] text-white hover:bg-[#760000]"
                onClick={submit}
                disabled={submitting}
              >
                {submitting ? 'Saving...' : 'Add Contribution'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card
        className="overflow-hidden rounded-[1.9rem] border bg-white"
        style={{ borderColor: ALUMNI_THEME.cardBorder, boxShadow: ALUMNI_THEME.strongShadow }}
      >
        <CardHeader className="border-b border-[#f0dfd5]" style={{ background: ALUMNI_THEME.panelSurface }}>
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/80 text-[#8b0000]">
              <Network className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <CardTitle className="text-xl font-black text-[#8b0000]">Contribution Log</CardTitle>
              <CardDescription className="text-sm text-slate-600">
                Review the latest contributions and their current status across the alumni network.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 p-5 sm:p-6">
          {loading && (
            <div className="space-y-3">
              {[0, 1, 2].map((item) => (
                <ContributionSkeleton key={item} />
              ))}
            </div>
          )}

          {!loading && rows.length === 0 && (
            <Card className="overflow-hidden rounded-[1.5rem] border border-dashed border-[#e8d4ce] bg-[#fffaf7] shadow-none">
              <CardContent className="py-12 text-center">
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#a46a54]">
                  No Contributions Yet
                </p>
                <p className="mt-3 text-base font-medium text-[#5f2d1d]">No contributions recorded yet.</p>
                <p className="mt-2 text-sm" style={{ color: ALUMNI_THEME.subtitle }}>
                  Start by logging a guest lecture, internship support, webinar, or project help.
                </p>
              </CardContent>
            </Card>
          )}

          {rows.map((row) => (
            <div
              key={row.id}
              className="rounded-[1.25rem] border border-[#f0dfd5] bg-[#fffaf7] p-4 shadow-[0_10px_24px_rgba(91,32,21,0.04)]"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-2">
                  <p className="text-base font-black text-[#5f2314]">{row.title}</p>
                  <p className="text-sm leading-6" style={{ color: ALUMNI_THEME.subtitle }}>
                    {row.description}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline" className="border-[#ead6cc] bg-[#fffaf6] text-[#7a412e]">
                    {formatLabel(row.contributionType)}
                  </Badge>
                  <Badge className={statusBadgeClass(row.status)}>{formatLabel(row.status)}</Badge>
                </div>
              </div>
              <p className="mt-3 text-xs font-medium" style={{ color: ALUMNI_THEME.subtitle }}>
                {row.alumniName} - {formatISTDateTime(row.createdAt, {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                  hour12: true,
                })}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
};

export default AlumniContributions;
