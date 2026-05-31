import cv2
import numpy as np
from flask import Flask, request, jsonify
from flask_cors import CORS
import requests

app = Flask(__name__)
CORS(app)

# Load the built-in OpenCV front-facing face detector model
face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')

# Initialize HOG Descriptor for full-body human silhouette detection
hog = cv2.HOGDescriptor()
hog.setSVMDetector(cv2.HOGDescriptor_getDefaultPeopleDetector())

def extract_and_align_face(img):
    """Detects a face, crops it cleanly, and resizes it to normalize testing parameters"""
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    
    # Detect faces in the image matrix
    faces = face_cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5, minSize=(60, 60))
    
    if len(faces) == 0:
        return None  # No face isolated
    
    # Grab the largest detected face area (closest to camera)
    x, y, w, h = sorted(faces, key=lambda f: f[2]*f[3], reverse=True)[0]
    face_crop = gray[y:y+h, x:x+w]
    
    # Scale face to standard dimensions so comparisons are perfectly balanced
    return cv2.resize(face_crop, (150, 150))

@app.route('/ai/compare', methods=['POST'])
def compare():
    try:
        # 1. Grab Live Frame from Webcam Stream
        live_file = request.files['live_frame'].read()
        live_nparr = np.frombuffer(live_file, np.uint8)
        live_img = cv2.imdecode(live_nparr, cv2.IMREAD_COLOR)
        if live_img is None:
            return jsonify({"match": False, "message": "Camera frame not readable"})

        # 2. Grab Target Missing Person Image from Database Node URL
        target_url = request.form['target_url']
        print(f"\n📡 [OPENCV PIPELINE] Checking target record: {target_url.split('/')[-1]}")
        
        target_resp = requests.get(target_url).content
        target_nparr = np.frombuffer(target_resp, np.uint8)
        target_img = cv2.imdecode(target_nparr, cv2.IMREAD_COLOR)
        if target_img is None:
            return jsonify({"match": False, "message": "Database portrait unreachable"})

        # 3. Clean and Isolate Facial Frames
        live_face = extract_and_align_face(live_img)
        target_face = extract_and_align_face(target_img)

        if live_face is None:
            print("⚠️ Live feed scanning: No face in viewfinder frame.")
            return jsonify({"match": False, "message": "No face detected in live camera"})
            
        if target_face is None:
            print("⚠️ Database record check: Target picture face details blurry.")
            return jsonify({"match": False, "message": "Target database photo face unclear"})

        # 4. Biometric Calculation: Normalized Histogram Matrix Comparison
        hist_live = cv2.calcHist([live_face], [0], None, [256], [0, 256])
        hist_target = cv2.calcHist([target_face], [0], None, [256], [0, 256])
        
        cv2.normalize(hist_live, hist_live, 0, 1, cv2.NORM_MINMAX)
        cv2.normalize(hist_target, hist_target, 0, 1, cv2.NORM_MINMAX)

        # Compare histograms using Correlation method (1.0 is a perfect match)
        similarity = cv2.compareHist(hist_live, hist_target, cv2.HISTCMP_CORREL)
        
        # --- THE FIX: LOOSEN THRESHOLD & CALCULATE PERCENTAGE ---
        # 0.50 is much more practical for simple structural/histogram comparisons
        OPENCV_THRESHOLD = 0.50
        is_match = bool(similarity >= OPENCV_THRESHOLD)

        # Convert the similarity correlation score (-1.0 to 1.0) into a clean 0% - 100% value
        # If it falls below 0, clamp it to 0%
        match_percentage = round(max(0.0, similarity * 100), 2)

        # Terminal Monitoring Sync (Prints exactly what goes to the front-end)
        print("---------------------------------------------")
        print(f"📊 [OPENCV CORE LOG]")
        print(f"   Raw Similarity Correlation Score : {round(similarity, 4)}")
        print(f"   Target Threshold Configured      : {OPENCV_THRESHOLD}")
        print(f"   Calculated Match Percentage      : {match_percentage}%")
        print(f"   Match Status Determined          : {is_match}")
        print("---------------------------------------------")

        return jsonify({
            "match": is_match,
            "score": min(match_percentage, 100.0)
        })

    except Exception as e:
        print(f"💥 OpenCV Pipeline Exception: {str(e)}")
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    from waitress import serve
    print("📡 Production Waitress WSGI Engine bound safely to OpenCV Protocol on port 5001")
    serve(app, host='127.0.0.1', port=5001, threads=1)