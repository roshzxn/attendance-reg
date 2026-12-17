/**
 * Authentication Service
 * Enforces strict Supabase Auth + public.user_roles verification.
 * Never falls back to hardcoded passwords, localStorage roles, or user_metadata.
 */

import { User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { ClassId, SubjectRecord } from '../types';
import { AuthUser, LoginResult, UserRole } from '../types/auth';
import { getFacultyByIdentifier } from '../data/faculty';
import { MASTER_STUDENTS } from '../data/students';
import { fetchAllSubjects } from './subjectService';

const LEGACY_AUTH_STORAGE_KEY = 'smart_cr_auth_user';
const LEGACY_CUSTOM_PASSWORDS_KEY = 'smart_cr_custom_passwords';

const VALID_ROLES: ReadonlySet<UserRole> = new Set(['admin', 'cr', 'faculty', 'student']);

interface UserRoleRow {
  user_id: string;
  email: string;
  role: string;
  class_id: string | null;
  name: string | null;
  student_id: string | null;
}

let activeLoginFlows = 0;

export function isAuthLoginInProgress(): boolean {
  return activeLoginFlows > 0;
}

function clearLegacyAuthStorage(): void {
  try {
    localStorage.removeItem(LEGACY_AUTH_STORAGE_KEY);
    localStorage.removeItem(LEGACY_CUSTOM_PASSWORDS_KEY);
  } catch {
    // ignore storage errors
  }
}

async function fetchUserRoleRow(userId: string): Promise<UserRoleRow | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('user_roles')
    .select('user_id, email, role, class_id, name, student_id')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return data as UserRoleRow;
}

async function buildVerifiedAuthUser(
  authUser: User,
  roleRow: UserRoleRow,
  loginIdentifier?: string
): Promise<{ user: AuthUser | null; error?: string }> {
  const normalizedRole = String(roleRow.role || '').toLowerCase() as UserRole;
  if (!VALID_ROLES.has(normalizedRole)) {
    return { user: null, error: 'Account has an unrecognized role assignment.' };
  }

  const email = (roleRow.email || authUser.email || '').toLowerCase();
  const baseClassId = (roleRow.class_id || undefined) as ClassId | undefined;

  if (normalizedRole === 'student') {
    const studentId = roleRow.student_id || undefined;
    let studentName = roleRow.name || 'Student';
    let studentClassId = baseClassId;

    if (studentId) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: studentRow } = await (supabase as any)
        .from('students')
        .select('student_id, name, class_id, active')
        .eq('student_id', studentId)
        .maybeSingle();

      if (studentRow) {
        if (studentRow.active === false) {
          return {
            user: null,
            error:
              'Your student account is currently deactivated. Please contact your Class Representative or Faculty.',
          };
        }
        if (studentRow.name) studentName = studentRow.name;
        if (studentRow.class_id) studentClassId = studentRow.class_id as ClassId;
      }
    }

    return {
      user: {
        id: authUser.id,
        email,
        name: studentName,
        role: 'student',
        student_id: studentId,
        class_id: studentClassId,
      },
    };
  }

  if (normalizedRole === 'faculty') {
    let dynamicSubjects: SubjectRecord[] = [];
    try {
      dynamicSubjects = await fetchAllSubjects();
    } catch {
      dynamicSubjects = [];
    }

    const facultyProfile = getFacultyByIdentifier(email, dynamicSubjects);
    const assignedSubjects = facultyProfile?.assignedSubjects || [];
    let defaultSubject = facultyProfile?.defaultSubject || assignedSubjects[0] || '';

    if (loginIdentifier) {
      const cleanIdentUpper = loginIdentifier.trim().toUpperCase();
      const matchedSubject = assignedSubjects.find(
        (subj) => subj.toUpperCase() === cleanIdentUpper
      );
      if (matchedSubject) {
        defaultSubject = matchedSubject;
      }
    }

    const displayName = roleRow.name || facultyProfile?.name || 'Faculty';
    const designation = facultyProfile?.designation || 'Faculty';

    return {
      user: {
        id: authUser.id,
        email,
        name: displayName,
        role: 'faculty',
        class_id: baseClassId || 'CSE-25',
        assignedSubjects,
        defaultSubject,
        facultyName: `${displayName} (${designation})`,
      },
    };
  }

  if (normalizedRole === 'cr') {
    return {
      user: {
        id: authUser.id,
        email,
        name: roleRow.name || 'Class Representative (CR)',
        role: 'cr',
        class_id: baseClassId || (email.includes('aids') ? 'AIDS-25' : 'CSE-25'),
      },
    };
  }

  return {
    user: {
      id: authUser.id,
      email,
      name: roleRow.name || 'System Administrator',
      role: 'admin',
      class_id: baseClassId || 'CSE-25',
    },
  };
}

