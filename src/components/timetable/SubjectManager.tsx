import React, { useState } from 'react';
import {
  BookOpen,
  Plus,
  Pencil,
  Trash2,
  Copy,
  Save,
  X,
  FlaskConical,
  UserCheck,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { ClassId, SubjectRecord } from '../../types';
import { useSubjects } from '../../hooks/useSubjects';
import { useToast } from '../../context/ToastContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../common/Card';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface SubjectManagerProps {
  classId: ClassId;
  classNameTitle: string;
}

interface SubjectFormState {
  subject_id?: string;
  shortForm: string;
  code: string;
  name: string;
  hoursPerWeek: string;
  facultyName: string;
  facultyUsername: string;
  facultyPassword: string;
  isLab: boolean;
  copyToSibling: boolean;
}

const EMPTY_FORM: SubjectFormState = {
  shortForm: '',
  code: '',
  name: '',
  hoursPerWeek: '4',
  facultyName: '',
  facultyUsername: '',
  facultyPassword: '',
  isLab: false,
  copyToSibling: true,
};

export const SubjectManager: React.FC<SubjectManagerProps> = ({
  classId,
  classNameTitle,
}) => {
  const toast = useToast();
  const siblingClassId: ClassId = classId === 'CSE-25' ? 'AIDS-25' : 'CSE-25';

  const {
    subjects,
    loading,
    error,
    upsertSubject,
    removeSubject,
    copyFromClass,
  } = useSubjects(classId);

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<SubjectFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [copying, setCopying] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [subjectToDelete, setSubjectToDelete] = useState<SubjectRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openAddModal = () => {
    setForm({ ...EMPTY_FORM });
    setFormError(null);
    setShowForm(true);
  };

  const openEditModal = (subj: SubjectRecord) => {
    setForm({
      subject_id: subj.subject_id,
      shortForm: subj.shortForm,
      code: subj.code,
      name: subj.name,
      hoursPerWeek: subj.hoursPerWeek,
      facultyName: subj.facultyName,
      facultyUsername: subj.facultyUsername || '',
      facultyPassword: '',
      isLab: subj.isLab,
      copyToSibling: false,
    });
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.shortForm.trim() || !form.name.trim()) {
      setFormError('Both Short Code (e.g. CN) and Subject Name are required.');
      return;
    }

    if (form.facultyPassword.trim() && form.facultyPassword.trim().length < 6) {
      setFormError('Faculty password must be at least 6 characters long.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const res = await upsertSubject(
        {
          subject_id: form.subject_id,
          class_id: classId,
          code: form.code,
          shortForm: form.shortForm,
          name: form.name,
          hoursPerWeek: form.hoursPerWeek,
          facultyName: form.facultyName,
          facultyUsername: form.facultyUsername || undefined,
          facultyPassword: form.facultyPassword || undefined,
          isLab: form.isLab,
        },
        !form.subject_id && form.copyToSibling ? siblingClassId : undefined
      );

      if (res.warning) {
        toast.warning(res.warning, 'Saved Locally Only');
      } else {
        toast.success(
          `Saved ${form.shortForm.trim().toUpperCase()} for ${classId}${
            !form.subject_id && form.copyToSibling ? ` & ${siblingClassId}` : ''
          }.`,
          'Subject Saved'
        );
      }
      setShowForm(false);
    } catch (err) {
      setFormError(String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (subj: SubjectRecord) => {
    setSubjectToDelete(subj);
  };

  const executeDeleteSubject = async () => {
    if (!subjectToDelete) return;
    setDeleting(true);
    try {
      await removeSubject(subjectToDelete.subject_id);
      toast.success(`Removed ${subjectToDelete.shortForm} from ${classId}.`);
      setSubjectToDelete(null);
    } catch (err) {
      toast.error(String(err), 'Delete Failed');
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyFromSibling = async () => {
    setCopying(true);
    try {
      const res = await copyFromClass(siblingClassId);
      if (res.copiedCount === 0) {
        toast.info(`No subjects found in ${siblingClassId} to copy.`);
      } else {
        toast.success(`Copied ${res.copiedCount} subjects from ${siblingClassId} into ${classId}.`);
      }
    } catch (err) {
      toast.error(String(err), 'Copy Failed');
    } finally {
      setCopying(false);
    }
  };

  return (
    <Card className="border-slate-200 bg-white shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-blue-600" />
              <span>Semester IV Subjects & Faculty Catalog — {classNameTitle}</span>
              <Badge variant={classId === 'CSE-25' ? 'info' : 'purple'} size="sm">
                {subjects.length} Subjects
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              Add subjects and faculty details here once released. Configured subjects automatically appear in Timetable quick-picks, Faculty Reports, and Faculty Login.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopyFromSibling}
              isLoading={copying}
              className="gap-1.5 text-xs bg-white"
              title={`Copy subjects configured for ${siblingClassId}`}
            >
              <Copy className="w-3.5 h-3.5 text-slate-500" />
              <span>Copy from {siblingClassId}</span>
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={openAddModal}
              className="gap-1.5 text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Subject</span>
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {error && (
          <div className="mb-3 p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            <span>Loading subjects…</span>
          </div>
        ) : subjects.length === 0 ? (
          <div className="p-6 bg-slate-50 border border-dashed border-slate-300 rounded-2xl text-center space-y-2">
            <BookOpen className="w-7 h-7 text-slate-400 mx-auto" />
            <h4 className="text-sm font-bold text-slate-800">
              No Semester IV Subjects Added Yet
            </h4>
            <p className="text-xs text-slate-500 max-w-lg mx-auto">
              All old Semester III subjects have been cleared. You can already mark daily period attendance (P1–P7) right now, and add Semester IV subjects here whenever your college announces them.
            </p>
            <div className="pt-2">
              <Button variant="primary" size="sm" onClick={openAddModal} className="gap-1.5 text-xs">
                <Plus className="w-3.5 h-3.5" />
                <span>Add First Subject</span>
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {subjects.map((subj) => (
              <div
                key={subj.subject_id}
                className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-blue-200 transition-all flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-black text-slate-900">
                        {subj.shortForm}
                      </span>
                      {subj.isLab && (
                        <Badge variant="purple" size="sm" className="gap-1">
                          <FlaskConical className="w-2.5 h-2.5" />
                          LAB
                        </Badge>
                      )}
                      {subj.code && (
                        <span className="text-[10px] font-mono bg-white border border-slate-200 px-1.5 py-0.5 rounded text-slate-600">
                          {subj.code}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-slate-700 mt-1 line-clamp-2">
                      {subj.name}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(subj)}
                      title="Edit subject"
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(subj)}
                      title="Delete subject"
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="flex items-center gap-1 truncate">
                    <UserCheck className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">{subj.facultyName || 'Faculty TBA'}</span>
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-slate-600 shrink-0 ml-2">
                    {subj.hoursPerWeek} hrs/wk
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      {/* Add / Edit Subject Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/60">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {form.subject_id ? 'Edit Subject' : 'Add Semester IV Subject'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Class: <strong>{classId}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Short Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.shortForm}
                    onChange={(e) =>
                      setForm({ ...form, shortForm: e.target.value.toUpperCase() })
                    }
                    placeholder="e.g. CN, ML, CN LAB"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold uppercase focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Course Code
                  </label>
                  <input
                    type="text"
                    value={form.code}
                    onChange={(e) =>
                      setForm({ ...form, code: e.target.value.toUpperCase() })
                    }
                    placeholder="e.g. 25CSU401"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono uppercase focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                  Full Subject Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Computer Networks"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-medium focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Faculty Name
                  </label>
                  <input
                    type="text"
                    value={form.facultyName}
                    onChange={(e) => setForm({ ...form, facultyName: e.target.value })}
                    placeholder="e.g. Dr. A. Kumar, AP/CSE"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-medium focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">
                    Hours / Week
                  </label>
                  <input
                    type="text"
                    value={form.hoursPerWeek}
                    onChange={(e) => setForm({ ...form, hoursPerWeek: e.target.value })}
                    placeholder="e.g. 4 or 4+3"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wide mb-1">
                    Faculty Login ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.facultyUsername}
                    onChange={(e) =>
                      setForm({ ...form, facultyUsername: e.target.value.toLowerCase() })
                    }
                    placeholder={`Default: ${(form.shortForm || 'code').toLowerCase()}`}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wide mb-1">
                    Set / Reset Faculty Password (Optional)
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={form.facultyPassword}
                    onChange={(e) => setForm({ ...form, facultyPassword: e.target.value })}
                    placeholder={
                      form.subject_id
                        ? 'Leave blank to keep existing password'
                        : 'Min 6 chars (provisions Auth login)'
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono bg-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isLab}
                    onChange={(e) => setForm({ ...form, isLab: e.target.checked })}
                    className="rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                  />
                  <span>Laboratory / Practical Subject</span>
                </label>

                {!form.subject_id && (
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.copyToSibling}
                      onChange={(e) =>
                        setForm({ ...form, copyToSibling: e.target.checked })
                      }
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Also add to {siblingClassId}</span>
                  </label>
                )}
              </div>

              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-center gap-2 text-xs text-rose-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => setShowForm(false)}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  type="submit"
                  isLoading={saving}
                  className="gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Subject</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Delete Subject Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(subjectToDelete)}
        title="Remove Subject"
        message={
          subjectToDelete
            ? `Remove "${subjectToDelete.shortForm} — ${subjectToDelete.name}" from ${classId}?`
            : ''
        }
        confirmLabel="Remove Subject"
        isLoading={deleting}
        onConfirm={executeDeleteSubject}
        onCancel={() => setSubjectToDelete(null)}
      />
    </Card>
  );
};
