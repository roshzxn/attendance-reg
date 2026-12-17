import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { ClassId, ClassInfo, SemesterSettings } from '../types';
import { CLASSES } from '../data/classes';
import {
  getCachedSemesterSettings,
  fetchSemesterSettings,
  saveSemesterSettings,
} from '../services/semesterSettingsService';
import { useAuth } from './AuthContext';

interface AppContextType {
  selectedClassId: ClassId;
  setSelectedClassId: (id: ClassId) => void;
  selectedClass: ClassInfo;
  semesterSettings: SemesterSettings;
  updateSemesterSettings: (
    next: SemesterSettings
  ) => Promise<{ settings: SemesterSettings; syncedToCloud: boolean; warning?: string }>;
  refreshSemesterSettings: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const CLASS_STORAGE_KEY = 'smart_cr_selected_class';

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [selectedClassId, setSelectedClassIdState] = useState<ClassId>(() => {
    const saved = localStorage.getItem(CLASS_STORAGE_KEY);
    if (saved === 'CSE-25' || saved === 'AIDS-25') {
      return saved;
    }
    return 'CSE-25';
  });

  const [semesterSettings, setSemesterSettings] = useState<SemesterSettings>(() =>
    getCachedSemesterSettings()
  );

  const refreshSemesterSettings = useCallback(async () => {
    const latest = await fetchSemesterSettings();
    setSemesterSettings(latest);
  }, []);

  useEffect(() => {
    if (user?.id) {
      void refreshSemesterSettings();
    }
  }, [user?.id, refreshSemesterSettings]);

  const updateSemesterSettings = useCallback(async (next: SemesterSettings) => {
    const res = await saveSemesterSettings(next);
    setSemesterSettings(res.settings);
    return res;
  }, []);

  const setSelectedClassId = (id: ClassId) => {
    setSelectedClassIdState(id);
    localStorage.setItem(CLASS_STORAGE_KEY, id);
  };

  const selectedClass = useMemo<ClassInfo>(() => {
    const base = CLASSES[selectedClassId] || CLASSES['CSE-25'];
    return {
      ...base,
      semester: semesterSettings.shortLabel || base.semester,
      roomNumber: semesterSettings.classroom.replace(/^Room\s+/i, '') || base.roomNumber,
    };
  }, [selectedClassId, semesterSettings]);

  return (
    <AppContext.Provider
      value={{
        selectedClassId,
        setSelectedClassId,
        selectedClass,
        semesterSettings,
        updateSemesterSettings,
        refreshSemesterSettings,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
