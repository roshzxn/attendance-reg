/**
 * Face Recognition Service
 * Hybrid face recognition engine supporting:
 * 1. Live camera viewfinder stream management
 * 2. High-precision Python InsightFace ML Server REST API integration (/ml/predict)
 * 3. Fast offline client-side feature descriptor extraction & cosine similarity matching
 * 4. Multi-angle student face enrollment and persistence (Supabase & LocalStorage)
 */

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { ClassId, FaceRecognitionMatch, StudentFaceEnrollment } from '../types';

const LOCAL_STORAGE_ENROLLMENTS_KEY = 'smart_cr_student_face_enrollments';
const LOCAL_STORAGE_ML_URL_KEY = 'smart_cr_ml_server_url';
export const DEFAULT_ML_SERVER_URL = 'http://localhost:8000';

export function getMlServerUrl(): string {
  return localStorage.getItem(LOCAL_STORAGE_ML_URL_KEY) || DEFAULT_ML_SERVER_URL;
}

export function setMlServerUrl(url: string): void {
  localStorage.setItem(LOCAL_STORAGE_ML_URL_KEY, url.trim().replace(/\/+$/, ''));
}

// --------------------------------------------------------------------------
// 1. Camera Lifecycle Management
// --------------------------------------------------------------------------

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
  facing: 'user' | 'environment' | 'unknown';
}

/**
 * List all available video input devices (front/back/webcams)
 */
export async function getAvailableCameras(): Promise<CameraDeviceInfo[]> {
  try {
    if (!navigator.mediaDevices?.enumerateDevices) {
      return [];
    }
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoDevices = devices.filter((d) => d.kind === 'videoinput');

    return videoDevices.map((d, index) => {
      const label = d.label || `Camera ${index + 1}`;
      let facing: 'user' | 'environment' | 'unknown' = 'unknown';
      if (/front|user|facetime/i.test(label)) facing = 'user';
      else if (/back|rear|environment/i.test(label)) facing = 'environment';

      return {
        deviceId: d.deviceId,
        label,
        facing,
      };
    });
  } catch (err) {
    console.warn('Failed to enumerate cameras:', err);
    return [];
  }
}

/**
 * Initialize camera video stream with fallback resolution constraints
 */
export async function startCameraStream(
  videoElement: HTMLVideoElement,
  options?: {
    deviceId?: string;
    facingMode?: 'user' | 'environment';
    width?: number;
    height?: number;
  }
): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera access is not supported in this browser.');
  }

  // Stop any existing stream
  if (videoElement.srcObject) {
    const oldStream = videoElement.srcObject as MediaStream;
    oldStream.getTracks().forEach((track) => track.stop());
  }

  const constraints: MediaStreamConstraints = {
    audio: false,
    video: options?.deviceId
      ? { deviceId: { exact: options.deviceId } }
      : {
          facingMode: options?.facingMode || 'environment',
          width: { ideal: options?.width || 1280 },
          height: { ideal: options?.height || 720 },
        },
  };

  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    videoElement.srcObject = stream;
    videoElement.setAttribute('playsinline', 'true');
    await videoElement.play();
    return stream;
  } catch (error) {
    // If strict constraints fail, fallback to generic video
    console.warn('Camera stream initial constraints failed, trying basic fallback...', error);
    const fallbackStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: true,
    });
    videoElement.srcObject = fallbackStream;
    videoElement.setAttribute('playsinline', 'true');
    await videoElement.play();
    return fallbackStream;
  }
}

/**
 * Stop active media tracks
 */
export function stopCameraStream(stream: MediaStream | null): void {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    track.stop();
  });
}

// --------------------------------------------------------------------------
// 2. Frame Extraction & Canvas Preprocessing
// --------------------------------------------------------------------------

/**
 * Capture current video frame to high-resolution Blob
 */
