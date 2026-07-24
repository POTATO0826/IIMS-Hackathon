#!/usr/bin/env python3
"""
train_detector.py
=================
Trains a poultry detector (chicken / feeder / drinker) on the Auta Job-74 export
and evaluates it on a held-out set. One command, four clear stages.

  Auta COCO export  ->  [1] read  [2] make YOLO dataset  [3] train  [4] test

The dataset (all 316 frames, segmentation masks) is already labelled. This script
uses every frame that has annotations — nothing is hard-coded.

--------------------------------------------------------------------------------
QUICK START
--------------------------------------------------------------------------------
  1. Download the export from Auta  (Requests tab -> the finished row -> Download).
  2. Unzip it. You should get a folder with  annotations/  and  images/  inside.
  3. From this folder run:

        pip install -r requirements.txt
        python train_detector.py --export_dir "PATH/TO/finchpoint_job74_coco"

  Results (trained weights + accuracy numbers) land in  ./runs_finchpoint/ .
  No GPU? It still works on CPU — add:  --epochs 20 --imgsz 512   for a faster pass.

  Want masks instead of boxes (uses your segmentation):  --task segment
--------------------------------------------------------------------------------
"""

import argparse
import json
import math
import shutil
import sys
from pathlib import Path

# The three classes, in a fixed order -> YOLO class ids 0, 1, 2
CLASSES = ["chicken", "feeder", "drinker"]


# ----------------------------------------------------------------------------- args
def get_args():
    ap = argparse.ArgumentParser(description="Train + test the poultry detector.")
    ap.add_argument("--export_dir", required=True,
                    help="Path to the UNZIPPED Auta COCO export (has annotations/ and images/).")
    ap.add_argument("--out_dir", default="./yolo_dataset",
                    help="Where the converted YOLO dataset is written.")
    ap.add_argument("--task", choices=["detect", "segment"], default="detect",
                    help="'detect' = bounding boxes (default). 'segment' = use the masks.")
    ap.add_argument("--val_frac", type=float, default=0.15,
                    help="Fraction of frames held out for testing (default 0.15).")
    ap.add_argument("--epochs", type=int, default=50)
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--model", default=None,
                    help="Start weights. Default: yolov8n.pt (detect) or yolov8n-seg.pt (segment).")
    return ap.parse_args()


# ----------------------------------------------------------------- stage 1: read COCO
def load_coco(export_dir: Path):
    jsons = list(export_dir.rglob("*.json"))
    if not jsons:
        sys.exit(f"[ERROR] No COCO .json found under {export_dir}")
    coco_path = next((j for j in jsons if j.name == "instances_default.json"), jsons[0])
    print(f"[1/4] Reading annotations: {coco_path}")
    coco = json.loads(coco_path.read_text())

    images_root = export_dir / "images"
    if not images_root.exists():
        images_root = export_dir  # images may sit at the top level
    return coco, images_root


def resolve_image(images_root: Path, file_name: str):
    """Find the image file on disk, tolerating nested subfolders."""
    direct = images_root / file_name
    if direct.exists():
        return direct
    hits = list(images_root.rglob(Path(file_name).name))
    return hits[0] if hits else None


