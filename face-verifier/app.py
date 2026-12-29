import hmac
import os

import cv2
import numpy as np
from flask import Flask, request
from deepface import DeepFace

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 7 * 1024 * 1024


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/verify")
def verify():
    secret = os.environ["FACE_VERIFIER_TOKEN"]
    if not secret or not hmac.compare_digest(request.headers.get("Authorization", ""), "Bearer " + secret):
        return {"verified": False}, 403
    try:
        images = []
        for key in ("reference", "first", "last"):
            image = cv2.imdecode(np.frombuffer(request.files[key].read(), np.uint8), cv2.IMREAD_COLOR)
            if image is None:
                return {"verified": False}
            faces = DeepFace.extract_faces(image, anti_spoofing=key != "reference",
                                           color_face="bgr", normalize_face=False)
            if len(faces) != 1 or (key != "reference" and not faces[0].get("is_real", False)):
                return {"verified": False}
            images.append((faces[0]["face"], faces[0]["facial_area"], image.shape[1]))
        # The student moves across the preview in a server-selected direction.
        def centre(entry):
            _, box, width = entry
            return (box["x"] + box["w"] / 2) / width
        delta = centre(images[2]) - centre(images[1])
        direction = request.form.get("direction")
        if direction not in ("left", "right") or (delta if direction == "right" else -delta) < 0.10:
            return {"verified": False}
        matched = all(DeepFace.verify(images[0][0], sample[0], model_name="Facenet512",
                                      detector_backend="skip")["verified"] for sample in images[1:])
        return {"verified": bool(matched)}
    except ValueError:
        return {"verified": False}