export async function captureVideoFrameBlob(
  videoElement: HTMLVideoElement,
  maxDimension = 720,
  quality = 0.92
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    const vw = videoElement.videoWidth || 640;
    const vh = videoElement.videoHeight || 480;

    let width = vw;
    let height = vh;
    if (width > maxDimension || height > maxDimension) {
      if (width > height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return reject(new Error('Failed to get 2D canvas context'));
    }

    ctx.drawImage(videoElement, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Canvas toBlob failed'));
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Capture current video frame as Base64 JPEG data URL
 */
export function captureVideoFrameBase64(
  videoElement: HTMLVideoElement,
  maxDimension = 480,
  quality = 0.88
): string {
  const canvas = document.createElement('canvas');
  const vw = videoElement.videoWidth || 640;
  const vh = videoElement.videoHeight || 480;

  let width = vw;
  let height = vh;
  if (width > maxDimension || height > maxDimension) {
    if (width > height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.drawImage(videoElement, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

// --------------------------------------------------------------------------
// 3. Client-Side Feature Extraction & Matcher (Offline Engine)
// --------------------------------------------------------------------------

/**
 * Extracts a normalized 128-dimensional multi-scale spatial histogram & gradient
 * descriptor from an image element or canvas for client-side matching.
 */
export function extractFeatureDescriptorFromImageData(imageData: ImageData): number[] {
  const { data, width, height } = imageData;
  const numGridX = 8;
  const numGridY = 8;
  const cellW = Math.max(1, Math.floor(width / numGridX));
  const cellH = Math.max(1, Math.floor(height / numGridY));
  const descriptor: number[] = [];

  // Extract grid-based spatial luminance and gradient statistics
  for (let gy = 0; gy < numGridY; gy++) {
    for (let gx = 0; gx < numGridX; gx++) {
      let sumLuminance = 0;
      let sumGradX = 0;
      let sumGradY = 0;
      let count = 0;

      const startY = gy * cellH;
      const endY = Math.min(height, (gy + 1) * cellH);
      const startX = gx * cellW;
      const endX = Math.min(width, (gx + 1) * cellW);

      for (let y = startY; y < endY; y++) {
        for (let x = startX; x < endX; x++) {
          const idx = (y * width + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          // Relative luminance (sRGB)
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          sumLuminance += lum;

          // Spatial gradient
          if (x < width - 1) {
            const nextIdx = (y * width + (x + 1)) * 4;
            const nextLum = 0.299 * data[nextIdx] + 0.587 * data[nextIdx + 1] + 0.114 * data[nextIdx + 2];
            sumGradX += Math.abs(nextLum - lum);
          }
          if (y < height - 1) {
            const downIdx = ((y + 1) * width + x) * 4;
            const downLum = 0.299 * data[downIdx] + 0.587 * data[downIdx + 1] + 0.114 * data[downIdx + 2];
            sumGradY += Math.abs(downLum - lum);
          }
          count++;
        }
      }

      const avgLum = count > 0 ? sumLuminance / (count * 255) : 0;
      const avgGrad = count > 0 ? (sumGradX + sumGradY) / (count * 255 * 2) : 0;
      descriptor.push(avgLum, avgGrad);
    }
  }

  // L2 Normalize descriptor vector
  const norm = Math.sqrt(descriptor.reduce((acc, val) => acc + val * val, 0)) || 1;
  return descriptor.map((v) => v / norm);
}

/**
 * Calculates Cosine Similarity between two normalized vectors
 */
export function calculateCosineSimilarity(v1: number[], v2: number[]): number {
  if (v1.length !== v2.length || v1.length === 0) return 0;
  let dotProduct = 0;
  let norm1 = 0;
  let norm2 = 0;

  for (let i = 0; i < v1.length; i++) {
    dotProduct += v1[i] * v2[i];
    norm1 += v1[i] * v1[i];
    norm2 += v2[i] * v2[i];
  }

  if (norm1 === 0 || norm2 === 0) return 0;
  return Math.max(0, dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2)));
}

/**
 * Extracts descriptor from Base64 image data URL
 */
export async function extractDescriptorFromBase64(base64Image: string): Promise<number[]> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const targetSize = 160;
      canvas.width = targetSize;
      canvas.height = targetSize;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return resolve([]);
      }
      ctx.drawImage(img, 0, 0, targetSize, targetSize);
      const imgData = ctx.getImageData(0, 0, targetSize, targetSize);
      const desc = extractFeatureDescriptorFromImageData(imgData);
      resolve(desc);
    };
    img.onerror = () => resolve([]);
    img.src = base64Image;
  });
}

// --------------------------------------------------------------------------
// 4. ML Server REST API Client (FastAPI / Flask InsightFace)
// --------------------------------------------------------------------------

export interface MLServerHealth {
  available: boolean;
  status?: string;
  totalPersons?: number;
  threshold?: number;
  message?: string;
}

/**
 * Probes the ML service health status
 */
export async function checkMlServerHealth(baseUrl = getMlServerUrl()): Promise<MLServerHealth> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2500);

    const res = await fetch(`${baseUrl}/ml/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      return {
        available: true,
        status: data.status || 'OK',
        totalPersons: data.database_size || 0,
        threshold: data.threshold || 0.52,
      };
    }
    return { available: false, message: `Status code ${res.status}` };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    return { available: false, message: errorMsg };
  }
}

/**
 * Predicts face matches by submitting an image blob to the ML server endpoint
 */
export async function predictFacesViaServer(
  imageBlob: Blob,
  baseUrl = getMlServerUrl()
): Promise<FaceRecognitionMatch[]> {
  const formData = new FormData();
  formData.append('image', imageBlob, 'frame.jpg');

  const res = await fetch(`${baseUrl}/ml/predict`, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    if (res.status === 404) {
      return []; // No face match found
    }
    const errText = await res.text();
    throw new Error(`ML server returned error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const matches: FaceRecognitionMatch[] = [];

  // Parse result format from ML server
  if (data.registerNo || data.user_id) {
    matches.push({
      student_id: data.registerNo || data.user_id,
      student_name: data.name || data.person_name || data.registerNo,
      confidence: Math.round((data.confidence || 0) * 100),
      matched_at: new Date().toISOString(),
    });
  }

  return matches;
}