# -------------------------------------------------- stage 2: convert COCO -> YOLO files
def to_yolo(coco, images_root: Path, out_dir: Path, task: str, val_frac: float):
    id2img = {im["id"]: im for im in coco["images"]}
    cat2name = {c["id"]: c["name"].strip().lower() for c in coco["categories"]}
    for name in set(cat2name.values()):
        if name not in CLASSES:
            print(f"    ! category '{name}' is not in {CLASSES} - its shapes will be skipped")

    # group annotations by image
    anns_by_img = {}
    for a in coco["annotations"]:
        anns_by_img.setdefault(a["image_id"], []).append(a)

    # keep only images that actually have annotations, ordered by filename (= frame order)
    labelled = sorted(
        (id2img[i] for i in anns_by_img),
        key=lambda im: im["file_name"],
    )
    if not labelled:
        sys.exit("[ERROR] The export contains no annotations.")

    # HELD-OUT = a CONTIGUOUS block at the end (honest for video: neighbouring
    # frames look almost identical, so an interleaved split would leak).
    n_val = max(1, math.ceil(len(labelled) * val_frac))
    val_imgs = set(im["id"] for im in labelled[-n_val:])

    for split in ("train", "val"):
        (out_dir / "images" / split).mkdir(parents=True, exist_ok=True)
        (out_dir / "labels" / split).mkdir(parents=True, exist_ok=True)

    counts = {"train": 0, "val": 0}
    per_class = {c: 0 for c in CLASSES}

    for im in labelled:
        split = "val" if im["id"] in val_imgs else "train"
        W, H = im["width"], im["height"]
        lines = []
        for a in anns_by_img[im["id"]]:
            name = cat2name.get(a["category_id"], "")
            if name not in CLASSES:
                continue
            cls = CLASSES.index(name)
            per_class[name] += 1
            if task == "segment" and isinstance(a.get("segmentation"), list) and a["segmentation"]:
                poly = a["segmentation"][0]
                if isinstance(poly, list) and len(poly) >= 6:
                    pts = " ".join(
                        f"{poly[i] / W:.6f} {poly[i + 1] / H:.6f}"
                        for i in range(0, len(poly) - 1, 2)
                    )
                    lines.append(f"{cls} {pts}")
                    continue
            # detection, or mask stored as RLE -> fall back to the bbox
            x, y, w, h = a["bbox"]
            lines.append(f"{cls} {(x + w / 2) / W:.6f} {(y + h / 2) / H:.6f} {w / W:.6f} {h / H:.6f}")

        if not lines:
            continue
        src = resolve_image(images_root, im["file_name"])
        if src is None:
            print(f"    ! image not found on disk: {im['file_name']}")
            continue
        name = Path(im["file_name"]).name
        shutil.copy(src, out_dir / "images" / split / name)
        (out_dir / "labels" / split / f"{Path(name).stem}.txt").write_text("\n".join(lines))
        counts[split] += 1

    print(f"[2/4] YOLO dataset -> {out_dir}")
    print(f"      train images: {counts['train']}   |   held-out (val) images: {counts['val']}")
    print(f"      shapes per class: {per_class}")

    data_yaml = out_dir / "data.yaml"
    data_yaml.write_text(
        f"path: {out_dir.resolve()}\n"
        f"train: images/train\n"
        f"val: images/val\n"
        f"nc: {len(CLASSES)}\n"
        f"names: {CLASSES}\n",
        encoding="utf-8",  # path may contain non-ASCII characters
    )
    return data_yaml


# ------------------------------------------------------------ stages 3 & 4: train/test
def train_and_test(data_yaml: Path, task: str, model_w, epochs, imgsz):
    try:
        from ultralytics import YOLO
    except ImportError:
        print("\n[done] Dataset is ready, but ultralytics isn't installed.")
        print("       Run:  pip install -r requirements.txt   then re-run this script.")
        return

    if model_w is None:
        model_w = "yolov8n-seg.pt" if task == "segment" else "yolov8n.pt"

    print(f"[3/4] Training  ({task}, start weights {model_w}, {epochs} epochs)...")
    model = YOLO(model_w)
    model.train(data=str(data_yaml), epochs=epochs, imgsz=imgsz,
                project="runs_finchpoint", name="train", exist_ok=True)

    print("[4/4] Testing on the held-out set...")
    metrics = model.val(data=str(data_yaml), project="runs_finchpoint", name="test", exist_ok=True)
    b = metrics.box
    print("\n=================  HELD-OUT RESULTS  =================")
    print(f"  mAP@0.5       : {b.map50:.3f}")
    print(f"  mAP@0.5:0.95  : {b.map:.3f}")
    print(f"  precision     : {b.mp:.3f}")
    print(f"  recall        : {b.mr:.3f}")
    print("=====================================================")
    print("  Trained weights: runs_finchpoint/train/weights/best.pt")
    print("  Put these four numbers in STATS.md - they are your honest result.")


# ----------------------------------------------------------------------------- main
def main():
    a = get_args()
    export_dir = Path(a.export_dir).expanduser().resolve()
    out_dir = Path(a.out_dir).expanduser().resolve()
    if not export_dir.exists():
        sys.exit(f"[ERROR] --export_dir does not exist: {export_dir}")

    coco, images_root = load_coco(export_dir)
    data_yaml = to_yolo(coco, images_root, out_dir, a.task, a.val_frac)
    train_and_test(data_yaml, a.task, a.model, a.epochs, a.imgsz)


if __name__ == "__main__":
    main()
