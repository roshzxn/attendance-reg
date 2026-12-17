import { DayNumber, PeriodNumber, PeriodTiming } from '../types';

export interface BreakTiming {
  name: string;
  shortName: string;
  startTime: string;
  endTime: string;
  label: string;
  afterPeriod: PeriodNumber;
  isAttendancePeriod: false;
}

export const BREAK_TIMINGS: BreakTiming[] = [
  {
    name: 'Tea Break',
    shortName: 'TEA BREAK',
    startTime: '10:30',
    endTime: '10:45',
    label: '10:30 AM – 10:45 AM',
    afterPeriod: 2,
    isAttendancePeriod: false,
  },
  {
    name: 'Lunch Break',
    shortName: 'LUNCH BREAK',
    startTime: '12:45',
    endTime: '13:15',
    label: '12:45 PM – 1:15 PM',
    afterPeriod: 4,
    isAttendancePeriod: false,
  },
];

export const PERIOD_TIMINGS: PeriodTiming[] = [
  { period: 1, startTime: '08:30', endTime: '09:30', label: '8:30 AM – 9:30 AM' },
  { period: 2, startTime: '09:30', endTime: '10:30', label: '9:30 AM – 10:30 AM' },
  // Tea Break: 10:30 AM – 10:45 AM
  { period: 3, startTime: '10:45', endTime: '11:45', label: '10:45 AM – 11:45 AM' },
  { period: 4, startTime: '11:45', endTime: '12:45', label: '11:45 AM – 12:45 PM' },
  // Lunch Break: 12:45 PM – 1:15 PM
  { period: 5, startTime: '13:15', endTime: '14:10', label: '1:15 PM – 2:10 PM' },
  { period: 6, startTime: '14:10', endTime: '15:05', label: '2:10 PM – 3:05 PM' },
  { period: 7, startTime: '15:05', endTime: '16:00', label: '3:05 PM – 4:00 PM' },
];

export const DAY_ORDERS: { dayNumber: DayNumber; label: string; shortLabel: string }[] = [
  { dayNumber: 1, label: 'Day Order 1', shortLabel: 'DO 1' },
  { dayNumber: 2, label: 'Day Order 2', shortLabel: 'DO 2' },
  { dayNumber: 3, label: 'Day Order 3', shortLabel: 'DO 3' },
  { dayNumber: 4, label: 'Day Order 4', shortLabel: 'DO 4' },
  { dayNumber: 5, label: 'Day Order 5', shortLabel: 'DO 5' },
  { dayNumber: 6, label: 'Day Order 6', shortLabel: 'DO 6' },
];

/**
 * Legacy static Semester III timetable cleared for Semester IV.
 * Timetable periods are managed dynamically via Admin -> Subjects & Timetable
 * and stored in Supabase (`public.timetable`) with localStorage fallback.
 */
export const MASTER_TIMETABLE: Partial<
  Record<DayNumber, Partial<Record<PeriodNumber, { subjectShort: string; isLab: boolean }>>>
> = {};

export interface TimetableSlotLike {
  day_number: DayNumber | number;
  period_number: PeriodNumber | number;
  subject: string;
}

/**
 * Resolves the subject assigned to a (day, period) slot from dynamic timetable entries.
 * Returns 'UNASSIGNED' (or custom fallback) when no timetable has been configured yet.
 */
export function getSubjectForSlot(
  day: DayNumber,
  period: PeriodNumber,
  _classId: string,
  entries?: TimetableSlotLike[]
): string {
  if (entries && entries.length > 0) {
    const matched = entries.find(
      (e) => Number(e.day_number) === Number(day) && Number(e.period_number) === Number(period)
    );
    if (matched?.subject?.trim()) {
      return matched.subject.trim();
    }
  }
  const legacy = MASTER_TIMETABLE[day]?.[period];
  return legacy?.subjectShort || `Period ${period}`;
}

/**
 * Returns an empty seed list by default; Semester IV slots are added via Admin UI.
 */
export function getDefaultTimetableEntries(_classId: string): Array<{
  class_id: string;
  day_number: DayNumber;
  period_number: PeriodNumber;
  subject: string;
  start_time: string;
  end_time: string;
}> {
  return [];
}
