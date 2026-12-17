-- =============================================================================
-- Smart College CR Attendance Management System
-- Helper Script: Clear Legacy Timetable for Semester IV
-- Updated: 2026-12-17
-- Description:
--   Legacy Semester III timetable entries have been removed because Semester IV
--   subjects and timetable are managed dynamically via Admin -> Subjects & Timetable.
--   Running this script clears existing timetable rows so you start clean.
-- =============================================================================

DELETE FROM public.timetable WHERE class_id IN ('CSE-25', 'AIDS-25');

DO $$
BEGIN
    RAISE NOTICE 'OK: Timetable cleared for CSE-25 and AIDS-25. Configure Semester IV subjects & periods in the Admin UI.';
END $$;
