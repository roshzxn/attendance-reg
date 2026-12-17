import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Camera,
  CameraOff,
  RefreshCw,
  Zap,
  CheckCircle2,
  UserCheck,
  AlertCircle,
  Volume2,
  VolumeX,
  Sliders,
  Sparkles,
  Users,
  ShieldCheck,
  Cpu,
  RotateCcw,
  Check,
  Clock,
  ScanLine,
} from 'lucide-react';
import { ClassId, PeriodNumber, Student, FaceRecognitionMatch, StudentFaceEnrollment } from '../../types';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { Card, CardContent } from '../common/Card';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useToast } from '../../context/ToastContext';
import { cn, formatDate } from '../../lib/utils';
import {
  getAvailableCameras,
  startCameraStream,
  stopCameraStream,
  getAllEnrolledFaces,
  recognizeStudentsFromVideo,
  playRecognitionChime,
  checkMlServerHealth,
  syncAllEnrolledFacesWithServer,
  getMlServerUrl,
  CameraDeviceInfo,
  MLServerHealth,
} from '../../services/faceRecognitionService';
import { saveMultiplePeriodsAttendance } from '../../services/attendanceService';
import { StudentFaceEnrollmentModal } from '../students/StudentFaceEnrollmentModal';

interface FaceRecognitionScannerProps {
  classId: ClassId;
  selectedDate: string;
  selectedPeriods: PeriodNumber[];
  students: Student[];
  onAttendanceUpdated?: () => void;
  onDone?: () => void;
}

