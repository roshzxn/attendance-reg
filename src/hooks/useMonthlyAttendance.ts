import { useState, useEffect, useCallback, useMemo } from 'react';
import { ClassId } from '../types';
import { Student } from '../services/studentService';
import {
  fetchMonthClassAttendance,
  computeMonthlyClassData,
} from '../services/monthlyAttendanceService';
import {
  getAcademicMonthsForSettings,
  getCachedSemesterSettings,
  getDefaultMonthForSettings,
} from '../services/semesterSettingsService';

export function useMonthlyAttendance(
  classId: ClassId,
  students: Student[],
  defaultMonth?: string
) {
  const settings = getCachedSemesterSettings();
  const academicMonths = useMemo(
    () => getAcademicMonthsForSettings(settings),
    [settings.startDate, settings.endDate]
  );

  const [selectedMonth, setSelectedMonth] = useState<string>(
    () => defaultMonth || getDefaultMonthForSettings(settings)
  );
  const [rawMonthRecords, setRawMonthRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeStudents = useMemo(() => students.filter((s) => s.active !== false), [students]);

  const loadMonthData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const studentIds = activeStudents.map((s) => s.student_id);
      const records = await fetchMonthClassAttendance(classId, selectedMonth, studentIds);
      setRawMonthRecords(records);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [classId, selectedMonth, activeStudents]);

  useEffect(() => {
    loadMonthData();
  }, [loadMonthData]);

  const { summaries, overview } = useMemo(() => {
    return computeMonthlyClassData(activeStudents, rawMonthRecords);
  }, [activeStudents, rawMonthRecords]);

  const currentMonthLabel = useMemo(() => {
    return (
      academicMonths.find((m) => m.value === selectedMonth)?.label || selectedMonth
    );
  }, [academicMonths, selectedMonth]);

  return {
    selectedMonth,
    setSelectedMonth,
    currentMonthLabel,
    monthlySummaries: summaries,
    monthlyOverview: overview,
    academicMonths,
    loading,
    error,
    reload: loadMonthData,
  };
}
