/**
 * Admin Settings & System Control Service
 * Handles password-protected admin operations:
 *   1. Full System Diagnostics & Health Monitor
 *   2. Attendance, Day-Cycle, and Roster Resets
 *   3. 1-Click Database JSON Backup & Restore
 *   4. Bulk Student Operations (Reactivate all, Reset passwords)
 *   5. Full Factory Reset
 */

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { ClassId } from '../types';
import { MASTER_STUDENTS } from '../data/students';
import { fetchStudents } from './studentService';

export interface SystemDiagnostics {
  isDatabaseConnected: boolean;
  totalStudents: number;
  activeStudents: number;
  deactivatedStudents: number;
  totalAttendanceRecords: number;
  totalDayCycleEntries: number;
  totalHolidays: number;
  lastBackupDate?: string;
  storageSizeBytes: number;
}

export interface BackupPayload {
  version: string;
  exportedAt: string;
  institution: string;
  classes: string[];
  students: any[];
  attendance: any[];
  dayCycleLogs: Record<string, any[]>;
}

/**
 * Verify Admin Password via Supabase Auth for the currently signed-in admin email.
 */
export async function verifyAdminPassword(
  password: string,
  adminEmail?: string
): Promise<boolean> {
  const cleanPass = password.trim();
  if (!cleanPass || !isSupabaseConfigured()) return false;

  try {
    let targetEmail = adminEmail?.trim().toLowerCase();
    if (!targetEmail) {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      targetEmail = session?.user?.email?.toLowerCase();
    }

    if (!targetEmail) return false;

    const { data, error } = await supabase.auth.signInWithPassword({
      email: targetEmail,
      password: cleanPass,
    });

    if (error || !data.user) return false;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: roleRow } = await (supabase as any)
      .from('user_roles')
      .select('role')
      .eq('user_id', data.user.id)
      .maybeSingle();

    return roleRow?.role === 'admin';
  } catch {
    return false;
  }
}

function estimateSmartCrStorageBytes(): number {
  let totalBytes = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('smart_cr_')) {
      const val = localStorage.getItem(key);
      totalBytes += (key.length + (val ? val.length : 0)) * 2;
    }
  }
  return totalBytes;
}

/**
 * Get comprehensive system health and storage diagnostics
 */
export async function getSystemDiagnostics(): Promise<SystemDiagnostics> {
  let totalStudents = 0;
  let activeStudents = 0;
  let totalAttendanceRecords = 0;
  let totalDayCycleEntries = 0;
  let totalHolidays = 0;
  let isDatabaseConnected = false;

  // Prefer live Supabase table counts when online & authenticated
  if (isSupabaseConfigured() && (typeof navigator === 'undefined' || navigator.onLine)) {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const sb = supabase as any;
        const [stuTotalRes, stuActiveRes, attRes, dcRes, holRes] = await Promise.all([
          sb.from('students').select('*', { count: 'exact', head: true }),
          sb.from('students').select('*', { count: 'exact', head: true }).eq('active', true),
          sb.from('attendance').select('*', { count: 'exact', head: true }),
          sb.from('day_cycle_log').select('*', { count: 'exact', head: true }),
          sb.from('day_cycle_log').select('*', { count: 'exact', head: true }).eq('is_holiday', true),
        ]);

        if (!stuTotalRes.error && !attRes.error && !dcRes.error) {
          isDatabaseConnected = true;
          totalStudents = stuTotalRes.count ?? 0;
          activeStudents = stuActiveRes.error ? totalStudents : stuActiveRes.count ?? 0;
          totalAttendanceRecords = attRes.count ?? 0;
          totalDayCycleEntries = dcRes.count ?? 0;
          totalHolidays = holRes.error ? 0 : holRes.count ?? 0;

          return {
            isDatabaseConnected,
            totalStudents,
            activeStudents,
            deactivatedStudents: Math.max(0, totalStudents - activeStudents),
            totalAttendanceRecords,
            totalDayCycleEntries,
            totalHolidays,
            storageSizeBytes: estimateSmartCrStorageBytes(),
          };
        }
      }
    } catch {
      // Fallback to localStorage cache diagnostics below
    }
  }

  // Fallback: LocalStorage cache diagnostics
  try {
    const raw = localStorage.getItem('smart_cr_students_cache');
    const studentsList = raw ? JSON.parse(raw) : MASTER_STUDENTS;
    totalStudents = studentsList.length;
    activeStudents = studentsList.filter((s: any) => s.active !== false).length;
  } catch {
    totalStudents = MASTER_STUDENTS.length;
    activeStudents = MASTER_STUDENTS.length;
  }

  // Attendance
  try {
    const raw = localStorage.getItem('smart_cr_attendance_records');
    if (raw) {
      const list = JSON.parse(raw);
      totalAttendanceRecords = Array.isArray(list) ? list.length : 0;
    }
  } catch {
    totalAttendanceRecords = 0;
  }

  // Day Cycles
  for (const c of ['CSE-25', 'AIDS-25']) {
    try {
      const raw = localStorage.getItem(`smart_cr_day_cycle_${c}`);
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list)) {
          totalDayCycleEntries += list.length;
          totalHolidays += list.filter((e: any) => e.is_holiday).length;
        }
      }
    } catch {
      // ignore
    }
  }

  return {
    isDatabaseConnected,
    totalStudents,
    activeStudents,
    deactivatedStudents: totalStudents - activeStudents,
    totalAttendanceRecords,
    totalDayCycleEntries,
    totalHolidays,
    storageSizeBytes: estimateSmartCrStorageBytes(),
  };
}

