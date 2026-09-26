#!/usr/bin/env python3
"""
Student Face Recognition Training & Enrollment Tool
Trains OpenCV YuNet & SFace models on student photos and persists
biometric 128-d embeddings to face_database.json.
"""

import os
import sys
import argparse
import json
import glob
import cv2
import numpy as np
from pathlib import Path
from sface_engine import SFaceEngine

def get_engine(db_path=None):
    return SFaceEngine(db_file=db_path or "face_database.json")

def print_status(engine):
    print("=" * 70)
    print("      STUDENT FACE RECOGNITION DATABASE STATUS")
    print("=" * 70)
    total = len(engine.database)
    enrolled = sum(1 for s in engine.database.values() if len(s.get("embeddings", [])) > 0)
    total_embeddings = sum(len(s.get("embeddings", [])) for s in engine.database.values())

    print(f"Total Students in Database: {total}")
    print(f"Students with Face Data:    {enrolled} ({round(enrolled/max(1, total)*100, 1)}%)")
    print(f"Total Biometric Samples:    {total_embeddings}")
    print(f"SFace Cosine Threshold:     {engine.threshold}")
    print("-" * 70)
    print(f"{'Student ID':<15} {'Name':<32} {'Samples':<10} {'Status':<10}")
    print("-" * 70)

    for student_id, data in sorted(engine.database.items()):
        name = data.get("name", "Unknown")[:30]
        cnt = len(data.get("embeddings", []))
        status = "[TRAINED]" if cnt > 0 else "[PENDING]"
        if cnt > 0:
            print(f"{student_id:<15} {name:<32} {cnt:<10} {status:<10}")

    print("-" * 70)
    print(f"Trained: {enrolled} / {total} students. Run --help for training commands.")
    print("=" * 70)

def register_single_image(engine, student_id, image_path, student_name=None):
    if not os.path.exists(image_path):
        print(f"[ERROR] Image path does not exist: {image_path}")
        return False

    img = cv2.imread(image_path)
    if img is None:
        print(f"[ERROR] Failed to read image: {image_path}")
        return False

    if student_id not in engine.database:
        name = student_name or student_id
    else:
        name = student_name or engine.database[student_id].get("name", student_id)

    success, msg = engine.register_face(student_id, name, img)
    if success:
        cnt = len(engine.database[student_id]["embeddings"])
        print(f"[SUCCESS] Trained {name} ({student_id}) with {image_path} -> Total samples: {cnt}")
        return True
    else:
        print(f"[FAILED] Could not train {student_id}: {msg}")
        return False

def batch_train_folder(engine, folder_path):
    if not os.path.isdir(folder_path):
        print(f"[ERROR] Directory not found: {folder_path}")
        return 0

    valid_exts = ("*.jpg", "*.jpeg", "*.png", "*.bmp", "*.webp")
    files = []
    for ext in valid_exts:
        files.extend(glob.glob(os.path.join(folder_path, ext)))
        files.extend(glob.glob(os.path.join(folder_path, ext.upper())))

    if not files:
        print(f"[WARN] No image files found in {folder_path}")
        return 0

    print(f"[INFO] Found {len(files)} image files. Processing face extraction...")
    success_count = 0

    for file_path in sorted(files):
        stem = Path(file_path).stem  # e.g. "SPC25CSU003" or "SPC25CSU003_1" or "ARUN_ROSHAN"
        # Extract student ID (match with database keys)
        matched_id = None
        for db_id in engine.database.keys():
            if db_id.lower() in stem.lower():
                matched_id = db_id
                break

        if not matched_id:
            # Try fuzzy match with student name
            for db_id, d in engine.database.items():
                name_clean = d.get("name", "").replace(" ", "_").lower()
                if name_clean and (name_clean in stem.lower() or stem.lower() in name_clean):
                    matched_id = db_id
                    break

        if matched_id:
            if register_single_image(engine, matched_id, file_path):
                success_count += 1
        else:
            print(f"[SKIP] No student matching filename: {file_path}")

    print(f"\n[SUMMARY] Successfully enrolled {success_count} face sample(s).")
    return success_count

def auto_train(engine):
    print("[INFO] Scanning for user and student face assets to train AI...")
    trained = 0

    # 1. Arun Roshan avatar (SPC25CSU003)
    avatar_paths = [
        "/home/arun-roshan-gj/Pictures/Avatars/arun-roshan-avatar.png",
        "/home/arun-roshan-gj/Projects/final-port/src/assets/arun-roshan-avatar.png",
    ]
    for p in avatar_paths:
        if os.path.exists(p):
            print(f"[FOUND] Arun Roshan avatar: {p}")
            if register_single_image(engine, "SPC25CSU003", p, "ARUN ROSHAN GJ"):
                trained += 1
            break

    # 2. Check local student photos folder if exists
    local_photos_dir = os.path.join(os.path.dirname(__file__), "student_photos")
    if os.path.isdir(local_photos_dir):
        trained += batch_train_folder(engine, local_photos_dir)

    print(f"\n[DONE] Auto-training complete! {trained} student(s) registered.")
    print_status(engine)

def clear_all_embeddings(engine):
    print("[WARNING] Clearing all enrolled face embeddings...")
    for k in engine.database:
        engine.database[k]["embeddings"] = []
    engine.save_database()
    print("[SUCCESS] All face embeddings cleared. Students are now reset to pending.")

def main():
    parser = argparse.ArgumentParser(description="AI Face Recognition Training CLI")
    parser.add_argument("--auto", action="store_true", help="Auto-train using discovered student face photos")
    parser.add_argument("--status", action="store_true", help="Show enrollment status of all students")
    parser.add_argument("--register", nargs=2, metavar=("STUDENT_ID", "IMAGE_PATH"), help="Train face for a specific student")
    parser.add_argument("--name", type=str, help="Optional student name when registering new student")
    parser.add_argument("--batch", type=str, metavar="FOLDER", help="Batch train from folder of student photos")
    parser.add_argument("--clear-all", action="store_true", help="Clear all face embeddings in database")

    args = parser.parse_args()
    engine = get_engine()

    if args.clear_all:
        clear_all_embeddings(engine)
    elif args.register:
        student_id, img_path = args.register
        register_single_image(engine, student_id, img_path, args.name)
    elif args.batch:
        batch_train_folder(engine, args.batch)
    elif args.auto:
        auto_train(engine)
    else:
        # Default: show status
        print_status(engine)

if __name__ == "__main__":
    main()
