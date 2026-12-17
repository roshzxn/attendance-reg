/**
 * Authentication Service
 * Seamlessly integrates Supabase Auth for CR, Admin, and Students with local fallback.
 *   1. Supabase Auth: Attempts supabase.auth.signInWithPassword()
 *   2. Fallback: Verifies local credentials when offline or before Supabase Auth seeding
 *   3. Custom Passwords: Supports updating passwords in Supabase Auth & Local cache
 */

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { AuthUser, LoginResult } from '../types/auth';
import { fetchStudents } from './studentService';
import { MASTER_STUDENTS } from '../data/students';
import { getFacultyByIdentifier } from '../data/faculty';
import { fetchAllSubjects } from './subjectService';

const AUTH_STORAGE_KEY = 'smart_cr_auth_user';
const CUSTOM_PASSWORDS_KEY = 'smart_cr_custom_passwords';

// ----------------------------------------------------------------
// INITIAL PASSWORDS (Configurable by admin)
// Distinct dedicated passwords for each role:
//   - Admin: Admin#2026 (or SpiherAdmin@2026)
//   - CR:    CR#2026 (or SpiherCR@2026)
//   - Student: spiher@123
// ----------------------------------------------------------------
export const DEFAULT_STUDENT_PASSWORD = 'spiher@123';
export const DEFAULT_CR_PASSWORDS = ['CR#2026', 'cr@spiher2026', 'SpiherCR@2026', 'cr@123'];
export const DEFAULT_ADMIN_PASSWORDS = ['Admin#2026', 'admin@spiher2026', 'SpiherAdmin@2026', 'admin@123'];

/**
 * Get all custom passwords saved by users
 */
function getCustomPasswords(): Record<string, string> {
  try {
    const raw = localStorage.getItem(CUSTOM_PASSWORDS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {};
}

/**
 * Save a custom password for a specific email or student ID
 */
export function setCustomPassword(identifier: string, newPass: string): void {
  try {
    const map = getCustomPasswords();
    map[identifier.trim().toLowerCase()] = newPass.trim();
    localStorage.setItem(CUSTOM_PASSWORDS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

/**
 * Get current cached user session from localStorage
 */
export function getStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as AuthUser;
  } catch {
    // ignore
  }
  return null;
}

/**
 * Save user session to localStorage
 */
export function setStoredUser(user: AuthUser | null): void {
  try {
    if (user) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

/**
 * Student Login
 * Username: Student's registered college email (e.g. abubuharii25.cse@spiher.ac.in) or Roll No (e.g. SPC25CSU001)
 */
export async function loginStudent(
  identifier: string,
  password: string
): Promise<LoginResult> {
  const cleanId = identifier.trim().toLowerCase();
  const cleanPass = password.trim();

  if (!cleanId) {
    return { success: false, error: 'Please enter your registered college Email ID or Roll Number.' };
  }

  // 1. Try Supabase Auth first if email provided
  if (isSupabaseConfigured() && cleanId.includes('@')) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanId,
        password: cleanPass,
      });

      if (!error && data.user) {
        const metadata = data.user.user_metadata || {};
        const authUser: AuthUser = {
          id: data.user.id,
          email: data.user.email || cleanId,
          name: metadata.name || 'Student',
          role: 'student',
          student_id: metadata.student_id || cleanId.split('@')[0].toUpperCase(),
          class_id: metadata.class_id || 'CSE-25',
        };
        setStoredUser(authUser);
        return { success: true, user: authUser };
      }
    } catch {
      // fallback below
    }
  }

  // 2. Local student lookup fallback
  let allStudents = await fetchStudents();
  if (!allStudents || allStudents.length === 0) {
    allStudents = MASTER_STUDENTS.map((s) => ({
      ...s,
      email: s.email ?? null,
    }));
  }

  const student = allStudents.find(
    (s) =>
      (s.email && s.email.toLowerCase() === cleanId) ||
      s.student_id.toLowerCase() === cleanId
  );

  if (!student) {
    return {
      success: false,
      error: `No registered student found matching "${identifier}". Please check your email or roll number.`,
    };
  }

  if (!student.active) {
    return {
      success: false,
      error: 'Your student account is currently deactivated. Please contact your Class Representative or Faculty.',
    };
  }

  // Check custom password override or initial password
  const customMap = getCustomPasswords();
  const customPass = customMap[cleanId] || (student.email ? customMap[student.email.toLowerCase()] : undefined);

  const isValid = customPass ? cleanPass === customPass : cleanPass === DEFAULT_STUDENT_PASSWORD;

  if (!isValid) {
    return {
      success: false,
      error: 'Invalid password. Please verify your credentials and try again.',
    };
  }

  const authUser: AuthUser = {
    id: student.student_id,
    email: student.email || `${student.student_id.toLowerCase()}@spiher.ac.in`,
    name: student.name,
    role: 'student',
    student_id: student.student_id,
    class_id: student.class_id,
  };

  setStoredUser(authUser);
  return { success: true, user: authUser };
}

/**
 * CR / Attendance Marking Login
 */
export async function loginCR(
  identifier: string,
  password: string
): Promise<LoginResult> {
  const cleanId = identifier.trim().toLowerCase();
  const cleanPass = password.trim();

  // Normalize email
  const fullEmail = cleanId.includes('@')
    ? cleanId
    : cleanId.includes('aids')
    ? 'cr.aids25@spiher.ac.in'
    : 'cr.cse25@spiher.ac.in';

  // 1. Try Supabase Auth
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: fullEmail,
        password: cleanPass,
      });

      if (!error && data.user) {
        const metadata = data.user.user_metadata || {};
        const classId = metadata.class_id || (fullEmail.includes('aids') ? 'AIDS-25' : 'CSE-25');
        const authUser: AuthUser = {
          id: data.user.id,
          email: data.user.email || fullEmail,
          name: metadata.name || 'Class Representative (CR)',
          role: 'cr',
          class_id: classId,
        };
        setStoredUser(authUser);
        return { success: true, user: authUser };
      }
    } catch {
      // fallback below
    }
  }

  // 2. Local validation fallback
  const validIds = [
    'cr@spiher.ac.in',
    'cr.cse25@spiher.ac.in',
    'cr.aids25@spiher.ac.in',
    'cr',
    'faculty@spiher.ac.in',
  ];

  if (!cleanId) {
    return { success: false, error: 'Please enter your CR email or username.' };
  }

  if (!validIds.includes(cleanId) && !cleanId.includes('cr')) {
    return {
      success: false,
      error: 'Unrecognized CR credentials. Please check your username or email.',
    };
  }

  const customMap = getCustomPasswords();
  const customPass = customMap[cleanId] || customMap['cr'] || customMap['cr@spiher.ac.in'];

  const isValid = customPass ? cleanPass === customPass : DEFAULT_CR_PASSWORDS.includes(cleanPass);

  if (!isValid) {
    return {
      success: false,
      error: 'Invalid CR password. Please check your credentials.',
    };
  }

  const classId = cleanId.includes('aids') ? 'AIDS-25' : 'CSE-25';

  const authUser: AuthUser = {
    id: 'cr_user',
    email: fullEmail,
    name: 'Class Representative (CR)',
    role: 'cr',
    class_id: classId,
  };

  setStoredUser(authUser);
  return { success: true, user: authUser };
}