/**
 * Reset Attendance Records for a specific class or both classes
 */
export async function resetAttendance(classId?: ClassId): Promise<number> {
  let deletedCount = 0;

  try {
    const raw = localStorage.getItem('smart_cr_attendance_records');
    if (raw) {
      const list: any[] = JSON.parse(raw);
      if (classId) {
        const remaining = list.filter((r) => {
          const recClassId = r.class_id || (r.student_id?.startsWith('SPC25CSU6') ? 'AIDS-25' : 'CSE-25');
          return recClassId !== classId;
        });
        deletedCount = list.length - remaining.length;
        localStorage.setItem('smart_cr_attendance_records', JSON.stringify(remaining));
      } else {
        deletedCount = list.length;
        localStorage.removeItem('smart_cr_attendance_records');
  localStorage.removeItem('spiher_offline_sync_queue');
      }
    }
  } catch {
    // ignore
  }

  // If Supabase configured, delete from database
  if (isSupabaseConfigured()) {
    try {
      if (classId) {
        const students = await fetchStudents(classId);
        const sIds = students.map((s) => s.student_id);
        if (sIds.length > 0) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          await (supabase as any).from('attendance').delete().in('student_id', sIds);
        }
      } else {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (supabase as any).from('attendance').delete().neq('attendance_id', '00000000-0000-0000-0000-000000000000');
      }
    } catch {
      // ignore
    }
  }

  return deletedCount;
}

/**
 * Reset Day-Cycle Logs and Holidays
 */
export async function resetDayCycle(classId?: ClassId): Promise<number> {
  let count = 0;
  const classesToReset = classId ? [classId] : ['CSE-25', 'AIDS-25'];

  for (const c of classesToReset) {
    try {
      const key = `smart_cr_day_cycle_${c}`;
      const raw = localStorage.getItem(key);
      if (raw) {
        const list = JSON.parse(raw);
        count += list.length;
      }
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }

  if (isSupabaseConfigured()) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let q = (supabase as any).from('day_cycle_log').delete();
      if (classId) {
        q = q.eq('class_id', classId);
      } else {
        q = q.neq('date', '1900-01-01');
      }
      await q;
    } catch {
      // ignore
    }
  }

  return count;
}

/**
 * Restore Official Master Student Roster (44 CSE-25 + 16 AIDS-25 = 60 students)
 */
export async function restoreMasterRoster(classId?: ClassId): Promise<number> {
  const masterList = MASTER_STUDENTS.map((s) => ({
    student_id: s.student_id,
    class_id: s.class_id as ClassId,
    name: s.name,
    email: s.email || null,
    active: true,
  }));

  let targetList = masterList;
  if (classId) {
    try {
      const raw = localStorage.getItem('smart_cr_students_cache');
      const existing: any[] = raw ? JSON.parse(raw) : masterList;
      const otherClass = existing.filter((s) => s.class_id !== classId);
      const restoredThisClass = masterList.filter((s) => s.class_id === classId);
      targetList = [...otherClass, ...restoredThisClass];
    } catch {
      targetList = masterList;
    }
  }

  localStorage.setItem('smart_cr_students_cache', JSON.stringify(targetList));

  if (isSupabaseConfigured()) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any).from('students').upsert(
        targetList.map((s) => ({
          student_id: s.student_id,
          class_id: s.class_id,
          name: s.name,
          email: s.email,
          active: true,
        }))
      );
    } catch {
      // ignore
    }
  }

  return targetList.length;
}

/**
 * Reactivate all deactivated students in 1-Click
 */
export async function reactivateAllStudents(classId?: ClassId): Promise<number> {
  let updatedCount = 0;
  try {
    const raw = localStorage.getItem('smart_cr_students_cache');
    const students: any[] = raw ? JSON.parse(raw) : MASTER_STUDENTS;
    const updated = students.map((s) => {
      if (!classId || s.class_id === classId) {
        if (!s.active) updatedCount++;
        return { ...s, active: true };
      }
      return s;
    });
    localStorage.setItem('smart_cr_students_cache', JSON.stringify(updated));
  } catch {
    // ignore
  }

  if (isSupabaseConfigured()) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let q = (supabase as any).from('students').update({ active: true });
      if (classId) q = q.eq('class_id', classId);
      else q = q.eq('active', false);
      await q;
    } catch {
      // ignore
    }
  }

  return updatedCount;
}

