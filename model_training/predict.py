#!/usr/bin/env python3
"""
predict.py
==========
Run the trained detector on a new image, a folder of images, or a video, and see
what it found. Use this to eyeball the model and to grab frames for the demo.

USAGE
-----
    # single image
    python predict.py --source path/to/frame.jpg

    # a whole folder
    python predict.py --source path/to/images/

    # a video
    python predict.py --source path/to/shed.mp4

By default it uses the weights trained by train_detector.py
(runs_finchpoint/train/weights/best.pt). Annotated results are saved under
runs_finchpoint/predict/ and a per-class count is printed for each input.
"""

import argparse
from collections import Counter
from pathlib import Path

# Ultralytics nests a relative `project` under runs/detect/, so check there first,
# then the plain path (older versions / absolute-project setups).
WEIGHT_CANDIDATES = [
    "runs/detect/runs_finchpoint/train/weights/best.pt",
    "runs_finchpoint/train/weights/best.pt",
]
CLASSES = ["chicken", "feeder", "drinker"]


def default_weights():
    for w in WEIGHT_CANDIDATES:
        if Path(w).exists():
            return w
    return WEIGHT_CANDIDATES[0]


def get_args():
    ap = argparse.ArgumentParser(description="Test the trained poultry detector.")
    ap.add_argument("--source", required=True, help="Image file, folder, or video.")
    ap.add_argument("--weights", default=None,
                    help="Trained .pt weights (default: best.pt from the last training run).")
    ap.add_argument("--conf", type=float, default=0.25, help="Confidence threshold.")
    args = ap.parse_args()
    if args.weights is None:
        args.weights = default_weights()
    return args


def main():
    a = get_args()
    if not Path(a.weights).exists():
        raise SystemExit(
            f"[ERROR] weights not found: {a.weights}\n"
            f"        Train first:  python train_detector.py --export_dir <export>"
        )
    try:
        from ultralytics import YOLO
    except ImportError:
        raise SystemExit("Install first:  pip install -r requirements.txt")

    model = YOLO(a.weights)
    results = model.predict(
        source=a.source, conf=a.conf, save=True,
        project="runs_finchpoint", name="predict", exist_ok=True,
    )

    print("\n================  DETECTIONS  ================")
    for r in results:
        counts = Counter(model.names[int(c)] for c in r.boxes.cls) if r.boxes is not None else Counter()
        summary = ", ".join(f"{counts.get(c, 0)} {c}" for c in CLASSES)
        print(f"  {Path(r.path).name}: {summary}")
    print("=============================================")
    save_dir = results[0].save_dir if results else "runs/detect/runs_finchpoint/predict"
    print(f"  Annotated images/video saved under: {save_dir}")


if __name__ == "__main__":
    main()