export const FaceRecognitionScanner: React.FC<FaceRecognitionScannerProps> = ({
  classId,
  selectedDate,
  selectedPeriods,
  students,
  onAttendanceUpdated,
  onDone: _onDone,
}) => {
  const toast = useToast();
  const [confirmClearRecognized, setConfirmClearRecognized] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const scanIntervalRef = useRef<number | null>(null);

  // Camera & Device State
  const [cameras, setCameras] = useState<CameraDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Recognition Settings & State
  const [enrolledFaces, setEnrolledFaces] = useState<StudentFaceEnrollment[]>([]);
  const [isAutoScan, setIsAutoScan] = useState<boolean>(true);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [threshold, setThreshold] = useState<number>(68); // % threshold
  const [showSettings, setShowSettings] = useState<boolean>(false);

  // ML Server Status
  const [mlHealth, setMlHealth] = useState<MLServerHealth>({ available: false });
  const [activeEngine, setActiveEngine] = useState<'ml_server' | 'client_offline'>('client_offline');

  // Recognized Records in Session
  // Map of student_id -> FaceRecognitionMatch
  const [recognizedMap, setRecognizedMap] = useState<Map<string, FaceRecognitionMatch>>(new Map());
  const [lastMatch, setLastMatch] = useState<FaceRecognitionMatch | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);

  // Student Enrollment Modal State
  const [enrollingStudent, setEnrollingStudent] = useState<Student | null>(null);
  const [serverEnrolledIds, setServerEnrolledIds] = useState<Set<string>>(new Set());

  // Active students lookup
  const activeStudents = useMemo(() => students.filter((s) => s.active !== false), [students]);
  const enrolledStudentIds = useMemo(() => {
    const combined = new Set<string>();
    enrolledFaces.forEach((f) => combined.add(f.student_id));
    serverEnrolledIds.forEach((id) => combined.add(id));
    return combined;
  }, [enrolledFaces, serverEnrolledIds]);

  // Total stats
  const recognizedCount = recognizedMap.size;
  const totalStudentsCount = activeStudents.length;
  const progressPercent =
    totalStudentsCount > 0 ? Math.round((recognizedCount / totalStudentsCount) * 100) : 0;

  // Load Enrolled Faces & Check ML Server Health on mount / class change
  useEffect(() => {
    loadEnrolledFaces();
    checkServer();
  }, [classId]);

  async function loadEnrolledFaces() {
    try {
      const faces = await getAllEnrolledFaces(classId);
      setEnrolledFaces(faces);
      if (faces.length > 0) {
        syncAllEnrolledFacesWithServer(faces).catch(() => {});
      }
    } catch (e) {
      console.warn('Failed to load enrolled faces:', e);
    }
  }

  async function checkServer() {
    try {
      const health = await checkMlServerHealth();
      setMlHealth(health);
      if (health.available) {
        setActiveEngine('ml_server');
        // Fetch students trained on the ML server
        try {
          const res = await fetch(`${getMlServerUrl()}/ml/faces`);
          if (res.ok) {
            const data = await res.json();
            const trained = new Set<string>();
            for (const [id, info] of Object.entries(data as Record<string, { has_embeddings: boolean }>)) {
              if (info.has_embeddings) {
                trained.add(id);
              }
            }
            setServerEnrolledIds(trained);
          }
        } catch {
          // ignore
        }
      } else {
        setActiveEngine('client_offline');
      }
    } catch {
      setMlHealth({ available: false });
    }
  }

  // Load available camera devices
  useEffect(() => {
    getAvailableCameras().then((deviceList) => {
      setCameras(deviceList);
      if (deviceList.length > 0 && !selectedCameraId) {
        // Prefer back camera if available, else first camera
        const envCam = deviceList.find((d) => d.facing === 'environment');
        setSelectedCameraId(envCam ? envCam.deviceId : deviceList[0].deviceId);
      }
    });
  }, []);

  // Start Camera Stream
  const initCamera = useCallback(async () => {
    if (!videoRef.current) return;
    setCameraError(null);

    try {
      const stream = await startCameraStream(videoRef.current, {
        deviceId: selectedCameraId || undefined,
        facingMode: facingMode,
        width: 1280,
        height: 720,
      });

      activeStreamRef.current = stream;
      setIsCameraActive(true);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Camera initialization error:', err);
      setCameraError(
        message.includes('Permission')
          ? 'Camera permission was denied. Please allow camera access in browser settings.'
          : 'Unable to start camera. Please check device connections.'
      );
      setIsCameraActive(false);
    }
  }, [selectedCameraId, facingMode]);

  // Stop Camera
  const stopCamera = useCallback(() => {
    if (activeStreamRef.current) {
      stopCameraStream(activeStreamRef.current);
      activeStreamRef.current = null;
    }
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    setIsCameraActive(false);
  }, []);

  // Start / Stop camera when tab is active
  useEffect(() => {
    initCamera();
    return () => {
      stopCamera();
    };
  }, [initCamera, stopCamera]);

  // Flip Camera (Front / Back)
  const toggleFacingMode = () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    // Find matching camera id if available
    const match = cameras.find((c) => c.facing === nextMode);
    if (match) {
      setSelectedCameraId(match.deviceId);
    }
  };

  // Perform a single face scan frame analysis
  const executeScan = useCallback(async () => {
    if (!videoRef.current || !isCameraActive || isScanning) return;

    setIsScanning(true);
    try {
      const result = await recognizeStudentsFromVideo(
        videoRef.current,
        enrolledFaces,
        threshold,
        mlHealth.available
      );

      setActiveEngine(result.engineUsed);

      if (result.matches && result.matches.length > 0) {
        let hasNewMatch = false;

        setRecognizedMap((prev) => {
          const next = new Map(prev);
          for (const match of result.matches) {
            // Check if this student is enrolled in active class
            const isStudentInClass = activeStudents.some((s) => s.student_id === match.student_id);
            if (isStudentInClass && !next.has(match.student_id)) {
              next.set(match.student_id, match);
              hasNewMatch = true;
              setLastMatch(match);
            }
          }
          return next;
        });

        if (hasNewMatch && soundEnabled) {
          playRecognitionChime();
        }
      }
    } catch (err) {
      console.warn('Frame scan error:', err);
    } finally {
      setIsScanning(false);
    }
  }, [isCameraActive, isScanning, enrolledFaces, threshold, mlHealth.available, activeStudents, soundEnabled]);

  // Auto-Scan interval effect
  useEffect(() => {
    if (isCameraActive && isAutoScan) {
      scanIntervalRef.current = window.setInterval(() => {
        executeScan();
      }, 700);
    } else {
      if (scanIntervalRef.current) {
        clearInterval(scanIntervalRef.current);
        scanIntervalRef.current = null;
      }
    }

    return () => {
      if (scanIntervalRef.current) {
        clearInterval(scanIntervalRef.current);
        scanIntervalRef.current = null;
      }
    };
  }, [isCameraActive, isAutoScan, executeScan]);

  // Remove a student from recognized list
  const handleRemoveRecognized = (studentId: string) => {
    setRecognizedMap((prev) => {
      const next = new Map(prev);
      next.delete(studentId);
      return next;
    });
    if (lastMatch?.student_id === studentId) {
      setLastMatch(null);
    }
  };

  // Mark all un-recognized as Absent and recognized as Present in active periods
  const handleSaveAttendance = async () => {
    if (selectedPeriods.length === 0) {
      toast.warning('Please select at least one period before saving attendance.', 'No Period Selected');
      return;
    }

    setIsSaving(true);
    setSaveSuccessMessage(null);

    try {
      const periodRecords = activeStudents.map((student) => ({
        student_id: student.student_id,
        status: (recognizedMap.has(student.student_id) ? 'P' : 'A') as 'P' | 'A',
      }));

      await saveMultiplePeriodsAttendance(classId, selectedDate, selectedPeriods, periodRecords);

      setSaveSuccessMessage(
        `Successfully marked ${recognizedCount} Present and ${
          totalStudentsCount - recognizedCount
        } Absent across Period(s) ${selectedPeriods.join(', ')}!`
      );

      if (onAttendanceUpdated) {
        onAttendanceUpdated();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg, 'Error Saving Attendance');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Info & Mode Badges */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-card border border-border rounded-xl p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
              Face Recognition Attendance
              <Badge variant="info" size="sm">
                AI Powered
              </Badge>
            </h3>
            <p className="text-xs text-muted-foreground">
              Class <span className="font-semibold text-foreground">{classId}</span> •{' '}
              {formatDate(selectedDate)} • Period(s):{' '}
              <span className="font-semibold text-primary">{selectedPeriods.join(', ')}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* ML Engine Badge */}
          <div
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border',
              activeEngine === 'ml_server'
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20'
            )}
            title={
              activeEngine === 'ml_server'
                ? 'Connected to InsightFace ML Server'
                : 'Running Offline Client-Side Face Matcher'
            }
          >
            {activeEngine === 'ml_server' ? (
              <>
                <Cpu className="w-3.5 h-3.5 animate-pulse" />
                <span>ML Server Active</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Offline Matcher</span>
              </>
            )}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowSettings(!showSettings)}
            className="flex items-center gap-1.5"
          >
            <Sliders className="w-4 h-4" />
            <span className="hidden sm:inline">Settings</span>
          </Button>
        </div>
      </div>

      {/* Settings Drawer / Panel */}
      {showSettings && (
        <Card className="border-border bg-card/60 backdrop-blur-sm animate-in fade-in slide-in-from-top-2 duration-200">
          <CardContent className="p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Camera Device Selector */}
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1.5">
                  Camera Device
                </label>
                <select
                  value={selectedCameraId}
                  onChange={(e) => setSelectedCameraId(e.target.value)}
                  className="w-full text-sm bg-background border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  {cameras.map((c) => (
                    <option key={c.deviceId} value={c.deviceId}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Match Sensitivity Slider */}
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Match Confidence Threshold
                  </label>
                  <span className="text-xs font-bold text-primary">{threshold}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={90}
                  step={2}
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </div>

              {/* Toggles */}
              <div className="flex items-center justify-between sm:justify-end gap-3 pt-4">
                <Button
                  variant={soundEnabled ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => setSoundEnabled(!soundEnabled)}
                  className="flex items-center gap-1.5 text-xs"
                >
                  {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  Sound {soundEnabled ? 'On' : 'Off'}
                </Button>

                <Button
                  variant={isAutoScan ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => setIsAutoScan(!isAutoScan)}
                  className="flex items-center gap-1.5 text-xs"
                >
                  <Zap className={cn('w-3.5 h-3.5', isAutoScan && 'text-amber-300 fill-current')} />
                  Auto Scan {isAutoScan ? 'On' : 'Off'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Grid: Viewfinder Left + Live Attendance Roster Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Viewfinder Column (7 cols on lg) */}
        <div className="lg:col-span-7 space-y-4">
          <Card className="overflow-hidden border-border bg-card shadow-md relative">
            {/* Camera Viewfinder View */}
            <div className="relative aspect-[4/3] bg-black flex items-center justify-center overflow-hidden">
              <video
                ref={videoRef}
                className={cn(
                  'w-full h-full object-cover transition-opacity duration-300',
                  isCameraActive ? 'opacity-100' : 'opacity-0'
                )}
                autoPlay
                playsInline
                muted
              />

              {/* Scanning Crosshair & Frame Overlay */}
              {isCameraActive && (
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-8">
                  {/* Face Framing Target Reticle */}
                  <div className="w-64 h-64 sm:w-72 sm:h-72 border-2 border-dashed border-primary/60 rounded-3xl relative flex items-center justify-center shadow-[0_0_20px_rgba(59,130,246,0.3)]">
                    {/* Reticle corner accents */}
                    <div className="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 border-primary rounded-tl-xl" />
                    <div className="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 border-primary rounded-tr-xl" />
                    <div className="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 border-primary rounded-bl-xl" />
                    <div className="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 border-primary rounded-br-xl" />

                    {/* Animated scanning laser line */}
                    {isAutoScan && (
                      <div className="absolute inset-x-2 h-0.5 bg-gradient-to-r from-transparent via-primary to-transparent animate-pulse shadow-[0_0_12px_rgba(59,130,246,0.8)]" />
                    )}
                  </div>
                </div>
              )}

              {/* Last Match Live Floating Pill */}
              {lastMatch && isCameraActive && (
                <div className="absolute top-4 inset-x-4 flex justify-center pointer-events-none animate-in fade-in zoom-in-95 duration-200">
                  <div className="bg-background/90 backdrop-blur-md border border-emerald-500/40 text-foreground px-4 py-2 rounded-2xl shadow-xl flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                        {lastMatch.student_name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {lastMatch.student_id} • Match {lastMatch.confidence}%
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Camera Off / Error Placeholder */}
              {!isCameraActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-muted-foreground bg-secondary/30">
                  {cameraError ? (
                    <div className="max-w-xs space-y-3">
                      <AlertCircle className="w-12 h-12 text-destructive mx-auto" />
                      <p className="text-sm text-destructive font-medium">{cameraError}</p>
                      <Button variant="outline" size="sm" onClick={initCamera}>
                        Try Again
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <CameraOff className="w-12 h-12 mx-auto text-muted-foreground/60" />
                      <p className="text-sm">Camera is currently paused</p>
                      <Button variant="primary" size="sm" onClick={initCamera}>
                        Start Camera
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* Bottom Quick Controls Bar */}
              <div className="absolute bottom-4 inset-x-4 flex items-center justify-between pointer-events-auto">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={toggleFacingMode}
                  className="bg-background/80 backdrop-blur-md shadow-md rounded-full p-2.5"
                  title="Flip Front/Back Camera"
                >
                  <RotateCcw className="w-4 h-4" />
                </Button>

                {/* Manual Scan Snapshot Trigger */}
                <Button
                  variant="primary"
                  size="md"
                  onClick={executeScan}
                  disabled={!isCameraActive || isScanning}
                  className="rounded-full shadow-lg px-6 flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
                >
                  {isScanning ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Analyzing...</span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-4 h-4" />
                      <span>Snap & Scan</span>
                    </>
                  )}
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={isCameraActive ? stopCamera : initCamera}
                  className="bg-background/80 backdrop-blur-md shadow-md rounded-full p-2.5"
                  title={isCameraActive ? 'Pause Camera' : 'Start Camera'}
                >
                  {isCameraActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
                </Button>
              </div>
            </div>
          </Card>

          {/* Quick Enrolled Face Status Callout */}
          <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
            <span className="flex items-center gap-1.5">
              <Users className="w-4 h-4 text-primary" />
              {enrolledFaces.length} of {activeStudents.length} Students have Face Data enrolled
            </span>
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              Auto Scan: {isAutoScan ? 'Active (700ms)' : 'Manual'}
            </span>
          </div>
        </div>

        {/* Live Attendance List Column (5 cols on lg) */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="border-border bg-card shadow-sm flex flex-col h-[520px]">
            {/* Header with Progress Bar */}
            <div className="p-4 border-b border-border space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-semibold text-sm text-foreground flex items-center gap-2">
                    Recognized for Attendance
                    <Badge variant={recognizedCount > 0 ? 'success' : 'default'} size="sm">
                      {recognizedCount} Present
                    </Badge>
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    {totalStudentsCount - recognizedCount} students remaining as Absent
                  </p>
                </div>

                {recognizedCount > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmClearRecognized(true)}
                    className="text-xs text-muted-foreground hover:text-destructive h-7 px-2"
                  >
                    Clear All
                  </Button>
                )}
              </div>

              {/* Visual Progress Bar */}
              <div className="space-y-1">
                <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300 rounded-full"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-muted-foreground">
                  <span>{progressPercent}% Present</span>
                  <span>{recognizedCount} / {totalStudentsCount} Enrolled</span>
                </div>
              </div>
            </div>

            {/* Scrollable Student List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {recognizedCount === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground space-y-3">
                  <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center text-muted-foreground/60">
                    <ScanLine className="w-6 h-6" />
                  </div>
                  <div className="max-w-xs space-y-1">
                    <p className="text-sm font-medium text-foreground">No Students Scanned Yet</p>
                    <p className="text-xs">
                      Point the camera at students to automatically detect and mark them as Present.
                    </p>
                  </div>
                </div>
              ) : (
                Array.from(recognizedMap.values()).map((match) => (
                  <div
                    key={match.student_id}
                    className="flex items-center justify-between p-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs shrink-0">
                        {match.student_name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">
                          {match.student_name}
                        </p>
                        <p className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                          <span>{match.student_id}</span>
                          <span>•</span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                            {match.confidence}% match
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="success" size="sm" className="font-bold">
                        P
                      </Badge>
                      <button
                        onClick={() => handleRemoveRecognized(match.student_id)}
                        className="text-xs text-muted-foreground hover:text-destructive p-1 rounded transition-colors"
                        title="Remove from present"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer Action to Commit to Attendance */}
            <div className="p-4 border-t border-border bg-card space-y-2">
              {saveSuccessMessage && (
                <div className="flex items-center gap-2 p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-medium animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{saveSuccessMessage}</span>
                </div>
              )}

              <Button
                variant="primary"
                size="md"
                onClick={handleSaveAttendance}
                disabled={isSaving}
                className="w-full flex items-center justify-center gap-2 font-semibold shadow-md"
              >
                {isSaving ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Saving Period Attendance...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Save Period Attendance ({recognizedCount} Present)</span>
                  </>
                )}
              </Button>
            </div>
          </Card>
        </div>
      </div>

      {/* Unenrolled Students Quick-Action Table */}
      <Card className="border-border bg-card shadow-sm">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div>
            <h4 className="font-semibold text-sm text-foreground">
              Class Roster & Face Registration Status
            </h4>
            <p className="text-xs text-muted-foreground">
              Ensure students have face data registered for high accuracy recognition
            </p>
          </div>
        </div>

        <CardContent className="p-0">
          <div className="divide-y divide-border max-h-64 overflow-y-auto">
            {activeStudents.map((student) => {
              const isEnrolled = enrolledStudentIds.has(student.student_id);
              const isRecognized = recognizedMap.has(student.student_id);

              return (
                <div
                  key={student.student_id}
                  className="flex items-center justify-between p-3 px-4 hover:bg-muted/40 transition-colors text-xs"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        'w-7 h-7 rounded-full flex items-center justify-center font-bold text-[10px]',
                        isRecognized
                          ? 'bg-emerald-500/20 text-emerald-600'
                          : 'bg-secondary text-muted-foreground'
                      )}
                    >
                      {student.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <p className="font-medium text-foreground">{student.name}</p>
                      <p className="text-muted-foreground text-[10px]">{student.student_id}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {isRecognized && (
                      <Badge variant="success" size="sm">
                        Marked Present
                      </Badge>
                    )}

                    {isEnrolled ? (
                      <Badge variant="default" size="sm" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                        Face Enrolled
                      </Badge>
                    ) : (
                      <Badge variant="warning" size="sm">
                        No Face Data
                      </Badge>
                    )}

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEnrollingStudent(student)}
                      className="text-xs h-7 px-2.5"
                    >
                      {isEnrolled ? 'Update Face' : 'Register Face'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Student Face Enrollment Modal */}
      {enrollingStudent && (
        <StudentFaceEnrollmentModal
          student={enrollingStudent}
          onClose={() => setEnrollingStudent(null)}
          onEnrolled={() => {
            setEnrollingStudent(null);
            loadEnrolledFaces();
          }}
        />
      )}

      {/* Clear Session Confirmation */}
      <ConfirmDialog
        isOpen={confirmClearRecognized}
        title="Clear Recognized Students"
        message="Clear all recognized students in this live camera session?"
        variant="warning"
        confirmLabel="Clear Session"
        onConfirm={() => {
          setRecognizedMap(new Map());
          setLastMatch(null);
          setConfirmClearRecognized(false);
        }}
        onCancel={() => setConfirmClearRecognized(false)}
      />
    </div>
  );
};
