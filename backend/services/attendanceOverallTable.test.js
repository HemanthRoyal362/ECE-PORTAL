jest.mock('../config/database', () => ({
  connectDB: jest.fn(),
}));

const { connectDB } = require('../config/database');
const {
  ensureSubjectAttendanceSummaryTable,
  resetSubjectAttendanceSummaryTableCacheForTests,
} = require('./attendanceOverallTable');

describe('ensureSubjectAttendanceSummaryTable', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetSubjectAttendanceSummaryTableCacheForTests();
  });

  it('creates the summary table and supporting indexes when needed', async () => {
    const query = jest.fn().mockResolvedValue([[], []]);
    connectDB.mockResolvedValue({ query });

    await ensureSubjectAttendanceSummaryTable();

    expect(connectDB).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalled();

    const executedSql = query.mock.calls.map(([sql]) => String(sql));
    expect(executedSql.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS subject_attendance_summary'))).toBe(true);
    expect(executedSql.some((sql) => sql.includes('CREATE UNIQUE INDEX IF NOT EXISTS idx_subject_attendance_summary_student_subject'))).toBe(true);
    expect(executedSql.some((sql) => sql.includes('reporting_period_start'))).toBe(true);
    expect(executedSql.some((sql) => sql.includes('reporting_period_end'))).toBe(true);
  });

  it('reuses the cached ensure state after the first successful run', async () => {
    const query = jest.fn().mockResolvedValue([[], []]);
    connectDB.mockResolvedValue({ query });

    await ensureSubjectAttendanceSummaryTable();
    await ensureSubjectAttendanceSummaryTable();

    expect(connectDB).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledTimes(11);
  });

  it('uses the provided executor without touching the shared pool cache', async () => {
    const executor = {
      query: jest.fn().mockResolvedValue([[], []]),
    };

    await ensureSubjectAttendanceSummaryTable(executor);

    expect(connectDB).not.toHaveBeenCalled();
    expect(executor.query).toHaveBeenCalled();
  });
});
