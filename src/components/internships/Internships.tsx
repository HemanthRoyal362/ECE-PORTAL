import React, { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { ChevronDown, ChevronUp } from 'lucide-react';

type InternshipMode = 'remote' | 'onsite';
type InternshipStatus = 'pending' | 'approved' | 'rejected';

interface InternshipRecord {
  id: number;
  studentId: number;
  studentName: string;
  studentEmail: string;
  idNumber: string | null;
  rollNumber: string;
  year: number;
  semester: number;
  section: string;
  company: string;
  role: string;
  startDate: string;
  endDate: string;
  location: string;
  mode: InternshipMode;
  status: InternshipStatus;
  attachmentUrl: string;
  attachmentName: string;
  createdAt: string;
}

interface InternshipsProps {
  embedded?: boolean;
}

const apiBase = import.meta.env.VITE_API_URL || '/api';

const THEME = {
  bgBeige: '#fbf4ea',
  accent: '#8b0000',
  accent2: '#a52a2a',
  accent3: '#b86b2e',
  accent4: '#345b7a',
};

const formatIdNumber = (value?: string | null) => {
  if (!value) return '-';
  const str = String(value);
  if (!str) return '-';
  return str.charAt(0).toUpperCase() + str.slice(1);
};

const formatDateOnly = (value: string) => {
  if (!value) return '-';
  const datePart = value.includes('T') ? value.split('T')[0] : value;
  const parts = datePart.split('-');
  if (parts.length === 3) {
    const [year, month, day] = parts;
    return `${day}-${month}-${year}`;
  }
  return datePart;
};

const Internships: React.FC<InternshipsProps> = ({ embedded = false }) => {
  const { user } = useAuth();
  const isStudent = user?.role === 'student';
  const isAdminOrHod = user?.role === 'admin' || user?.role === 'hod';

  const [company, setCompany] = useState('');
  const [internRole, setInternRole] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [location, setLocation] = useState('');
  const [mode, setMode] = useState<InternshipMode>('remote');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [statusFilter, setStatusFilter] = useState<'all' | InternshipStatus>('all');
  const [records, setRecords] = useState<InternshipRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [expandedMobileId, setExpandedMobileId] = useState<number | null>(null);

  const token = useMemo(() => localStorage.getItem('token') || '', []);
  const columnCount = isStudent ? 8 : 11;

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const qs = statusFilter === 'all' ? '' : `?status=${statusFilter}`;
      const res = await fetch(`${apiBase}/internships${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to fetch internships');
      const data = await res.json();
      setRecords(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to fetch internships');
      setRecords([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [statusFilter]);

  const handleSubmit = async () => {
    if (!company || !internRole || !startDate || !endDate || !location || !mode || !file) {
      toast.error('Please fill all fields and upload the internship file.');
      return;
    }
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('company', company);
      formData.append('role', internRole);
      formData.append('startDate', startDate);
      formData.append('endDate', endDate);
      formData.append('location', location);
      formData.append('mode', mode);
      formData.append('file', file);

      const res = await fetch(`${apiBase}/internships`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to submit internship');
      }
      toast.success('Internship submitted successfully');
      setCompany('');
      setInternRole('');
      setStartDate('');
      setEndDate('');
      setLocation('');
      setMode('remote');
      setFile(null);
      await fetchRecords();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to submit internship');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusUpdate = async (id: number, status: InternshipStatus) => {
    try {
      const res = await fetch(`${apiBase}/internships/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to update status');
      }
      toast.success('Status updated');
      await fetchRecords();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to update status');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await fetch(`${apiBase}/internships/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to delete');
      }
      toast.success('Internship deleted');
      await fetchRecords();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to delete');
    }
  };

  const handleExportApproved = async () => {
    setExporting(true);
    try {
      const endpoint = embedded
        ? `${apiBase}/permissions/export?status=approved`
        : `${apiBase}/internships/export/approved`;
      const res = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to export');
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      const contentDisposition = res.headers.get('content-disposition') || '';
      const filenameMatch = contentDisposition.match(/filename="?([^\";]+)"?/i);
      const fallbackName = embedded ? 'permissions_approved_export.xlsx' : 'approved_internships.xlsx';
      const fileName = filenameMatch?.[1] || fallbackName;
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to export');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className={embedded ? 'w-full' : 'min-h-screen w-full px-4 sm:px-6 md:px-8 py-6'}
      style={embedded ? undefined : { background: THEME.bgBeige }}
    >
      <div className={embedded ? 'space-y-6' : 'max-w-6xl mx-auto space-y-6'}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: THEME.accent }}>Internships</h1>
            <p className="text-sm" style={{ color: THEME.accent2 }}>
              {isStudent ? 'Submit your internship details and track approval.' : 'Review and approve student internships.'}
            </p>
          </div>
          {isAdminOrHod && (
            <Button
              onClick={handleExportApproved}
              disabled={exporting}
              style={{ backgroundColor: THEME.accent, color: '#fff' }}
            >
              {exporting ? 'Exporting...' : embedded ? 'Download Permissions (Excel)' : 'Download Approved (Excel)'}
            </Button>
          )}
        </div>

        {isStudent && (
          <Card className="border-[#b86b2e] shadow-lg">
            <CardHeader>
              <CardTitle className="text-[#8b0000]">Submit Internship</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-[#8b0000] mb-1 block">Company</label>
                <Input value={company} onChange={(e) => setCompany(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium text-[#8b0000] mb-1 block">Role</label>
                <Input value={internRole} onChange={(e) => setInternRole(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium text-[#8b0000] mb-1 block">Start Date</label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium text-[#8b0000] mb-1 block">End Date</label>
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium text-[#8b0000] mb-1 block">Location</label>
                <Input value={location} onChange={(e) => setLocation(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium text-[#8b0000] mb-1 block">Mode</label>
                <Select value={mode} onValueChange={(v) => setMode(v as InternshipMode)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="remote">Remote</SelectItem>
                    <SelectItem value="onsite">Onsite</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="md:col-span-2">
                <label className="text-sm font-medium text-[#8b0000] mb-1 block">Offer Letter / Document</label>
                <Input
                  type="file"
                  accept=".pdf,.docx,image/*"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </div>
              <div className="md:col-span-2 flex justify-end">
                <Button
                  onClick={handleSubmit}
                  disabled={submitting}
                  style={{ backgroundColor: THEME.accent, color: '#fff' }}
                >
                  {submitting ? 'Submitting...' : 'Submit'}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <Card className="border-[#b86b2e] shadow-lg">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle className="text-[#8b0000]">
              {isStudent ? 'My Internships' : 'Student Internships'}
            </CardTitle>
            <div className="w-48">
              <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
                <SelectTrigger className="border-[#8b0000] bg-[#fde8e6] text-[#8b0000] font-semibold rounded-md">
                  <SelectValue placeholder="Filter" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {/* Desktop Table - hidden on mobile */}
            <div className="hidden md:block">
            <Table className="w-full table-fixed text-xs xl:text-sm" containerClassName="overflow-x-hidden overflow-y-visible">
              <TableHeader>
                <TableRow>
                  {!isStudent && <TableHead className="w-[13%] px-3 text-[#8b0000] font-bold whitespace-normal break-words">Student</TableHead>}
                  {!isStudent && <TableHead className="w-[7%] px-3 text-[#8b0000] font-bold whitespace-normal break-words">ID</TableHead>}
                  {!isStudent && <TableHead className="w-[5%] px-3 text-[#8b0000] font-bold whitespace-normal break-words">Roll</TableHead>}
                  <TableHead className="w-[10%] px-3 text-[#8b0000] font-bold whitespace-normal break-words">Company</TableHead>
                  <TableHead className="w-[10%] px-3 text-[#8b0000] font-bold whitespace-normal break-words">Role</TableHead>
                  <TableHead className="w-[10%] px-3 text-[#8b0000] font-bold whitespace-normal break-words">Dates</TableHead>
                  <TableHead className="w-[15%] px-3 text-[#8b0000] font-bold whitespace-normal break-words">Location</TableHead>
                  <TableHead className="w-[6%] px-3 text-[#8b0000] font-bold whitespace-normal break-words">Mode</TableHead>
                  <TableHead className="w-[7%] px-3 text-[#8b0000] font-bold whitespace-normal break-words">Status</TableHead>
                  <TableHead className="w-[9%] px-3 text-[#8b0000] font-bold whitespace-normal break-words">File</TableHead>
                  <TableHead className="w-[8%] px-3 text-[#8b0000] font-bold whitespace-normal break-words">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && (
                  <TableRow>
                    <TableCell colSpan={columnCount} className="px-3 py-4 text-center">
                      Loading...
                    </TableCell>
                  </TableRow>
                )}
                {!loading && records.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={columnCount} className="px-3 py-4 text-center">
                      No internships found.
                    </TableCell>
                  </TableRow>
                )}
                {!loading && records.map((r) => (
                  <TableRow key={r.id}>
                    {!isStudent && <TableCell className="px-3 py-4 align-top whitespace-normal break-words">{r.studentName}</TableCell>}
                    {!isStudent && <TableCell className="px-3 py-4 align-top whitespace-normal break-words">{formatIdNumber(r.idNumber)}</TableCell>}
                    {!isStudent && <TableCell className="px-3 py-4 align-top whitespace-normal break-words">{r.rollNumber}</TableCell>}
                    <TableCell className="px-3 py-4 align-top whitespace-normal break-words">{r.company}</TableCell>
                    <TableCell className="px-3 py-4 align-top whitespace-normal break-words">{r.role}</TableCell>
                    <TableCell className="px-3 py-4 align-top whitespace-normal break-words">
                      {formatDateOnly(r.startDate)} - {formatDateOnly(r.endDate)}
                    </TableCell>
                    <TableCell className="px-3 py-4 align-top whitespace-normal break-words">{r.location}</TableCell>
                    <TableCell className="px-3 py-4 align-top whitespace-normal break-words">{r.mode}</TableCell>
                    <TableCell className="px-3 py-4 align-top font-semibold whitespace-normal break-words">
                      {r.status}
                    </TableCell>
                    <TableCell className="px-3 py-4 align-top whitespace-normal break-words">
                      <a
                        href={r.attachmentUrl}
                        target="_blank"
                        rel="noreferrer"
                        title={r.attachmentName || 'Download'}
                        className="inline-block max-w-full break-all align-top text-[#0f766e] underline"
                      >
                        {r.attachmentName || 'Download'}
                      </a>
                    </TableCell>
                    <TableCell className="px-3 py-4 align-top">
                      {isAdminOrHod && (
                        <div className="flex flex-col gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleStatusUpdate(r.id, 'approved')}
                            className="w-full border-green-600 text-green-700"
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleStatusUpdate(r.id, 'rejected')}
                            className="w-full border-red-600 text-red-700"
                          >
                            Reject
                          </Button>
                        </div>
                      )}
                      {isStudent && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDelete(r.id)}
                          className="w-full border-red-600 text-red-700"
                        >
                          Delete
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>

            {/* Mobile Card View - visible only on mobile */}
            <div className="block md:hidden">
              {loading && (
                <p className="px-4 py-6 text-center text-sm text-gray-500">Loading...</p>
              )}
              {!loading && records.length === 0 && (
                <p className="px-4 py-6 text-center text-sm text-gray-500">No internships found.</p>
              )}
              {!loading && records.map((r) => {
                const isExpanded = expandedMobileId === r.id;
                const statusColor =
                  r.status === 'approved' ? 'text-green-700 bg-green-50 border-green-200'
                  : r.status === 'rejected' ? 'text-red-700 bg-red-50 border-red-200'
                  : 'text-yellow-700 bg-yellow-50 border-yellow-200';

                return (
                  <div key={r.id} className="border-b border-gray-200 last:border-b-0">
                    {/* Collapsed row - always visible */}
                    <button
                      type="button"
                      className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-gray-50 active:bg-gray-100 transition-colors"
                      onClick={() => setExpandedMobileId(isExpanded ? null : r.id)}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-[#8b0000] truncate">
                            {!isStudent ? r.studentName : r.company}
                          </span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${statusColor}`}>
                            {r.status.charAt(0).toUpperCase() + r.status.slice(1)}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5 truncate">
                          {!isStudent
                            ? `${formatIdNumber(r.idNumber)} · ${r.company} · ${r.role}`
                            : `${r.role} · ${formatDateOnly(r.startDate)} - ${formatDateOnly(r.endDate)}`
                          }
                        </p>
                      </div>
                      {isExpanded
                        ? <ChevronUp className="h-4 w-4 text-gray-400 flex-shrink-0 ml-2" />
                        : <ChevronDown className="h-4 w-4 text-gray-400 flex-shrink-0 ml-2" />
                      }
                    </button>

                    {/* Expanded details */}
                    {isExpanded && (
                      <div className="px-4 pb-4 pt-1 space-y-3 bg-gray-50/50">
                        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                          {!isStudent && (
                            <>
                              <div>
                                <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Student</span>
                                <p className="text-gray-800 font-medium">{r.studentName}</p>
                              </div>
                              <div>
                                <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">ID</span>
                                <p className="text-gray-800">{formatIdNumber(r.idNumber)}</p>
                              </div>
                              <div>
                                <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Roll</span>
                                <p className="text-gray-800">{r.rollNumber}</p>
                              </div>
                            </>
                          )}
                          <div>
                            <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Company</span>
                            <p className="text-gray-800 font-medium">{r.company}</p>
                          </div>
                          <div>
                            <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Role</span>
                            <p className="text-gray-800">{r.role}</p>
                          </div>
                          <div>
                            <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Dates</span>
                            <p className="text-gray-800">{formatDateOnly(r.startDate)} – {formatDateOnly(r.endDate)}</p>
                          </div>
                          <div>
                            <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Location</span>
                            <p className="text-gray-800">{r.location}</p>
                          </div>
                          <div>
                            <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Mode</span>
                            <p className="text-gray-800 capitalize">{r.mode}</p>
                          </div>
                          <div>
                            <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Status</span>
                            <p className={`font-semibold capitalize ${r.status === 'approved' ? 'text-green-700' : r.status === 'rejected' ? 'text-red-700' : 'text-yellow-700'}`}>
                              {r.status}
                            </p>
                          </div>
                          <div>
                            <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">File</span>
                            <p>
                              <a
                                href={r.attachmentUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#0f766e] underline text-sm break-all"
                              >
                                {r.attachmentName || 'Download'}
                              </a>
                            </p>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex gap-2 pt-1">
                          {isAdminOrHod && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleStatusUpdate(r.id, 'approved')}
                                className="flex-1 border-green-600 text-green-700"
                              >
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleStatusUpdate(r.id, 'rejected')}
                                className="flex-1 border-red-600 text-red-700"
                              >
                                Reject
                              </Button>
                            </>
                          )}
                          {isStudent && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDelete(r.id)}
                              className="flex-1 border-red-600 text-red-700"
                            >
                              Delete
                            </Button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Internships;