/**
 * Verify active Supabase session against public.user_roles on boot or auth state refresh.
 */
export async function verifyCurrentSession(): Promise<AuthUser | null> {
  clearLegacyAuthStorage();

  if (!isSupabaseConfigured()) {
    return null;
  }

  try {
    const {
      data: { session },
      error,
    } = await supabase.auth.getSession();

    if (error || !session?.user) {
      return null;
    }

    const roleRow = await fetchUserRoleRow(session.user.id);
    if (!roleRow) {
      await supabase.auth.signOut();
      return null;
    }

    const { user } = await buildVerifiedAuthUser(session.user, roleRow);
    if (!user) {
      await supabase.auth.signOut();
      return null;
    }

    return user;
  } catch {
    return null;
  }
}

async function loginWithExpectedRole(
  identifier: string,
  password: string,
  expectedRole: UserRole,
  emptyIdentifierMessage: string
): Promise<LoginResult> {
  const cleanId = identifier.trim().toLowerCase();
  const cleanPass = password.trim();

  if (!cleanId) {
    return { success: false, error: emptyIdentifierMessage };
  }
  if (!cleanPass) {
    return { success: false, error: 'Please enter your password.' };
  }
  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Supabase authentication is not configured.' };
  }

  clearLegacyAuthStorage();
  activeLoginFlows++;

  try {
    // 1. Resolve login identifier via SECURITY DEFINER RPC (keeps user_roles private from anon)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: resolvedEmail, error: rpcError } = await (supabase as any).rpc(
      'resolve_login_email',
      {
        p_identifier: cleanId,
        p_expected_role: expectedRole,
      }
    );

    let emailToSignIn: string | null = null;
    if (!rpcError) {
      emailToSignIn =
        typeof resolvedEmail === 'string' && resolvedEmail.trim()
          ? resolvedEmail.trim().toLowerCase()
          : null;
    } else if (cleanId.includes('@')) {
      emailToSignIn = cleanId;
    } else if (expectedRole === 'student') {
      const matchedStudent = MASTER_STUDENTS.find(
        (s) => s.student_id.toLowerCase() === cleanId
      );
      if (matchedStudent?.email) {
        emailToSignIn = matchedStudent.email.trim().toLowerCase();
      }
    } else if (expectedRole === 'cr') {
      const crEmailMap: Record<string, string> = {
        'cr.cse25': 'cr.cse25@spiher.ac.in',
        'cse-25': 'cr.cse25@spiher.ac.in',
        'cr.aids25': 'cr.aids25@spiher.ac.in',
        'aids-25': 'cr.aids25@spiher.ac.in',
      };
      emailToSignIn = crEmailMap[cleanId] ?? null;
    }

    if (!emailToSignIn) {
      return {
        success: false,
        error: `No matching ${expectedRole} account found for "${identifier.trim()}".`,
      };
    }

    // 2. Authenticate credentials via Supabase Auth
    const { data, error } = await supabase.auth.signInWithPassword({
      email: emailToSignIn,
      password: cleanPass,
    });

    if (error || !data.user) {
      return {
        success: false,
        error: 'Invalid credentials. Please verify your login ID and password.',
      };
    }

    // 3. Enforce strict role verification from public.user_roles
    const roleRow = await fetchUserRoleRow(data.user.id);
    const actualRole = roleRow?.role?.toLowerCase();

    if (!roleRow || actualRole !== expectedRole) {
      await supabase.auth.signOut();
      return {
        success: false,
        error: `Access denied: this account is not authorized for the ${expectedRole} portal.`,
      };
    }

    const { user: verifiedUser, error: profileError } = await buildVerifiedAuthUser(
      data.user,
      roleRow,
      cleanId
    );

    if (!verifiedUser) {
      await supabase.auth.signOut();
      return {
        success: false,
        error: profileError || 'Unable to verify account profile.',
      };
    }

    return { success: true, user: verifiedUser };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Authentication failed.',
    };
  } finally {
    activeLoginFlows = Math.max(0, activeLoginFlows - 1);
  }
}

