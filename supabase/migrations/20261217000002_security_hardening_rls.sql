-- =============================================================================
-- Smart College CR Attendance Management System
-- Migration: 20261217000002 - Security Hardening & Strict Role-Based RLS
-- Created: 2026-12-17
-- Description:
--   1. Ensures public.user_roles exists and expands role CHECK to
--      ('admin', 'cr', 'faculty', 'student').
--   2. Seeds the general faculty account (faculty@spiher.ac.in / Faculty#2026).
--   3. Hardens public.get_current_role() to read strictly from public.user_roles
--      (never trusting client-editable JWT user_metadata), and adds
--      public.get_current_student_id() and public.get_current_class_id().
--   4. Adds SECURITY DEFINER RPC resolve_login_email(p_identifier, p_expected_role)
--      for safe roll-number / username / subject-code login lookup without
--      exposing public.user_roles to anon.
--   5. Adds SECURITY DEFINER RPC admin_upsert_faculty_auth(p_email, p_password, p_name)
--      restricted strictly to get_current_role() = 'admin'.
--   6. Replaces all permissive anon RLS policies across classes, students,
--      timetable, day_cycle_log, attendance, holidays, subjects,
--      semester_settings, and user_roles with strict authenticated policies.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- 1. Ensure user_roles table & expand role CHECK constraint
-- ============================================================
CREATE TABLE IF NOT EXISTS public.user_roles (
    user_id     UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email       TEXT        UNIQUE NOT NULL,
    role        TEXT        NOT NULL CHECK (role IN ('admin', 'cr', 'faculty', 'student')),
    class_id    TEXT        REFERENCES public.classes(class_id),
    name        TEXT,
    student_id  TEXT,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS role TEXT;
ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS class_id TEXT;
ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS student_id TEXT;
ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Drop any pre-existing role CHECK constraint and recreate with 'faculty' included
DO $$
DECLARE
    v_constraint_name TEXT;
BEGIN
    FOR v_constraint_name IN
        SELECT c.conname
        FROM pg_constraint c
        WHERE c.conrelid = 'public.user_roles'::regclass
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%role%'
    LOOP
        EXECUTE format('ALTER TABLE public.user_roles DROP CONSTRAINT IF EXISTS %I', v_constraint_name);
    END LOOP;
END $$;

ALTER TABLE public.user_roles
    ADD CONSTRAINT user_roles_role_check
    CHECK (role IN ('admin', 'cr', 'faculty', 'student'));

-- ============================================================
-- 2. Internal Auth User Provisioning Helper (Privileged)
-- ============================================================
CREATE OR REPLACE FUNCTION public.create_or_update_auth_user(
    p_email       TEXT,
    p_password    TEXT,
    p_role        TEXT,
    p_name        TEXT,
    p_class_id    TEXT DEFAULT NULL,
    p_student_id  TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
    v_email         TEXT;
    v_user_id       UUID;
    v_encrypted_pw  TEXT;
BEGIN
    v_email := LOWER(TRIM(COALESCE(p_email, '')));
    IF v_email = '' THEN
        RAISE EXCEPTION 'Email cannot be empty';
    END IF;

    IF p_role NOT IN ('admin', 'cr', 'faculty', 'student') THEN
        RAISE EXCEPTION 'Invalid role: %', p_role;
    END IF;

    v_encrypted_pw := crypt(p_password, gen_salt('bf'));

    SELECT id INTO v_user_id
    FROM auth.users
    WHERE LOWER(email) = v_email
    LIMIT 1;

    IF v_user_id IS NULL THEN
        v_user_id := gen_random_uuid();

        INSERT INTO auth.users (
            instance_id,
            id,
            aud,
            role,
            email,
            encrypted_password,
            email_confirmed_at,
            raw_app_meta_data,
            raw_user_meta_data,
            created_at,
            updated_at,
            confirmation_token,
            email_change,
            email_change_token_new,
            recovery_token
        ) VALUES (
            '00000000-0000-0000-0000-000000000000',
            v_user_id,
            'authenticated',
            'authenticated',
            v_email,
            v_encrypted_pw,
            NOW(),
            '{"provider":"email","providers":["email"]}',
            jsonb_build_object(
                'role', p_role,
                'name', p_name,
                'class_id', p_class_id,
                'student_id', p_student_id
            ),
            NOW(),
            NOW(),
            '',
            '',
            '',
            ''
        );
    ELSE
        UPDATE auth.users
        SET email = v_email,
            encrypted_password = v_encrypted_pw,
            email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
            raw_user_meta_data = jsonb_build_object(
                'role', p_role,
                'name', p_name,
                'class_id', p_class_id,
                'student_id', p_student_id
            ),
            updated_at = NOW()
        WHERE id = v_user_id;
    END IF;

    INSERT INTO public.user_roles (user_id, email, role, class_id, name, student_id, updated_at)
    VALUES (v_user_id, v_email, p_role, p_class_id, p_name, p_student_id, NOW())
    ON CONFLICT (user_id) DO UPDATE
    SET email = EXCLUDED.email,
        role = EXCLUDED.role,
        class_id = EXCLUDED.class_id,
        name = EXCLUDED.name,
        student_id = EXCLUDED.student_id,
        updated_at = NOW();

    RETURN v_user_id;
END;
$$;

-- Never allow anon or authenticated clients to invoke create_or_update_auth_user directly
REVOKE ALL ON FUNCTION public.create_or_update_auth_user(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;

-- Seed General Faculty account
SELECT public.create_or_update_auth_user(
    'faculty@spiher.ac.in',
    'Faculty#2026',
    'faculty',
    'Class Advisor / General Faculty',
    'CSE-25',
    NULL
);

-- ============================================================
-- 3. Hardened Role & Identity Lookup Helpers (user_roles only)
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_current_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        (SELECT ur.role FROM public.user_roles ur WHERE ur.user_id = auth.uid() LIMIT 1),
        'anon'
    );
$$;

CREATE OR REPLACE FUNCTION public.get_current_student_id()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT ur.student_id
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
    LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_current_class_id()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT ur.class_id
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
    LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_current_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_current_student_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_current_class_id() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_current_role() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_current_student_id() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_current_class_id() TO anon, authenticated;

-- ============================================================
-- 4. Safe Login Identifier Resolution RPC (No anon table exposure)
-- ============================================================
CREATE OR REPLACE FUNCTION public.resolve_login_email(
    p_identifier     TEXT,
    p_expected_role  TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_id               TEXT;
    v_role             TEXT;
    v_email            TEXT;
    v_candidate_email  TEXT;
BEGIN
    v_id := LOWER(TRIM(COALESCE(p_identifier, '')));
    v_role := LOWER(TRIM(COALESCE(p_expected_role, '')));

    IF v_id = '' OR v_role NOT IN ('admin', 'cr', 'faculty', 'student') THEN
        RETURN NULL;
    END IF;

    IF v_role = 'student' THEN
        SELECT ur.email INTO v_email
        FROM public.user_roles ur
        WHERE ur.role = 'student'
          AND (
              LOWER(ur.email) = v_id
              OR LOWER(COALESCE(ur.student_id, '')) = v_id
          )
        LIMIT 1;

        IF v_email IS NOT NULL THEN
            RETURN LOWER(v_email);
        END IF;

        -- Fallback to active students table if user_roles row is keyed only by email
        SELECT LOWER(s.email) INTO v_email
        FROM public.students s
        WHERE s.active = TRUE
          AND s.email IS NOT NULL
          AND (
              LOWER(s.student_id) = v_id
              OR LOWER(s.email) = v_id
          )
          AND NOT EXISTS (
              SELECT 1
              FROM public.user_roles ur2
              WHERE LOWER(ur2.email) = LOWER(s.email)
                AND ur2.role <> 'student'
          )
        LIMIT 1;

        RETURN v_email;
    END IF;

    IF v_role = 'cr' THEN
        SELECT ur.email INTO v_email
        FROM public.user_roles ur
        WHERE ur.role = 'cr'
          AND LOWER(ur.email) = v_id
        LIMIT 1;

        IF v_email IS NOT NULL THEN
            RETURN LOWER(v_email);
        END IF;

        IF v_id IN ('cr', 'cr@spiher.ac.in', 'cr.cse25', 'cse-25', 'cse25') THEN
            SELECT ur.email INTO v_email
            FROM public.user_roles ur
            WHERE ur.role = 'cr'
              AND (LOWER(ur.email) = 'cr.cse25@spiher.ac.in' OR UPPER(COALESCE(ur.class_id, '')) = 'CSE-25')
            LIMIT 1;
            RETURN LOWER(v_email);
        END IF;

        IF v_id IN ('cr.aids25', 'aids-25', 'aids25') THEN
            SELECT ur.email INTO v_email
            FROM public.user_roles ur
            WHERE ur.role = 'cr'
              AND (LOWER(ur.email) = 'cr.aids25@spiher.ac.in' OR UPPER(COALESCE(ur.class_id, '')) = 'AIDS-25')
            LIMIT 1;
            RETURN LOWER(v_email);
        END IF;

        RETURN NULL;
    END IF;

    IF v_role = 'faculty' THEN
        SELECT ur.email INTO v_email
        FROM public.user_roles ur
        WHERE ur.role = 'faculty'
          AND LOWER(ur.email) = v_id
        LIMIT 1;

        IF v_email IS NOT NULL THEN
            RETURN LOWER(v_email);
        END IF;

        IF v_id IN ('faculty', 'advisor', 'classadvisor', 'faculty@spiher.ac.in') THEN
            SELECT ur.email INTO v_email
            FROM public.user_roles ur
            WHERE ur.role = 'faculty'
              AND LOWER(ur.email) = 'faculty@spiher.ac.in'
            LIMIT 1;
            RETURN LOWER(v_email);
        END IF;

        -- Resolve via configured Semester IV subjects (short_form or faculty_username)
        SELECT CASE
            WHEN s.faculty_username IS NOT NULL AND POSITION('@' IN TRIM(s.faculty_username)) > 0
                THEN LOWER(TRIM(s.faculty_username))
            ELSE 'faculty.' || LOWER(REGEXP_REPLACE(COALESCE(NULLIF(TRIM(s.faculty_username), ''), s.short_form), '\s+', '', 'g')) || '@spiher.ac.in'
        END
        INTO v_candidate_email
        FROM public.subjects s
        WHERE LOWER(TRIM(s.short_form)) = v_id
           OR LOWER(TRIM(COALESCE(s.faculty_username, ''))) = v_id
           OR LOWER(REGEXP_REPLACE(COALESCE(NULLIF(TRIM(s.faculty_username), ''), s.short_form), '\s+', '', 'g')) = v_id
        LIMIT 1;

        IF v_candidate_email IS NOT NULL THEN
            SELECT ur.email INTO v_email
            FROM public.user_roles ur
            WHERE ur.role = 'faculty'
              AND LOWER(ur.email) = v_candidate_email
            LIMIT 1;

            IF v_email IS NOT NULL THEN
                RETURN LOWER(v_email);
            END IF;
        END IF;

        -- Fallback match by local-part of faculty user_roles emails
        SELECT ur.email INTO v_email
        FROM public.user_roles ur
        WHERE ur.role = 'faculty'
          AND (
              LOWER(SPLIT_PART(ur.email, '@', 1)) = v_id
              OR LOWER(SPLIT_PART(ur.email, '@', 1)) = 'faculty.' || v_id
          )
        LIMIT 1;

        RETURN LOWER(v_email);
    END IF;

    IF v_role = 'admin' THEN
        SELECT ur.email INTO v_email
        FROM public.user_roles ur
        WHERE ur.role = 'admin'
          AND LOWER(ur.email) = v_id
        LIMIT 1;

        IF v_email IS NOT NULL THEN
            RETURN LOWER(v_email);
        END IF;

        IF v_id = 'admin' THEN
            SELECT ur.email INTO v_email
            FROM public.user_roles ur
            WHERE ur.role = 'admin'
            ORDER BY (LOWER(ur.email) = 'admin@spiher.ac.in') DESC, ur.created_at ASC
            LIMIT 1;
            RETURN LOWER(v_email);
        END IF;

        RETURN NULL;
    END IF;

    RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_login_email(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_login_email(TEXT, TEXT) TO anon, authenticated;

-- ============================================================
-- 5. Admin-Only Faculty Auth Provisioning RPC
-- ============================================================
CREATE OR REPLACE FUNCTION public.admin_upsert_faculty_auth(
    p_email     TEXT,
    p_password  TEXT,
    p_name      TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
    v_email  TEXT;
    v_pass   TEXT;
    v_name   TEXT;
BEGIN
    IF public.get_current_role() <> 'admin' THEN
        RAISE EXCEPTION 'Forbidden: administrator privileges required'
            USING ERRCODE = '42501';
    END IF;

    v_email := LOWER(TRIM(COALESCE(p_email, '')));
    v_pass  := TRIM(COALESCE(p_password, ''));
    v_name  := COALESCE(NULLIF(TRIM(p_name), ''), 'Subject Faculty');

    IF v_email = '' OR POSITION('@' IN v_email) = 0 THEN
        RAISE EXCEPTION 'Valid faculty email is required'
            USING ERRCODE = '22023';
    END IF;

    IF LENGTH(v_pass) < 6 THEN
        RAISE EXCEPTION 'Faculty password must be at least 6 characters'
            USING ERRCODE = '22023';
    END IF;

    RETURN public.create_or_update_auth_user(
        v_email,
        v_pass,
        'faculty',
        v_name,
        'CSE-25',
        NULL
    );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_upsert_faculty_auth(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_upsert_faculty_auth(TEXT, TEXT, TEXT) TO authenticated;

-- ============================================================
-- 6. Scrub any legacy plaintext faculty passwords from subjects
-- ============================================================
UPDATE public.subjects
SET faculty_password = NULL
WHERE faculty_password IS NOT NULL;

-- ============================================================
-- 7. Drop ALL legacy permissive RLS policies across the 9 tables
-- ============================================================
DO $$
DECLARE
    v_tbl TEXT;
    v_pol RECORD;
BEGIN
    FOREACH v_tbl IN ARRAY ARRAY[
        'classes',
        'students',
        'timetable',
        'day_cycle_log',
        'attendance',
        'holidays',
        'subjects',
        'semester_settings',
        'user_roles'
    ]
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tbl);

        FOR v_pol IN
            SELECT policyname
            FROM pg_policies
            WHERE schemaname = 'public'
              AND tablename = v_tbl
        LOOP
            EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_pol.policyname, v_tbl);
        END LOOP;
    END LOOP;
END $$;

-- ============================================================
-- 8. Strict Role-Based RLS Policies (authenticated ONLY)
-- ============================================================

-- ------------------------------------------------------------
-- user_roles: users can read own row; admins can read & manage all
-- ------------------------------------------------------------
CREATE POLICY "user_roles_select_own_or_admin"
    ON public.user_roles FOR SELECT
    TO authenticated
    USING (
        user_id = auth.uid()
        OR public.get_current_role() = 'admin'
    );

CREATE POLICY "user_roles_admin_insert"
    ON public.user_roles FOR INSERT
    TO authenticated
    WITH CHECK (public.get_current_role() = 'admin');

CREATE POLICY "user_roles_admin_update"
    ON public.user_roles FOR UPDATE
    TO authenticated
    USING (public.get_current_role() = 'admin')
    WITH CHECK (public.get_current_role() = 'admin');

CREATE POLICY "user_roles_admin_delete"
    ON public.user_roles FOR DELETE
    TO authenticated
    USING (public.get_current_role() = 'admin');

-- ------------------------------------------------------------
-- classes: all authenticated roles can read; admin full write
-- ------------------------------------------------------------
CREATE POLICY "classes_select_authenticated"
    ON public.classes FOR SELECT
    TO authenticated
    USING (public.get_current_role() IN ('admin', 'cr', 'faculty', 'student'));

CREATE POLICY "classes_admin_insert"
    ON public.classes FOR INSERT
    TO authenticated
    WITH CHECK (public.get_current_role() = 'admin');

CREATE POLICY "classes_admin_update"
    ON public.classes FOR UPDATE
    TO authenticated
    USING (public.get_current_role() = 'admin')
    WITH CHECK (public.get_current_role() = 'admin');

CREATE POLICY "classes_admin_delete"
    ON public.classes FOR DELETE
    TO authenticated
    USING (public.get_current_role() = 'admin');

-- ------------------------------------------------------------
-- students: admin/cr/faculty read; student reads own row;
--           admin full write; cr write (class-scoped if class_id set)
-- ------------------------------------------------------------
CREATE POLICY "students_select_role_scoped"
    ON public.students FOR SELECT
    TO authenticated
    USING (
        public.get_current_role() IN ('admin', 'cr', 'faculty')
        OR (
            public.get_current_role() = 'student'
            AND student_id = public.get_current_student_id()
        )
    );

CREATE POLICY "students_insert_admin_or_cr"
    ON public.students FOR INSERT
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

CREATE POLICY "students_update_admin_or_cr"
    ON public.students FOR UPDATE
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

CREATE POLICY "students_delete_admin_or_cr"
    ON public.students FOR DELETE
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

-- ------------------------------------------------------------
-- timetable: all authenticated roles can read; admin full write
-- ------------------------------------------------------------
CREATE POLICY "timetable_select_authenticated"
    ON public.timetable FOR SELECT
    TO authenticated
    USING (public.get_current_role() IN ('admin', 'cr', 'faculty', 'student'));

CREATE POLICY "timetable_admin_insert"
    ON public.timetable FOR INSERT
    TO authenticated
    WITH CHECK (public.get_current_role() = 'admin');

CREATE POLICY "timetable_admin_update"
    ON public.timetable FOR UPDATE
    TO authenticated
    USING (public.get_current_role() = 'admin')
    WITH CHECK (public.get_current_role() = 'admin');

CREATE POLICY "timetable_admin_delete"
    ON public.timetable FOR DELETE
    TO authenticated
    USING (public.get_current_role() = 'admin');

-- ------------------------------------------------------------
-- day_cycle_log: all authenticated roles can read;
--                admin full write; cr write (class-scoped if class_id set)
-- ------------------------------------------------------------
CREATE POLICY "day_cycle_log_select_authenticated"
    ON public.day_cycle_log FOR SELECT
    TO authenticated
    USING (public.get_current_role() IN ('admin', 'cr', 'faculty', 'student'));

CREATE POLICY "day_cycle_log_insert_admin_or_cr"
    ON public.day_cycle_log FOR INSERT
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

CREATE POLICY "day_cycle_log_update_admin_or_cr"
    ON public.day_cycle_log FOR UPDATE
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

CREATE POLICY "day_cycle_log_delete_admin_or_cr"
    ON public.day_cycle_log FOR DELETE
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

-- ------------------------------------------------------------
-- attendance: admin/cr/faculty read; student reads own attendance;
--             admin full write; cr write (scoped to CR's class)
-- ------------------------------------------------------------
CREATE POLICY "attendance_select_role_scoped"
    ON public.attendance FOR SELECT
    TO authenticated
    USING (
        public.get_current_role() IN ('admin', 'cr', 'faculty')
        OR (
            public.get_current_role() = 'student'
            AND student_id = public.get_current_student_id()
        )
    );

CREATE POLICY "attendance_insert_admin_or_cr"
    ON public.attendance FOR INSERT
    TO authenticated
    WITH CHECK (
        public.get_current_role() = 'admin'
        OR (
            public.get_current_role() = 'cr'
            AND EXISTS (
                SELECT 1
                FROM public.students s
                WHERE s.student_id = attendance.student_id
                  AND (
                      public.get_current_class_id() IS NULL
                      OR s.class_id = public.get_current_class_id()
                  )
            )
        )
    );

CREATE POLICY "attendance_update_admin_or_cr"
    ON public.attendance FOR UPDATE
    TO authenticated
    USING (
        public.get_current_role() = 'admin'
        OR (
            public.get_current_role() = 'cr'
            AND EXISTS (
                SELECT 1
                FROM public.students s
                WHERE s.student_id = attendance.student_id
                  AND (
                      public.get_current_class_id() IS NULL
                      OR s.class_id = public.get_current_class_id()
                  )
            )
        )
    )
    WITH CHECK (
        public.get_current_role() = 'admin'
        OR (
            public.get_current_role() = 'cr'
            AND EXISTS (
                SELECT 1
                FROM public.students s
                WHERE s.student_id = attendance.student_id
                  AND (
                      public.get_current_class_id() IS NULL
                      OR s.class_id = public.get_current_class_id()
                  )
            )
        )
    );

CREATE POLICY "attendance_delete_admin_or_cr"
    ON public.attendance FOR DELETE
    TO authenticated
    USING (
        public.get_current_role() = 'admin'
        OR (
            public.get_current_role() = 'cr'
            AND EXISTS (
                SELECT 1
                FROM public.students s
                WHERE s.student_id = attendance.student_id
                  AND (
                      public.get_current_class_id() IS NULL
                      OR s.class_id = public.get_current_class_id()
                  )
            )
        )
    );

-- ------------------------------------------------------------
-- holidays: all authenticated roles can read; admin full write
-- ------------------------------------------------------------
CREATE POLICY "holidays_select_authenticated"
    ON public.holidays FOR SELECT
    TO authenticated
    USING (public.get_current_role() IN ('admin', 'cr', 'faculty', 'student'));

CREATE POLICY "holidays_admin_insert"
    ON public.holidays FOR INSERT
    TO authenticated
    WITH CHECK (public.get_current_role() = 'admin');

CREATE POLICY "holidays_admin_update"
    ON public.holidays FOR UPDATE
    TO authenticated
    USING (public.get_current_role() = 'admin')
    WITH CHECK (public.get_current_role() = 'admin');

CREATE POLICY "holidays_admin_delete"
    ON public.holidays FOR DELETE
    TO authenticated
    USING (public.get_current_role() = 'admin');

-- ------------------------------------------------------------
-- subjects: all authenticated roles can read; admin full write
-- ------------------------------------------------------------
CREATE POLICY "subjects_select_authenticated"
    ON public.subjects FOR SELECT
    TO authenticated
    USING (public.get_current_role() IN ('admin', 'cr', 'faculty', 'student'));

CREATE POLICY "subjects_admin_insert"
    ON public.subjects FOR INSERT
    TO authenticated
    WITH CHECK (public.get_current_role() = 'admin');

CREATE POLICY "subjects_admin_update"
    ON public.subjects FOR UPDATE
    TO authenticated
    USING (public.get_current_role() = 'admin')
    WITH CHECK (public.get_current_role() = 'admin');

CREATE POLICY "subjects_admin_delete"
    ON public.subjects FOR DELETE
    TO authenticated
    USING (public.get_current_role() = 'admin');

-- ------------------------------------------------------------
-- semester_settings: all authenticated roles can read; admin full write
-- ------------------------------------------------------------
CREATE POLICY "semester_settings_select_authenticated"
    ON public.semester_settings FOR SELECT
    TO authenticated
    USING (public.get_current_role() IN ('admin', 'cr', 'faculty', 'student'));

CREATE POLICY "semester_settings_admin_insert"
    ON public.semester_settings FOR INSERT
    TO authenticated
    WITH CHECK (public.get_current_role() = 'admin');

CREATE POLICY "semester_settings_admin_update"
    ON public.semester_settings FOR UPDATE
    TO authenticated
    USING (public.get_current_role() = 'admin')
    WITH CHECK (public.get_current_role() = 'admin');

CREATE POLICY "semester_settings_admin_delete"
    ON public.semester_settings FOR DELETE
    TO authenticated
    USING (public.get_current_role() = 'admin');

DO $$
BEGIN
    RAISE NOTICE 'OK: Security hardening applied — strict role-based RLS enabled on all 9 tables, faculty@spiher.ac.in seeded.';
END $$;
