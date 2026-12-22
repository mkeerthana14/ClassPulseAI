"""
Privacy-Preserving Vision Presence Detection Module (Milestone 2).

Key privacy guarantees:
- Detects only face *presence count* and anonymous bounding boxes.
- Does NOT perform identity recognition or extract biometric embeddings.
- Does NOT save raw camera frames or images to disk or database.
- Gracefully handles missing OpenCV or invalid frames.
"""

from __future__ import annotations
import base64
import logging
import numpy as np

logger = logging.getLogger(__name__)

try:
    import cv2
    OPENCV_AVAILABLE = True
except (ImportError, OSError):  # pragma: no cover
    cv2 = None
    OPENCV_AVAILABLE = False


class FacePresenceDetector:
    """Anonymous OpenCV Haar-cascade face presence detector."""

    def __init__(self):
        self._cascade = None
        if OPENCV_AVAILABLE:
            cascade_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
            cascade = cv2.CascadeClassifier(cascade_path)
            if not cascade.empty():
                self._cascade = cascade
            else:
                logger.warning("OpenCV Haar cascade failed to load from %s", cascade_path)

    @property
    def available(self) -> bool:
        return OPENCV_AVAILABLE and self._cascade is not None

    def detect_from_base64(self, image_b64: str) -> dict:
        """
        Process a single base64-encoded image frame in memory.
        Returns anonymous presence count and relative bounding boxes only.
        The image buffer is discarded immediately after processing.
        """
        if not self.available:
            return {
                "success": False,
                "engine": "opencv-unavailable",
                "error": "OpenCV face detection engine is not available on the server.",
                "face_count": 0,
                "boxes": [],
                "stored_image": False,
                "identity_recognition": False,
            }

        try:
            raw_b64 = image_b64.split(",", 1)[1] if "," in image_b64 else image_b64
            img_bytes = base64.b64decode(raw_b64)
            arr = np.frombuffer(img_bytes, dtype=np.uint8)
            frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
            if frame is None:
                return {
                    "success": False,
                    "engine": "opencv-haar",
                    "error": "Could not decode image frame.",
                    "face_count": 0,
                    "boxes": [],
                    "stored_image": False,
                    "identity_recognition": False,
                }

            height, width = frame.shape[:2]
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            gray = cv2.equalizeHist(gray)

            faces = self._cascade.detectMultiScale(
                gray,
                scaleFactor=1.15,
                minNeighbors=5,
                minSize=(36, 36),
            )

            boxes = []
            for (x, y, w, h) in faces:
                boxes.append({
                    "x": round(float(x) / width, 4),
                    "y": round(float(y) / height, 4),
                    "w": round(float(w) / width, 4),
                    "h": round(float(h) / height, 4),
                })

            # Immediately drop references so raw pixels are not retained
            del frame, gray, arr, img_bytes

            return {
                "success": True,
                "engine": "opencv-haar-frontalface",
                "face_count": len(boxes),
                "presence_detected": len(boxes) > 0,
                "boxes": boxes,
                "frame_dimensions": {"width": width, "height": height},
                "stored_image": False,
                "identity_recognition": False,
                "privacy_notice": (
                    "Frame processed in memory only. No image, video, or biometric "
                    "identity data was stored."
                ),
            }
        except Exception as exc:
            logger.exception("Face presence detection error")
            return {
                "success": False,
                "engine": "opencv-haar",
                "error": f"Detection error: {str(exc)}",
                "face_count": 0,
                "boxes": [],
                "stored_image": False,
                "identity_recognition": False,
            }


detector = FacePresenceDetector()
