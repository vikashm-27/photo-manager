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

function padTo512(vec: Float32Array | number[]): number[] {
  const out = new Array<number>(512).fill(0);
  const len = Math.min(vec.length, 512);
  for (let i = 0; i < len; i++) {
    out[i] = vec[i];
  }
  return out;
}

export async function extractFaceDescriptorsFromUrl(
  imageUrl: string
): Promise<number[][]> {
  await ensureFaceModelsLoaded();
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Failed to load image for face indexing"));
    img.src = imageUrl;
  });

  const detections = await faceapi
    .detectAllFaces(img, DETECTOR_OPTIONS)
    .withFaceLandmarks(true)
    .withFaceDescriptors();

  return detections.map((d) => padTo512(d.descriptor));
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

    return detection ? padTo512(detection.descriptor) : null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
