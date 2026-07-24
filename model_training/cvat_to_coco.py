#!/usr/bin/env python3
"""Convert the CVAT 1.1 XML export (annotations.xml) to COCO instances_default.json
so train_detector.py can read it."""
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

CLASSES = ["chicken", "feeder", "drinker"]


def main():
    export_dir = Path(sys.argv[1] if len(sys.argv) > 1 else "./IIMXChicken").resolve()
    xml_path = export_dir / "annotations.xml"
    root = ET.parse(xml_path).getroot()

    images, annotations = [], []
    ann_id = 1
    for im in root.iter("image"):
        img_id = int(im.get("id"))
        images.append({
            "id": img_id,
            "file_name": im.get("name"),
            "width": int(im.get("width")),
            "height": int(im.get("height")),
        })
        for box in im.iter("box"):
            label = box.get("label").strip().lower()
            if label not in CLASSES:
                continue
            xtl, ytl = float(box.get("xtl")), float(box.get("ytl"))
            xbr, ybr = float(box.get("xbr")), float(box.get("ybr"))
            w, h = xbr - xtl, ybr - ytl
            annotations.append({
                "id": ann_id,
                "image_id": img_id,
                "category_id": CLASSES.index(label) + 1,
                "bbox": [xtl, ytl, w, h],
                "area": w * h,
                "iscrowd": 0,
            })
            ann_id += 1

    coco = {
        "images": images,
        "annotations": annotations,
        "categories": [{"id": i + 1, "name": c} for i, c in enumerate(CLASSES)],
    }
    out = export_dir / "annotations" / "instances_default.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(coco))
    print(f"Wrote {out}: {len(images)} images, {len(annotations)} boxes")


if __name__ == "__main__":
    main()
