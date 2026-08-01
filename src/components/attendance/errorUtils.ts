import type { AttendanceOverallImportError } from '@/api/attendanceOverall';

export interface GroupedAttendanceImportError {
  message: string;
  count: number;
  firstIndex: number;
}

export const groupAttendanceImportErrorsByMessage = (
  errors: AttendanceOverallImportError[],
): Array<Omit<GroupedAttendanceImportError, 'firstIndex'>> => {
  const groups = new Map<string, GroupedAttendanceImportError>();

  errors.forEach((error, index) => {
    const message = error.message?.trim() ?? '';
    if (!message) {
      return;
    }

    const existing = groups.get(message);
    if (existing) {
      existing.count += 1;
      return;
    }

    groups.set(message, {
      message,
      count: 1,
      firstIndex: index,
    });
  });

  return Array.from(groups.values())
    .sort((a, b) => {
      if (a.count !== b.count) {
        return b.count - a.count;
      }

      return a.firstIndex - b.firstIndex;
    })
    .map(({ firstIndex, ...rest }) => rest);
};

export const getAttendanceImportErrorHint = (message: string): string | null => {
  const normalized = message.toLowerCase();

  if (normalized.includes('student not found')) {
    return 'Add the student to the system or fix the email address in the sheet, then re-import.';
  }

  if (normalized.includes('subject not found')) {
    return 'Confirm the subject code or name matches an existing subject record before re-importing.';
  }

  if (normalized.includes('invalid cc')) {
    return 'Enter a numeric "CC" (classes conducted) value for this subject.';
  }

  if (normalized.includes('invalid ca')) {
    return 'Enter a numeric "CA" (classes attended) value for this subject.';
  }

  if (normalized.includes('no subject attendance data')) {
    return 'Fill in at least one CC/CA pair for every student row you want to import.';
  }

  return null;
};
