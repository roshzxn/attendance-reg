import React, { useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Palmtree,
  Check,
  Sparkles,
  RotateCcw,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { DayNumber, ClassId } from '../../types';
import { DayCycleEntry } from '../../services/dayCycleService';
import { fetchDateAttendance } from '../../services/attendanceService';
import { DAY_ORDERS } from '../../data/timetable';
import { formatDate, getTodayDateString, cn } from '../../lib/utils';
import { ConfirmDayChangeModal } from './ConfirmDayChangeModal';
import { useToast } from '../../context/ToastContext';

interface FloatingDayOrderBarProps {
  selectedDate: string;
  onDateChange: (newDate: string) => void;
  classId: ClassId;
  classNameTitle?: string;
  currentEntry: DayCycleEntry | null;
  suggestedDay: DayNumber;
  prevWorkingDate?: string;
  prevWorkingDay?: DayNumber;
  onAssignDay: (dayNumber: DayNumber, notes?: string) => Promise<void>;
  onMarkHoliday: (reason: string, notes?: string) => Promise<void>;
  loading: boolean;
  quickActions?: React.ReactNode;
}

function shiftDateString(dateStr: string, days: number): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  d.setDate(d.getDate() + days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const FloatingDayOrderBar: React.FC<FloatingDayOrderBarProps> = ({
  selectedDate,
  onDateChange,
  classId,
  classNameTitle,
  currentEntry,
  suggestedDay,
  prevWorkingDate,
  prevWorkingDay,
  onAssignDay,
  onMarkHoliday,
  loading,
  quickActions,
}) => {
  const toast = useToast();
  const today = getTodayDateString();
  const isToday = selectedDate === today;

  const isAssigned = currentEntry !== null;
  const isHoliday = currentEntry?.is_holiday === true;
  const activeDayNumber = currentEntry?.day_number;

  // Confirmation Modal State
  const [pendingAction, setPendingAction] = useState<{
    type: 'working' | 'holiday';
    dayNumber?: DayNumber;
    reason?: string;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Holiday Prompt Modal State
  const [showHolidayDialog, setShowHolidayDialog] = useState(false);
  const [holidayReason, setHolidayReason] = useState('College Holiday');

  // Trigger changing Day Order with safety check
  const handleSelectDay = async (targetDay: DayNumber) => {
    if (loading || isSaving) return;

    // If already the active day order, no-op
    if (isAssigned && !isHoliday && activeDayNumber === targetDay) return;

    // Check if attendance records exist for this date
    try {
      const records = await fetchDateAttendance(classId, selectedDate);
      if (records && records.length > 0) {
        // Attendance records exist: prompt warning confirmation modal
        setPendingAction({
          type: 'working',
          dayNumber: targetDay,
        });
        return;
      }
    } catch {
      // ignore check error
    }

    // Direct assignment if no records exist
    setIsSaving(true);
    try {
      await onAssignDay(targetDay);
      toast.success(
        `Day Order ${targetDay} activated for ${formatDate(selectedDate)}`,
        'Day Order Updated'
      );
    } catch (err) {
      toast.error(String(err), 'Failed to assign Day Order');
    } finally {
      setIsSaving(false);
    }
  };

  // Open holiday prompt or trigger holiday confirmation
  const handleHolidayClick = async () => {
    if (loading || isSaving) return;
    if (isAssigned && isHoliday) return; // already holiday

    setShowHolidayDialog(true);
  };

  // Submit holiday from prompt dialog
  const handleConfirmHoliday = async (reason: string) => {
    setShowHolidayDialog(false);

    // Check existing attendance
    try {
      const records = await fetchDateAttendance(classId, selectedDate);
      if (records && records.length > 0) {
        setPendingAction({
          type: 'holiday',
          reason: reason || 'Holiday',
        });
        return;
      }
    } catch {
      // ignore
    }

    setIsSaving(true);
    try {
      await onMarkHoliday(reason || 'Holiday');
      toast.success(
        `Marked as Holiday (${reason || 'Holiday'}) for ${formatDate(selectedDate)}`,
        'Holiday Updated'
      );
    } catch (err) {
      toast.error(String(err), 'Failed to mark Holiday');
    } finally {
      setIsSaving(false);
    }
  };

  // Execute change confirmed via ConfirmDayChangeModal
  const executePendingChange = async () => {
    if (!pendingAction) return;
    setIsSaving(true);
    try {
      if (pendingAction.type === 'working' && pendingAction.dayNumber) {
        await onAssignDay(pendingAction.dayNumber);
        toast.success(
          `Switched to Day Order ${pendingAction.dayNumber} for ${formatDate(selectedDate)}`,
          'Day Order Updated'
        );
      } else if (pendingAction.type === 'holiday' && pendingAction.reason) {
        await onMarkHoliday(pendingAction.reason);
        toast.success(
          `Marked as Holiday (${pendingAction.reason}) for ${formatDate(selectedDate)}`,
          'Day Order Updated'
        );
      }
      setPendingAction(null);
    } catch (err) {
      toast.error(String(err), 'Failed to update Day Order');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      {/* ── Floating Sticky Top Bar ── */}
      <div className="sticky top-16 z-20 -mx-3 sm:-mx-6 lg:-mx-8 px-3 sm:px-6 lg:px-8 py-2 sm:py-2.5 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-xs transition-all">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 sm:gap-3">
          
          {/* ── LEFT: Date Navigation (< Date > Today) ── */}
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            {/* Prev Day Button */}
            <button
              type="button"
              onClick={() => onDateChange(shiftDateString(selectedDate, -1))}
              className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 active:scale-95 text-slate-700 transition-all cursor-pointer shadow-2xs"
              title="Previous Day"
              aria-label="Previous Day"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Date Picker Input Container */}
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 px-2.5 py-1.5 rounded-xl shadow-2xs hover:border-slate-400 transition-colors">
              <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => onDateChange(e.target.value)}
                className="text-xs sm:text-sm font-bold text-slate-900 bg-transparent focus:outline-none cursor-pointer font-mono"
              />
              <span className="text-xs text-slate-500 font-semibold hidden md:inline border-l border-slate-200 pl-2">
                {formatDate(selectedDate)}
              </span>
            </div>

            {/* Next Day Button */}
            <button
              type="button"
              onClick={() => onDateChange(shiftDateString(selectedDate, 1))}
              className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 active:scale-95 text-slate-700 transition-all cursor-pointer shadow-2xs"
              title="Next Day"
              aria-label="Next Day"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {/* Jump to Today Button */}
            {!isToday && (
              <button
                type="button"
                onClick={() => onDateChange(today)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition-all cursor-pointer shadow-2xs"
                title="Jump to today's date"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Today</span>
              </button>
            )}

            {/* Active Class Pill */}
            {classNameTitle && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 hidden xl:inline">
                {classId}
              </span>
            )}
          </div>

          {/* ── RIGHT: Day Order 1–6 Buttons & Holiday Toggle ── */}
          <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide mr-0.5 hidden sm:inline">
              Day Order:
            </span>

            {/* DO 1 to 6 Pills */}
            <div className="flex items-center gap-1 p-1 bg-slate-100/90 rounded-2xl border border-slate-200 shadow-2xs">
              {DAY_ORDERS.map((d) => {
                const isActive = isAssigned && !isHoliday && activeDayNumber === d.dayNumber;
                const isSuggested = !isActive && d.dayNumber === suggestedDay;

                return (
                  <button
                    key={d.dayNumber}
                    type="button"
                    disabled={loading || isSaving}
                    onClick={() => handleSelectDay(d.dayNumber)}
                    className={cn(
                      'relative px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1 select-none cursor-pointer',
                      isActive
                        ? 'bg-indigo-600 text-white shadow-xs scale-102 ring-2 ring-indigo-500/30'
                        : isSuggested
                        ? 'bg-white text-blue-700 border border-blue-300 hover:bg-blue-50 shadow-2xs'
                        : 'bg-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                    )}
                    title={
                      isActive
                        ? `Day Order ${d.dayNumber} is active for ${selectedDate}`
                        : isSuggested
                        ? `Suggested: Day Order ${d.dayNumber}`
                        : `Switch to Day Order ${d.dayNumber}`
                    }
                  >
                    <span>DO {d.dayNumber}</span>
                    {isActive && <Check className="w-3 h-3 stroke-[3]" />}
                    {isSuggested && !isActive && (
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" title="Suggested" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Holiday Toggle Button */}
            <button
              type="button"
              disabled={loading || isSaving}
              onClick={handleHolidayClick}
              className={cn(
                'px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border cursor-pointer select-none shadow-2xs',
                isHoliday
                  ? 'bg-rose-600 text-white border-rose-600 shadow-xs ring-2 ring-rose-500/30'
                  : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50 hover:border-rose-300'
              )}
              title={isHoliday ? 'Holiday marked (tap DO 1–6 to switch to working day)' : 'Mark this date as a Holiday'}
            >
              <Palmtree className="w-3.5 h-3.5" />
              <span>{isHoliday ? 'Holiday' : 'Holiday'}</span>
              {isHoliday && <Check className="w-3 h-3 stroke-[3]" />}
            </button>

            {/* Quick Actions Slot (e.g. WhatsApp Report, Backlog Wizard) */}
            {quickActions && (
              <div className="flex items-center gap-1.5 pl-1 border-l border-slate-200">
                {quickActions}
              </div>
            )}

            {/* Busy Spinner */}
            {(loading || isSaving) && (
              <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
            )}
          </div>
        </div>

        {/* ── Optional Subtle Alert Banner when Date is Unassigned ── */}
        {!isAssigned && (
          <div className="mt-2 py-1 px-2.5 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between gap-2 text-xs text-amber-900 animate-in fade-in duration-150">
            <div className="flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>
                <strong>Unassigned Date:</strong> Day Order not selected yet for {formatDate(selectedDate)}.
                {prevWorkingDate && prevWorkingDay && (
                  <span className="hidden md:inline ml-1 text-amber-800">
                    (Previous: DO {prevWorkingDay} on {prevWorkingDate})
                  </span>
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleSelectDay(suggestedDay)}
              className="px-2 py-0.5 rounded-lg bg-amber-600 text-white text-[11px] font-bold hover:bg-amber-700 shadow-2xs flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>Accept DO {suggestedDay}</span>
            </button>
          </div>
        )}
      </div>

      {/* ── Holiday Prompt Dialog Modal ── */}
      {showHolidayDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm border border-slate-200 p-5 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-2.5 text-rose-900 border-b border-rose-100 pb-3">
              <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
                <Palmtree className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold">Mark as Holiday</h3>
                <p className="text-[11px] text-slate-500">{formatDate(selectedDate)}</p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700">Reason for Holiday:</label>
              <input
                type="text"
                value={holidayReason}
                onChange={(e) => setHolidayReason(e.target.value)}
                placeholder="e.g. Saturday Holiday, Govt Holiday, Pongal"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                autoFocus
              />

              {/* Quick preset suggestions */}
              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                {['Saturday Holiday', 'Sunday', 'College Holiday', 'Govt Holiday', 'Internal Exam'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setHolidayReason(preset)}
                    className="text-[10px] px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowHolidayDialog(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-xl font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleConfirmHoliday(holidayReason)}
                className="px-4 py-1.5 text-xs bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold shadow-xs cursor-pointer"
              >
                Confirm Holiday
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Safety Confirmation Modal (when records already exist) ── */}
      {pendingAction && (
        <ConfirmDayChangeModal
          date={selectedDate}
          classId={classId}
          currentType={isHoliday ? 'holiday' : isAssigned ? 'working' : 'unassigned'}
          currentDayNumber={activeDayNumber}
          newType={pendingAction.type}
          newDayNumber={pendingAction.dayNumber}
          holidayReason={pendingAction.reason}
          onConfirm={executePendingChange}
          onClose={() => setPendingAction(null)}
          isSaving={isSaving}
        />
      )}
    </>
  );
};
