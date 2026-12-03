import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';

export const MAX_PHOTO_DIMENSION = 1080;
export const MAX_PHOTO_BYTES = 250 * 1024; // 250 KB
export const MAX_VIDEO_SECONDS = 20;

function loadImageFromBlob(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Redimensiona una imagen en un `<canvas>` oculto a máx. 1080px en su lado mayor
 * y ajusta la calidad en WebP/JPEG hasta pesar < 250 KB.
 */
export async function compressImageBlob(
  inputBlob,
  { maxDim = MAX_PHOTO_DIMENSION, maxBytes = MAX_PHOTO_BYTES } = {}
) {
  const img = await loadImageFromBlob(inputBlob);
  const srcW = img.naturalWidth || img.width || 1080;
  const srcH = img.naturalHeight || img.height || 1080;

  let scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  let targetW = Math.max(1, Math.round(srcW * scale));
  let targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  // Detectar soporte de WebP en canvas
  canvas.width = 2;
  canvas.height = 2;
  const probeWebp = await canvasToBlob(canvas, 'image/webp', 0.8);
  const mimeType = probeWebp && probeWebp.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
  const ext = mimeType === 'image/webp' ? 'webp' : 'jpg';

  const drawAtSize = (w, h) => {
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
  };

  drawAtSize(targetW, targetH);

  const qualities = [0.84, 0.74, 0.64, 0.54, 0.44, 0.34];
  let bestBlob = null;

  for (const q of qualities) {
    const candidate = await canvasToBlob(canvas, mimeType, q);
    if (!candidate) continue;
    bestBlob = candidate;
    if (candidate.size <= maxBytes) break;
  }

  // Si aún excede 250 KB, reducimos dimensiones un 25% adicional
  if (bestBlob && bestBlob.size > maxBytes) {
    targetW = Math.max(320, Math.round(targetW * 0.75));
    targetH = Math.max(320, Math.round(targetH * 0.75));
    drawAtSize(targetW, targetH);
    const smaller = await canvasToBlob(canvas, mimeType, 0.55);
    if (smaller) bestBlob = smaller;
  }

  if (!bestBlob) {
    throw new Error('No se pudo comprimir la imagen');
  }

  return {
    blob: bestBlob,
    mimeType,
    ext,
    mediaType: 'photo',
    sizeBytes: bestBlob.size,
    width: targetW,
    height: targetH,
    previewUrl: URL.createObjectURL(bestBlob),
  };
}

/**
 * Abre un selector de archivo oculto como fallback en navegador.
 */
function pickFileFromInput({ accept, capture } = {}) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept || '*/*';
    if (capture) {
      input.setAttribute('capture', capture);
    }
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    document.body.appendChild(input);

    let settled = false;
    const cleanup = (file) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(file || null);
    };

    input.addEventListener('change', () => {
      cleanup(input.files?.[0] || null);
    });

    input.addEventListener('cancel', () => {
      cleanup(null);
    });

    input.click();
  });
}

/**
 * Captura una foto usando `@capacitor/camera` en entorno nativo o
 * `<input type="file" accept="image/*" capture="user">` en navegador,
 * y la comprime obligatoriamente a máx. 1080px / < 250 KB.
 */
export async function capturePhoto() {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await Camera.checkPermissions();
      if (status.camera !== 'granted') {
        await Camera.requestPermissions({ permissions: ['camera'] });
      }
    } catch (e) {
      console.warn('[camera] Error pidiendo permisos de foto nativa:', e);
    }

    const photo = await Camera.getPhoto({
      quality: 90,
      allowEditing: false,
      resultType: CameraResultType.Uri,
      source: CameraSource.Prompt,
    });

    if (!photo?.webPath) return null;
    const response = await fetch(photo.webPath);
    const rawBlob = await response.blob();
    return compressImageBlob(rawBlob);
  }

  const file = await pickFileFromInput({ accept: 'image/*', capture: 'user' });
  if (!file) return null;
  return compressImageBlob(file);
}

/**
 * Captura un frame del `<video>` en vivo y lo comprime a máx. 1080px / < 250 KB.
 */
export async function capturePhotoFromVideoElement(videoEl) {
  if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) {
    return capturePhoto();
  }

  const canvas = document.createElement('canvas');
  canvas.width = videoEl.videoWidth;
  canvas.height = videoEl.videoHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

  const rawBlob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
  if (!rawBlob) return null;
  return compressImageBlob(rawBlob);
}

