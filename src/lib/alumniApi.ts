const apiBase = import.meta.env.VITE_API_URL || '/api';

export interface AlumniDirectoryItem {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  profileImage?: string | null;
  graduationYear?: number | null;
  department?: string | null;
  company?: string | null;
  position?: string | null;
  location?: string | null;
  bio?: string | null;
  linkedin?: string | null;
  github?: string | null;
  website?: string | null;
  skills: string[];
  domains: string[];
  yearsExperience?: number | null;
  isAvailableForMentoring: boolean;
  verificationStatus: string;
  profileVisibility: string;
  contactVisibility: string;
  allowEmail: boolean;
  allowPhone: boolean;
}

export interface AlumniEducationEntry {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startMonth?: string | null;
  startYear?: number | null;
  endMonth?: string | null;
  endYear?: number | null;
  isCurrentlyStudying?: boolean;
  grade?: string | null;
}

export interface AlumniExperienceEntry {
  id: string;
  title: string;
  employmentType: string;
  company: string;
  isCurrentRole?: boolean;
  startMonth?: string | null;
  startYear?: number | null;
  endMonth?: string | null;
  endYear?: number | null;
  location?: string | null;
  locationType?: string | null;
  description?: string | null;
}

export interface AlumniAchievementEntry {
  id: string;
  type: string;
  title: string;
  organization?: string | null;
  year?: number | null;
  link?: string | null;
  description?: string | null;
}

export interface AlumniProfile extends AlumniDirectoryItem {
  fieldOfStudy?: string | null;
  achievements: string[];
  workExperience: string[];
  education: string[];
  educationEntries: AlumniEducationEntry[];
  experienceEntries: AlumniExperienceEntry[];
  achievementEntries: AlumniAchievementEntry[];
}

export interface AlumniSummary {
  jobsCount: number;
  referralRequestsCount: number;
  mentorshipRequestsCount: number;
  eventsCount: number;
  contributionsCount: number;
}

export interface MentorshipRequest {
  id: number;
  studentId: number;
  studentName: string;
  studentEmail: string;
  alumniId: number;
  alumniName: string;
  alumniEmail: string;
  message?: string | null;
  status: string;
  scheduleNotes?: string | null;
  respondedBy?: number | null;
  respondedByName?: string | null;
  respondedAt?: string | null;
  createdAt: string;
  meetLink?: string | null;
  calendarEventId?: string | null;
  scheduledAt?: string | null;
  scheduledDurationMinutes?: number | null;
  meetingTopic?: string | null;
}

export interface AlumniJob {
  id: number;
  alumniId: number;
  alumniName: string;
  title: string;
  company: string;
  location?: string | null;
  jobType?: string | null;
  experienceLevel?: string | null;
  description: string;
  applyUrl?: string | null;
  referralOpen: boolean;
  status: string;
  closesAt?: string | null;
  referralRequestCount: number;
  createdAt: string;
}

export interface ReferralRequest {
  id: number;
  jobId: number;
  jobTitle: string;
  jobCompany: string;
  studentId: number;
  studentName: string;
  studentEmail: string;
  alumniId: number;
  alumniName: string;
  alumniEmail: string;
  resumeUrl?: string | null;
  note?: string | null;
  status: string;
  responseNote?: string | null;
  respondedBy?: number | null;
  respondedByName?: string | null;
  respondedAt?: string | null;
  createdAt: string;
}

export interface AlumniEvent {
  id: number;
  createdBy: number;
  creatorName: string;
  title: string;
  description: string;
  eventType?: string | null;
  eventMode?: string | null;
  eventLocation?: string | null;
  eventLink?: string | null;
  startAt: string;
  endAt?: string | null;
  status: string;
  myRsvpStatus?: string;
  goingCount: number;
  createdAt: string;
}

export interface AlumniContribution {
  id: number;
  alumniId: number;
  alumniName: string;
  contributionType: string;
  title: string;
  description: string;
  status: string;
  createdAt: string;
}

