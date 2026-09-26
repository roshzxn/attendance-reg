import os
import sys
import json
import logging
import base64
import numpy as np
import cv2
from datetime import datetime
from flask import Flask, request, jsonify
from flask_cors import CORS
from werkzeug.utils import secure_filename

# Ensure current directory is in path
sys.path.insert(0, os.path.dirname(__file__))

from sface_engine import SFaceEngine

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

UPLOAD_FOLDER = os.path.join(os.path.dirname(__file__), 'uploads')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

# Initialize SFace Face Engine
engine = SFaceEngine()

# Seed database with known student names if database is empty
def seed_students_if_needed():
    students_file = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'atten-test', 'src', 'data', 'students.ts'))
    if not os.path.exists(students_file):
        return
        
    try:
        with open(students_file, 'r', encoding='utf-8') as f:
            content = f.read()
        import re
        matches = re.findall(r'\"student_id\":\s*\"([^\"]+)\",\s*\"class_id\":\s*\"([^\"]+)\",\s*\"name\":\s*\"([^\"]+)\"', content)
        for sid, cid, name in matches:
            if sid not in engine.database:
                engine.database[sid] = {"name": name, "class_id": cid, "embeddings": []}
        engine.save_database()
        logger.info(f"Seeded {len(matches)} student records into ML database")
    except Exception as e:
        logger.warning(f"Could not seed students from atten-test: {e}")

seed_students_if_needed()

def decode_image_from_request(req):
    """Decode image from multipart file or JSON base64"""
    # 1. Multipart file upload
    if 'image' in req.files:
        file = req.files['image']
        if file.filename != '':
            filestr = file.read()
            npimg = np.frombuffer(filestr, np.uint8)
            img = cv2.imdecode(npimg, cv2.IMREAD_COLOR)
            return img
            
    # 2. JSON Base64 payload or Form Base64
    data = req.get_json(silent=True) or {}
    base64_str = (
        data.get('image_base64') or
        data.get('image') or
        req.form.get('image_base64') or
        req.form.get('image')
    )
    if base64_str:
        if ',' in base64_str:
            base64_str = base64_str.split(',')[1]
        try:
            img_bytes = base64.b64decode(base64_str)
            npimg = np.frombuffer(img_bytes, np.uint8)
            img = cv2.imdecode(npimg, cv2.IMREAD_COLOR)
            return img
        except Exception as e:
            logger.warning(f"Base64 decode failed: {e}")
            return None

    return None

@app.route('/ml/health', methods=['GET'])
def health():
    return jsonify({
        "status": "OK",
        "service": "YuNet & SFace AI Face Recognition ML Server",
        "database_loaded": True,
        "database_size": len(engine.database),
        "enrolled_faces": sum(len(d.get("embeddings", [])) for d in engine.database.values()),
        "threshold": engine.threshold,
        "timestamp": datetime.now().isoformat()
    })

@app.route('/ml/predict', methods=['POST'])
def predict():
    try:
        img = decode_image_from_request(request)
        if img is None:
            return jsonify({"error": "No valid image provided"}), 400
            
        match, err = engine.recognize_face(img)
        if match:
            logger.info(f"Face recognized: {match['name']} ({match['registerNo']}) conf={match['confidence']}")
            return jsonify(match)
        else:
            logger.info(f"Recognition attempt: {err}")
            return jsonify({
                "error": err or "Face not recognized",
                "confidence": 0.0
            }), 404
    except Exception as e:
        logger.error(f"Error in predict: {e}", exc_info=True)
        return jsonify({"error": "Recognition failed", "details": str(e)}), 500

@app.route('/ml/register', methods=['POST'])
def register():
    try:
        student_id = request.form.get('student_id') or request.form.get('user_id')
        student_name = request.form.get('student_name') or request.form.get('name')
        
        # Support JSON payload too
        data = request.get_json(silent=True)
        if data:
            student_id = student_id or data.get('student_id') or data.get('user_id')
            student_name = student_name or data.get('student_name') or data.get('name')

        if not student_id:
            return jsonify({"error": "student_id is required"}), 400

        img = decode_image_from_request(request)
        if img is None:
            return jsonify({"error": "No valid image provided for registration"}), 400

        success, msg = engine.register_face(student_id, student_name or student_id, img)
        if success:
            logger.info(f"Registered face for {student_name} ({student_id})")
            return jsonify({
                "success": True,
                "student_id": student_id,
                "student_name": student_name,
                "embeddings_count": len(engine.database.get(student_id, {}).get("embeddings", [])),
                "message": msg
            })
        else:
            return jsonify({"success": False, "error": msg}), 400

    except Exception as e:
        logger.error(f"Error in register: {e}", exc_info=True)
        return jsonify({"error": "Registration failed", "details": str(e)}), 500

@app.route('/ml/faces', methods=['GET'])
def get_faces():
    return jsonify({
        student_id: {
            "name": d.get("name", student_id),
            "embedding_count": len(d.get("embeddings", [])),
            "has_embeddings": len(d.get("embeddings", [])) > 0
        }
        for student_id, d in engine.database.items()
    })

@app.route('/ml/user/<student_id>', methods=['DELETE'])
def delete_user(student_id):
    if student_id in engine.database:
        engine.database[student_id]["embeddings"] = []
        engine.save_database()
        return jsonify({"success": True, "message": f"Embeddings removed for {student_id}"})
    return jsonify({"error": "User not found"}), 404

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 8000))
    logger.info(f"Starting Face Recognition ML Server on port {port}...")
    app.run(host='0.0.0.0', port=port, debug=False)