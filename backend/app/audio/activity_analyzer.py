"""
Privacy-Conscious Audio Activity Analysis Module (Milestone 3).

Key privacy guarantees:
- Accepts only short-window acoustic feature summaries or transient PCM samples.
- Computes aggregated classroom-level sound level (dBFS), speech-like activity ratio,
  and background noise ratio using RMS energy and zero-crossing rate (ZCR).
- Does NOT identify speakers, transcribe conversations, or store raw audio.
- Never treats loudness, silence, or speech frequency as proof of individual attention.
"""

from __future__ import annotations
import numpy as np


def analyze_audio_features(samples: list[dict] | None = None,
                           rms_values: list[float] | None = None,
                           zcr_values: list[float] | None = None) -> dict:
    """
    Analyze classroom-level audio activity metrics.
    Supports either:
      - `samples`: list of {"rms": float, "zcr": float, "db": float?} frames computed in-browser
      - `rms_values` / `zcr_values`: parallel arrays of frame-level metrics
    """
    rms_arr = np.array([], dtype=np.float64)
    zcr_arr = np.array([], dtype=np.float64)

    if samples:
        rms_arr = np.array([max(0.0, float(s.get("rms", 0.0))) for s in samples], dtype=np.float64)
        zcr_arr = np.array([max(0.0, min(1.0, float(s.get("zcr", 0.0)))) for s in samples], dtype=np.float64)
    elif rms_values:
        rms_arr = np.array([max(0.0, float(v)) for v in rms_values], dtype=np.float64)
        if zcr_values and len(zcr_values) == len(rms_values):
            zcr_arr = np.array([max(0.0, min(1.0, float(v))) for v in zcr_values], dtype=np.float64)
        else:
            zcr_arr = np.full_like(rms_arr, 0.08)

    if rms_arr.size == 0:
        return {
            "success": False,
            "error": "No audio activity feature frames provided.",
        }

    # Estimate dBFS safely (clamp floor to avoid log(0))
    eps = 1e-6
    db_arr = 20.0 * np.log10(np.maximum(rms_arr, eps))
    avg_db = float(np.mean(db_arr))
    peak_db = float(np.max(db_arr))

    # Simple explainable acoustic heuristic separating speech-like frames from
    # steady ambient noise and silence:
    # - Active frame: RMS above adaptive floor (max(0.015, 25th percentile * 1.6))
    # - Speech-like band: moderate zero-crossing rate (0.02 - 0.25)
    # - Background noise: low energy or extreme high-frequency hiss/rumble ZCR
    noise_floor = float(max(0.015, np.percentile(rms_arr, 25) * 1.5))
    active_mask = rms_arr >= noise_floor
    speech_like_mask = active_mask & (zcr_arr >= 0.02) & (zcr_arr <= 0.28)
    noise_mask = (~speech_like_mask) & (rms_arr >= 0.005)
    silence_mask = rms_arr < 0.005

    total = float(rms_arr.size)
    speech_ratio = float(np.sum(speech_like_mask) / total)
    noise_ratio = float(np.sum(noise_mask) / total)
    silence_ratio = float(np.sum(silence_mask) / total)

    # Qualitative classroom acoustic state (neutral, non-judgmental)
    if speech_ratio >= 0.45:
        activity_label = "Active Classroom Discussion"
    elif speech_ratio >= 0.20:
        activity_label = "Moderate Lecture / Q&A Activity"
    elif noise_ratio >= 0.45:
        activity_label = "Elevated Background Noise"
    else:
        activity_label = "Quiet Study / Low Vocal Activity"

    return {
        "success": True,
        "frames_analyzed": int(rms_arr.size),
        "avg_level_db": round(avg_db, 2),
        "peak_level_db": round(peak_db, 2),
        "speech_ratio": round(speech_ratio, 3),
        "noise_ratio": round(noise_ratio, 3),
        "silence_ratio": round(silence_ratio, 3),
        "activity_label": activity_label,
        "stored_raw_audio": False,
        "speaker_identification": False,
        "privacy_notice": (
            "Only aggregated classroom-level acoustic ratios were computed. "
            "No raw audio, recordings, or speaker identities were stored. "
            "Vocal activity is never used to infer individual student attention."
        ),
    }
