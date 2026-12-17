-- =============================================================================
-- Smart College CR Attendance Management System
-- Migration: 20261217000001 - Transition to Year II / Semester IV
-- Created: 2026-12-17
-- Description:
--   1. Updates classes.semester to Year II / Semester IV.
--   2. Clears legacy Semester III timetable entries (new timetable will be
--      added via Admin -> Subjects & Timetable once released).
--   3. Creates public.subjects for dynamic per-class Subject & Faculty management.
--   4. Creates public.semester_settings for configurable semester dates,
--      labels, and classroom across all devices.
--   5. Preserves all 60 students, Face ID enrollments, and historical Sem III
--      attendance / day_cycle_log records (isolated by semester start_date).
-- =============================================================================

-- 1. Update active semester label on classes
UPDATE public.classes
SET semester = 'Year II / Semester IV'
WHERE class_id IN ('CSE-25', 'AIDS-25');

-- Allow Admin UI to update classes metadata if needed
DROP POLICY IF EXISTS "classes_update_anon" ON public.classes;
CREATE POLICY "classes_update_anon"
    ON public.classes FOR UPDATE
    TO anon
    USING (true)
    WITH CHECK (true);

-- 2. Clear legacy Semester III timetable entries
DELETE FROM public.timetable
WHERE class_id IN ('CSE-25', 'AIDS-25');

-- 3. Create dynamic subjects table
CREATE TABLE IF NOT EXISTS public.subjects (
    subject_id        UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id          TEXT        NOT NULL REFERENCES public.classes(class_id) ON DELETE CASCADE,
    code              TEXT        NOT NULL DEFAULT '',
    short_form        TEXT        NOT NULL,
    name              TEXT        NOT NULL,
    hours_per_week    TEXT        NOT NULL DEFAULT '4',
    faculty_name      TEXT        NOT NULL DEFAULT '',
    faculty_username  TEXT,
    faculty_password  TEXT,
    is_lab            BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (class_id, short_form)
);

CREATE INDEX IF NOT EXISTS idx_subjects_class_id
    ON public.subjects (class_id);

ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "subjects_select_anon" ON public.subjects;
CREATE POLICY "subjects_select_anon"
    ON public.subjects FOR SELECT
    TO anon
    USING (true);

DROP POLICY IF EXISTS "subjects_insert_anon" ON public.subjects;
CREATE POLICY "subjects_insert_anon"
    ON public.subjects FOR INSERT
    TO anon
    WITH CHECK (true);

DROP POLICY IF EXISTS "subjects_update_anon" ON public.subjects;
CREATE POLICY "subjects_update_anon"
    ON public.subjects FOR UPDATE
    TO anon
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "subjects_delete_anon" ON public.subjects;
CREATE POLICY "subjects_delete_anon"
    ON public.subjects FOR DELETE
    TO anon
    USING (true);

-- 4. Create configurable semester_settings table
CREATE TABLE IF NOT EXISTS public.semester_settings (
    id              TEXT        PRIMARY KEY DEFAULT 'default',
    semester_label  TEXT        NOT NULL DEFAULT 'Year II / Semester IV',
    short_label     TEXT        NOT NULL DEFAULT 'Sem IV',
    classroom       TEXT        NOT NULL DEFAULT 'Room 245',
    start_date      DATE        NOT NULL DEFAULT '2026-12-17',
    end_date        DATE        NOT NULL DEFAULT '2027-05-31',
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.semester_settings (
    id,
    semester_label,
    short_label,
    classroom,
    start_date,
    end_date
) VALUES (
    'default',
    'Year II / Semester IV',
    'Sem IV',
    'Room 245',
    '2026-12-17',
    '2027-05-31'
)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.semester_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "semester_settings_select_anon" ON public.semester_settings;
CREATE POLICY "semester_settings_select_anon"
    ON public.semester_settings FOR SELECT
    TO anon
    USING (true);

DROP POLICY IF EXISTS "semester_settings_insert_anon" ON public.semester_settings;
CREATE POLICY "semester_settings_insert_anon"
    ON public.semester_settings FOR INSERT
    TO anon
    WITH CHECK (true);

DROP POLICY IF EXISTS "semester_settings_update_anon" ON public.semester_settings;
CREATE POLICY "semester_settings_update_anon"
    ON public.semester_settings FOR UPDATE
    TO anon
    USING (true)
    WITH CHECK (true);

DO $$
BEGIN
    RAISE NOTICE 'OK: Semester IV transition completed. Legacy timetable cleared; subjects & semester_settings ready.';
END $$;
