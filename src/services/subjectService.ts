/**
 * Dynamic Subject Service
 * Manages per-class Semester IV subjects & faculty mappings in Supabase + localStorage.
 */

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { ClassId, SubjectRecord } from '../types';

const STORAGE_PREFIX = 'smart_cr_subjects_';

function getStorageKey(classId: string): string {
  return `${STORAGE_PREFIX}${classId}`;
}

export function getCachedSubjects(classId: string): SubjectRecord[] {
  try {
    const raw = localStorage.getItem(getStorageKey(classId));
    if (raw) {
      const parsed = JSON.parse(raw) as SubjectRecord[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function saveCachedSubjects(classId: string, list: SubjectRecord[]): void {
  try {
    localStorage.setItem(getStorageKey(classId), JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function getCachedSubjectsMap(classId: string): Record<string, SubjectRecord> {
  const map: Record<string, SubjectRecord> = {};
  for (const s of getCachedSubjects(classId)) {
    map[s.shortForm.toUpperCase()] = s;
  }
  return map;
}

export function getAllCachedSubjects(): SubjectRecord[] {
  const seen = new Set<string>();
  const combined: SubjectRecord[] = [];
  for (const cid of ['CSE-25', 'AIDS-25']) {
    for (const s of getCachedSubjects(cid)) {
      const key = `${s.class_id}:${s.shortForm.toUpperCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(s);
      }
    }
  }
  return combined;
}

function mapDbRowToSubject(row: Record<string, unknown>): SubjectRecord {
  return {
    subject_id: String(row.subject_id),
    class_id: String(row.class_id) as ClassId,
    code: String(row.code || ''),
    shortForm: String(row.short_form || '').toUpperCase(),
    name: String(row.name || ''),
    hoursPerWeek: String(row.hours_per_week || '4'),
    facultyName: String(row.faculty_name || ''),
    facultyUsername: row.faculty_username ? String(row.faculty_username) : undefined,
    isLab: Boolean(row.is_lab),
    created_at: row.created_at ? String(row.created_at) : undefined,
  };
}

const SUBJECT_SELECT_COLUMNS =
  'subject_id, class_id, code, short_form, name, hours_per_week, faculty_name, faculty_username, is_lab, created_at';

/**
 * Fetch configured subjects for a class. Returns [] when none are configured yet.
 */
export async function fetchSubjects(classId: string): Promise<SubjectRecord[]> {
  if (isSupabaseConfigured()) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any)
        .from('subjects')
        .select(SUBJECT_SELECT_COLUMNS)
        .eq('class_id', classId)
        .order('is_lab', { ascending: true })
        .order('short_form', { ascending: true });

      if (!error && Array.isArray(data)) {
        const mapped = data.map(mapDbRowToSubject);
        saveCachedSubjects(classId, mapped);
        return mapped;
      }
    } catch {
      // fallback to local cache below
    }
  }

  return getCachedSubjects(classId);
}

/**
 * Fetch subjects across all classes (used by dynamic Faculty auth & login chips).
 */
export async function fetchAllSubjects(): Promise<SubjectRecord[]> {
  if (isSupabaseConfigured()) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any)
        .from('subjects')
        .select(SUBJECT_SELECT_COLUMNS)
        .order('short_form', { ascending: true });

      if (!error && Array.isArray(data)) {
        const mapped = data.map(mapDbRowToSubject);
        saveCachedSubjects(
          'CSE-25',
          mapped.filter((s) => s.class_id === 'CSE-25')
        );
        saveCachedSubjects(
          'AIDS-25',
          mapped.filter((s) => s.class_id === 'AIDS-25')
        );
        return mapped;
      }
    } catch {
      // fallback below
    }
  }

  return getAllCachedSubjects();
}

export interface SaveSubjectInput {
  subject_id?: string;
  class_id: ClassId;
  code: string;
  shortForm: string;
  name: string;
  hoursPerWeek: string;
  facultyName: string;
  facultyUsername?: string;
  facultyPassword?: string;
  isLab: boolean;
}

/**
 * Save or update a subject in Supabase and localStorage.
 */
export async function saveSubject(
  input: SaveSubjectInput
): Promise<{ record: SubjectRecord; syncedToCloud: boolean; warning?: string }> {
  const cleanShort = input.shortForm.trim().toUpperCase();
  if (!cleanShort) {
    throw new Error('Subject short form (e.g. CN, OS, ML LAB) is required.');
  }
  if (!input.name.trim()) {
    throw new Error('Subject full name is required.');
  }

  const cleanPassword = input.facultyPassword?.trim() || '';
  if (cleanPassword && cleanPassword.length < 6) {
    throw new Error('Faculty password must be at least 6 characters long.');
  }

  const now = new Date().toISOString();
  const payload = {
    class_id: input.class_id,
    code: input.code.trim().toUpperCase(),
    short_form: cleanShort,
    name: input.name.trim(),
    hours_per_week: input.hoursPerWeek.trim() || '4',
    faculty_name: input.facultyName.trim(),
    faculty_username: input.facultyUsername?.trim().toLowerCase() || null,
    faculty_password: null,
    is_lab: Boolean(input.isLab),
  };

  let savedRecord: SubjectRecord | null = null;
  let syncedToCloud = false;
  let warning: string | undefined;

  if (isSupabaseConfigured()) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sb = supabase as any;
      if (input.subject_id && !input.subject_id.startsWith('local-')) {
        const { data, error } = await sb
          .from('subjects')
          .update(payload)
          .eq('subject_id', input.subject_id)
          .select(SUBJECT_SELECT_COLUMNS)
          .single();

        if (!error && data) {
          savedRecord = mapDbRowToSubject(data);
          syncedToCloud = true;
        } else if (error) {
          warning = `Saved locally; Supabase sync pending (${error.message}).`;
        }
      } else {
        const { data, error } = await sb
          .from('subjects')
          .upsert(payload, { onConflict: 'class_id,short_form' })
          .select(SUBJECT_SELECT_COLUMNS)
          .single();

        if (!error && data) {
          savedRecord = mapDbRowToSubject(data);
          syncedToCloud = true;
        } else if (error) {
          warning = `Saved locally; Supabase sync pending (${error.message}).`;
        }
      }

      if (cleanPassword) {
        const cleanUsername = (input.facultyUsername || cleanShort)
          .trim()
          .toLowerCase()
          .replace(/\s+/g, '');
        const facultyEmail = cleanUsername.includes('@')
          ? cleanUsername
          : `faculty.${cleanUsername}@spiher.ac.in`;

        const { error: authRpcError } = await sb.rpc('admin_upsert_faculty_auth', {
          p_email: facultyEmail,
          p_password: cleanPassword,
          p_name: input.facultyName.trim() || `${cleanShort} Faculty`,
        });

        if (authRpcError) {
          const authMsg = `Faculty Auth provisioning failed (${authRpcError.message}).`;
          warning = warning ? `${warning} ${authMsg}` : authMsg;
        }
      }
    } catch (err) {
      warning = `Saved locally (${String(err)}).`;
    }
  }

  if (!savedRecord) {
    savedRecord = {
      subject_id:
        input.subject_id || `local-subj-${input.class_id}-${cleanShort}-${Date.now()}`,
      class_id: input.class_id,
      code: payload.code,
      shortForm: cleanShort,
      name: payload.name,
      hoursPerWeek: payload.hours_per_week,
      facultyName: payload.faculty_name,
      facultyUsername: payload.faculty_username || undefined,
      isLab: payload.is_lab,
      created_at: now,
    };
  }

  // Update local cache
  const existing = getCachedSubjects(input.class_id).filter(
    (s) =>
      s.subject_id !== savedRecord!.subject_id &&
      s.shortForm.toUpperCase() !== cleanShort
  );
  saveCachedSubjects(input.class_id, [...existing, savedRecord]);

  return { record: savedRecord, syncedToCloud, warning };
}

/**
 * Delete a subject by ID from Supabase and localStorage.
 */
export async function deleteSubject(subjectId: string, classId: ClassId): Promise<void> {
  if (isSupabaseConfigured() && !subjectId.startsWith('local-')) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase as any)
        .from('subjects')
        .delete()
        .eq('subject_id', subjectId);
      if (error) throw new Error(error.message);
    } catch {
      // Continue updating local cache if offline/table missing
    }
  }

  const remaining = getCachedSubjects(classId).filter((s) => s.subject_id !== subjectId);
  saveCachedSubjects(classId, remaining);
}

/**
 * Copy all subjects from one class (e.g. CSE-25) to sibling class (e.g. AIDS-25).
 */
export async function copySubjectsToClass(
  fromClassId: ClassId,
  toClassId: ClassId
): Promise<{ copiedCount: number }> {
  const sourceSubjects = await fetchSubjects(fromClassId);
  let count = 0;

  for (const subj of sourceSubjects) {
    await saveSubject({
      class_id: toClassId,
      code: subj.code,
      shortForm: subj.shortForm,
      name: subj.name,
      hoursPerWeek: subj.hoursPerWeek,
      facultyName: subj.facultyName,
      facultyUsername: subj.facultyUsername,
      isLab: subj.isLab,
    });
    count++;
  }

  return { copiedCount: count };
}