/**
 * Export Complete Full Database JSON Backup
 */
export async function exportFullDatabaseBackup(): Promise<string> {
  const studentsRaw = localStorage.getItem('smart_cr_students_cache');
  const attendanceRaw = localStorage.getItem('smart_cr_attendance_records');
  const cseCycleRaw = localStorage.getItem('smart_cr_day_cycle_CSE-25');
  const aidsCycleRaw = localStorage.getItem('smart_cr_day_cycle_AIDS-25');

  const payload: BackupPayload = {
    version: '2.0.0',
    exportedAt: new Date().toISOString(),
    institution: "St. Peter's Institute of Higher Education and Research (SPIHER)",
    classes: ['CSE-25', 'AIDS-25'],
    students: studentsRaw ? JSON.parse(studentsRaw) : MASTER_STUDENTS,
    attendance: attendanceRaw ? JSON.parse(attendanceRaw) : [],
    dayCycleLogs: {
      'CSE-25': cseCycleRaw ? JSON.parse(cseCycleRaw) : [],
      'AIDS-25': aidsCycleRaw ? JSON.parse(aidsCycleRaw) : [],
    },
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Import and Restore Database from JSON Backup
 */
export async function importFullDatabaseBackup(jsonString: string): Promise<{ success: boolean; stats: any }> {
  const data: BackupPayload = JSON.parse(jsonString);

  if (!data.classes || !Array.isArray(data.students)) {
    throw new Error('Invalid backup file format. Missing students or classes array.');
  }

  // Restore students
  localStorage.setItem('smart_cr_students_cache', JSON.stringify(data.students));

  // Restore attendance
  if (Array.isArray(data.attendance)) {
    localStorage.setItem('smart_cr_attendance_records', JSON.stringify(data.attendance));
  }

  // Restore day cycles
  if (data.dayCycleLogs) {
    for (const [classId, logs] of Object.entries(data.dayCycleLogs)) {
      localStorage.setItem(`smart_cr_day_cycle_${classId}`, JSON.stringify(logs));
    }
  }

  return {
    success: true,
    stats: {
      studentsCount: data.students.length,
      attendanceCount: data.attendance ? data.attendance.length : 0,
      classes: data.classes,
      exportedAt: data.exportedAt,
    },
  };
}

/**
 * Full Factory Reset — Completely resets attendance, calendar & restores master roster
 */
export async function executeFullFactoryReset(): Promise<{ success: boolean; message: string }> {
  // Clear attendance
  localStorage.removeItem('smart_cr_attendance_records');
  localStorage.removeItem('spiher_offline_sync_queue');

  // Clear day cycles and pending offline sync queue
  localStorage.removeItem('smart_cr_day_cycle_CSE-25');
  localStorage.removeItem('smart_cr_day_cycle_AIDS-25');
  localStorage.removeItem('spiher_offline_sync_queue');

  // Restore master roster
  await restoreMasterRoster();

  // If Supabase connected, clear database tables
  if (isSupabaseConfigured()) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any).from('attendance').delete().neq('attendance_id', '00000000-0000-0000-0000-000000000000');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any).from('day_cycle_log').delete().neq('date', '1900-01-01');
    } catch {
      // ignore
    }
  }

  return {
    success: true,
    message: 'System has been restored to factory default state. All 60 master students restored, attendance wiped, and calendar reset.',
  };
}

/**
 * Clear old semester operational data (attendance, day_cycle_log, timetable, holidays)
 * while strictly keeping all student details, Face ID enrollments, and classes intact.
 */
export async function clearOldSemesterDataKeepStudents(): Promise<{
  success: boolean;
  message: string;
}> {
  localStorage.removeItem('smart_cr_attendance_records');
  localStorage.removeItem('spiher_offline_sync_queue');
  localStorage.removeItem('smart_cr_day_cycle_CSE-25');
  localStorage.removeItem('smart_cr_day_cycle_AIDS-25');
  localStorage.removeItem('smart_cr_timetable_CSE-25');
  localStorage.removeItem('smart_cr_timetable_AIDS-25');
  localStorage.removeItem('smart_cr_subjects_CSE-25');
  localStorage.removeItem('smart_cr_subjects_AIDS-25');

  if (isSupabaseConfigured()) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sb = supabase as any;
    await sb.from('attendance').delete().neq('attendance_id', '00000000-0000-0000-0000-000000000000');
    await sb.from('day_cycle_log').delete().neq('date', '1900-01-01');
    await sb.from('timetable').delete().in('class_id', ['CSE-25', 'AIDS-25']);
    await sb.from('holidays').delete().neq('holiday_id', '00000000-0000-0000-0000-000000000000');
  }

  return {
    success: true,
    message: 'Cleared old attendance, day-cycle logs, timetable, and holidays. All student records and Face IDs were preserved.',
  };
}
