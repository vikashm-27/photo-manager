"""
Local Studio PC Face Indexer (AuraFace-v1, Apache 2.0, 512-dim).
Scans a local folder of event photos and uploads 512-dim vectors to your server.

Usage:
  python index_event.py --api http://localhost:4000/api --email admin@yourdomain.com --password ChangeMe123! --event-id <UUID> --dir "C:/path/to/photos"
"""
import argparse
import os
from pathlib import Path

import cv2
import requests
from app import extract_embeddings_from_bgr, get_models

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--api", default="http://localhost:4000/api")
    parser.add_argument("--email", required=True)
    parser.add_argument("--password", required=True)
    parser.add_argument("--event-id", required=True)
    parser.add_argument("--dir", required=True)
    args = parser.parse_args()

    print("Loading AuraFace-v1 + YuNet models...")
    get_models()

    session = requests.Session()
    login_res = session.post(
        f"{args.api}/auth/login",
        json={"email": args.email, "password": args.password},
        timeout=15,
    )
    login_res.raise_for_status()
    print("Logged in to studio API.")

    photos_res = session.get(f"{args.api}/admin/events/{args.event_id}/photos?limit=200", timeout=15)
    photos_res.raise_for_status()
    db_photos = {p["originalFilename"]: p["id"] for p in photos_res.json().get("photos", [])}

    folder = Path(args.dir)
    files = [p for p in folder.iterdir() if p.suffix.lower() in IMAGE_EXTS]
    print(f"Found {len(files)} local images; matched {len(db_photos)} in event.")

    batch = []
    total_faces = 0

    for idx, file_path in enumerate(files, 1):
        photo_id = db_photos.get(file_path.name)
        if not photo_id:
            continue

        img = cv2.imread(str(file_path))
        if img is None:
            continue

        descriptors = extract_embeddings_from_bgr(img)
        if descriptors:
            total_faces += len(descriptors)
            batch.append({"photoId": photo_id, "descriptors": descriptors})

        if len(batch) >= 20 or idx == len(files):
            if batch:
                res = session.post(
                    f"{args.api}/admin/events/{args.event_id}/faces",
                    json={"entries": batch},
                    timeout=30,
                )
                res.raise_for_status()
                batch.clear()
            print(f"Processed {idx}/{len(files)} | Faces indexed: {total_faces}")

    print(f"Done! Total faces indexed: {total_faces}")


if __name__ == "__main__":
    main()