/**
 * Admin Portal Login
 */
export async function loginAdmin(
  identifier: string,
  password: string
): Promise<LoginResult> {
  const cleanId = identifier.trim().toLowerCase();
  const cleanPass = password.trim();

  // Normalize email
  const fullEmail = cleanId.includes('@') ? cleanId : 'admin@spiher.ac.in';

  // 1. Try Supabase Auth
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: fullEmail,
        password: cleanPass,
      });

      if (!error && data.user) {
        const metadata = data.user.user_metadata || {};
        const authUser: AuthUser = {
          id: data.user.id,
          email: data.user.email || fullEmail,
          name: metadata.name || 'System Administrator (HOD / Faculty)',
          role: 'admin',
          class_id: 'CSE-25',
        };
        setStoredUser(authUser);
        return { success: true, user: authUser };
      }
    } catch {
      // fallback below
    }
  }

  // 2. Local validation fallback
  const validIds = ['admin@spiher.ac.in', 'admin', 'principal@spiher.ac.in', 'hod@spiher.ac.in'];

  if (!cleanId) {
    return { success: false, error: 'Please enter your administrator email or username.' };
  }

  if (!validIds.includes(cleanId) && !cleanId.includes('admin')) {
    return {
      success: false,
      error: 'Unrecognized administrator account. Please check your username.',
    };
  }

  const customMap = getCustomPasswords();
  const customPass = customMap[cleanId] || customMap['admin'] || customMap['admin@spiher.ac.in'];

  const isValid = customPass ? cleanPass === customPass : DEFAULT_ADMIN_PASSWORDS.includes(cleanPass);

  if (!isValid) {
    return {
      success: false,
      error: 'Invalid administrator password. Please check your credentials.',
    };
  }

  const authUser: AuthUser = {
    id: 'admin_user',
    email: fullEmail,
    name: 'System Administrator (HOD / Faculty)',
    role: 'admin',
    class_id: 'CSE-25',
  };

  setStoredUser(authUser);
  return { success: true, user: authUser };
}

