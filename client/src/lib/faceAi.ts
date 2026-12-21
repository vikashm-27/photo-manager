import * as faceapi from "@vladmandic/face-api";

let modelsLoadedPromise: Promise<void> | null = null;

export async function ensureFaceModelsLoaded(): Promise<void> {
  if (!modelsLoadedPromise) {
    modelsLoadedPromise = Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
      faceapi.nets.faceLandmark68TinyNet.loadFromUri("/models"),
      faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
    ]).then(() => undefined);
  }
  return modelsLoadedPromise;
}

const DETECTOR_OPTIONS = new faceapi.TinyFaceDetectorOptions({
  inputSize: 320,
  scoreThreshold: 0.35,
});

export async function extractFaceDescriptorsFromUrl(
  imageUrl: string
): Promise<number[][]> {
  await ensureFaceModelsLoaded();
  const img = new Image();
  img.crossOrigin = "use-credentials";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Failed to load image for face indexing"));
    img.src = imageUrl;
  });

  const detections = await faceapi
    .detectAllFaces(img, DETECTOR_OPTIONS)
    .withFaceLandmarks(true)
    .withFaceDescriptors();

  return detections.map((d) => Array.from(d.descriptor));
}

export async function extractSelfieDescriptor(file: File): Promise<number[] | null> {
  await ensureFaceModelsLoaded();
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Failed to load selfie image"));
      img.src = url;
    });

    const detection = await faceapi
      .detectSingleFace(img, DETECTOR_OPTIONS)
      .withFaceLandmarks(true)
      .withFaceDescriptor();

    return detection ? Array.from(detection.descriptor) : null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
