import os
import cv2
import numpy as np
import json
import base64
import logging
from pathlib import Path

logger = logging.getLogger(__name__)

class SFaceEngine:
    def __init__(self, models_dir=None, db_file="face_database.json", threshold=0.38):
        if models_dir is None:
            models_dir = os.path.join(os.path.dirname(__file__), "models")
        self.models_dir = models_dir
        self.db_file = os.path.join(os.path.dirname(__file__), db_file)
        self.threshold = threshold  # SFace cosine similarity threshold (~0.38)
        
        self.yunet_path = os.path.join(self.models_dir, "face_detection_yunet.onnx")
        self.sface_path = os.path.join(self.models_dir, "face_recognition_sface.onnx")
        
        self.detector = None
        self.recognizer = None
        self.database = {}  # {student_id: {"name": str, "embeddings": [list of floats]}}
        
        self._initialize()
        self.load_database()

    def _initialize(self):
        if not os.path.exists(self.yunet_path) or not os.path.exists(self.sface_path):
            raise FileNotFoundError(f"Model files not found in {self.models_dir}")
            
        self.detector = cv2.FaceDetectorYN_create(
            model=self.yunet_path,
            config="",
            input_size=(320, 320),
            score_threshold=0.55,
            nms_threshold=0.3,
            top_k=5000
        )
        self.recognizer = cv2.FaceRecognizerSF_create(
            model=self.sface_path,
            config=""
        )
        logger.info("YuNet & SFace models initialized successfully!")

    def load_database(self):
        if os.path.exists(self.db_file):
            try:
                with open(self.db_file, "r") as f:
                    self.database = json.load(f)
                logger.info(f"Loaded {len(self.database)} users from {self.db_file}")
            except Exception as e:
                logger.error(f"Failed to load database: {e}")
                self.database = {}

    def save_database(self):
        try:
            with open(self.db_file, "w") as f:
                json.dump(self.database, f, indent=2)
        except Exception as e:
            logger.error(f"Failed to save database: {e}")

    def detect_and_extract(self, img):
        """Detect face and extract 128-d feature embedding"""
        h, w = img.shape[:2]
        self.detector.setInputSize((w, h))
        _, faces = self.detector.detect(img)
        
        if faces is None or len(faces) == 0:
            return None, None
            
        # Get largest face by area
        best_face = max(faces, key=lambda f: f[2] * f[3])
        aligned = self.recognizer.alignCrop(img, best_face)
        feature = self.recognizer.feature(aligned)
        # Normalize feature vector
        norm_feature = feature / np.linalg.norm(feature)
        return norm_feature, best_face

    def register_face(self, student_id, student_name, img):
        """Register a new face embedding for a student"""
        feat, bbox = self.detect_and_extract(img)
        if feat is None:
            return False, "No face detected in image"
            
        if student_id not in self.database:
            self.database[student_id] = {
                "name": student_name,
                "embeddings": []
            }
        
        # Keep maximum 5 embeddings per student
        emb_list = self.database[student_id]["embeddings"]
        if len(emb_list) >= 5:
            emb_list.pop(0)
        emb_list.append(feat.flatten().tolist())
        self.database[student_id]["name"] = student_name
        self.save_database()
        return True, "Face registered successfully"

    def recognize_face(self, img):
        """Match face in image against database"""
        feat, bbox = self.detect_and_extract(img)
        if feat is None:
            return None, "No face detected in image"
            
        feat_vec = feat.flatten()
        best_match = None
        highest_similarity = -1.0
        all_matches = []
        
        for student_id, data in self.database.items():
            name = data.get("name", student_id)
            student_best_sim = -1.0
            
            for emb in data.get("embeddings", []):
                emb_arr = np.array(emb, dtype=np.float32)
                # Cosine similarity between normalized vectors
                sim = float(np.dot(feat_vec, emb_arr))
                if sim > student_best_sim:
                    student_best_sim = sim
                    
            if student_best_sim > 0:
                # Scale similarity to 0-100% confidence
                # SFace threshold is ~0.36; 0.55+ is very strong
                conf = min(99.0, max(50.0, (student_best_sim / 0.58) * 100))
                all_matches.append({
                    "student_id": student_id,
                    "student_name": name,
                    "confidence": round(conf, 1),
                    "raw_score": round(student_best_sim, 4)
                })
                
                if student_best_sim > highest_similarity:
                    highest_similarity = student_best_sim
                    best_match = {
                        "registerNo": student_id,
                        "name": name,
                        "confidence": round(conf / 100, 2),
                        "score": student_best_sim
                    }
                    
        all_matches.sort(key=lambda x: x["raw_score"], reverse=True)
        
        if best_match and highest_similarity >= self.threshold:
            # Ambiguity guard: If match score is moderate, ensure it leads runner-up by a safe margin
            if len(all_matches) > 1 and highest_similarity < 0.52:
                runner_up = all_matches[1]["raw_score"]
                if (highest_similarity - runner_up) < 0.04:
                    return None, f"Ambiguous face match (top: {highest_similarity:.3f}, 2nd: {runner_up:.3f})"

            if bbox is not None:
                best_match["bbox"] = [int(bbox[0]), int(bbox[1]), int(bbox[2]), int(bbox[3])]
                best_match["detection_score"] = round(float(bbox[-1]), 3)

            best_match["all_matches"] = all_matches[:3]
            return best_match, None
            
        return None, f"No match found above threshold (best: {highest_similarity:.3f})"
