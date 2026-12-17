/**
 * Master Faculty Accounts Directory
 * SPIHER Year II / Semester IV - B.Tech CSE & AI&DS
 *
 * Legacy Semester III subject-specific faculty accounts have been cleared.
 * Dynamic faculty accounts are generated from Admin-configured Semester IV subjects,
 * while the Class Advisor / General Faculty account remains permanently available.
 */

import { SubjectRecord } from '../types';

export interface FacultyAccount {
  id: string;
  name: string;
  department: string;
  designation: string;
  username: string;
  aliases: string[];
  email: string;
  defaultPassword: string;
  assignedSubjects: string[]; // Short forms matching dynamic SubjectRecord.shortForm
  defaultSubject: string;     // Initial active subject
  badgeColor?: string;
}

export const MASTER_FACULTY_ACCOUNTS: FacultyAccount[] = [
  {
    id: 'faculty_general',
    name: 'Class Advisor / General Faculty',
    department: 'CSE & AIDS Department',
    designation: 'Class Advisor',
    username: 'faculty',
    aliases: ['advisor', 'classadvisor', 'faculty@spiher.ac.in'],
    email: 'faculty@spiher.ac.in',
    defaultPassword: 'faculty@spiher2026',
    assignedSubjects: [],
    defaultSubject: '',
    badgeColor: 'blue',
  },
];

/**
 * Build dynamic faculty accounts from configured Semester IV subjects.
 * Groups multiple subjects (e.g. theory + lab) sharing the same faculty username or name.
 */
export function buildDynamicFacultyAccounts(subjects: SubjectRecord[]): FacultyAccount[] {
  const grouped = new Map<string, FacultyAccount>();

  for (const subj of subjects) {
    const shortUpper = subj.shortForm.trim().toUpperCase();
    if (!shortUpper) continue;

    const cleanUsername = (subj.facultyUsername || shortUpper)
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '');

    const existing = grouped.get(cleanUsername);
    if (existing) {
      if (!existing.assignedSubjects.includes(shortUpper)) {
        existing.assignedSubjects.push(shortUpper);
      }
      if (!existing.aliases.includes(shortUpper.toLowerCase())) {
        existing.aliases.push(shortUpper.toLowerCase());
      }
      continue;
    }

    const displayName = subj.facultyName?.trim() || `${shortUpper} Faculty`;
    grouped.set(cleanUsername, {
      id: `faculty_${cleanUsername}`,
      name: displayName,
      department: 'CSE & AIDS Department',
      designation: 'Subject Faculty',
      username: cleanUsername,
      aliases: [
        shortUpper.toLowerCase(),
        `faculty.${cleanUsername}`,
        `${cleanUsername}@spiher.ac.in`,
        `faculty.${cleanUsername}@spiher.ac.in`,
      ],
      email: `faculty.${cleanUsername}@spiher.ac.in`,
      defaultPassword: subj.facultyPassword?.trim() || `faculty@${cleanUsername}123`,
      assignedSubjects: [shortUpper],
      defaultSubject: shortUpper,
      badgeColor: subj.isLab ? 'purple' : 'amber',
    });
  }

  // Merge configured subjects into general advisor account
  const allShortForms = Array.from(new Set(subjects.map((s) => s.shortForm.trim().toUpperCase()).filter(Boolean)));
  const general: FacultyAccount = {
    ...MASTER_FACULTY_ACCOUNTS[0],
    assignedSubjects: allShortForms,
    defaultSubject: allShortForms[0] || '',
  };

  return [...Array.from(grouped.values()), general];
}

/**
 * Find a faculty account by username, alias, email, or assigned subject
 */
export function getFacultyByIdentifier(
  identifier: string,
  dynamicSubjects: SubjectRecord[] = []
): FacultyAccount | undefined {
  if (!identifier) return undefined;
  const clean = identifier.trim().toLowerCase();
  const accounts = buildDynamicFacultyAccounts(dynamicSubjects);

  return accounts.find(
    (f) =>
      f.username.toLowerCase() === clean ||
      f.email.toLowerCase() === clean ||
      f.aliases.some((a) => a.toLowerCase() === clean) ||
      f.assignedSubjects.some((s) => s.toLowerCase() === clean)
  );
}

/**
 * Find a faculty account by subject key
 */
export function getFacultyBySubject(
  subjectKey: string,
  dynamicSubjects: SubjectRecord[] = []
): FacultyAccount | undefined {
  if (!subjectKey) return undefined;
  const clean = subjectKey.trim().toUpperCase();
  const accounts = buildDynamicFacultyAccounts(dynamicSubjects);

  return accounts.find((f) =>
    f.assignedSubjects.some((s) => s.toUpperCase() === clean)
  );
}
