-- =============================================================================
-- Smart College CR Attendance Management System
-- Cleanup Script: Delete Old Semester III Data (Preserve Student Details)
-- Created: 2026-12-17
-- Description:
--   Deletes all legacy Semester III operational data:
--     - attendance
--     - day_cycle_log
--     - timetable
--     - holidays
--   Strictly preserves:
--     - students (all 60 student records)
--     - classes (updates semester label to Year II / Semester IV)
-- =============================================================================

DELETE FROM public.attendance;
DELETE FROM public.day_cycle_log;
DELETE FROM public.timetable;
DELETE FROM public.holidays;

UPDATE public.classes
SET semester = 'Year II / Semester IV'
WHERE class_id IN ('CSE-25', 'AIDS-25');

DO $$
DECLARE
    v_students INTEGER;
    v_attendance INTEGER;
    v_cycle INTEGER;
    v_timetable INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_students FROM public.students;
    SELECT COUNT(*) INTO v_attendance FROM public.attendance;
    SELECT COUNT(*) INTO v_cycle FROM public.day_cycle_log;
    SELECT COUNT(*) INTO v_timetable FROM public.timetable;
    RAISE NOTICE 'OK: Cleanup complete. Students preserved: %, Attendance: %, Day Cycle: %, Timetable: %',
        v_students, v_attendance, v_cycle, v_timetable;
END $$;
