import { Subject } from '../types';

/**
 * Legacy static subjects catalog cleared for Semester IV.
 * Subjects are now managed dynamically via Admin -> Subjects & Timetable
 * and persisted in Supabase (`public.subjects`) with localStorage fallback.
 */
export const SUBJECTS: Record<string, Subject> = {};
