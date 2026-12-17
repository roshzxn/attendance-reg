/**
 * Semester Settings Service
 * Manages active semester title, classroom, and start/end date boundaries.
 * Syncs with Supabase `semester_settings` table and caches locally for offline use.
 */

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { SemesterSettings } from '../types';
import { DEFAULT_SEMESTER_SETTINGS } from '../lib/constants';

const STORAGE_KEY = 'smart_cr_semester_settings';

export interface AcademicMonthOption {
  value: string; // YYYY-MM
  label: string; // e.g. January 2027
}

export interface DatePresetOption {
  id: string;
  label: string;
  start: string;
  end: string;
}

export function getCachedSemesterSettings(): SemesterSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SemesterSettings>;
      return {
        semesterLabel: parsed.semesterLabel || DEFAULT_SEMESTER_SETTINGS.semesterLabel,
        shortLabel: parsed.shortLabel || DEFAULT_SEMESTER_SETTINGS.shortLabel,
        classroom: parsed.classroom || DEFAULT_SEMESTER_SETTINGS.classroom,
        startDate: parsed.startDate || DEFAULT_SEMESTER_SETTINGS.startDate,
        endDate: parsed.endDate || DEFAULT_SEMESTER_SETTINGS.endDate,
      };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_SEMESTER_SETTINGS };
}

function cacheSemesterSettings(settings: SemesterSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

/**
 * Fetch semester settings from Supabase, falling back to localStorage/defaults.
 */
export async function fetchSemesterSettings(): Promise<SemesterSettings> {
  if (isSupabaseConfigured()) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any)
        .from('semester_settings')
        .select('*')
        .eq('id', 'default')
        .maybeSingle();

      if (!error && data) {
        const resolved: SemesterSettings = {
          semesterLabel: data.semester_label || DEFAULT_SEMESTER_SETTINGS.semesterLabel,
          shortLabel: data.short_label || DEFAULT_SEMESTER_SETTINGS.shortLabel,
          classroom: data.classroom || DEFAULT_SEMESTER_SETTINGS.classroom,
          startDate: data.start_date || DEFAULT_SEMESTER_SETTINGS.startDate,
          endDate: data.end_date || DEFAULT_SEMESTER_SETTINGS.endDate,
        };
        cacheSemesterSettings(resolved);
        return resolved;
      }
    } catch {
      // fallback to cache below
    }
  }

  return getCachedSemesterSettings();
}

/**
 * Save semester settings to localStorage and sync to Supabase (if table exists).
 */
export async function saveSemesterSettings(
  settings: SemesterSettings
): Promise<{ settings: SemesterSettings; syncedToCloud: boolean; warning?: string }> {
  const clean: SemesterSettings = {
    semesterLabel: settings.semesterLabel.trim() || DEFAULT_SEMESTER_SETTINGS.semesterLabel,
    shortLabel: settings.shortLabel.trim() || DEFAULT_SEMESTER_SETTINGS.shortLabel,
    classroom: settings.classroom.trim() || DEFAULT_SEMESTER_SETTINGS.classroom,
    startDate: settings.startDate || DEFAULT_SEMESTER_SETTINGS.startDate,
    endDate: settings.endDate || DEFAULT_SEMESTER_SETTINGS.endDate,
  };

  cacheSemesterSettings(clean);

  if (isSupabaseConfigured()) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sb = supabase as any;
      const { error } = await sb.from('semester_settings').upsert(
        {
          id: 'default',
          semester_label: clean.semesterLabel,
          short_label: clean.shortLabel,
          classroom: clean.classroom,
          start_date: clean.startDate,
          end_date: clean.endDate,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

      // Best-effort sync of classes.semester label too
      await sb
        .from('classes')
        .update({ semester: clean.semesterLabel })
        .in('class_id', ['CSE-25', 'AIDS-25']);

      if (!error) {
        return { settings: clean, syncedToCloud: true };
      }

      return {
        settings: clean,
        syncedToCloud: false,
        warning: `Saved locally. Run the Semester IV SQL migration in Supabase to sync settings across devices (${error.message}).`,
      };
    } catch (err) {
      return {
        settings: clean,
        syncedToCloud: false,
        warning: `Saved locally (${String(err)}).`,
      };
    }
  }

  return { settings: clean, syncedToCloud: false };
}

/**
 * Generate month dropdown options covering [startDate, endDate] (and current month).
 */
export function getAcademicMonthsForSettings(
  settings: SemesterSettings = getCachedSemesterSettings()
): AcademicMonthOption[] {
  const startYm = settings.startDate.slice(0, 7);
  const endYm = settings.endDate.slice(0, 7);
  const now = new Date();
  const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const minYm = startYm < currentYm ? startYm : startYm;
  const maxYm = endYm > currentYm ? endYm : currentYm;

  const [sy, sm] = minYm.split('-').map((n) => parseInt(n, 10));
  const [ey, em] = maxYm.split('-').map((n) => parseInt(n, 10));

  const months: AcademicMonthOption[] = [];
  let y = sy;
  let m = sm;
  let safety = 0;

  while ((y < ey || (y === ey && m <= em)) && safety < 36) {
    const value = `${y}-${String(m).padStart(2, '0')}`;
    const dt = new Date(y, m - 1, 1);
    const label = dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    months.push({ value, label });

    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
    safety++;
  }

  return months;
}

/**
 * Pick current calendar month if within semester window, else semester start month.
 */
export function getDefaultMonthForSettings(
  settings: SemesterSettings = getCachedSemesterSettings()
): string {
  const now = new Date();
  const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const startYm = settings.startDate.slice(0, 7);
  const endYm = settings.endDate.slice(0, 7);

  if (currentYm >= startYm && currentYm <= endYm) {
    return currentYm;
  }
  return startYm;
}

/**
 * Generate date range presets for Monthly Period Register Grid & Backlog Entry.
 */
export function getMultiMonthPresetsForSettings(
  settings: SemesterSettings = getCachedSemesterSettings()
): DatePresetOption[] {
  const months = getAcademicMonthsForSettings(settings);
  const defaultYm = getDefaultMonthForSettings(settings);
  const [cy, cm] = defaultYm.split('-').map((n) => parseInt(n, 10));
  const lastDay = new Date(cy, cm, 0).getDate();
  const curMonthLabel =
    months.find((m) => m.value === defaultYm)?.label || defaultYm;

  const presets: DatePresetOption[] = [
    {
      id: 'active-semester',
      label: `${settings.shortLabel} Full Semester (${settings.startDate} to ${settings.endDate})`,
      start: settings.startDate,
      end: settings.endDate,
    },
    {
      id: 'current-month',
      label: `Current Month (${curMonthLabel})`,
      start: `${defaultYm}-01`,
      end: `${defaultYm}-${String(lastDay).padStart(2, '0')}`,
    },
    {
      id: 'unlimited-all-time',
      label: 'All Time / Include Previous Semesters',
      start: '2026-06-01',
      end: '2028-05-31',
    },
  ];

  return presets;
}