/**
 * Register student face with the ML Server
 */
export async function registerFaceWithMlServer(
  studentId: string,
  studentName: string,
  imageBase64: string,
  baseUrl = getMlServerUrl()
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(`${baseUrl}/ml/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        student_id: studentId,
        student_name: studentName,
        image_base64: imageBase64,
      }),
    });
    if (res.ok) {
      return { success: true };
    }
    const data = await res.json().catch(() => ({}));
    return { success: false, error: data.error || `Status ${res.status}` };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, error: msg };
  }
}

/**
 * Sync all enrolled student faces to the ML Server
 */
export async function syncAllEnrolledFacesWithServer(
  enrolledFaces: StudentFaceEnrollment[],
  baseUrl = getMlServerUrl()
): Promise<number> {
  let count = 0;
  for (const student of enrolledFaces) {
    for (const img of student.face_images) {
      const res = await registerFaceWithMlServer(student.student_id, student.student_name, img, baseUrl);
      if (res.success) count++;
    }
  }
  return count;
}

// --------------------------------------------------------------------------
// 5. Enrollment Management (Supabase & LocalStorage)
// --------------------------------------------------------------------------

/**
 * Get all enrolled face records
 */
export async function getAllEnrolledFaces(classId?: ClassId): Promise<StudentFaceEnrollment[]> {
  // Try Supabase if configured
  if (isSupabaseConfigured()) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sb = supabase as any;
      let query = sb.from('student_faces').select('*');
      if (classId) {
        query = query.eq('class_id', classId);
      }
      const { data, error } = await query;
      if (!error && data && data.length > 0) {
        const mapped: StudentFaceEnrollment[] = data.map((d: any) => ({
          student_id: d.student_id,
          class_id: d.class_id,
          student_name: d.student_name || d.student_id,
          face_images: d.face_images || [],
          descriptors: d.descriptors || [],
          enrolled_at: d.enrolled_at || d.created_at,
          quality_score: d.quality_score,
        }));
        // Mirror to local storage for offline use
        saveEnrollmentsToLocalStorage(mapped);
        return mapped;
      }
    } catch (e) {
      console.warn('Supabase face enrollment query failed, using local storage cache:', e);
    }
  }

  // Fallback to local storage
  const local = getEnrollmentsFromLocalStorage();
  if (classId) {
    return local.filter((item) => item.class_id === classId);
  }
  return local;
}

/**
 * Save or update student face enrollment
 */
export async function saveStudentFaceEnrollment(
  enrollment: StudentFaceEnrollment
): Promise<{ success: boolean; error?: string }> {
  try {
    // Generate descriptors for any new images if not present
    if (!enrollment.descriptors || enrollment.descriptors.length === 0) {
      const generatedDescriptors: number[][] = [];
      for (const imgBase64 of enrollment.face_images) {
        const desc = await extractDescriptorFromBase64(imgBase64);
        if (desc.length > 0) {
          generatedDescriptors.push(desc);
        }
      }
      enrollment.descriptors = generatedDescriptors;
    }

    // Save to LocalStorage
    const current = getEnrollmentsFromLocalStorage();
    const existingIndex = current.findIndex((item) => item.student_id === enrollment.student_id);
    if (existingIndex >= 0) {
      current[existingIndex] = enrollment;
    } else {
      current.push(enrollment);
    }
    saveEnrollmentsToLocalStorage(current);

    // Save to Supabase if configured
    if (isSupabaseConfigured()) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const sb = supabase as any;
        const { error } = await sb.from('student_faces').upsert(
          {
            student_id: enrollment.student_id,
            class_id: enrollment.class_id,
            student_name: enrollment.student_name,
            face_images: enrollment.face_images,
            descriptors: enrollment.descriptors,
            quality_score: enrollment.quality_score || 95,
            enrolled_at: enrollment.enrolled_at,
          },
          { onConflict: 'student_id' }
        );
        if (error) {
          console.warn('Supabase face enrollment upsert failed:', error.message);
        }
      } catch (err) {
        console.warn('Supabase face enrollment upsert failed:', err);
      }
    }

    // Register with ML Server if available
    try {
      for (const img of enrollment.face_images) {
        await registerFaceWithMlServer(enrollment.student_id, enrollment.student_name, img);
      }
    } catch (mlErr) {
      console.warn('ML server face registration failed (offline mode):', mlErr);
    }

    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

/**
 * Delete student face enrollment
 */
export async function deleteStudentFaceEnrollment(studentId: string): Promise<void> {
  const current = getEnrollmentsFromLocalStorage();
  const updated = current.filter((item) => item.student_id !== studentId);
  saveEnrollmentsToLocalStorage(updated);

  if (isSupabaseConfigured()) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sb = supabase as any;
      await sb.from('student_faces').delete().eq('student_id', studentId);
    } catch {
      // ignore
    }
  }

  // Delete from ML Server if available
  try {
    await fetch(`${getMlServerUrl()}/ml/user/${encodeURIComponent(studentId)}`, {
      method: 'DELETE',
    });
  } catch {
    // ignore
  }
}

function getEnrollmentsFromLocalStorage(): StudentFaceEnrollment[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_ENROLLMENTS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return [];
}

function saveEnrollmentsToLocalStorage(enrollments: StudentFaceEnrollment[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_ENROLLMENTS_KEY, JSON.stringify(enrollments));
  } catch (e) {
    console.warn('Failed to save face enrollments to local storage:', e);
  }
}

// --------------------------------------------------------------------------
// 6. High-Level Recognition Dispatcher
// --------------------------------------------------------------------------

/**
 * Recognizes students in the active camera viewfinder frame.
 * Automatically tries ML Server first; if unreachable, uses fast client-side cosine similarity.
 */
export async function recognizeStudentsFromVideo(
  videoElement: HTMLVideoElement,
  enrolledFaces: StudentFaceEnrollment[],
  threshold = 68, // Minimum similarity percentage (0 - 100)
  preferServer = true
): Promise<{
  matches: FaceRecognitionMatch[];
  engineUsed: 'ml_server' | 'client_offline';
  capturedPreview: string;
}> {
  const preview = captureVideoFrameBase64(videoElement, 400, 0.85);

  // 1. Try ML Server first if preferred
  if (preferServer) {
    try {
      const blob = await captureVideoFrameBlob(videoElement, 640, 0.9);
      const serverMatches = await predictFacesViaServer(blob);
      if (serverMatches.length > 0) {
        // Enhance with preview and enrolled name if available
        const enriched = serverMatches.map((m) => {
          const enrolled = enrolledFaces.find((e) => e.student_id === m.student_id);
          return {
            ...m,
            student_name: enrolled ? enrolled.student_name : m.student_name,
            image_preview: preview,
          };
        });
        return {
          matches: enriched,
          engineUsed: 'ml_server',
          capturedPreview: preview,
        };
      }
      // ML Server responded successfully with no matching faces
      // Do NOT fall back to client matcher, which would erroneously match random faces
      return {
        matches: [],
        engineUsed: 'ml_server',
        capturedPreview: preview,
      };
    } catch (err) {
      console.log('ML Server recognition unreachable, using client offline matcher:', err);
    }
  }

  // 2. Client-side feature matcher fallback (Used ONLY when ML server is completely unreachable)
  if (enrolledFaces.length === 0) {
    return { matches: [], engineUsed: 'client_offline', capturedPreview: preview };
  }

  const frameDesc = await extractDescriptorFromBase64(preview);
  if (frameDesc.length === 0) {
    return { matches: [], engineUsed: 'client_offline', capturedPreview: preview };
  }

  // Match at most the single highest-similarity student
  let bestEnrolled: StudentFaceEnrollment | null = null;
  let bestSimilarity = 0;
  let secondSimilarity = 0;

  for (const enrolled of enrolledFaces) {
    if (!enrolled.descriptors || enrolled.descriptors.length === 0) continue;

    let studentBest = 0;
    for (const desc of enrolled.descriptors) {
      const sim = calculateCosineSimilarity(frameDesc, desc);
      if (sim > studentBest) {
        studentBest = sim;
      }
    }

    if (studentBest > bestSimilarity) {
      secondSimilarity = bestSimilarity;
      bestSimilarity = studentBest;
      bestEnrolled = enrolled;
    } else if (studentBest > secondSimilarity) {
      secondSimilarity = studentBest;
    }
  }

  const matches: FaceRecognitionMatch[] = [];
  // Require very high threshold (>= 0.88) AND distinction from the 2nd best match (>= 0.03 margin)
  // to avoid false positives on background room lighting
  const minCosine = Math.max(0.88, threshold / 100);
  if (
    bestEnrolled &&
    bestSimilarity >= minCosine &&
    bestSimilarity - secondSimilarity >= 0.03
  ) {
    matches.push({
      student_id: bestEnrolled.student_id,
      student_name: bestEnrolled.student_name,
      confidence: Math.round(bestSimilarity * 100),
      matched_at: new Date().toISOString(),
      image_preview: preview,
    });
  }

  return {
    matches,
    engineUsed: 'client_offline',
    capturedPreview: preview,
  };
}

/**
 * Play subtle audio chime upon successful face match
 */
export function playRecognitionChime(): void {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12); // A5

    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    // ignore audio context restrictions
  }
}
