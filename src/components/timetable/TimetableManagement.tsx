import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Calendar,
  Plus,
  Edit,
  Trash2,
  ArrowLeft,
  Save,
  X,
  ChevronsUpDown,
  Check,
  Loader2
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from "@/hooks/use-toast";
import loaderMp2 from '@/Assets/loader.mp4';

const apiBase = import.meta.env.VITE_API_URL || '/api';

// Define theme colors for consistency across components
const THEME = {
  bgBeige: '#fbf4ea', // original warm beige for background
  accent: '#8b0000', // deep-maroon for headings and primary accents
  accentHover: '#a52a2a', // lighter maroon for hover states
  cardBg: 'bg-white', // white background for cards
  cardShadow: 'shadow-lg', // subtle shadow for cards
  textMuted: 'text-gray-600', // muted text color
};

interface Option { id: string; name: string; role?: string }

interface ProfessorComboboxProps {
  value: string;
  onChange: (value: string) => void;
  professors: Option[];
  buttonClassName?: string;
  placeholder?: string;
  emptyText?: string;
  searchPlaceholder?: string;
}

const ProfessorCombobox = ({
  value,
  onChange,
  professors,
  buttonClassName,
  placeholder = 'Select faculty',
  emptyText = 'No faculty found.',
  searchPlaceholder = 'Search faculty...'
}: ProfessorComboboxProps) => {
  const [open, setOpen] = useState(false);

  const selectedProfessor = professors.find((p) => p.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn('w-full justify-between border-gray-300 focus:border-red-700 focus:ring-red-700', buttonClassName)}
        >
          {selectedProfessor ? selectedProfessor.name : placeholder}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="z-[520] w-[var(--radix-popover-trigger-width)] p-0"
        onWheel={(event) => event.stopPropagation()}
        onTouchMove={(event) => event.stopPropagation()}
      >
        <Command>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList className="h-56 max-h-56 overflow-y-scroll overscroll-contain">
            <CommandEmpty>{emptyText}</CommandEmpty>
            {professors.map((prof) => (
              <CommandItem
                key={prof.id}
                value={`${prof.name} ${prof.role ?? ''}`.trim()}
                onSelect={() => {
                  onChange(prof.id);
                  setOpen(false);
                }}
              >
                <Check
                  className={cn(
                    'mr-2 h-4 w-4',
                    value === prof.id ? 'opacity-100' : 'opacity-0'
                  )}
                />
                <div className="flex flex-col">
                  <span>{prof.name}</span>
                  {prof.role && (
                    <span className="text-xs text-muted-foreground capitalize">{prof.role}</span>
                  )}
                </div>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

interface TimeSlot {
  id: string;
  day: string;
  time: string;
  subject: string;
  facultyId: string | null;
  facultyName?: string;
  hodId: string | null;
  hodName?: string | null;
  room: string;
  year: number;
  semester: 1 | 2;
  section: string;
}

const MIN_LOADER_TIME = 1500; // milliseconds

interface ApiSlot {
  id: string;
  day: string;
  time: string;
  subject: string;
  room: string;
  year: number;
  semester: number;
  section: string;
  faculty_id: number | null;
  faculty: string;
  hod_id: number | null;
  hod: string | null;
}

const TimetableManagement = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedYear, setSelectedYear] = useState('3');
  const [selectedSemester, setSelectedSemester] = useState('1');
  const [selectedSection, setSelectedSection] = useState('A');
  const [sections, setSections] = useState<string[]>([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<Option[]>([]);
  const [professors, setProfessors] = useState<Option[]>([]);
  const [hods, setHods] = useState<Option[]>([]);
  const [newSlot, setNewSlot] = useState({
    day: '',
    time: '',
    subject: '',
    facultyId: '',
    hodId: '',
    room: '',
    year: 3,
    semester: 1 as 1 | 2,
    section: 'A'
  });

  const [timetable, setTimetable] = useState<TimeSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addingSlot, setAddingSlot] = useState(false); // Loader for Add Slot

  // Loader component using loader.mp4 video
  const EceVideoLoader: React.FC = () => (
    <div className="flex flex-col items-center justify-center min-h-[300px] py-12">
      <video
        src={loaderMp2}
        autoPlay
        loop
        muted
        playsInline
        className="w-40 h-40 object-contain mb-4 rounded-lg shadow-lg"
        aria-label="Loading animation"
      />
      <div className="text-[#8b0000] font-semibold text-lg tracking-wide">Loading ECE Timetable...</div>
      <div className="text-[#a52a2a] text-sm mt-1">Fetching timetable data, please wait</div>
    </div>
  );

  // Fetch timetable, subjects, professors, and sections with minimum loader time
  useEffect(() => {
    const fetchAll = async () => {
      const start = Date.now();
      try {
        await Promise.all([
          fetchTimetable(),
          fetchSubjects(),
          fetchProfessors(),
          fetchSections()
        ]);
      } catch (err) {
        setError('Failed to load timetable data');
        toast({
          variant: "destructive",
          title: "Error",
          description: "Failed to load timetable data",
        });
      } finally {
        const elapsed = Date.now() - start;
        if (elapsed < MIN_LOADER_TIME) {
          setTimeout(() => setLoading(false), MIN_LOADER_TIME - elapsed);
        } else {
          setLoading(false);
        }
      }
    };
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedYear, selectedSemester, selectedSection]);

  const fetchTimetable = async () => {
    try {
      const response = await fetch(
        `${apiBase}/timetable?year=${selectedYear}&semester=${selectedSemester}&section=${selectedSection}`,
        {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        }
      );
      if (response.ok) {
        const data: ApiSlot[] = await response.json();
        const mapped: TimeSlot[] = data.map((slot) => ({
          id: slot.id,
          day: slot.day,
          time: slot.time,
          subject: slot.subject,
          room: slot.room,
          year: slot.year,
          semester: (slot.semester as 1 | 2),
          section: slot.section,
          facultyId: slot.faculty_id !== null && slot.faculty_id !== undefined ? String(slot.faculty_id) : null,
          facultyName: slot.faculty,
          hodId: slot.hod_id !== null && slot.hod_id !== undefined ? String(slot.hod_id) : null,
          hodName: slot.hod,
        }));
        setTimetable(mapped);
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to load timetable data",
      });
    }
  };

  const fetchSubjects = async () => {
    try {
      const response = await fetch(
        `${apiBase}/subjects?year=${selectedYear}&semester=${selectedSemester}`,
        {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        }
      );
      if (response.ok) {
        const data = await response.json();
        setSubjects(data);
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to load subjects data",
      });
    }
  };

  const fetchProfessors = async () => {
    try {
      const response = await fetch(`${apiBase}/users?role=professor,hod`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      if (response.ok) {
        const data = await response.json();
        const professorMap = new Map<string, Option>();
        const hodMap = new Map<string, Option>();
        data.forEach((p: { id: number | string; name: string; role?: string }) => {
          const id = String(p.id);
          const option: Option = { id, name: p.name, role: p.role };
          if (p.role === 'hod') {
            if (!hodMap.has(id)) {
              hodMap.set(id, option);
            }
            if (!professorMap.has(id)) {
              professorMap.set(id, option);
            }
          } else if (p.role === 'professor') {
            if (!professorMap.has(id)) {
              professorMap.set(id, option);
            }
          }
        });
        setProfessors(Array.from(professorMap.values()));
        setHods(Array.from(hodMap.values()));
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to load professors data",
      });
    }
  };

  const fetchSections = async () => {
    try {
      const response = await fetch(
        `${apiBase}/classes/sections?year=${selectedYear}`,
        {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        }
      );
      if (response.ok) {
        const data: string[] = await response.json();
        setSections(data);
        if (data.length > 0 && !data.includes(selectedSection)) {
          setSelectedSection(data[0]);
        }
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to load sections data",
      });
    }
  };

  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const timeSlots = [
    '08:30-09:30',
    '09:30-10:30',
    '10:40-11:40',
    '11:40-12:40',
    '13:30-14:30',
    '14:30-15:30',
    '15:40-16:40'
  ];

  const filteredTimetable = timetable.filter(slot =>
    slot.year === parseInt(selectedYear) &&
    slot.semester === parseInt(selectedSemester) &&
    slot.section === selectedSection
  );

  const handleAddSlot = async () => {
    if (!newSlot.day || !newSlot.time || !newSlot.subject || !newSlot.facultyId || !newSlot.hodId) {
      toast({
        title: 'Validation Error',
        description: 'Please fill all required fields, including faculty and HOD.',
        variant: 'destructive'
      });
      return;
    }

    setAddingSlot(true); // Start loader
    try {
      const facultyId = parseInt(newSlot.facultyId, 10);
      const hodId = parseInt(newSlot.hodId, 10);
      const response = await fetch(`${apiBase}/timetable`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          day: newSlot.day,
          time: newSlot.time,
          subject: newSlot.subject,
          facultyId: isNaN(facultyId) ? null : facultyId,
          hodId: isNaN(hodId) ? null : hodId,
          room: newSlot.room,
          year: parseInt(selectedYear, 10),
          semester: parseInt(selectedSemester, 10) as 1 | 2,
          section: selectedSection
        })
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        toast({
          title: 'Error',
          description: data.error || data.message || 'Failed to add timetable slot',
          variant: 'destructive'
        });
        setAddingSlot(false);
        return;
      }

      fetchTimetable();
      setNewSlot({ day: '', time: '', subject: '', facultyId: '', hodId: '', room: '', year: 3, semester: 1, section: 'A' });
      setIsAddModalOpen(false);
      toast({
        title: "Success",
        description: "Timetable slot added successfully",
      });
    } catch (error) {
      console.error('Error adding slot:', error);
      toast({
        title: "Error",
        description: "Failed to add timetable slot",
        variant: "destructive"
      });
    } finally {
      setAddingSlot(false); // Stop loader
    }
  };

  const handleDeleteSlot = async (slotId: string) => {
    if (!confirm('Are you sure you want to delete this timetable slot?')) return;
    try {
      const response = await fetch(`${apiBase}/timetable/${slotId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      if (response.ok) {
        fetchTimetable();
        toast({
          title: "Success",
          description: "Timetable slot deleted successfully",
        });
      } else {
        const data = await response.json().catch(() => ({}));
        toast({
          title: 'Error',
          description: data.error || data.message || 'Failed to delete timetable slot',
          variant: 'destructive'
        });
      }
    } catch (error) {
      console.error('Error deleting slot:', error);
      toast({
        title: "Error",
        description: "Failed to delete timetable slot",
        variant: "destructive"
      });
    }
  };

  const handleEditSlot = async (slotId: string, updatedData: Slot) => {
    const slot = timetable.find(s => s.id === slotId);
    if (!slot) return;

    if (!updatedData.subject || !updatedData.facultyId || !updatedData.hodId) {
      toast({
        title: 'Validation Error',
        description: 'Please select both faculty and HOD before saving.',
        variant: 'destructive'
      });
      return;
    }

    try {
      const facultyId = parseInt(updatedData.facultyId, 10);
      const hodId = parseInt(updatedData.hodId, 10);
      const response = await fetch(`${apiBase}/timetable/${slotId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          day: slot.day,
          time: slot.time,
          year: slot.year,
          semester: slot.semester,
          section: slot.section,
          subject: updatedData.subject,
          facultyId: isNaN(facultyId) ? null : facultyId,
          hodId: isNaN(hodId) ? null : hodId,
          room: updatedData.room
        })
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        toast({
          title: 'Error',
          description: data.error || data.message || 'Failed to update timetable slot',
          variant: 'destructive'
        });
        return;
      }

      fetchTimetable();
      setEditingSlot(null);
      toast({
        title: "Success",
        description: "Timetable slot updated successfully",
      });
    } catch (error) {
      console.error('Error updating slot:', error);
      toast({
        title: "Error",
        description: "Failed to update timetable slot",
        variant: "destructive"
      });
    }
  };

  const getSlotForTime = (day: string, time: string) => {
    return filteredTimetable.find(slot => slot.day === day && slot.time === time);
  };

  if (loading)
    return (
      <div className="p-0 flex items-center justify-center min-h-screen" style={{ backgroundColor: THEME.bgBeige }}>
        <EceVideoLoader />
      </div>
    );
  if (error)
    return (
      <div className="p-8 text-center text-red-600">{error}</div>
    );

  return (
    <div
      className="space-y-6 px-4 py-4 sm:px-6 md:px-8 min-h-screen"
      style={{ backgroundColor: THEME.bgBeige }}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: THEME.accent }}>Timetable Management</h1>
          <p className="text-gray-700 mt-1">Manage class schedules and timetables for ECE Department</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <Button
            variant="outline"
            onClick={() => window.history.back()}
            className="w-full sm:w-auto border-red-500 text-red-500 hover:bg-red-500 hover:text-white transition-colors duration-200"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
          {(user?.role === 'admin' || user?.role === 'hod') && (
            <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
              <DialogTrigger asChild>
                <Button className="w-full sm:w-auto bg-red-700 text-white hover:bg-red-800 transition-colors duration-200">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Slot
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-xs w-full bg-white text-gray-900 rounded-lg shadow-xl p-2">
                <DialogHeader className="p-2 border-b border-gray-200">
                  <DialogTitle className="text-lg font-bold">Add Time Slot</DialogTitle>
                  <DialogDescription className="text-gray-600 text-xs">
                    Add a new class to the timetable
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-2 p-2">
                  <div>
                    <label className="text-xs font-medium text-gray-700">Day</label>
                    <Select value={newSlot.day} onValueChange={(value) => setNewSlot({ ...newSlot, day: value })}>
                      <SelectTrigger className="h-8 text-xs border-gray-300 focus:border-red-700 focus:ring-red-700">
                        <SelectValue placeholder="Select day" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        {days.map(day => (
                          <SelectItem key={day} value={day}>{day}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700">Time</label>
                    <Select value={newSlot.time} onValueChange={(value) => setNewSlot({ ...newSlot, time: value })}>
                      <SelectTrigger className="h-8 text-xs border-gray-300 focus:border-red-700 focus:ring-red-700">
                        <SelectValue placeholder="Select time" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        {timeSlots.map(time => (
                          <SelectItem key={time} value={time}>{time}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700">Subject</label>
                    <Select value={newSlot.subject} onValueChange={(value) => setNewSlot({ ...newSlot, subject: value })}>
                      <SelectTrigger className="h-8 text-xs border-gray-300 focus:border-red-700 focus:ring-red-700">
                        <SelectValue placeholder="Select subject" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        {subjects.map(subject => (
                          <SelectItem key={subject.id} value={subject.name}>{subject.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700">Faculty</label>
                    <ProfessorCombobox
                      value={newSlot.facultyId}
                      onChange={(value) => setNewSlot({ ...newSlot, facultyId: value })}
                      professors={professors}
                      buttonClassName="border-gray-300 focus:border-red-700 focus:ring-red-700"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700">HOD</label>
                    <ProfessorCombobox
                      value={newSlot.hodId}
                      onChange={(value) => setNewSlot({ ...newSlot, hodId: value })}
                      professors={hods}
                      buttonClassName="border-gray-300 focus:border-red-700 focus:ring-red-700"
                      placeholder="Select HOD"
                      emptyText="No HOD found."
                      searchPlaceholder="Search HOD..."
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700">Room</label>
                    <Input
                      value={newSlot.room}
                      onChange={(e) => setNewSlot({ ...newSlot, room: e.target.value })}
                      placeholder="Room number"
                      className="border-gray-300 focus:border-red-700 focus:ring-red-700"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 p-2 border-t border-gray-200">
                  <Button variant="outline" onClick={() => setIsAddModalOpen(false)} className="h-8 px-3 text-xs border-red-500 text-red-500 hover:bg-red-50 hover:text-red-600">
                    Cancel
                  </Button>
                  <Button onClick={handleAddSlot} className="h-8 px-4 text-xs bg-red-700 text-white hover:bg-red-800 min-w-[90px]" disabled={addingSlot}>
                    {addingSlot ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        Adding...
                      </>
                    ) : (
                      <>Add Slot</>
                    )}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {user?.role !== 'professor' && (
        <Card className={`${THEME.cardBg} ${THEME.cardShadow} rounded-lg`}>
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <label className="text-sm font-medium text-gray-700">Year</label>
                <Select value={selectedYear} onValueChange={setSelectedYear}>
                  <SelectTrigger className="border-gray-300 focus:border-red-700 focus:ring-red-700">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    <SelectItem value="1">1st Year</SelectItem>
                    <SelectItem value="2">2nd Year</SelectItem>
                    <SelectItem value="3">3rd Year</SelectItem>
                    <SelectItem value="4">4th Year</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1">
                <label className="text-sm font-medium text-gray-700">Semester</label>
                <Select value={selectedSemester} onValueChange={setSelectedSemester}>
                  <SelectTrigger className="border-gray-300 focus:border-red-700 focus:ring-red-700">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    <SelectItem value="1">Sem 1</SelectItem>
                    <SelectItem value="2">Sem 2</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1">
                <label className="text-sm font-medium text-gray-700">Section</label>
                <Select value={selectedSection} onValueChange={setSelectedSection}>
                  <SelectTrigger className="border-gray-300 focus:border-red-700 focus:ring-red-700">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white">

                    {sections.map(sec => (
                      <SelectItem key={sec} value={sec}>Section {sec}</SelectItem>
                    ))}

                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className={`${THEME.cardBg} ${THEME.cardShadow} rounded-lg`}>
        <CardHeader className="px-4 pt-4 pb-0">
          <CardTitle className="flex items-center gap-2 text-gray-900">
            <Calendar className="h-5 w-5 text-red-700" />
            Timetable - Year {selectedYear}, Sem {selectedSemester}, Section {selectedSection}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b">
                  <th
                    className="sticky left-0 z-10 bg-[#fde8e6] text-left p-3 font-medium text-[#8b0000] min-w-[90px] w-[90px]"
                    style={{ background: "#fde8e6", color: "#8b0000" }}
                  >
                    Time
                  </th>
                  {days.map(day => (
                    <th key={day} className="text-left p-3 font-medium min-w-[120px] text-gray-700">
                      {day}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {timeSlots.map(time => (
                  <tr key={time} className="border-b hover:bg-gray-50">
                    <td
                      className="sticky left-0 z-10 bg-[#fde8e6] font-medium text-sm text-[#8b0000] min-w-[90px] w-[90px]"
                      style={{ background: "#fde8e6", color: "#8b0000" }}
                    >
                      {time}
                    </td>
                    {days.map(day => {
                      const slot = getSlotForTime(day, time);
                      const slotKey = `${day}-${time}`;
                      const isEditing = editingSlot === slotKey;
                      return (
                        <td key={slotKey} className="p-2 align-top">
                          {slot ? (
                            <div className="bg-red-50 rounded-lg p-2 min-h-[60px] relative group border border-red-200">
                              {isEditing ? (
                                <EditSlotForm
                                  slot={slot}
                                  subjects={subjects}
                                  professors={professors}
                                  hods={hods}
                                  onSave={(data) => handleEditSlot(slot.id, data)}
                                  onCancel={() => setEditingSlot(null)}
                                />
                              ) : (
                                <>
                                  <div className="text-xs font-medium text-red-800 mb-1 break-words">
                                    {slot.subject}
                                  </div>
                                  <div className="text-xs text-gray-600 break-words">
                                    Faculty: {slot.facultyName}
                                  </div>
                                  {slot.hodName && (
                                    <div className="text-xs text-gray-600 break-words">
                                      HOD: {slot.hodName}
                                    </div>
                                  )}
                                  <div className="text-xs text-gray-600 break-words">
                                    {slot.room}
                                  </div>
                                  {(user?.role === 'admin' || user?.role === 'hod') && (
                                    <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-6 w-6 p-0 text-red-500 hover:bg-red-100 rounded"
                                        onClick={() => setEditingSlot(slotKey)}
                                      >
                                        <Edit className="h-3 w-3" />
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-6 w-6 p-0 text-red-700 hover:bg-red-100 rounded"
                                        onClick={() => handleDeleteSlot(slot.id)}
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </Button>
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          ) : (
                            <div
                              className="min-h-[60px] bg-gray-100 rounded-lg cursor-pointer hover:bg-gray-200 flex items-center justify-center border border-gray-200"
                              onClick={() => {
                                if (user?.role === 'admin' || user?.role === 'hod') {
                                  setNewSlot({ ...newSlot, day, time });
                                  setIsAddModalOpen(true);
                                }
                              }}
                            >
                              {(user?.role === 'admin' || user?.role === 'hod') && (
                                <Plus className="h-4 w-4 text-gray-500" />
                              )}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

// Inline edit form component
interface Slot {
  subject: string;
  facultyId: string;
  hodId: string;
  room: string;
}
interface EditSlotFormProps {
  slot: { subject: string; facultyId: string | null; hodId: string | null; room: string };
  subjects: Option[];
  professors: Option[];
  hods: Option[];
  onSave: (data: Slot) => void;
  onCancel: () => void;
}
const EditSlotForm = ({ slot, subjects, professors, hods, onSave, onCancel }: EditSlotFormProps) => {
  const [editData, setEditData] = useState<Slot>({
    subject: slot.subject,
    facultyId: slot.facultyId ?? '',
    hodId: slot.hodId ?? '',
    room: slot.room
  });

  const handleSave = () => {
    onSave(editData);
  };

  return (
    <div className="space-y-2">
      <Select value={editData.subject} onValueChange={(value) => setEditData({ ...editData, subject: value })}>
        <SelectTrigger className="h-6 text-xs border-gray-300 focus:border-red-700 focus:ring-red-700">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="bg-white">
          {subjects.map((subject) => (
            <SelectItem key={subject.id} value={subject.name}>{subject.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <ProfessorCombobox
        value={editData.facultyId}
        onChange={(value) => setEditData({ ...editData, facultyId: value })}
        professors={professors}
        buttonClassName="h-6 text-xs border-gray-300 focus:border-red-700 focus:ring-red-700"
        placeholder="Faculty"
      />

      <ProfessorCombobox
        value={editData.hodId}
        onChange={(value) => setEditData({ ...editData, hodId: value })}
        professors={hods}
        buttonClassName="h-6 text-xs border-gray-300 focus:border-red-700 focus:ring-red-700"
        placeholder="HOD"
        emptyText="No HOD found."
        searchPlaceholder="Search HOD..."
      />

      <Input
        value={editData.room}
        onChange={(e) => setEditData({ ...editData, room: e.target.value })}
        placeholder="Room"
        className="h-6 text-xs border-gray-300 focus:border-red-700 focus:ring-red-700"
      />

      <div className="flex gap-1">
        <Button size="sm" onClick={handleSave} className="h-6 px-2 text-xs bg-red-700 text-white hover:bg-red-800">
          <Save className="h-3 w-3" />
        </Button>
        <Button size="sm" variant="outline" onClick={onCancel} className="h-6 px-2 text-xs border-red-500 text-red-500 hover:bg-red-50 hover:text-red-600">
          <X className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
};

export default TimetableManagement;
