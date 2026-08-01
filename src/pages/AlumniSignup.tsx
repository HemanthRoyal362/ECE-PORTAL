import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { createPublicAlumniJoinRequest } from '@/lib/alumniApi';
import Logo from '../Assets/rgukt.jpeg';

type AlumniSignupForm = {
  name: string;
  email: string;
  graduationYear: string;
  department: string;
  rollOrIdNumber: string;
  currentCompany: string;
  currentPosition: string;
  location: string;
  linkedinUrl: string;
  note: string;
};

const initialForm: AlumniSignupForm = {
  name: '',
  email: '',
  graduationYear: '',
  department: 'ECE',
  rollOrIdNumber: '',
  currentCompany: '',
  currentPosition: '',
  location: '',
  linkedinUrl: '',
  note: '',
};

const AlumniSignup: React.FC = () => {
  const [form, setForm] = useState<AlumniSignupForm>(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const updateField = <K extends keyof AlumniSignupForm>(key: K, value: AlumniSignupForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    setSubmitting(true);
    try {
      await createPublicAlumniJoinRequest({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        graduationYear: form.graduationYear.trim(),
        department: form.department.trim(),
        rollOrIdNumber: form.rollOrIdNumber.trim(),
        currentCompany: form.currentCompany.trim(),
        currentPosition: form.currentPosition.trim(),
        location: form.location.trim(),
        linkedinUrl: form.linkedinUrl.trim(),
        note: form.note.trim(),
      });

      setSubmitted(true);
      setForm(initialForm);
      toast.success('Your alumni signup request has been submitted and is awaiting Admin/HOD approval.');
    } catch (error) {
      toast.error((error as Error).message || 'Failed to submit alumni signup request');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(153,0,0,0.08),_transparent_38%),linear-gradient(180deg,_#fffdf8_0%,_#fff6ee_100%)] text-slate-900">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-8 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-4 rounded-3xl border border-[#ead9cf] bg-white/90 px-5 py-4 shadow-[0_20px_60px_rgba(108,24,24,0.08)] backdrop-blur sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <img src={Logo} alt="RGUKT Logo" className="h-12 w-12 rounded-xl object-cover" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#b56a47]">ECE Alumni Network</p>
              <h1 className="text-2xl font-black tracking-tight text-[#8b0000] sm:text-3xl">Alumni Sign Up</h1>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/"
              className="rounded-xl border border-[#d9c4bb] px-4 py-2 text-sm font-semibold text-[#7a2b14] transition hover:bg-[#fff5ef]"
            >
              Back to Home
            </Link>
            <Link
              to="/login"
              className="rounded-xl bg-[#a10000] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#860000]"
            >
              Login
            </Link>
          </div>
        </header>

        <div className="grid gap-8 lg:grid-cols-[1.05fr_1.25fr]">
          <section className="rounded-[2rem] border border-[#ead9cf] bg-[#7f0000] px-6 py-8 text-white shadow-[0_30px_80px_rgba(127,0,0,0.22)] sm:px-8">
            <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#ffd3bf]">Request Access</p>
            <h2 className="mt-4 text-3xl font-black leading-tight sm:text-4xl">
              Join the ECE alumni network and reconnect with the department.
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-7 text-[#ffe9de] sm:text-base">
              Submit your alumni account request to join the ECE alumni network. Once your request is approved,
              you can activate your account and start using alumni features inside the portal.
            </p>

            <div className="mt-8 grid gap-4">
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4">
                <p className="text-sm font-bold text-white">What can you do with an alumni account</p>
                <p className="mt-1 text-sm text-[#ffe9de]">
                  Create your alumni profile, stay connected with the department, explore alumni events, share
                  opportunities, and support students through mentorship and referrals.
                </p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4">
                <p className="text-sm font-bold text-white">What happens next</p>
                <p className="mt-1 text-sm text-[#ffe9de]">
                  After you submit this request, the department will verify your alumni details. Once approved,
                  you will receive an email and can use Forgot Password with the same email address to set your
                  password and log in.
                </p>
              </div>
            </div>
          </section>

          <Card className="overflow-hidden rounded-[2rem] border-[#ead9cf] bg-white/95 shadow-[0_30px_90px_rgba(83,35,18,0.12)]">
            <CardHeader className="border-b border-[#f0dfd5] bg-[linear-gradient(135deg,rgba(161,0,0,0.06),rgba(181,106,71,0.08))]">
              <CardTitle className="text-2xl font-black text-[#8b0000]">Submit Alumni Account Request</CardTitle>
              <CardDescription className="text-sm text-slate-600">
                Fill the form exactly with the email you will use later for login.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 sm:p-8">
              {submitted ? (
                <div className="rounded-3xl border border-[#d7e9d9] bg-[#f3fcf4] p-6 text-left">
                  <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#2d7d46]">Request Submitted</p>
                  <h3 className="mt-2 text-2xl font-black text-[#174d2a]">Awaiting HOD approval</h3>
                  <p className="mt-3 text-sm leading-7 text-[#355942]">
                    Your alumni signup request has been submitted and is awaiting Admin/HOD approval. After approval, use
                    the same email on the portal `Forgot Password` page to create your password and then log in.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <Button
                      type="button"
                      onClick={() => setSubmitted(false)}
                      className="bg-[#a10000] text-white hover:bg-[#860000]"
                    >
                      Submit Another Request
                    </Button>
                    <Button asChild type="button" variant="outline">
                      <Link to="/login">Go to Login</Link>
                    </Button>
                  </div>
                </div>
              ) : (
                <form className="grid gap-5" onSubmit={handleSubmit}>
                  <div className="grid gap-5 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="alumni-name">Full Name</Label>
                      <Input
                        id="alumni-name"
                        value={form.name}
                        onChange={(event) => updateField('name', event.target.value)}
                        placeholder="Enter your full name"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="alumni-email">Email</Label>
                      <Input
                        id="alumni-email"
                        type="email"
                        value={form.email}
                        onChange={(event) => updateField('email', event.target.value)}
                        placeholder="Enter your email"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="alumni-year">Graduation Year</Label>
                      <Input
                        id="alumni-year"
                        type="number"
                        min="2000"
                        max="2100"
                        value={form.graduationYear}
                        onChange={(event) => updateField('graduationYear', event.target.value)}
                        placeholder="e.g. 2024"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="alumni-department">Department</Label>
                      <Input
                        id="alumni-department"
                        value={form.department}
                        onChange={(event) => updateField('department', event.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="alumni-id">Roll Number / ID Number</Label>
                      <Input
                        id="alumni-id"
                        value={form.rollOrIdNumber}
                        onChange={(event) => updateField('rollOrIdNumber', event.target.value)}
                        placeholder="Enter your roll number or ID number"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="alumni-location">Current Location</Label>
                      <Input
                        id="alumni-location"
                        value={form.location}
                        onChange={(event) => updateField('location', event.target.value)}
                        placeholder="City / State / Country"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="alumni-company">Current Company</Label>
                      <Input
                        id="alumni-company"
                        value={form.currentCompany}
                        onChange={(event) => updateField('currentCompany', event.target.value)}
                        placeholder="Company name"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="alumni-position">Current Position</Label>
                      <Input
                        id="alumni-position"
                        value={form.currentPosition}
                        onChange={(event) => updateField('currentPosition', event.target.value)}
                        placeholder="Current role"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="alumni-linkedin">LinkedIn Profile</Label>
                    <Input
                      id="alumni-linkedin"
                      value={form.linkedinUrl}
                      onChange={(event) => updateField('linkedinUrl', event.target.value)}
                      placeholder="https://linkedin.com/in/..."
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="alumni-note">Note to HOD</Label>
                    <Textarea
                      id="alumni-note"
                      value={form.note}
                      onChange={(event) => updateField('note', event.target.value)}
                      placeholder="Optional note about your graduation, current work, or Greeting message to HOD"
                      rows={4}
                    />
                  </div>

                  <div className="flex flex-col gap-3 border-t border-[#f0dfd5] pt-5 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm leading-6 text-slate-500">
                      By submitting, you confirm the details are correct and belong to you.
                    </p>
                    <Button
                      type="submit"
                      disabled={submitting}
                      className="min-w-40 bg-[#a10000] text-white hover:bg-[#860000]"
                    >
                      {submitting ? 'Submitting...' : 'Submit Request'}
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default AlumniSignup;
