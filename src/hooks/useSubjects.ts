import { useState, useEffect, useCallback, useMemo } from 'react';
import { ClassId, SubjectRecord } from '../types';
import {
  fetchSubjects,
  saveSubject,
  deleteSubject,
  copySubjectsToClass,
  SaveSubjectInput,
} from '../services/subjectService';

export function useSubjects(classId: ClassId) {
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchSubjects(classId);
      setSubjects(list);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [classId]);

  useEffect(() => {
    load();
  }, [load]);

  const subjectsMap = useMemo(() => {
    const map: Record<string, SubjectRecord> = {};
    for (const s of subjects) {
      map[s.shortForm.toUpperCase()] = s;
    }
    return map;
  }, [subjects]);

  const upsertSubject = async (
    input: SaveSubjectInput,
    alsoCopyToClassId?: ClassId
  ) => {
    const res = await saveSubject(input);
    if (alsoCopyToClassId && alsoCopyToClassId !== input.class_id) {
      await saveSubject({
        ...input,
        subject_id: undefined,
        class_id: alsoCopyToClassId,
      });
    }
    await load();
    return res;
  };

  const removeSubject = async (subjectId: string) => {
    await deleteSubject(subjectId, classId);
    await load();
  };

  const copyFromClass = async (fromClassId: ClassId) => {
    const res = await copySubjectsToClass(fromClassId, classId);
    await load();
    return res;
  };

  return {
    subjects,
    subjectsMap,
    loading,
    error,
    reload: load,
    upsertSubject,
    removeSubject,
    copyFromClass,
  };
}
