#!/usr/bin/env python3
"""
cvat_to_coco_clinical.py
========================
Convert a Tier-2 CLINICAL CVAT 1.1 export (annotations.xml) to COCO, folding each
region's clinical *state attribute* into the class name so a single YOLO detector
predicts region + state in one shot (e.g. label=eye + eye_state=closed -> eye_closed).

Keyed to CLINICAL_PROTOCOL.md. If you rename a label or attribute in the Auta job,
update STATE_ATTRS / CLINICAL_CLASSES below to match.

USAGE
    python cvat_to_coco_clinical.py PATH/TO/clinical_export
    # writes PATH/TO/clinical_export/annotations/instances_default.json
"""
import json
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

# region label -> the attribute whose value is folded into the class name.
# A region absent here (e.g. "head") becomes a class equal to its label.
STATE_ATTRS = {
    "eye": "eye_state",
    "beak": "beak_state",
    "comb": "comb_state",
    # wattle is a plain region in V0 (detection only, no state) -> class "wattle"
}

# The fixed class list + order -> YOLO class ids. Boxes that map outside this list
# are skipped with a warning (surfaces Auta-setup typos immediately).
CLINICAL_CLASSES = [
    "head",
    "eye_open", "eye_half", "eye_closed",
    "beak_open", "beak_closed",
    "comb_normal", "comb_pale", "comb_cyanotic",
    "wattle",
]


def class_for_box(box) -> str | None:
    """Fold label + state attribute into a class name, or None to skip."""
    label = (box.get("label") or "").strip().lower()
    attr_name = STATE_ATTRS.get(label)
    if attr_name is None:
        return label  # region without a state (e.g. head, wattle)
    state = None
    for a in box.findall("attribute"):
        if (a.get("name") or "").strip().lower() == attr_name:
            state = (a.text or "").strip().lower()
            break
    if not state:
        return None  # state required but missing -> skip (protocol §3)
    return f"{label}_{state}"


def main():
    export_dir = Path(sys.argv[1] if len(sys.argv) > 1 else "./clinical_export").resolve()
    xml_path = export_dir / "annotations.xml"
    if not xml_path.exists():
        sys.exit(f"[ERROR] no annotations.xml under {export_dir}")

    root = ET.parse(xml_path).getroot()
    cls2id = {c: i + 1 for i, c in enumerate(CLINICAL_CLASSES)}

    images, annotations = [], []
    ann_id = 1
    seen = Counter()
    skipped = Counter()
    for im in root.iter("image"):
        img_id = int(im.get("id"))
        images.append({
            "id": img_id,
            "file_name": im.get("name"),
            "width": int(im.get("width")),
            "height": int(im.get("height")),
        })
        for box in im.iter("box"):
            cls = class_for_box(box)
            if cls not in cls2id:
                skipped[cls or "<missing-state>"] += 1
                continue
            xtl, ytl = float(box.get("xtl")), float(box.get("ytl"))
            xbr, ybr = float(box.get("xbr")), float(box.get("ybr"))
            w, h = xbr - xtl, ybr - ytl
            annotations.append({
                "id": ann_id,
                "image_id": img_id,
                "category_id": cls2id[cls],
                "bbox": [xtl, ytl, w, h],
                "area": w * h,
                "iscrowd": 0,
            })
            ann_id += 1
            seen[cls] += 1

    coco = {
        "images": images,
        "annotations": annotations,
        "categories": [{"id": i, "name": c} for c, i in cls2id.items()],
    }
    out = export_dir / "annotations" / "instances_default.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(coco), encoding="utf-8")

    print(f"Wrote {out}")
    print(f"  images: {len(images)}   boxes kept: {len(annotations)}")
    print(f"  per-class: {dict(seen)}")
    if skipped:
        print(f"  ! skipped (unknown label/state or missing state): {dict(skipped)}")


if __name__ == "__main__":
    main()
