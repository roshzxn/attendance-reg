import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Camera,
  CameraOff,
  Upload,
  Trash2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Sparkles,
  UserCheck,
  X,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { Student, StudentFaceEnrollment } from '../../types';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { cn } from '../../lib/utils';
import {
  startCameraStream,
  stopCameraStream,
  captureVideoFrameBase64,
  getAllEnrolledFaces,
  saveStudentFaceEnrollment,
  deleteStudentFaceEnrollment,
  extractDescriptorFromBase64,
} from '../../services/faceRecognitionService';

interface StudentFaceEnrollmentModalProps {
  student: Student;
  onClose: () => void;
  onEnrolled?: () => void;
}

export const StudentFaceEnrollmentModal: React.FC<StudentFaceEnrollmentModalProps> = ({
  student,
  onClose,
  onEnrolled,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedImages, setCapturedImages] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [existingEnrollment, setExistingEnrollment] = useState<StudentFaceEnrollment | null>(null);

  // Load existing enrollment if present
  useEffect(() => {
    getAllEnrolledFaces(student.class_id).then((all) => {
      const match = all.find((e) => e.student_id === student.student_id);
      if (match) {
        setExistingEnrollment(match);
        setCapturedImages(match.face_images || []);
      }
    });
  }, [student]);

  // Start Camera
  const initCamera = useCallback(async () => {
    if (!videoRef.current) return;
    setCameraError(null);

    try {
      const stream = await startCameraStream(videoRef.current, {
        facingMode: 'user',
        width: 640,
        height: 640,
      });
      activeStreamRef.current = stream;
      setIsCameraActive(true);
    } catch {
      setCameraError('Unable to start webcam. You can also upload reference photos.');
      setIsCameraActive(false);
    }
  }, []);

  // Stop Camera
  const stopCamera = useCallback(() => {
    if (activeStreamRef.current) {
      stopCameraStream(activeStreamRef.current);
      activeStreamRef.current = null;
    }
    setIsCameraActive(false);
  }, []);

  useEffect(() => {
    initCamera();
    return () => {
      stopCamera();
    };
  }, [initCamera, stopCamera]);

  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);

  // Capture Frame from Camera
  const handleSnapPhoto = () => {
    if (!videoRef.current || !isCameraActive) return;
    if (capturedImages.length >= 5) {
      setErrorMessage('Maximum 5 face references can be enrolled per student.');
      return;
    }

    const base64 = captureVideoFrameBase64(videoRef.current, 640, 0.92);
    if (base64) {
      setCapturedImages((prev) => [...prev, base64]);
    }
  };

  // Upload Photo from File Input
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      if (capturedImages.length >= 5) return;
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        if (result) {
          setCapturedImages((prev) => [...prev, result]);
        }
      };
      reader.readAsDataURL(file);
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Remove photo from preview list
  const handleRemovePhoto = (index: number) => {
    setCapturedImages((prev) => prev.filter((_, i) => i !== index));
  };

  // Save Enrollment
  const handleSaveEnrollment = async () => {
    if (capturedImages.length === 0) {
      setErrorMessage('Please capture or upload at least 1 face photo.');
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      // Extract descriptors for each image
      const descriptors: number[][] = [];
      for (const img of capturedImages) {
        const desc = await extractDescriptorFromBase64(img);
        if (desc.length > 0) {
          descriptors.push(desc);
        }
      }

      const enrollment: StudentFaceEnrollment = {
        student_id: student.student_id,
        class_id: student.class_id,
        student_name: student.name,
        face_images: capturedImages,
        descriptors,
        enrolled_at: new Date().toISOString(),
        quality_score: Math.min(100, 80 + capturedImages.length * 5),
      };

      const res = await saveStudentFaceEnrollment(enrollment);
      if (!res.success) {
        throw new Error(res.error || 'Failed to save enrollment');
      }

      setSuccessMessage(`Face enrolled successfully with ${capturedImages.length} sample(s)!`);
      setTimeout(() => {
        if (onEnrolled) onEnrolled();
      }, 700);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(`Error saving face enrollment: ${msg}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Delete Enrollment
  const handleDeleteEnrollment = () => {
    setConfirmRemoveOpen(true);
  };

  const executeDeleteEnrollment = async () => {
    setConfirmRemoveOpen(false);
    setIsSaving(true);
    try {
      await deleteStudentFaceEnrollment(student.student_id);
      setCapturedImages([]);
      setExistingEnrollment(null);
      setSuccessMessage('Face registration removed.');
      setTimeout(() => {
        if (onEnrolled) onEnrolled();
      }, 700);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(`Error removing face enrollment: ${msg}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col my-8 animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-4 px-6 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                Face Enrollment: {student.name}
              </h3>
              <p className="text-xs text-slate-500">
                Roll No: <span className="font-semibold text-slate-900">{student.student_id}</span> •{' '}
                Class: <span className="font-semibold text-blue-600">{student.class_id}</span>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 flex-1">
          {/* Messages */}
          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium flex items-center gap-2 border border-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-medium flex items-center gap-2 border border-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Camera Viewfinder & Capture */}
          <div className="space-y-3">
            <div className="relative aspect-video sm:aspect-[4/3] max-h-60 bg-black rounded-2xl overflow-hidden flex items-center justify-center shadow-inner">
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

              {isCameraActive && (
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-4">
                  {/* Face outline oval */}
                  <div className="w-40 h-48 border-2 border-dashed border-blue-400/80 rounded-[45%] flex items-center justify-center" />
                </div>
              )}

              {!isCameraActive && (
                <div className="text-center p-4 text-slate-400">
                  <CameraOff className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-xs">{cameraError || 'Camera is paused'}</p>
                </div>
              )}

              {/* Capture Snapshot Action */}
              <div className="absolute bottom-3 inset-x-3 flex items-center justify-between pointer-events-auto">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-white/80 backdrop-blur-md text-xs flex items-center gap-1.5 rounded-full shadow-xs"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Photo
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                />

                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleSnapPhoto}
                  disabled={!isCameraActive || capturedImages.length >= 5}
                  className="rounded-full shadow-md text-xs flex items-center gap-1.5 font-semibold"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Capture ({capturedImages.length}/5)
                </Button>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 text-center">
              💡 Tip: Capture 2 to 3 photos with slightly different angles (frontal, smile, slight side) for optimal accuracy.
            </p>
          </div>

          {/* Enrolled Photos Preview Gallery */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                Enrolled Face Samples ({capturedImages.length}/5)
              </label>
              {existingEnrollment && (
                <Badge variant="default" size="sm" className="bg-emerald-50 text-emerald-700 border-emerald-300">
                  <ShieldCheck className="w-3 h-3 mr-1" />
                  Currently Enrolled
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-5 gap-2.5">
              {capturedImages.map((imgBase64, index) => (
                <div
                  key={index}
                  className="group relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-50 shadow-xs"
                >
                  <img
                    src={imgBase64}
                    alt={`Sample ${index + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <button
                    onClick={() => handleRemovePhoto(index)}
                    className="absolute top-1 right-1 p-1 rounded-full bg-rose-600 text-white opacity-0 group-hover:opacity-100 transition-opacity shadow-md cursor-pointer"
                    title="Remove Photo"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                  <div className="absolute bottom-0 inset-x-0 bg-black/60 text-white text-[9px] text-center py-0.5 font-medium">
                    #{index + 1}
                  </div>
                </div>
              ))}

              {Array.from({ length: Math.max(0, 5 - capturedImages.length) }).map((_, i) => (
                <button
                  key={`empty-${i}`}
                  onClick={() => (isCameraActive ? handleSnapPhoto() : fileInputRef.current?.click())}
                  className="aspect-square rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-500 text-slate-400 hover:text-blue-600 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span className="text-[9px]">Add</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 px-6 border-t border-slate-200 bg-slate-50/50 flex items-center justify-between gap-3">
          {existingEnrollment ? (
            <Button
              variant="outline"
              size="sm"
              onClick={handleDeleteEnrollment}
              disabled={isSaving}
              className="text-xs text-rose-700 hover:bg-rose-50 hover:border-rose-300 border-rose-200"
            >
              <Trash2 className="w-3.5 h-3.5 mr-1" />
              Remove Data
            </Button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onClose} disabled={isSaving} className="text-xs">
              Cancel
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={handleSaveEnrollment}
              disabled={isSaving || capturedImages.length === 0}
              className="text-xs flex items-center gap-1.5 font-semibold"
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <UserCheck className="w-3.5 h-3.5" />
                  Save Face Enrollment
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmRemoveOpen}
        title="Remove Face Registration"
        message={`Remove all saved Face ID samples for ${student.name} (${student.student_id})?`}
        confirmLabel="Remove Face ID"
        isLoading={isSaving}
        onConfirm={executeDeleteEnrollment}
        onCancel={() => setConfirmRemoveOpen(false)}
      />
    </div>
  );
};
