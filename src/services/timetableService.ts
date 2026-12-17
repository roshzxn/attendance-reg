/**
 * Timetable Service — Supabase CRUD and local cache for Semester IV
 * No hardcoded Semester III fallback; returns [] when timetable is not yet configured.
 */

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { ClassId, DayNumber, PeriodNumber } from '../types';

export interface TimetableEntry {
  timetable_id: string;
  class_id: string;
  day_number: DayNumber;
  period_number: PeriodNumber;
  subject: string;
  start_time: string;
  end_time: string;
}

const LOCAL_TIMETABLE_PREFIX = 'smart_cr_timetable_';

function getLocalTimetable(classId: string): TimetableEntry[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_TIMETABLE_PREFIX}${classId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as TimetableEntry[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function saveLocalTimetable(classId: string, entries: TimetableEntry[]): void {
  try {
    localStorage.setItem(`${LOCAL_TIMETABLE_PREFIX}${classId}`, JSON.stringify(entries));
  } catch {
    // ignore
  }
}

/**
 * Fetch timetable from Supabase (with offline localStorage fallback).
 * Returns [] cleanly when no timetable has been configured yet.
 */
export async function fetchTimetable(
  classId: string,
  dayNumber?: DayNumber
): Promise<{ data: TimetableEntry[]; isLocalFallback: boolean }> {
  if (isSupabaseConfigured()) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let query = (supabase as any)
        .from('timetable')
        .select('*')
        .eq('class_id', classId)
        .order('day_number', { ascending: true })
        .order('period_number', { ascending: true });

      if (dayNumber) {
        query = query.eq('day_number', dayNumber);
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        const rows = data as TimetableEntry[];
        if (!dayNumber) {
          saveLocalTimetable(classId, rows);
        }
        return { data: rows, isLocalFallback: false };
      }
    } catch {
      // Fallback to local cache below when offline
    }
  }

  const local = getLocalTimetable(classId);
  const filtered = dayNumber
    ? local.filter((d) => Number(d.day_number) === Number(dayNumber))
    : local;

  return { data: filtered, isLocalFallback: true };
}

/**
 * Upsert or insert a single timetable period entry in Supabase & local cache
 */
export async function saveTimetableEntry(entry: {
  timetable_id?: string;
  class_id: string;
  day_number: DayNumber;
  period_number: PeriodNumber;
  subject: string;
  start_time: string;
  end_time: string;
}): Promise<void> {
  const formatTime = (t: string) => (t.length === 5 ? `${t}:00` : t);
  const payload = {
    class_id: entry.class_id,
    day_number: entry.day_number,
    period_number: entry.period_number,
    subject: entry.subject.trim().toUpperCase(),
    start_time: formatTime(entry.start_time),
    end_time: formatTime(entry.end_time),
  };

  if (isSupabaseConfigured()) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sb = supabase as any;

    if (entry.timetable_id && !entry.timetable_id.startsWith('local-')) {
      const { error } = await sb
        .from('timetable')
        .update(payload)
        .eq('timetable_id', entry.timetable_id);
      if (error) throw new Error(error.message);
      return;
    }

    const { data: existing } = await sb
      .from('timetable')
      .select('timetable_id')
      .eq('class_id', entry.class_id)
      .eq('day_number', entry.day_number)
      .eq('period_number', entry.period_number)
      .maybeSingle();

    if (existing?.timetable_id) {
      const { error } = await sb
        .from('timetable')
        .update(payload)
        .eq('timetable_id', existing.timetable_id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await sb.from('timetable').insert(payload);
      if (error) throw new Error(error.message);
    }
    return;
  }

  // Offline local cache write
  const existingLocal = getLocalTimetable(entry.class_id).filter(
    (e) => !(e.day_number === entry.day_number && e.period_number === entry.period_number)
  );
  const localItem: TimetableEntry = {
    timetable_id:
      entry.timetable_id ||
      `local-${entry.class_id}-${entry.day_number}-${entry.period_number}-${Date.now()}`,
    ...payload,
  };
  saveLocalTimetable(entry.class_id, [...existingLocal, localItem]);
}

/**
 * Delete a timetable entry from Supabase & local cache
 */
export async function deleteTimetableEntry(
  timetableId: string,
  classId?: string
): Promise<void> {
  if (isSupabaseConfigured() && !timetableId.startsWith('local-')) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any)
      .from('timetable')
      .delete()
      .eq('timetable_id', timetableId);

    if (error) throw new Error(error.message);
  }

  if (classId) {
    const remaining = getLocalTimetable(classId).filter(
      (e) => e.timetable_id !== timetableId
    );
    saveLocalTimetable(classId, remaining);
  }
}

/**
 * Clear all timetable entries for a class (useful to wipe legacy/draft schedules)
 */
export async function clearTimetable(classId: string): Promise<{ deletedCount: number }> {
  const current = await fetchTimetable(classId);
  const count = current.data.length;

  if (isSupabaseConfigured()) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any)
      .from('timetable')
      .delete()
      .eq('class_id', classId);
    if (error) throw new Error(error.message);
  }

  saveLocalTimetable(classId, []);
  return { deletedCount: count };
}

/**
 * Copy all configured timetable slots from one class to sibling class
 */
export async function copyTimetableToClass(
  fromClassId: ClassId,
  toClassId: ClassId
): Promise<{ copiedCount: number }> {
  const source = await fetchTimetable(fromClassId);
  if (source.data.length === 0) {
    return { copiedCount: 0 };
  }

  if (isSupabaseConfigured()) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sb = supabase as any;
    const { error: delErr } = await sb.from('timetable').delete().eq('class_id', toClassId);
    if (delErr) throw new Error(delErr.message);

    const rows = source.data.map((item) => ({
      class_id: toClassId,
      day_number: item.day_number,
      period_number: item.period_number,
      subject: item.subject,
      start_time: item.start_time,
      end_time: item.end_time,
    }));

    const { error: insErr } = await sb.from('timetable').insert(rows);
    if (insErr) throw new Error(insErr.message);
  }

  const copiedLocal: TimetableEntry[] = source.data.map((item, idx) => ({
    ...item,
    timetable_id: `local-${toClassId}-${item.day_number}-${item.period_number}-${idx}`,
    class_id: toClassId,
  }));
  saveLocalTimetable(toClassId, copiedLocal);

  return { copiedCount: source.data.length };
}
