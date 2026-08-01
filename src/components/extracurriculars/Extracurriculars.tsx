import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

type ActivityStatus = 'pending' | 'approved' | 'rejected';

interface ActivityRecord {
  id: number;
  studentId: number;
  studentName: string;
  studentEmail: string;
  idNumber: string | null;
  rollNumber: string;
  year: number;
  semester: number;
  section: string;
  activityName: string;
  startDate: string;
  endDate: string;
  status: ActivityStatus;
  proofUrl: string;
  proofName: string;
  createdAt: string;
}

interface ExtracurricularsProps {
  embedded?: boolean;
}

const apiBase = import.meta.env.VITE_API_URL || '/api';

const THEME = {
  bgBeige: '#fbf4ea',
  accent: '#8b0000',
  accent2: '#a52a2a',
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

const Extracurriculars: React.FC<ExtracurricularsProps> = ({ embedded = false }) => {
  const { user } = useAuth();
  const isStudent = user?.role === 'student';
  const isAdminOrHod = user?.role === 'admin' || user?.role === 'hod';
  const columnCount = isStudent ? 5 : 8;
  const tableMinWidthClass = embedded ? 'min-w-[1100px]' : 'min-w-[1000px]';

  const [activityName, setActivityName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [statusFilter, setStatusFilter] = useState<'all' | ActivityStatus>('all');
  const [records, setRecords] = useState<ActivityRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token') || '';
      const qs = statusFilter === 'all' ? '' : `?status=${statusFilter}`;
      const res = await fetch(`${apiBase}/extracurriculars${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to fetch activity requests');
      const data = await res.json();
      setRecords(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to fetch activity requests');
      setRecords([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [statusFilter]);

  const handleSubmit = async () => {
    if (!activityName || !startDate || !endDate || !proofFile) {
      toast.error('Please fill all fields and upload the signed proof document.');
      return;
    }

    if (startDate > endDate) {
      toast.error('Start date cannot be after end date.');
      return;
    }

    setSubmitting(true);
    try {
      const token = localStorage.getItem('token') || '';
      const formData = new FormData();
      formData.append('activityName', activityName);
      formData.append('startDate', startDate);
      formData.append('endDate', endDate);
      formData.append('file', proofFile);

      const res = await fetch(`${apiBase}/extracurriculars`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to submit activity request');
      }

      toast.success('Activity request submitted successfully');
      setActivityName('');
      setStartDate('');
      setEndDate('');
      setProofFile(null);
      await fetchRecords();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to submit activity request');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusUpdate = async (id: number, status: ActivityStatus) => {
    try {
      const token = localStorage.getItem('token') || '';
      const res = await fetch(`${apiBase}/extracurriculars/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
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
      const token = localStorage.getItem('token') || '';
      const res = await fetch(`${apiBase}/extracurriculars/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to delete request');
      }
      toast.success('Activity request deleted');
      await fetchRecords();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to delete request');
    }
  };

  return (
    <div
      className={embedded ? 'w-full' : 'min-h-screen w-full px-4 sm:px-6 md:px-8 py-6'}
      style={embedded ? undefined : { background: THEME.bgBeige }}
    >
      <div className={embedded ? 'space-y-6' : 'max-w-6xl mx-auto space-y-6'}>
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: THEME.accent }}>
            Extra-Curricular Activities
          </h1>
          <p className="text-sm" style={{ color: THEME.accent2 }}>
            {isStudent
              ? 'Submit activity permission request with HOD signed proof.'
              : 'Review student activity requests and approve them.'}
          </p>
        </div>

        {isStudent && (
          <Card className="border-[#b86b2e] shadow-lg">
            <CardHeader>
              <CardTitle className="text-[#8b0000]">Submit Activity Request</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="text-sm font-medium text-[#8b0000] mb-1 block">Activity Name</label>
                <Input value={activityName} onChange={(e) => setActivityName(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium text-[#8b0000] mb-1 block">Start Date</label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium text-[#8b0000] mb-1 block">End Date</label>
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
              <div className="md:col-span-2">
                <label className="text-sm font-medium text-[#8b0000] mb-1 block">HOD Signed Proof Document</label>
                <Input
                  type="file"
                  accept=".pdf,.docx,image/*"
                  onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                />
              </div>
              <div className="md:col-span-2 flex justify-end">
                <Button
                  onClick={handleSubmit}
                  disabled={submitting}
                  style={{ backgroundColor: THEME.accent, color: '#fff' }}
                >
                  {submitting ? 'Submitting...' : 'Submit Request'}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <Card className="border-[#b86b2e] shadow-lg">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle className="text-[#8b0000]">
              {isStudent ? 'My Activity Requests' : 'Student Activity Requests'}
            </CardTitle>
            <div className="w-48">
              <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as 'all' | ActivityStatus)}>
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
          <CardContent className="p-0 [scrollbar-gutter:stable]">
            <Table className={`${tableMinWidthClass} table-auto`}>
              <TableHeader>
                <TableRow>
                  {!isStudent && <TableHead className="text-[#8b0000] font-bold whitespace-nowrap">Student</TableHead>}
                  {!isStudent && <TableHead className="text-[#8b0000] font-bold whitespace-nowrap">ID</TableHead>}
                  {!isStudent && <TableHead className="text-[#8b0000] font-bold whitespace-nowrap">Roll</TableHead>}
                  <TableHead className="text-[#8b0000] font-bold whitespace-nowrap">Activity</TableHead>
                  <TableHead className="text-[#8b0000] font-bold whitespace-nowrap">Dates</TableHead>
                  <TableHead className="text-[#8b0000] font-bold whitespace-nowrap">Status</TableHead>
                  <TableHead className="text-[#8b0000] font-bold whitespace-nowrap">Proof</TableHead>
                  <TableHead className="text-[#8b0000] font-bold whitespace-nowrap">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && (
                  <TableRow>
                    <TableCell colSpan={columnCount}>Loading...</TableCell>
                  </TableRow>
                )}
                {!loading && records.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={columnCount}>No activity requests found.</TableCell>
                  </TableRow>
                )}
                {!loading && records.map((r) => (
                  <TableRow key={r.id}>
                    {!isStudent && <TableCell className="whitespace-nowrap">{r.studentName}</TableCell>}
                    {!isStudent && <TableCell className="whitespace-nowrap">{formatIdNumber(r.idNumber)}</TableCell>}
                    {!isStudent && <TableCell className="whitespace-nowrap">{r.rollNumber}</TableCell>}
                    <TableCell className="max-w-[260px] whitespace-normal break-words">{r.activityName}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatDateOnly(r.startDate)} - {formatDateOnly(r.endDate)}</TableCell>
                    <TableCell className="font-semibold whitespace-nowrap">{r.status}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      <a
                        href={r.proofUrl}
                        target="_blank"
                        rel="noreferrer"
                        title={r.proofName || 'View Proof'}
                        className="inline-block max-w-[240px] truncate align-bottom text-[#0f766e] underline"
                      >
                        {r.proofName || 'View Proof'}
                      </a>
                    </TableCell>
                    <TableCell className="space-x-2 whitespace-nowrap">
                      {isAdminOrHod && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleStatusUpdate(r.id, 'approved')}
                            className="border-green-600 text-green-700"
                            disabled={r.status === 'approved'}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleStatusUpdate(r.id, 'rejected')}
                            className="border-red-600 text-red-700"
                            disabled={r.status === 'rejected'}
                          >
                            Reject
                          </Button>
                        </>
                      )}
                      {isStudent && r.status === 'pending' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDelete(r.id)}
                          className="border-red-600 text-red-700"
                        >
                          Delete
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Extracurriculars;
