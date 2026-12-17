import { useState, useEffect, useCallback } from 'react';
import { ClassId, DayNumber } from '../types';
import {
  TimetableEntry,
  fetchTimetable,
  saveTimetableEntry,
  deleteTimetableEntry,
  clearTimetable,
  copyTimetableToClass,
} from '../services/timetableService';

export function useTimetable(classId: string, dayNumber?: DayNumber) {
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLocalFallback, setIsLocalFallback] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchTimetable(classId, dayNumber);
      setEntries(res.data);
      setIsLocalFallback(res.isLocalFallback);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [classId, dayNumber]);

  useEffect(() => {
    load();
  }, [load]);

  const saveEntry = async (entry: Parameters<typeof saveTimetableEntry>[0]) => {
    await saveTimetableEntry(entry);
    await load();
  };

  const removeEntry = async (timetableId: string) => {
    await deleteTimetableEntry(timetableId, classId);
    await load();
  };

  const clearAll = async () => {
    const res = await clearTimetable(classId);
    await load();
    return res;
  };

  const copyFromClass = async (fromClassId: ClassId) => {
    const res = await copyTimetableToClass(fromClassId, classId as ClassId);
    await load();
    return res;
  };

  return {
    entries,
    loading,
    error,
    isLocalFallback,
    reload: load,
    saveEntry,
    removeEntry,
    clearAll,
    copyFromClass,
  };
}
