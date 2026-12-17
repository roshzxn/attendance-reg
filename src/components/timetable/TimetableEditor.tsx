import React, { useState } from 'react';
import {
  Calendar,
  Clock,
  Plus,
  Pencil,
  Trash2,
  Coffee,
  Utensils,
  Copy,
  Info,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Table as TableIcon,
} from 'lucide-react';
import { useTimetable } from '../../hooks/useTimetable';
import { useSubjects } from '../../hooks/useSubjects';
import { useApp } from '../../context/AppContext';
import { TimetableEntry } from '../../services/timetableService';
import { ClassId, DayNumber } from '../../types';
import { DAY_ORDERS, PERIOD_TIMINGS, BREAK_TIMINGS } from '../../data/timetable';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../common/Card';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useToast } from '../../context/ToastContext';
import { EditTimetableModal } from './EditTimetableModal';
import { cn, formatTimeRange12h } from '../../lib/utils';

interface TimetableEditorProps {
  classId: string;
  classNameTitle: string;
}

export const TimetableEditor: React.FC<TimetableEditorProps> = ({ classId, classNameTitle }) => {
  const toast = useToast();
  const { semesterSettings } = useApp();
  const siblingClassId: ClassId = classId === 'CSE-25' ? 'AIDS-25' : 'CSE-25';

  const [selectedDayNumber, setSelectedDayNumber] = useState<DayNumber>(1);
  const [viewMode, setViewMode] = useState<'day' | 'matrix'>('day');
  const [editingEntry, setEditingEntry] = useState<TimetableEntry | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<
    | { type: 'clear' }
    | { type: 'copy' }
    | { type: 'delete'; entry: TimetableEntry }
    | null
  >(null);

  const {
    entries,
    loading,
    error,
    saveEntry,
    removeEntry,
    clearAll,
    copyFromClass,
  } = useTimetable(classId);

  const { subjectsMap } = useSubjects(classId as ClassId);

  const handleClearTimetable = () => setConfirmState({ type: 'clear' });
  const handleCopyFromSibling = () => setConfirmState({ type: 'copy' });
  const handleDelete = (entry: TimetableEntry) => setConfirmState({ type: 'delete', entry });

  const executeConfirmedAction = async () => {
    if (!confirmState) return;
    setActionBusy(true);
    setStatusMsg(null);
    try {
      if (confirmState.type === 'clear') {
        const res = await clearAll();
        setStatusMsg(`Cleared ${res.deletedCount} timetable entries for ${classId}.`);
        toast.success(`Cleared ${res.deletedCount} timetable entries for ${classId}.`);
      } else if (confirmState.type === 'copy') {
        const res = await copyFromClass(siblingClassId);
        if (res.copiedCount === 0) {
          toast.info(`${siblingClassId} has no timetable periods configured yet.`);
        } else {
          setStatusMsg(`Copied ${res.copiedCount} timetable slots from ${siblingClassId} to ${classId}.`);
          toast.success(`Copied ${res.copiedCount} slots from ${siblingClassId}.`);
        }
      } else if (confirmState.type === 'delete') {
        await removeEntry(confirmState.entry.timetable_id);
        toast.success(`Removed Period ${confirmState.entry.period_number} from Day Order ${confirmState.entry.day_number}.`);
      }
      setConfirmState(null);
      setTimeout(() => setStatusMsg(null), 5000);
    } catch (err) {
      toast.error(String(err), 'Timetable Action Failed');
    } finally {
      setActionBusy(false);
    }
  };

  const dayEntries = entries
    .filter((e) => e.day_number === selectedDayNumber)
    .sort((a, b) => a.period_number - b.period_number);

  const matrixByDay: Record<number, Record<number, TimetableEntry>> = {};
  for (const entry of entries) {
    if (!matrixByDay[entry.day_number]) matrixByDay[entry.day_number] = {};
    matrixByDay[entry.day_number][entry.period_number] = entry;
  }

  return (
    <div className="space-y-6">
      {/* Top Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Day Order Selector Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {DAY_ORDERS.map((d) => {
            const isSelected = viewMode === 'day' && selectedDayNumber === d.dayNumber;
            return (
              <button
                key={d.dayNumber}
                type="button"
                onClick={() => {
                  setSelectedDayNumber(d.dayNumber);
                  setViewMode('day');
                }}
                className={cn(
                  'px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all duration-150 whitespace-nowrap cursor-pointer',
                  isSelected
                    ? 'bg-blue-600 text-white shadow-sm ring-2 ring-blue-500/20'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                )}
              >
                {d.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setViewMode('matrix')}
            className={cn(
              'flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-lg transition-all duration-150 whitespace-nowrap ml-1 cursor-pointer',
              viewMode === 'matrix'
                ? 'bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-500/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
            )}
          >
            <TableIcon className="w-3.5 h-3.5" />
            <span>Full Matrix</span>
          </button>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsAddingNew(true)}
            className="gap-1.5 bg-white shadow-xs"
          >
            <Plus className="w-3.5 h-3.5 text-blue-600" />
            <span>Add Period</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleCopyFromSibling}
            isLoading={actionBusy}
            className="gap-1.5 text-xs text-slate-700 bg-white shadow-xs hover:bg-blue-50 hover:text-blue-700"
            title={`Copy timetable from ${siblingClassId}`}
          >
            <Copy className="w-3.5 h-3.5 text-slate-500" />
            <span>Copy from {siblingClassId}</span>
          </Button>

          {entries.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleClearTimetable}
              isLoading={actionBusy}
              className="gap-1.5 text-xs text-rose-700 border-rose-200 bg-white shadow-xs hover:bg-rose-50"
              title="Clear all timetable periods for this class"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Timetable</span>
            </Button>
          )}
        </div>
      </div>

      {/* Empty Timetable Notice */}
      {!loading && entries.length === 0 && (
        <div className="flex items-center justify-between gap-3 p-4 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900">
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">No {semesterSettings.shortLabel} Timetable Configured Yet</p>
              <p className="text-blue-800 mt-0.5">
                Periods <strong>P1–P7</strong> are ready for daily attendance marking even without a timetable. Once your department releases the {semesterSettings.shortLabel} schedule, click <strong>Add Period</strong> (or click the pencil icon on any period row) to assign subjects.
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsAddingNew(true)}
            className="text-xs shrink-0 py-1.5"
          >
            Assign Period
          </Button>
        </div>
      )}

      {statusMsg && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-medium">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Break Policy Informational Notice */}
      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between flex-wrap gap-2 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-700">Daily Schedule Rules:</span>
          <span>7 attendance periods (60/55 min) • 2 official non-attendance breaks (Tea & Lunch)</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-medium">
            <Coffee className="w-3 h-3 text-amber-600" /> Tea Break (10:30 AM – 10:45 AM)
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-medium">
            <Utensils className="w-3 h-3 text-amber-600" /> Lunch Break (12:45 PM – 1:15 PM)
          </span>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div className="flex items-center justify-center py-12 gap-2 text-slate-500 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
          Loading timetable data…
        </div>
      )}

      {/* ── View Mode: Single Day Order Grid ── */}
      {!loading && viewMode === 'day' && (
        <Card className="border-slate-200">
          <CardHeader>
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-blue-600" />
                  Day Order {selectedDayNumber} Schedule — {classNameTitle}
                </CardTitle>
                <CardDescription>
                  {semesterSettings.semesterLabel} • {semesterSettings.classroom} (12-hour AM/PM format).
                </CardDescription>
              </div>
              <Badge variant={classId === 'CSE-25' ? 'info' : 'purple'} size="md">
                {classId}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 text-xs uppercase bg-slate-50/80">
                    <th className="py-3 px-4 font-semibold">Period</th>
                    <th className="py-3 px-4 font-semibold">Time (AM / PM)</th>
                    <th className="py-3 px-4 font-semibold">Subject</th>
                    <th className="py-3 px-4 font-semibold hidden md:table-cell">Faculty & Code</th>
                    <th className="py-3 px-4 font-semibold">Type</th>
                    <th className="py-3 px-4 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {PERIOD_TIMINGS.map((slot) => {
                    const entry = dayEntries.find((e) => e.period_number === slot.period);
                    const rawSubject = entry?.subject?.trim() || '';
                    const isAssigned = Boolean(rawSubject);
                    const subjectDetail = rawSubject
                      ? subjectsMap[rawSubject.toUpperCase()]
                      : undefined;
                    const isLab = subjectDetail?.isLab ?? rawSubject.includes('LAB');

                    const timeRangeDisplay = entry
                      ? formatTimeRange12h(entry.start_time, entry.end_time)
                      : slot.label;

                    const breakAfter = BREAK_TIMINGS.find((b) => b.afterPeriod === slot.period);

                    return (
                      <React.Fragment key={slot.period}>
                        <tr className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                            <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 inline-flex items-center justify-center text-xs font-mono mr-2">
                              {slot.period}
                            </span>
                            Period {slot.period}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                            <span className="flex items-center gap-1.5 font-medium">
                              <Clock className="w-3.5 h-3.5 text-blue-500" />
                              {timeRangeDisplay}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            {isAssigned ? (
                              <div className="font-bold text-slate-900 flex items-center gap-2">
                                <span>{rawSubject}</span>
                                {subjectDetail && (
                                  <span className="hidden sm:inline text-xs font-normal text-slate-500">
                                    ({subjectDetail.name})
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs italic text-slate-400">
                                Unassigned (Period {slot.period})
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 hidden md:table-cell">
                            {subjectDetail ? (
                              <div>
                                <span className="font-medium text-slate-800">
                                  {subjectDetail.facultyName || 'Faculty TBA'}
                                </span>
                                {subjectDetail.code && (
                                  <span className="block text-[11px] font-mono text-slate-400">
                                    {subjectDetail.code}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400 italic">
                                {isAssigned ? 'Custom / Unlinked Subject' : '—'}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            {!isAssigned ? (
                              <Badge variant="default" size="sm">Unassigned</Badge>
                            ) : isLab ? (
                              <Badge variant="purple" size="sm">Laboratory</Badge>
                            ) : (
                              <Badge variant="info" size="sm">Lecture</Badge>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                title={isAssigned ? 'Edit period' : 'Assign subject to period'}
                                onClick={() =>
                                  setEditingEntry(
                                    entry || {
                                      timetable_id: '',
                                      class_id: classId,
                                      day_number: selectedDayNumber,
                                      period_number: slot.period,
                                      subject: '',
                                      start_time: slot.startTime,
                                      end_time: slot.endTime,
                                    }
                                  )
                                }
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {entry && (
                                <button
                                  type="button"
                                  title="Delete period"
                                  onClick={() => handleDelete(entry)}
                                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>

                        {/* Break Period Row */}
                        {breakAfter && (
                          <tr className="bg-amber-50/60 border-y border-amber-200/70 text-amber-900">
                            <td colSpan={6} className="py-2.5 px-4">
                              <div className="flex items-center justify-between text-xs font-semibold">
                                <div className="flex items-center gap-2">
                                  {breakAfter.name === 'Tea Break' ? (
                                    <Coffee className="w-4 h-4 text-amber-600" />
                                  ) : (
                                    <Utensils className="w-4 h-4 text-amber-600" />
                                  )}
                                  <span>{breakAfter.shortName}</span>
                                  <span className="font-mono text-[11px] font-medium text-amber-800">
                                    ({breakAfter.label})
                                  </span>
                                </div>
                                <span className="text-[11px] font-medium text-amber-700 bg-amber-100/80 px-2 py-0.5 rounded-full border border-amber-200">
                                  Non-attendance Period
                                </span>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── View Mode: Full 6-Day Order Matrix ── */}
      {!loading && viewMode === 'matrix' && (
        <Card className="border-slate-200">
          <CardHeader>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <TableIcon className="w-4 h-4 text-indigo-600" />
                  Full Timetable Matrix (Day Order 1–6) — {classNameTitle}
                </CardTitle>
                <CardDescription>
                  {semesterSettings.semesterLabel} • {semesterSettings.classroom} (12-hour AM/PM timings).
                </CardDescription>
              </div>
              <Badge variant={classId === 'CSE-25' ? 'info' : 'purple'} size="md">
                {classId}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-center text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100/80 text-slate-700 border-b border-slate-200">
                    <th className="py-3 px-3 border-r border-slate-200 text-left font-bold w-24">Day Order</th>
                    <th className="py-2 px-2 border-r border-slate-200">
                      <div className="font-bold">P1</div>
                      <div className="text-[10px] text-slate-500 font-mono">8:30–9:30 AM</div>
                    </th>
                    <th className="py-2 px-2 border-r border-slate-200">
                      <div className="font-bold">P2</div>
                      <div className="text-[10px] text-slate-500 font-mono">9:30–10:30 AM</div>
                    </th>
                    <th className="py-2 px-2 border-r border-slate-200 bg-amber-50 text-amber-800 font-semibold w-16">
                      <div className="text-[10px] font-bold">TEA</div>
                      <div className="text-[9px] text-amber-700">10:30 AM</div>
                    </th>
                    <th className="py-2 px-2 border-r border-slate-200">
                      <div className="font-bold">P3</div>
                      <div className="text-[10px] text-slate-500 font-mono">10:45–11:45 AM</div>
                    </th>
                    <th className="py-2 px-2 border-r border-slate-200">
                      <div className="font-bold">P4</div>
                      <div className="text-[10px] text-slate-500 font-mono">11:45 AM–12:45 PM</div>
                    </th>
                    <th className="py-2 px-2 border-r border-slate-200 bg-amber-50 text-amber-800 font-semibold w-16">
                      <div className="text-[10px] font-bold">LUNCH</div>
                      <div className="text-[9px] text-amber-700">12:45 PM</div>
                    </th>
                    <th className="py-2 px-2 border-r border-slate-200">
                      <div className="font-bold">P5</div>
                      <div className="text-[10px] text-slate-500 font-mono">1:15–2:10 PM</div>
                    </th>
                    <th className="py-2 px-2 border-r border-slate-200">
                      <div className="font-bold">P6</div>
                      <div className="text-[10px] text-slate-500 font-mono">2:10–3:05 PM</div>
                    </th>
                    <th className="py-2 px-2">
                      <div className="font-bold">P7</div>
                      <div className="text-[10px] text-slate-500 font-mono">3:05–4:00 PM</div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {DAY_ORDERS.map((d) => (
                    <tr key={d.dayNumber} className="hover:bg-slate-50/60">
                      <td className="py-3 px-3 text-left font-bold text-slate-900 border-r border-slate-200 bg-slate-50/50">
                        {d.label}
                      </td>

                      <td className="py-3 px-2 border-r border-slate-200 font-semibold text-slate-800">
                        {matrixByDay[d.dayNumber]?.[1]?.subject ?? <span className="text-slate-300">—</span>}
                      </td>

                      <td className="py-3 px-2 border-r border-slate-200 font-semibold text-slate-800">
                        {matrixByDay[d.dayNumber]?.[2]?.subject ?? <span className="text-slate-300">—</span>}
                      </td>

                      <td className="py-3 px-1 border-r border-slate-200 bg-amber-50/60 text-amber-800 text-[10px] font-mono">
                        Break
                      </td>

                      <td className="py-3 px-2 border-r border-slate-200 font-semibold text-slate-800">
                        {matrixByDay[d.dayNumber]?.[3]?.subject ?? <span className="text-slate-300">—</span>}
                      </td>

                      <td className="py-3 px-2 border-r border-slate-200 font-semibold text-slate-800">
                        {matrixByDay[d.dayNumber]?.[4]?.subject ?? <span className="text-slate-300">—</span>}
                      </td>

                      <td className="py-3 px-1 border-r border-slate-200 bg-amber-50/60 text-amber-800 text-[10px] font-mono">
                        Break
                      </td>

                      <td className="py-3 px-2 border-r border-slate-200 font-semibold text-slate-800">
                        {matrixByDay[d.dayNumber]?.[5]?.subject ?? <span className="text-slate-300">—</span>}
                      </td>

                      <td className="py-3 px-2 border-r border-slate-200 font-semibold text-slate-800">
                        {matrixByDay[d.dayNumber]?.[6]?.subject ?? <span className="text-slate-300">—</span>}
                      </td>

                      <td className="py-3 px-2 font-semibold text-slate-800">
                        {matrixByDay[d.dayNumber]?.[7]?.subject ?? <span className="text-slate-300">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Edit / Add Modal */}
      {(editingEntry || isAddingNew) && (
        <EditTimetableModal
          entry={editingEntry}
          defaultDayNumber={selectedDayNumber}
          classId={classId}
          onSave={saveEntry}
          onClose={() => {
            setEditingEntry(null);
            setIsAddingNew(false);
          }}
        />
      )}

      {/* Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        title={
          confirmState?.type === 'clear'
            ? `Clear ${classId} Timetable`
            : confirmState?.type === 'copy'
            ? `Copy Timetable from ${siblingClassId}`
            : 'Remove Period Assignment'
        }
        message={
          confirmState?.type === 'clear'
            ? `Clear all ${entries.length} timetable period assignments for ${classId}? You can re-add Semester IV periods anytime later.`
            : confirmState?.type === 'copy'
            ? `Copy all timetable slots from ${siblingClassId} into ${classId}? This will replace current slots in ${classId}.`
            : confirmState?.type === 'delete'
            ? `Remove Period ${confirmState.entry.period_number} (${confirmState.entry.subject}) from Day Order ${confirmState.entry.day_number}?`
            : ''
        }
        variant={confirmState?.type === 'copy' ? 'primary' : 'danger'}
        confirmLabel={
          confirmState?.type === 'clear'
            ? 'Clear Timetable'
            : confirmState?.type === 'copy'
            ? 'Copy Slots'
            : 'Remove'
        }
        isLoading={actionBusy}
        onConfirm={executeConfirmedAction}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
};
