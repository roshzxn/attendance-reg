-- =============================================================================
-- Smart College CR Attendance Management System
-- Migration: 20261217000003 - Provision student_faces Table & Strict RLS
-- Created: 2026-12-17
-- Description:
--   Creates public.student_faces (referenced by faceRecognitionService.ts)
--   so Face ID enrollments sync cleanly to Supabase without 404 PGRST205,
--   protected by strict authenticated role-based RLS policies.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.student_faces (
    student_id    TEXT        PRIMARY KEY REFERENCES public.students(student_id) ON DELETE CASCADE,
    class_id      TEXT        REFERENCES public.classes(class_id) ON DELETE CASCADE,
    student_name  TEXT        NOT NULL,
    face_images   JSONB       NOT NULL DEFAULT '[]'::jsonb,
    descriptors   JSONB       NOT NULL DEFAULT '[]'::jsonb,
    quality_score NUMERIC     DEFAULT 95,
    enrolled_at   TIMESTAMPTZ DEFAULT NOW(),
    created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_faces_class_id
    ON public.student_faces(class_id);

ALTER TABLE public.student_faces ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.student_faces FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_faces TO authenticated;

DO $$
DECLARE
    v_pol RECORD;
BEGIN
    FOR v_pol IN
        SELECT policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'student_faces'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.student_faces', v_pol.policyname);
    END LOOP;
END $$;

CREATE POLICY "student_faces_select_role_scoped"
    ON public.student_faces FOR SELECT
    TO authenticated
    USING (
        public.get_current_role() IN ('admin', 'cr', 'faculty')
        OR (
            public.get_current_role() = 'student'
            AND student_id = public.get_current_student_id()
        )
    );

CREATE POLICY "student_faces_insert_admin_or_cr"
    ON public.student_faces FOR INSERT
    TO authenticated
    WITH CHECK (
        public.get_current_role() = 'admin'
        OR (
            public.get_current_role() = 'cr'
            AND (
                public.get_current_class_id() IS NULL
                OR class_id = public.get_current_class_id()
            )
        )
    );

CREATE POLICY "student_faces_update_admin_or_cr"
    ON public.student_faces FOR UPDATE
    TO authenticated
    USING (
        public.get_current_role() = 'admin'
        OR (
            public.get_current_role() = 'cr'
            AND (
                public.get_current_class_id() IS NULL
                OR class_id = public.get_current_class_id()
            )
        )
    )
    WITH CHECK (
        public.get_current_role() = 'admin'
        OR (
            public.get_current_role() = 'cr'
            AND (
                public.get_current_class_id() IS NULL
                OR class_id = public.get_current_class_id()
            )
        )
    );

CREATE POLICY "student_faces_delete_admin_or_cr"
    ON public.student_faces FOR DELETE
    TO authenticated
    USING (
        public.get_current_role() = 'admin'
        OR (
            public.get_current_role() = 'cr'
            AND (
                public.get_current_class_id() IS NULL
                OR class_id = public.get_current_class_id()
            )
        )
    );
