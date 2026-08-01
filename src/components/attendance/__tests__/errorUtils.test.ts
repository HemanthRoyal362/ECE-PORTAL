import { describe, expect, it } from 'vitest';
import type { AttendanceOverallImportError } from '@/api/attendanceOverall';
import { getAttendanceImportErrorHint, groupAttendanceImportErrorsByMessage } from '../errorUtils';

describe('groupAttendanceImportErrorsByMessage', () => {
  it('collapses duplicate messages and sorts by frequency', () => {
    const input: AttendanceOverallImportError[] = [
      { message: 'Student not found', rowNumber: 3 },
      { message: 'Invalid date', rowNumber: 4 },
      { message: 'Student not found', rowNumber: 8 },
      { message: 'Student not found', rowNumber: 10 },
      { message: 'Invalid date', rowNumber: 12 },
      { message: 'Missing subject code', rowNumber: 20 },
    ];

    const result = groupAttendanceImportErrorsByMessage(input);

    expect(result).toEqual([
      { message: 'Student not found', count: 3 },
      { message: 'Invalid date', count: 2 },
      { message: 'Missing subject code', count: 1 },
    ]);
  });

  it('ignores empty messages', () => {
    const input: AttendanceOverallImportError[] = [
      { message: ' ', rowNumber: 1 },
      { message: '', rowNumber: 2 },
      { message: 'Valid', rowNumber: 3 },
    ];

    const result = groupAttendanceImportErrorsByMessage(input);

    expect(result).toEqual([{ message: 'Valid', count: 1 }]);
  });
});

describe('getAttendanceImportErrorHint', () => {
  it('returns targeted hints for known issues', () => {
    expect(getAttendanceImportErrorHint('Student not found for email test@example.com')).toContain('student');
    expect(getAttendanceImportErrorHint('Subject not found for subject CS-101')).toContain('subject code');
    expect(getAttendanceImportErrorHint('Invalid CC value for subject Math')).toContain('"CC"');
    expect(getAttendanceImportErrorHint('Invalid CA value for subject Math')).toContain('"CA"');
    expect(getAttendanceImportErrorHint('No subject attendance data found for row')).toContain('CC/CA');
  });

  it('returns null for unrecognized messages', () => {
    expect(getAttendanceImportErrorHint('Unexpected server error')).toBeNull();
  });
});
