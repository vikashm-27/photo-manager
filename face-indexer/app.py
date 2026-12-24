import base64
import io
import os
from typing import List, Optional

import cv2
import numpy as np
import onnxruntime as ort
import requests as http_requests
from fastapi import FastAPI, Header, HTTPException
from huggingface_hub import hf_hub_download
from PIL import Image
from pydantic import BaseModel

app = FastAPI(title="AuraFace-v1 Face Embedding Service")

FACE_SECRET = os.getenv("FACE_SERVICE_SECRET", "")
REQUIRE_AUTH = os.getenv("REQUIRE_AUTH", "").lower() in ("1", "true", "yes")
_session: Optional[ort.InferenceSession] = None
_detector: Optional[cv2.FaceDetectorYN] = None


def verify_face_secret(x_face_secret: Optional[str]):
    if (FACE_SECRET or REQUIRE_AUTH) and (not FACE_SECRET or x_face_secret != FACE_SECRET):
        raise HTTPException(status_code=401, detail="Unauthorized")


def get_models():
    global _session, _detector
    if _session is None:
        model_path = hf_hub_download(
            repo_id="fal/AuraFace-v1",
            filename="glintr100.onnx",
        )
        _session = ort.InferenceSession(model_path, providers=["CPUExecutionProvider"])

    if _detector is None:
        yunet_path = hf_hub_download(
            repo_id="opencv/face_detection_yunet",
            filename="face_detection_yunet_2023mar.onnx",
        )
        _detector = cv2.FaceDetectorYN.create(
            yunet_path,
            "",
            (320, 320),
            score_threshold=0.65,
            nms_threshold=0.3,
            top_k=50,
        )
    return _session, _detector


def extract_embeddings_from_bgr(img_bgr: np.ndarray) -> List[List[float]]:
    session, detector = get_models()
    h, w = img_bgr.shape[:2]
    detector.setInputSize((w, h))
    _, faces = detector.detect(img_bgr)
    if faces is None or len(faces) == 0:
        return []

    input_name = session.get_inputs()[0].name
    embeddings: List[List[float]] = []

    for face in faces:
        x, y, bw, bh = face[:4].astype(int)
        pad = int(max(bw, bh) * 0.15)
        x1 = max(0, x - pad)
        y1 = max(0, y - pad)
        x2 = min(w, x + bw + pad)
        y2 = min(h, y + bh + pad)
        crop = img_bgr[y1:y2, x1:x2]
        if crop.size == 0:
            continue

        resized = cv2.resize(crop, (112, 112))
        rgb = cv2.cvtColor(resized, cv2.COLOR_BGR2RGB).astype(np.float32)
        normed = (rgb - 127.5) / 127.5
        blob = np.transpose(normed, (2, 0, 1))[None, ...]

        out = session.run(None, {input_name: blob})[0][0]
        norm = np.linalg.norm(out)
        if norm > 0:
            out = out / norm
        embeddings.append(out.tolist())

    return embeddings


class SelfieRequest(BaseModel):
    imageBase64: str


@app.get("/warmup")
def warmup(x_face_secret: Optional[str] = Header(default=None)):
    verify_face_secret(x_face_secret)
    get_models()
    return {"ok": True, "model": "AuraFace-v1"}


@app.post("/embed-selfie")
def embed_selfie(
    req: SelfieRequest,
    x_face_secret: Optional[str] = Header(default=None),
):
    verify_face_secret(x_face_secret)

    raw = req.imageBase64.split(",", 1)[-1]
    try:
        img_bytes = base64.b64decode(raw)
        pil_img = Image.open(io.BytesIO(img_bytes)).convert("RGB")
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid image")

    img_bgr = cv2.cvtColor(np.array(pil_img), cv2.COLOR_RGB2BGR)
    embeddings = extract_embeddings_from_bgr(img_bgr)
    if not embeddings:
        raise HTTPException(status_code=422, detail="No clear face detected in selfie")

    return {"descriptor": embeddings[0]}


class UrlRequest(BaseModel):
    url: str


@app.post("/embed-url")
def embed_url(
    req: UrlRequest,
    x_face_secret: Optional[str] = Header(default=None),
):
    verify_face_secret(x_face_secret)

    try:
        resp = http_requests.get(req.url, timeout=20)
        resp.raise_for_status()
        pil_img = Image.open(io.BytesIO(resp.content)).convert("RGB")
    except Exception:
        raise HTTPException(status_code=400, detail="Failed to fetch or decode image URL")

    img_bgr = cv2.cvtColor(np.array(pil_img), cv2.COLOR_RGB2BGR)
    embeddings = extract_embeddings_from_bgr(img_bgr)
    return {"descriptors": embeddings}
