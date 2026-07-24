#!/usr/bin/env python3
"""
train_clinical.py
=================
Train the Tier-2 CLINICAL detector (head / eye_* / beak_* / comb_* ...). Same four
stages as train_detector.py, but generalised for the clinical set:

  * classes are read from the COCO export's categories (NOT hardcoded) — so this same
    script also serves any other schema-driven set later.
  * the held-out set can be a RESERVED frame-id list (protocol §5, DATA-5), not just a
    tail split, so evaluation frames are frozen before training.

  clinical CVAT export -> [1] convert -> [2] YOLO dataset -> [3] train -> [4] test

QUICK START
    python cvat_to_coco_clinical.py PATH/TO/clinical_export
    python train_clinical.py --export_dir PATH/TO/clinical_export \
           --holdout_ids clinical_holdout.txt --epochs 60 --imgsz 640

Results land in ./runs_clinical/ .
"""
import argparse
import json
import math
import shutil
import sys
from pathlib import Path


def get_args():
    ap = argparse.ArgumentParser(description="Train + test the Tier-2 clinical detector.")
    ap.add_argument("--export_dir", required=True,
                    help="Clinical export dir (has annotations/instances_default.json + images).")
    ap.add_argument("--out_dir", default="./yolo_clinical")
    ap.add_argument("--holdout_ids", default=None,
                    help="Text file of reserved held-out frame ids (one per line). "
                         "If omitted, a contiguous tail of --val_frac is used.")
    ap.add_argument("--val_frac", type=float, default=0.15)
    ap.add_argument("--epochs", type=int, default=60)
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--model", default="yolov8n.pt")
    return ap.parse_args()


def load_coco(export_dir: Path):
    coco_path = export_dir / "annotations" / "instances_default.json"
    if not coco_path.exists():
        hits = list(export_dir.rglob("instances_default.json"))
        if not hits:
            sys.exit(f"[ERROR] no instances_default.json under {export_dir}\n"
                     f"        Run cvat_to_coco_clinical.py first.")
        coco_path = hits[0]
    print(f"[1/4] Reading annotations: {coco_path}")
    coco = json.loads(coco_path.read_text(encoding="utf-8"))
    images_root = export_dir / "images"
    if not images_root.exists():
        images_root = export_dir
    return coco, images_root


def resolve_image(images_root: Path, file_name: str):
    direct = images_root / file_name
    if direct.exists():
        return direct
    hits = list(images_root.rglob(Path(file_name).name))
    return hits[0] if hits else None


def to_yolo(coco, images_root: Path, out_dir: Path, val_frac: float, holdout_ids):
    # classes come straight from the export, ordered by category id -> YOLO ids 0..n-1
    cats = sorted(coco["categories"], key=lambda c: c["id"])
    classes = [c["name"] for c in cats]
    catid2cls = {c["id"]: classes.index(c["name"]) for c in cats}
    print(f"      classes ({len(classes)}): {classes}")

    id2img = {im["id"]: im for im in coco["images"]}
    anns_by_img = {}
    for a in coco["annotations"]:
        anns_by_img.setdefault(a["image_id"], []).append(a)

    labelled = sorted((id2img[i] for i in anns_by_img), key=lambda im: im["file_name"])
    if not labelled:
        sys.exit("[ERROR] The export contains no annotations.")

    if holdout_ids is not None:
        # utf-8-sig tolerates a BOM if the file was made in Notepad/PowerShell
        reserved = {int(x) for x in Path(holdout_ids).read_text(encoding="utf-8-sig").split()}
        val_imgs = {im["id"] for im in labelled if im["id"] in reserved}
        missing = reserved - {im["id"] for im in labelled}
        print(f"      reserved held-out: {len(val_imgs)} frames from {holdout_ids}"
              + (f"  (! {len(missing)} ids not found: {sorted(missing)})" if missing else ""))
        if not val_imgs:
            sys.exit("[ERROR] none of the reserved held-out ids are in this export.")
    else:
        n_val = max(1, math.ceil(len(labelled) * val_frac))
        val_imgs = {im["id"] for im in labelled[-n_val:]}
        print(f"      held-out: contiguous tail of {len(val_imgs)} frames (no --holdout_ids given)")

    for split in ("train", "val"):
        (out_dir / "images" / split).mkdir(parents=True, exist_ok=True)
        (out_dir / "labels" / split).mkdir(parents=True, exist_ok=True)

    counts = {"train": 0, "val": 0}
    per_class = {c: 0 for c in classes}
    for im in labelled:
        split = "val" if im["id"] in val_imgs else "train"
        W, H = im["width"], im["height"]
        lines = []
        for a in anns_by_img[im["id"]]:
            cls = catid2cls.get(a["category_id"])
            if cls is None:
                continue
            per_class[classes[cls]] += 1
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
    print(f"      boxes per class: {per_class}")

    data_yaml = out_dir / "data.yaml"
    data_yaml.write_text(
        f"path: {out_dir.resolve()}\n"
        f"train: images/train\n"
        f"val: images/val\n"
        f"nc: {len(classes)}\n"
        f"names: {classes}\n",
        encoding="utf-8",
    )
    return data_yaml, classes


def train_and_test(data_yaml: Path, classes, model_w, epochs, imgsz):
    try:
        from ultralytics import YOLO
    except ImportError:
        print("\n[done] Dataset is ready, but ultralytics isn't installed.")
        print("       Run:  pip install -r requirements.txt   then re-run.")
        return

    print(f"[3/4] Training  (clinical detect, start weights {model_w}, {epochs} epochs)...")
    model = YOLO(model_w)
    model.train(data=str(data_yaml), epochs=epochs, imgsz=imgsz,
                project="runs_clinical", name="train", exist_ok=True)

    print("[4/4] Testing on the held-out set...")
    metrics = model.val(data=str(data_yaml), project="runs_clinical", name="test", exist_ok=True)
    b = metrics.box
    print("\n=================  CLINICAL HELD-OUT RESULTS  =================")
    print(f"  mAP@0.5       : {b.map50:.3f}")
    print(f"  mAP@0.5:0.95  : {b.map:.3f}")
    print(f"  precision     : {b.mp:.3f}")
    print(f"  recall        : {b.mr:.3f}")
    # per-class, so rare states (cyanotic/closed) are visible, not hidden in the mean
    try:
        print("  per class (mAP@0.5):")
        for i, ap in zip(metrics.box.ap_class_index, metrics.box.ap50):
            print(f"    {classes[i]:<14} {ap:.3f}")
    except Exception:
        pass
    print("==============================================================")
    print("  Trained weights: runs_clinical/train/weights/best.pt")


def main():
    a = get_args()
    export_dir = Path(a.export_dir).expanduser().resolve()
    out_dir = Path(a.out_dir).expanduser().resolve()
    if not export_dir.exists():
        sys.exit(f"[ERROR] --export_dir does not exist: {export_dir}")
    coco, images_root = load_coco(export_dir)
    data_yaml, classes = to_yolo(coco, images_root, out_dir, a.val_frac, a.holdout_ids)
    train_and_test(data_yaml, classes, a.model, a.epochs, a.imgsz)


if __name__ == "__main__":
    main()