/**
 * Student Login (strictly role = 'student')
 */
export async function loginStudent(
  identifier: string,
  password: string
): Promise<LoginResult> {
  return loginWithExpectedRole(
    identifier,
    password,
    'student',
    'Please enter your registered college Email ID or Roll Number.'
  );
}

/**
 * CR / Attendance Marking Login (strictly role = 'cr')
 */
export async function loginCR(
  identifier: string,
  password: string
): Promise<LoginResult> {
  return loginWithExpectedRole(
    identifier,
    password,
    'cr',
    'Please enter your CR email or username.'
  );
}

/**
 * Faculty / Subject In-Charge Login (strictly role = 'faculty')
 */
export async function loginFaculty(
  identifier: string,
  password: string
): Promise<LoginResult> {
  return loginWithExpectedRole(
    identifier,
    password,
    'faculty',
    'Please enter your subject code or faculty email ID.'
  );
}

/**
 * Admin Portal Login (strictly role = 'admin')
 */
export async function loginAdmin(
  identifier: string,
  password: string
): Promise<LoginResult> {
  return loginWithExpectedRole(
    identifier,
    password,
    'admin',
    'Please enter your administrator email or username.'
  );
}

/**
 * Change Password for the currently signed-in user.
 * Re-authenticates current password via signInWithPassword before calling updateUser.
 */
export async function changeUserPassword(
  identifier: string,
  currentPass: string,
  newPass: string
): Promise<{ success: boolean; error?: string }> {
  const cleanOld = currentPass.trim();
  const cleanNew = newPass.trim();

  if (!cleanOld) {
    return { success: false, error: 'Current password is required.' };
  }

  if (!cleanNew || cleanNew.length < 6) {
    return { success: false, error: 'New password must be at least 6 characters long.' };
  }

  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Supabase authentication is not configured.' };
  }

  try {
    const {
      data: { user: sessionUser },
      error: sessionError,
    } = await supabase.auth.getUser();

    if (sessionError || !sessionUser?.email) {
      return {
        success: false,
        error: 'Your session has expired. Please sign in again before changing your password.',
      };
    }

    const email = sessionUser.email.toLowerCase();
    const cleanId = identifier.trim().toLowerCase();
    if (cleanId && cleanId.includes('@') && cleanId !== email) {
      return {
        success: false,
        error: 'You can only change the password for your currently signed-in account.',
      };
    }

    const { error: reauthError } = await supabase.auth.signInWithPassword({
      email,
      password: cleanOld,
    });

    if (reauthError) {
      return { success: false, error: 'Current password is incorrect.' };
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: cleanNew,
    });

    if (updateError) {
      return { success: false, error: updateError.message };
    }

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to update password.',
    };
  }
}

/**
 * Logout from Supabase Auth and clear legacy storage keys.
 */
export async function logoutUser(): Promise<void> {
  if (isSupabaseConfigured()) {
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore signOut network errors
    }
  }
  clearLegacyAuthStorage();
}