export interface AlumniJoinRequest {
  id: number;
  name: string;
  email: string;
  graduationYear: number;
  department: string;
  rollOrIdNumber: string;
  currentCompany?: string | null;
  currentPosition?: string | null;
  location?: string | null;
  linkedinUrl?: string | null;
  note?: string | null;
  proofKey?: string | null;
  proofName?: string | null;
  proofType?: string | null;
  proofUrl?: string | null;
  matchedUserId?: number | null;
  matchedUserName?: string | null;
  status: string;
  reviewedBy?: number | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  reviewNotes?: string | null;
  createdAt: string;
}

export interface PublicAlumniJoinRequestPayload {
  name: string;
  email: string;
  graduationYear: string | number;
  department: string;
  rollOrIdNumber: string;
  currentCompany?: string;
  currentPosition?: string;
  location?: string;
  linkedinUrl?: string;
  note?: string;
  proof?: File;
}

function getAuthHeaders(contentType = true) {
  const token = localStorage.getItem('token') || '';
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (contentType) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, options);
  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json().catch(() => ({}))
    : null;

  if (!response.ok) {
    const message = (payload && (payload.error || payload.message)) || `Request failed (${response.status})`;
    throw new Error(message);
  }

  return payload as T;
}

export async function fetchAlumniSummary() {
  return request<AlumniSummary>('/alumni/summary', {
    headers: getAuthHeaders(false),
  });
}

export async function fetchAlumniDirectory(params?: {
  search?: string;
  graduationYear?: string | number;
  mentoringOnly?: boolean;
}) {
  const query = new URLSearchParams();
  if (params?.search) query.set('search', params.search);
  if (params?.graduationYear) query.set('graduationYear', String(params.graduationYear));
  if (params?.mentoringOnly) query.set('mentoringOnly', 'true');
  const suffix = query.toString() ? `?${query.toString()}` : '';

  return request<AlumniDirectoryItem[]>(`/alumni/directory${suffix}`, {
    headers: getAuthHeaders(false),
  });
}

export async function fetchAlumniProfile(id: number) {
  return request<AlumniProfile>(`/alumni/${id}`, {
    headers: getAuthHeaders(false),
  });
}

export async function updateMyAlumniProfile(payload: Record<string, unknown>) {
  return request<{ message: string; verificationStatus: string }>('/alumni/profile', {
    method: 'PUT',
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
  });
}

export async function createMentorshipRequest(payload: { alumniId: number; message?: string }) {
  return request<{ id: number; status: string; message: string }>('/alumni/mentorship-requests', {
    method: 'POST',
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
  });
}

export async function fetchMentorshipRequests(status?: string) {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  return request<MentorshipRequest[]>(`/alumni/mentorship-requests${query}`, {
    headers: getAuthHeaders(false),
  });
}

export async function updateMentorshipRequest(id: number, payload: { status: string; scheduleNotes?: string }) {
  return request<{ message: string; status: string }>(`/alumni/mentorship-requests/${id}`, {
    method: 'PATCH',
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
  });
}

// Google Calendar / Meet integration
export async function getGoogleConnectionStatus() {
  return request<{ connected: boolean; googleEmail?: string }>('/alumni/google/status', {
    headers: getAuthHeaders(false),
  });
}

export async function getGoogleConnectUrl() {
  return request<{ url: string }>('/alumni/google/connect', {
    headers: getAuthHeaders(false),
  });
}

export async function disconnectGoogle() {
  return request<{ message: string }>('/alumni/google/disconnect', {
    method: 'DELETE',
    headers: getAuthHeaders(false),
  });
}

export async function scheduleMeet(requestId: number, payload: { date: string; time: string; duration: number; topic: string }) {
  return request<{ message: string; meetLink: string; scheduledAt: string }>(`/alumni/mentorship-requests/${requestId}/schedule-meet`, {
    method: 'POST',
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
  });
}

export async function createAlumniJob(payload: Record<string, unknown>) {
  return request<{ id: number; message: string }>('/alumni/jobs', {
    method: 'POST',
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
  });
}

export async function fetchAlumniJobs(params?: { status?: string; search?: string }) {
  const query = new URLSearchParams();
  if (params?.status) query.set('status', params.status);
  if (params?.search) query.set('search', params.search);
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return request<AlumniJob[]>(`/alumni/jobs${suffix}`, {
    headers: getAuthHeaders(false),
  });
}

