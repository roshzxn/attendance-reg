import React, { useState, useMemo } from 'react';
import { PageHeader } from '../components/layout/PageHeader';
import { Card, CardContent } from '../components/common/Card';
import { useApp } from '../context/AppContext';
import { ClassId } from '../types';
import { useStudents } from '../hooks/useStudents';
import { RapidDayEntryWizard } from '../components/backlog/RapidDayEntryWizard';
import {
  getAcademicMonthsForSettings,
  getDefaultMonthForSettings,
} from '../services/semesterSettingsService';
import { getMonthDateRange } from '../services/monthlyAttendanceService';
import { CheckCircle2, Users, CalendarCheck2 } from 'lucide-react';
import { cn } from '../lib/utils';
import { NavLink } from 'react-router-dom';

type RangeMode = 'month' | 'semester' | 'unlimited' | 'custom';

export const BacklogEntryPage: React.FC = () => {
  const { selectedClass, setSelectedClassId, semesterSettings } = useApp();
  const { students } = useStudents(selectedClass.id);

  const academicMonths = useMemo(
    () => getAcademicMonthsForSettings(semesterSettings),
    [semesterSettings]
  );

  const [mode, setMode] = useState<RangeMode>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    getDefaultMonthForSettings(semesterSettings)
  );
  const [customStart, setCustomStart] = useState<string>(semesterSettings.startDate);
  const [customEnd, setCustomEnd] = useState<string>(semesterSettings.endDate);

  // Compute active date boundaries
  const { startDate, endDate } = useMemo(() => {
    if (mode === 'month') {
      return getMonthDateRange(selectedMonth);
    }
    if (mode === 'semester') {
      return {
        startDate: semesterSettings.startDate,
        endDate: semesterSettings.endDate,
      };
    }
    if (mode === 'unlimited') {
      return {
        startDate: '2026-06-01',
        endDate: '2028-05-31',
      };
    }
    return {
      startDate: customStart,
      endDate: customEnd,
    };
  }, [mode, selectedMonth, semesterSettings, customStart, customEnd]);

  const activeStudents = useMemo(() => students.filter((s) => s.active !== false), [students]);

  return (
    <div className="space-y-6 pb-12">
      {/* ── Page Header ── */}
      <PageHeader
        title="Rapid Handwritten Attendance Backlog Wizard"
        subtitle={`Quickly enter handwritten register notebooks into the database for ${semesterSettings.semesterLabel} with automatic Day 1–6 cycle rotation, short roll-number matching, and default present status.`}
        badge="CR & Admin Fast Entry"
      />

      {/* ── Class & Range Selector Card ── */}
      <Card className="border-slate-200 bg-white shadow-xs rounded-3xl">
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Class Switcher */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-500">Target Class:</span>
              {(['CSE-25', 'AIDS-25'] as ClassId[]).map((cid) => (
                <button
                  key={cid}
                  type="button"
                  onClick={() => setSelectedClassId(cid)}
                  className={cn(
                    'px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer',
                    selectedClass.id === cid
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  )}
                >
                  {cid} ({cid === 'CSE-25' ? 'B.Tech CSE' : 'B.Tech AI&DS'})
                </button>
              ))}
            </div>

            {/* Range Mode Selector */}
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl text-xs font-bold flex-wrap">
              <button
                type="button"
                onClick={() => setMode('month')}
                className={cn(
                  'py-1.5 px-3 rounded-xl transition-all cursor-pointer',
                  mode === 'month'
                    ? 'bg-white text-blue-700 shadow-2xs font-black'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                By Month
              </button>
              <button
                type="button"
                onClick={() => setMode('semester')}
                className={cn(
                  'py-1.5 px-3 rounded-xl transition-all cursor-pointer',
                  mode === 'semester'
                    ? 'bg-white text-purple-700 shadow-2xs font-black'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                Full {semesterSettings.shortLabel}
              </button>
              <button
                type="button"
                onClick={() => setMode('unlimited')}
                className={cn(
                  'py-1.5 px-3 rounded-xl transition-all cursor-pointer',
                  mode === 'unlimited'
                    ? 'bg-white text-emerald-700 shadow-2xs font-black'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                All Time
              </button>
              <button
                type="button"
                onClick={() => setMode('custom')}
                className={cn(
                  'py-1.5 px-3 rounded-xl transition-all cursor-pointer',
                  mode === 'custom'
                    ? 'bg-white text-blue-700 shadow-2xs font-black'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                Custom
              </button>
            </div>
          </div>

          {mode === 'month' && (
            <div className="pt-2 border-t border-slate-100 flex items-center gap-3 text-xs">
              <span className="font-bold text-slate-500">Select Month:</span>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-xs text-slate-800"
              >
                {academicMonths.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Custom Date Inputs if 'custom' selected */}
          {mode === 'custom' && (
            <div className="pt-2 border-t border-slate-100 flex items-center gap-3 text-xs">
              <span className="font-bold text-slate-500">From:</span>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl font-mono text-xs"
              />
              <span className="font-bold text-slate-500">To:</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl font-mono text-xs"
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Rapid Day Entry Wizard ── */}
      <RapidDayEntryWizard
        classId={selectedClass.id}
        classNameTitle={selectedClass.name}
        startDate={startDate}
        endDate={endDate}
        students={activeStudents}
      />

      {/* ── Quick Links to View & Export Reports After Backlog Entry ── */}
      <Card className="border-slate-200 bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-slate-50 rounded-3xl p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h4 className="font-black text-sm text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Where to view your saved attendance records?</span>
            </h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              All entered backlog records immediately update class registers, percentage calculations, eligibility alerts, and WhatsApp summaries.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <NavLink
              to="/students"
              className="px-3.5 py-2 bg-white text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-2xs"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Monthly Period Register Grid</span>
            </NavLink>

            <NavLink
              to="/attendance"
              className="px-3.5 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs"
            >
              <CalendarCheck2 className="w-3.5 h-3.5" />
              <span>Mark Today's Attendance</span>
            </NavLink>
          </div>
        </div>
      </Card>
    </div>
  );
};

export default BacklogEntryPage;