/**
 * Faculty / Subject In-Charge Login
 * Allows faculty to login with their subject short code (e.g. 'os', 'dbms', 'dm', 'daa', 'iot', 'ca', 'uhv')
 * or their college email ID (e.g. 'faculty.os@spiher.ac.in').
 */
export async function loginFaculty(
  identifier: string,
  password: string
): Promise<LoginResult> {
  const cleanId = identifier.trim().toLowerCase();
  const cleanPass = password.trim();

  if (!cleanId) {
    return { success: false, error: 'Please enter your subject code or faculty email ID.' };
  }

  // 1. Find matching faculty record from dynamic Semester IV subjects + General Faculty
  const dynamicSubjects = await fetchAllSubjects();
  const faculty = getFacultyByIdentifier(cleanId, dynamicSubjects);
  if (!faculty) {
    return {
      success: false,
      error: `Unrecognized subject or faculty ID "${identifier}". Use a configured subject code or "faculty" for Class Advisor access.`,
    };
  }

  // 2. Try Supabase Auth if online
  if (isSupabaseConfigured() && faculty.email.includes('@')) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: faculty.email,
        password: cleanPass,
      });

      if (!error && data.user) {
        const authUser: AuthUser = {
          id: data.user.id,
          email: faculty.email,
          name: faculty.name,
          role: 'faculty',
          class_id: 'CSE-25',
          assignedSubjects: faculty.assignedSubjects,
          defaultSubject: faculty.defaultSubject,
          facultyName: `${faculty.name} (${faculty.designation})`,
        };
        setStoredUser(authUser);
        return { success: true, user: authUser };
      }
    } catch {
      // fallback below
    }
  }

  // 3. Check custom password override or default faculty password
  const customMap = getCustomPasswords();
  const customPass =
    customMap[cleanId] ||
    customMap[faculty.username.toLowerCase()] ||
    customMap[faculty.email.toLowerCase()];

  const isValid = customPass ? cleanPass === customPass : cleanPass === faculty.defaultPassword;

  if (!isValid) {
    return {
      success: false,
      error: `Invalid password for ${faculty.name} (${faculty.assignedSubjects.join(', ')}). Please verify credentials.`,
    };
  }

  const authUser: AuthUser = {
    id: faculty.id,
    email: faculty.email,
    name: faculty.name,
    role: 'faculty',
    class_id: 'CSE-25',
    assignedSubjects: faculty.assignedSubjects,
    defaultSubject: faculty.defaultSubject,
    facultyName: `${faculty.name} (${faculty.designation})`,
  };

  setStoredUser(authUser);
  return { success: true, user: authUser };
}

/**
 * Change Password for any user (Student, CR, Faculty, Admin)
 */
export async function changeUserPassword(
  identifier: string,
  currentPass: string,
  newPass: string
): Promise<{ success: boolean; error?: string }> {
  const cleanId = identifier.trim().toLowerCase();
  const cleanOld = currentPass.trim();
  const cleanNew = newPass.trim();

  if (!cleanNew || cleanNew.length < 4) {
    return { success: false, error: 'New password must be at least 4 characters long.' };
  }

  // 1. Try Supabase Auth password update if connected
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.auth.updateUser({
        password: cleanNew,
      });
      if (!error) {
        setCustomPassword(cleanId, cleanNew);
        return { success: true };
      }
    } catch {
      // fallback below
    }
  }

  // 2. Verify current local password
  const customMap = getCustomPasswords();
  const customPass = customMap[cleanId];

  let currentValid = false;
  if (customPass) {
    currentValid = cleanOld === customPass;
  } else if (cleanId.includes('admin')) {
    currentValid = DEFAULT_ADMIN_PASSWORDS.includes(cleanOld);
  } else if (cleanId.includes('cr')) {
    currentValid = DEFAULT_CR_PASSWORDS.includes(cleanOld);
  } else {
    // Check if faculty
    const faculty = getFacultyByIdentifier(cleanId);
    if (faculty) {
      currentValid = cleanOld === faculty.defaultPassword;
    } else {
      currentValid = cleanOld === DEFAULT_STUDENT_PASSWORD;
    }
  }

  if (!currentValid) {
    return { success: false, error: 'Current password is incorrect.' };
  }

  setCustomPassword(cleanId, cleanNew);
  return { success: true };
}

/**
 * Logout
 */
export async function logoutUser(): Promise<void> {
  if (isSupabaseConfigured()) {
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
  }
  setStoredUser(null);
}