export async function updateAlumniJob(id: number, payload: Record<string, unknown>) {
  return request<{ message: string }>(`/alumni/jobs/${id}`, {
    method: 'PATCH',
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
  });
}

export async function createReferralRequest(jobId: number, payload: { note?: string; resumeUrl?: string }) {
  return request<{ id: number; status: string }>(`/alumni/jobs/${jobId}/referral-requests`, {
    method: 'POST',
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
  });
}

export async function fetchReferralRequests(status?: string) {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  return request<ReferralRequest[]>(`/alumni/referral-requests${query}`, {
    headers: getAuthHeaders(false),
  });
}

export async function updateReferralRequest(id: number, payload: { status: string; responseNote?: string }) {
  return request<{ message: string; status: string }>(`/alumni/referral-requests/${id}`, {
    method: 'PATCH',
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
  });
}

export async function createAlumniEvent(payload: Record<string, unknown>) {
  return request<{ id: number; message: string }>('/alumni/events', {
    method: 'POST',
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
  });
}

export async function fetchAlumniEvents(status?: string) {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  return request<AlumniEvent[]>(`/alumni/events${query}`, {
    headers: getAuthHeaders(false),
  });
}

export async function updateAlumniEvent(id: number, payload: Record<string, unknown>) {
  return request<{ message: string }>(`/alumni/events/${id}`, {
    method: 'PATCH',
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
  });
}

export async function rsvpAlumniEvent(id: number, status: 'going' | 'interested' | 'not_going') {
  return request<{ message: string; status: string }>(`/alumni/events/${id}/rsvp`, {
    method: 'POST',
    headers: getAuthHeaders(true),
    body: JSON.stringify({ status }),
  });
}

export async function createAlumniContribution(payload: Record<string, unknown>) {
  return request<{ id: number; message: string }>('/alumni/contributions', {
    method: 'POST',
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
  });
}

export async function fetchAlumniContributions(status?: string) {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  return request<AlumniContribution[]>(`/alumni/contributions${query}`, {
    headers: getAuthHeaders(false),
  });
}

export async function fetchAlumniJoinRequests(status?: string) {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  return request<AlumniJoinRequest[]>(`/alumni/join-requests${query}`, {
    headers: getAuthHeaders(false),
  });
}

export async function reviewAlumniJoinRequest(
  id: number,
  payload: { status: 'approved' | 'rejected'; reviewNotes?: string }
) {
  return request<{ message: string; status: string; userId?: number }>(`/alumni/join-requests/${id}`, {
    method: 'PATCH',
    headers: getAuthHeaders(true),
    body: JSON.stringify(payload),
  });
}

export async function createPublicAlumniJoinRequest(payload: PublicAlumniJoinRequestPayload) {
  const formData = new FormData();
  formData.append('name', payload.name);
  formData.append('email', payload.email);
  formData.append('graduationYear', String(payload.graduationYear));
  formData.append('department', payload.department);
  formData.append('rollOrIdNumber', payload.rollOrIdNumber);
  if (payload.currentCompany) formData.append('currentCompany', payload.currentCompany);
  if (payload.currentPosition) formData.append('currentPosition', payload.currentPosition);
  if (payload.location) formData.append('location', payload.location);
  if (payload.linkedinUrl) formData.append('linkedinUrl', payload.linkedinUrl);
  if (payload.note) formData.append('note', payload.note);
  if (payload.proof) formData.append('proof', payload.proof);

  const response = await fetch(`${apiBase}/alumni/join-requests`, {
    method: 'POST',
    body: formData,
  });

  const contentType = response.headers.get('content-type') || '';
  const payloadJson = contentType.includes('application/json')
    ? await response.json().catch(() => ({}))
    : null;

  if (!response.ok) {
    const message = (payloadJson && (payloadJson.error || payloadJson.message)) || `Request failed (${response.status})`;
    throw new Error(message);
  }

  return payloadJson as { id: number; status: string; proofUrl?: string; message: string };
}