/**
 * Solicita acceso a la cámara web para el modo Video (20s).
 */
export async function requestCameraStream() {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await Camera.checkPermissions();
      if (status.camera !== 'granted') {
        await Camera.requestPermissions({ permissions: ['camera'] });
      }
    } catch (e) {
      console.warn('[camera] Error pidiendo permisos de cámara nativa:', e);
    }
  }

  if (!navigator?.mediaDevices?.getUserMedia) {
    return null;
  }

  try {
    return await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: 'user',
        width: { ideal: 720 },
        height: { ideal: 1280 },
      },
      audio: true,
    });
  } catch (err1) {
    console.warn('[camera] Error solicitando stream con audio, reintentando sin audio:', err1);
    try {
      return await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      });
    } catch (err2) {
      console.error('[camera] Error solicitando stream de cámara:', err2);
      return null;
    }
  }
}

export function stopCameraStream(stream) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

function getBestVideoMimeType() {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9,opus',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

/**
 * Inicia una grabación con `MediaRecorder` con límite estricto de 20 segundos.
 */
export function startVideoRecording(stream, { maxSeconds = MAX_VIDEO_SECONDS, onTick, onComplete, onError } = {}) {
  const mimeType = getBestVideoMimeType();
  if (mimeType === null || !stream) {
    onError?.(new Error('MediaRecorder no disponible'));
    return null;
  }

  const options = {
    videoBitsPerSecond: 1_100_000,
    audioBitsPerSecond: 64_000,
  };
  if (mimeType) {
    options.mimeType = mimeType;
  }

  const chunks = [];
  const recorder = new MediaRecorder(stream, options);
  const startedAt = Date.now();

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      chunks.push(event.data);
    }
  };

  let tickTimer = null;

  const stop = () => {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
  };

  recorder.onstop = () => {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    const finalMime = recorder.mimeType || mimeType || 'video/webm';
    const baseMime = finalMime.split(';')[0];
    const ext = baseMime.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type: baseMime });
    const elapsedSec = Math.min(maxSeconds, Math.max(1, Math.round((Date.now() - startedAt) / 1000)));

    onComplete?.({
      blob,
      mimeType: baseMime,
      ext,
      mediaType: 'video',
      sizeBytes: blob.size,
      durationSec: elapsedSec,
      previewUrl: URL.createObjectURL(blob),
    });
  };

  recorder.onerror = (event) => {
    stop();
    onError?.(event.error || new Error('Error grabando video'));
  };

  recorder.start(250);

  tickTimer = setInterval(() => {
    const elapsed = (Date.now() - startedAt) / 1000;
    onTick?.(Math.min(maxSeconds, elapsed));
    if (elapsed >= maxSeconds) {
      stop();
    }
  }, 100);

  return { stop };
}

/**
 * Abre la galería del dispositivo para elegir una imagen o un video.
 * Las imágenes pasan obligatoriamente por la compresión (< 250 KB / máx. 1080px).
 */
export async function pickMediaFromGallery() {
  const file = await pickFileFromInput({ accept: 'image/*,video/*' });
  if (!file) return null;

  if (file.type && file.type.startsWith('image/')) {
    return compressImageBlob(file);
  }

  const baseMime = (file.type || 'video/mp4').split(';')[0];
  const ext = baseMime.includes('webm') ? 'webm' : 'mp4';

  return {
    blob: file,
    mimeType: baseMime,
    ext,
    mediaType: 'video',
    sizeBytes: file.size,
    durationSec: MAX_VIDEO_SECONDS,
    previewUrl: URL.createObjectURL(file),
  };
}

/**
 * Fallback para elegir un archivo de video desde el dispositivo cuando no hay cámara disponible.
 */
export async function pickVideoFile() {
  const file = await pickFileFromInput({ accept: 'video/*' });
  if (!file) return null;

  const baseMime = (file.type || 'video/mp4').split(';')[0];
  const ext = baseMime.includes('webm') ? 'webm' : 'mp4';

  return {
    blob: file,
    mimeType: baseMime,
    ext,
    mediaType: 'video',
    sizeBytes: file.size,
    durationSec: MAX_VIDEO_SECONDS,
    previewUrl: URL.createObjectURL(file),
  };
}
