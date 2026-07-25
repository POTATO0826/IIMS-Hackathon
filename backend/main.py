#!/usr/bin/env python3
"""FinchPoint FastAPI backend for the hackathon demo."""

import base64
import json
import logging
import os
import re
import threading
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parents[1]
WORKSPACE_ROOT = ROOT.parents[1]
DATA_FILE = Path(__file__).with_name("farm_data.json")
ANNOTATIONS_FILE = ROOT / "Data2/annotations.xml"

WEIGHT_CANDIDATES = [
    ROOT / "model_training/runs/detect/runs_finchpoint/train/weights/best.pt",
    ROOT / "model_training/runs_finchpoint/train/weights/best.pt",
    ROOT / "model_training/yolov8n.pt",
    WORKSPACE_ROOT / "model_training/runs/detect/runs_finchpoint/train/weights/best.pt",
    WORKSPACE_ROOT / "model_training/runs_finchpoint/train/weights/best.pt",
    WORKSPACE_ROOT / "model_training/yolov8n.pt",
]
FRAME_DIRS = [
    # Tracked in-repo frames first, so the fallback sequence (e.g. the "home"
    # coop) resolves identically on any clone without the top-level workspace.
    ROOT / "Data2/images",
    ROOT / "model_training/IIMXChicken/images",
    ROOT / "Data/images",
    WORKSPACE_ROOT / "model_training/IIMXChicken/images",
    WORKSPACE_ROOT / "Data/images",
]
COOP_FRAME_DIRS = {"new": ROOT / "Data2/images", "riverside": ROOT / "Data2/images"}
CLASSES = ["chicken", "feeder", "drinker"]
INCIDENT_ID = "edge-perch-001"
INCIDENT_COOP_ID = "new"
INCIDENT_FIRST_UI_FRAME = 0
INCIDENT_LAST_UI_FRAME = 185
WEATHER_TTL_SECONDS = 300
CVAT_BOX_COLORS = {
    "chicken": (48, 184, 255),
    "feeder": (80, 205, 105),
    "drinker": (255, 155, 60),
    "head": (210, 90, 255),
    "eye": (255, 120, 80),
    "beak": (55, 220, 255),
    "comb": (70, 70, 255),
    "wattle": (190, 90, 225),
}

logger = logging.getLogger("uvicorn.error")

app = FastAPI(title="FinchPoint API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_model = None
_model_lock = threading.Lock()
_predict_lock = threading.Lock()
_state_lock = threading.Lock()
_weather_lock = threading.Lock()
_cvat_lock = threading.Lock()
_annot_cache: dict[str, bytes] = {}
_weather_cache: dict[str, dict] = {}
_cvat_frames_cache: list[Path] | None = None
_cvat_boxes_cache: dict[str, list[tuple[str, int, int, int, int]]] | None = None


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=500)
    groupId: str = "chitwan"
    incidentId: str | None = None
    coopId: str | None = None


class LocationUpdate(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


def load_state() -> dict:
    return json.loads(DATA_FILE.read_text(encoding="utf-8"))


def weights_path() -> Path | None:
    return next((path for path in WEIGHT_CANDIDATES if path.exists()), None)


def get_model():
    global _model
    with _model_lock:
        if _model is None:
            path = weights_path()
            if path is None:
                raise HTTPException(503, "No YOLO weights found")
            from ultralytics import YOLO

            _model = YOLO(str(path))
        return _model


def list_frames_in(directory: Path) -> list[Path]:
    if not directory.exists():
        return []
    return sorted(
        path
        for path in directory.rglob("*")
        if path.suffix.lower() in (".jpg", ".jpeg", ".png")
    )


def list_frames() -> list[Path]:
    for directory in FRAME_DIRS:
        frames = list_frames_in(directory)
        if frames:
            return frames
    return []


def load_cvat_annotations() -> tuple[list[Path], dict[str, list[tuple[str, int, int, int, int]]]]:
    global _cvat_frames_cache, _cvat_boxes_cache
    with _cvat_lock:
        if _cvat_frames_cache is not None and _cvat_boxes_cache is not None:
            return _cvat_frames_cache, _cvat_boxes_cache

        frames: list[Path] = []
        boxes_by_frame: dict[str, list[tuple[str, int, int, int, int]]] = {}
        if ANNOTATIONS_FILE.exists():
            root = ET.parse(ANNOTATIONS_FILE).getroot()
            image_nodes = sorted(
                root.findall("image"),
                key=lambda node: int(node.attrib.get("id", "0")),
            )
            for image_node in image_nodes:
                source_name = image_node.attrib.get("name")
                if not source_name:
                    continue
                frame = (COOP_FRAME_DIRS[INCIDENT_COOP_ID] / Path(source_name)).resolve()
                if not frame.exists():
                    continue
                boxes: list[tuple[str, int, int, int, int]] = []
                for box in image_node.findall("box"):
                    label = box.attrib.get("label", "")
                    if label not in CVAT_BOX_COLORS:
                        continue
                    boxes.append(
                        (
                            label,
                            round(float(box.attrib["xtl"])),
                            round(float(box.attrib["ytl"])),
                            round(float(box.attrib["xbr"])),
                            round(float(box.attrib["ybr"])),
                        )
                    )
                primary_boxes = [box for box in boxes if box[0] in CLASSES]
                if primary_boxes:
                    boxes = primary_boxes
                frames.append(frame)
                boxes_by_frame[str(frame)] = boxes

        _cvat_frames_cache = frames
        _cvat_boxes_cache = boxes_by_frame
        return frames, boxes_by_frame


def cvat_frames() -> list[Path]:
    return load_cvat_annotations()[0]


def cvat_boxes(frame: Path) -> list[tuple[str, int, int, int, int]] | None:
    return load_cvat_annotations()[1].get(str(frame.resolve()))


FRAME_RE = re.compile(r"_f(\d+)\.\w+$")


def sequences() -> dict[str, list[Path]]:
    grouped: dict[str, list[Path]] = {}
    for path in list_frames():
        match = FRAME_RE.search(path.name)
        if match:
            grouped.setdefault(path.name[: match.start()], []).append(path)
    for frames in grouped.values():
        frames.sort(key=lambda path: int(FRAME_RE.search(path.name).group(1)))
    return grouped


COOP_SEQ_INDEX = {"new": 0, "riverside": 8, "home": 4}
# Live-stream frame windows into the Data2 sequence (the incident reel keeps
# its own 0-185 range independently of these).
COOP_FRAME_RANGE = {"new": (198, 212), "riverside": (0, 190)}


def seq_for_coop(coop_id: str) -> list[Path]:
    if coop_id in COOP_FRAME_RANGE:
        start, end = COOP_FRAME_RANGE[coop_id]
        source_dir = COOP_FRAME_DIRS.get(coop_id)
        annotated_frames = cvat_frames() if source_dir else []
        source_frames = annotated_frames or (list_frames_in(source_dir) if source_dir else list_frames())
        selected = source_frames[start : end + 1]
        if selected:
            return selected
    grouped = sequences()
    keys = sorted(key for key, value in grouped.items() if len(value) >= 10) or sorted(grouped)
    if not keys:
        return []
    index = COOP_SEQ_INDEX.get(coop_id, sum(ord(char) for char in coop_id) * 37) % len(keys)
    return grouped[keys[index]]


def incident_frames() -> list[Path]:
    frames = cvat_frames()[INCIDENT_FIRST_UI_FRAME : INCIDENT_LAST_UI_FRAME + 1]
    expected = INCIDENT_LAST_UI_FRAME - INCIDENT_FIRST_UI_FRAME + 1
    if len(frames) != expected:
        raise HTTPException(503, f"Incident reel needs {expected} frames; found {len(frames)}")
    return frames


def cvat_annotated_jpeg(frame: Path) -> bytes | None:
    """Ground-truth CVAT rendering (used by the incident reel). None when the
    frame has no CVAT entry."""
    key = f"cvat:{frame}"
    cached = _annot_cache.get(key)
    if cached is not None:
        return cached
    boxes = cvat_boxes(frame)
    if boxes is None:
        return None
    import cv2
    import numpy as np

    image = cv2.imdecode(np.frombuffer(frame.read_bytes(), dtype=np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise HTTPException(500, "Failed to decode annotated source image")
    height, width = image.shape[:2]
    for label, xtl, ytl, xbr, ybr in boxes:
        color = CVAT_BOX_COLORS[label]
        left = max(0, min(width - 1, xtl))
        top = max(0, min(height - 1, ytl))
        right = max(0, min(width - 1, xbr))
        bottom = max(0, min(height - 1, ybr))
        cv2.rectangle(image, (left, top), (right, bottom), color, 2)
        (text_width, text_height), baseline = cv2.getTextSize(
            label,
            cv2.FONT_HERSHEY_SIMPLEX,
            0.45,
            1,
        )
        label_top = max(0, top - text_height - baseline - 6)
        label_right = min(width - 1, left + text_width + 8)
        cv2.rectangle(image, (left, label_top), (label_right, top), color, -1)
        cv2.putText(
            image,
            label,
            (left + 4, max(text_height + 1, top - baseline - 3)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.45,
            (20, 20, 20),
            1,
            cv2.LINE_AA,
        )
    ok, buffer = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, 84])
    if not ok:
        raise HTTPException(500, "Failed to encode CVAT-annotated image")
    data = buffer.tobytes()
    _annot_cache[key] = data
    return data


def yolo_annotated_jpeg(frame: Path) -> bytes | None:
    """Detector rendering with confidence labels. None when the model is
    unavailable — never raises into the MJPEG generator."""
    key = f"yolo:{frame}"
    cached = _annot_cache.get(key)
    if cached is not None:
        return cached
    if weights_path() is None:
        return None
    try:
        import cv2

        model = get_model()
        with _predict_lock:
            result = model.predict(source=str(frame), conf=0.25, verbose=False)[0]
        ok, buffer = cv2.imencode(".jpg", result.plot(), [cv2.IMWRITE_JPEG_QUALITY, 80])
        if not ok:
            raise RuntimeError("cv2.imencode failed")
    except Exception as error:
        logger.warning("YOLO annotation failed for %s: %s", frame.name, error)
        return None
    data = buffer.tobytes()
    _annot_cache[key] = data
    return data


def annotated_jpeg(frame: Path) -> bytes:
    """Live-camera frame: YOLO detections first (consistent boxes on every
    frame), CVAT ground truth as fallback, raw bytes as a loud last resort.

    CVAT coverage is uneven across the streamed sequence (some frames carry
    only Tier-2 'head' boxes, some none at all), which is why the CVAT-first
    variant showed box-less stretches on the live camera."""
    data = yolo_annotated_jpeg(frame)
    if data is None:
        data = cvat_annotated_jpeg(frame)
    if data is None:
        logger.warning("Serving raw frame (no YOLO weights, no CVAT boxes): %s", frame.name)
        data = frame.read_bytes()
    return data


def run_detection(source) -> dict:
    import cv2

    model = get_model()
    with _predict_lock:
        result = model.predict(source=source, conf=0.25, verbose=False)[0]
    counts: dict[str, int] = {class_name: 0 for class_name in CLASSES}
    if result.boxes is not None:
        for class_id in result.boxes.cls:
            name = model.names[int(class_id)]
            counts[name] = counts.get(name, 0) + 1
    ok, buffer = cv2.imencode(".jpg", result.plot(), [cv2.IMWRITE_JPEG_QUALITY, 80])
    if not ok:
        raise HTTPException(500, "Failed to encode annotated image")
    image_url = "data:image/jpeg;base64," + base64.b64encode(buffer.tobytes()).decode()
    return {"counts": counts, "chickens": counts.get("chicken", 0), "image": image_url}


def farm_record(farm_id: str) -> dict:
    farm = next((item for item in load_state().get("farms", []) if item.get("id") == farm_id), None)
    if farm is None:
        raise HTTPException(404, "Farm not found")
    return farm


def get_environment(farm_id: str) -> dict:
    if os.getenv("FINCHPOINT_ENABLE_LIVE_WEATHER") != "1":
        raise HTTPException(
            503,
            "Live weather is installed but disabled until external location sharing is approved",
        )
    now = time.time()
    with _weather_lock:
        cached = _weather_cache.get(farm_id)
        if cached and now - cached["_cachedAt"] < WEATHER_TTL_SECONDS:
            return {key: value for key, value in cached.items() if not key.startswith("_")}

    farm = farm_record(farm_id)
    location = farm.get("location")
    if not location:
        raise HTTPException(404, "Farm location is not configured")
    query = urlencode(
        {
            "latitude": location["latitude"],
            "longitude": location["longitude"],
            "current": "temperature_2m,relative_humidity_2m,apparent_temperature",
            "timezone": "auto",
        }
    )
    request = Request(
        f"https://api.open-meteo.com/v1/forecast?{query}",
        headers={"User-Agent": "FinchPoint-Hackathon/1.0"},
    )
    try:
        with urlopen(request, timeout=5) as response:
            payload = json.loads(response.read().decode("utf-8"))
        current = payload["current"]
        result = {
            "farmId": farm_id,
            "temperatureC": current["temperature_2m"],
            "humidityPercent": current["relative_humidity_2m"],
            "apparentTemperatureC": current.get("apparent_temperature"),
            "observedAt": current["time"],
            "fetchedAt": datetime.now(timezone.utc).isoformat(),
            "source": "Open-Meteo",
            "stale": False,
        }
        with _weather_lock:
            _weather_cache[farm_id] = {**result, "_cachedAt": now}
        return result
    except Exception as exc:
        with _weather_lock:
            stale = _weather_cache.get(farm_id)
        if stale:
            return {
                **{key: value for key, value in stale.items() if not key.startswith("_")},
                "stale": True,
            }
        raise HTTPException(503, f"Live weather is temporarily unavailable: {exc}") from exc


def is_clip_request(message: str) -> bool:
    normalized = re.sub(r"[^a-z0-9\s]", " ", message.lower())
    actions = ("show", "play", "load", "open", "see", "clip", "footage", "moment")
    subjects = ("flag", "incident", "part", "edge", "wall", "behaviour", "behavior")
    return any(word in normalized for word in actions) and any(word in normalized for word in subjects)


@app.get("/api/health")
def health():
    try:
        incident_count = len(incident_frames())
    except HTTPException:
        incident_count = 0
    return {
        "ok": True,
        "weights": str(weights_path() or ""),
        "frames": len(list_frames()),
        "incidentFrames": incident_count,
        "annotationFrames": len(cvat_frames()),
    }


@app.get("/api/state")
def state():
    return load_state()


@app.get("/api/incidents/{incident_id}")
def incident(incident_id: str):
    if incident_id != INCIDENT_ID:
        raise HTTPException(404, "Incident not found")
    frames = incident_frames()
    return {
        "id": INCIDENT_ID,
        "farmId": "chitwan",
        "coopId": INCIDENT_COOP_ID,
        "title": "Raised-edge behaviour",
        "summary": "Chickens were repeatedly detected on the raised concrete edge over 57 minutes.",
        "firstSeen": "06:53",
        "lastSeen": "07:50",
        "durationMinutes": 57,
        "sourceFormat": "CVAT for Images 1.1",
        "uiFrameRange": {"start": INCIDENT_FIRST_UI_FRAME, "end": INCIDENT_LAST_UI_FRAME},
        "frames": [
            {
                "index": index,
                "uiFrame": INCIDENT_FIRST_UI_FRAME + index,
                "sourceName": frame.name,
                "timeLabel": f"Frame {INCIDENT_FIRST_UI_FRAME + index}",
                "imageUrl": f"/api/incidents/{INCIDENT_ID}/frames/{index}",
            }
            for index, frame in enumerate(frames)
        ],
    }


@app.get("/api/incidents/{incident_id}/frames/{frame_index}")
def incident_frame(incident_id: str, frame_index: int):
    if incident_id != INCIDENT_ID:
        raise HTTPException(404, "Incident not found")
    frames = incident_frames()
    if frame_index < 0 or frame_index >= len(frames):
        raise HTTPException(404, "Incident frame not found")
    path = frames[frame_index]
    content = cvat_annotated_jpeg(path) or annotated_jpeg(path)
    return Response(content=content, media_type="image/jpeg")


@app.get("/api/farms/{farm_id}/environment")
def farm_environment(farm_id: str):
    return get_environment(farm_id)


@app.post("/api/chat")
def chat(request: ChatRequest):
    if is_clip_request(request.message):
        return {
            "id": f"finch-{int(time.time() * 1000)}",
            "role": "assistant",
            "message": "I found the flagged incident. Loading annotated frames 0-185 from New coop now.",
            "action": {
                "type": "load_incident",
                "incidentId": INCIDENT_ID,
                "coopId": INCIDENT_COOP_ID,
            },
            "environment": None,
        }

    normalized = request.message.lower()
    if any(word in normalized for word in ("cold", "temperature", "why", "corner")):
        try:
            environment = get_environment("chitwan")
        except HTTPException:
            environment = None
        if environment:
            temperature = environment["temperatureC"]
            if temperature <= farm_record("chitwan").get("coldThresholdC", 18):
                message = (
                    f"The outdoor reading is {temperature}°C with "
                    f"{environment['humidityPercent']}% humidity. Cold stress is plausible, "
                    "but the clip alone cannot confirm the cause. Please check the coop for drafts and inspect the birds."
                )
            else:
                message = (
                    f"The outdoor reading is {temperature}°C with "
                    f"{environment['humidityPercent']}% humidity, so the current reading does not support cold "
                    "as the main explanation. Check for drafts, crowding, or illness."
                )
        else:
            message = (
                "The live outdoor reading is unavailable, so I cannot confirm cold as the cause. "
                "Please check the coop temperature, drafts, and the birds directly."
            )
        return {
            "id": f"finch-{int(time.time() * 1000)}",
            "role": "assistant",
            "message": message,
            "action": None,
            "environment": environment,
        }

    return {
        "id": f"finch-{int(time.time() * 1000)}",
        "role": "assistant",
        "message": "I can load the flagged footage or explain what the current temperature and humidity suggest.",
        "action": None,
        "environment": None,
    }


@app.patch("/api/coops/{coop_id}/location")
def update_coop_location(coop_id: str, update: LocationUpdate):
    with _state_lock:
        data = load_state()
        coop = next((item for item in data.get("coops", []) if item.get("id") == coop_id), None)
        if coop is None:
            raise HTTPException(404, "Coop not found")
        coop["location"] = {"latitude": update.latitude, "longitude": update.longitude}
        temporary = DATA_FILE.with_suffix(".json.tmp")
        temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        temporary.replace(DATA_FILE)
    return {"coopId": coop_id, "location": coop["location"]}


@app.get("/api/coops/{coop_id}/snapshot")
def coop_snapshot(coop_id: str):
    frames = seq_for_coop(coop_id)
    if not frames:
        raise HTTPException(404, "No sample frames available")
    frame = frames[len(frames) // 2]
    output = None
    if weights_path() is not None:
        try:
            output = run_detection(str(frame))
            output["detectorAvailable"] = True
            output["annotationSource"] = "YOLO"
        except Exception as error:
            logger.warning("Snapshot detection failed for %s: %s", frame.name, error)
            output = None
    if output is None:
        boxes = cvat_boxes(frame)
        if boxes:
            counts = {class_name: 0 for class_name in CLASSES}
            for label, *_ in boxes:
                if label in counts:
                    counts[label] += 1
            output = {
                "counts": counts,
                "chickens": counts["chicken"],
                "image": "data:image/jpeg;base64," + base64.b64encode(cvat_annotated_jpeg(frame)).decode(),
                "detectorAvailable": True,
                "annotationSource": "CVAT",
            }
        else:
            output = {
                "counts": {class_name: 0 for class_name in CLASSES},
                "chickens": 0,
                "image": "data:image/jpeg;base64," + base64.b64encode(frame.read_bytes()).decode(),
                "detectorAvailable": False,
            }
    output["coopId"] = coop_id
    output["frame"] = frame.name
    return output


@app.get("/api/coops/{coop_id}/stream")
def coop_stream(coop_id: str):
    frames = seq_for_coop(coop_id)
    if not frames:
        raise HTTPException(404, "No sample frames available")

    def generate():
        while True:
            for frame in frames:
                jpeg = annotated_jpeg(frame)
                yield (
                    b"--frame\r\n"
                    b"Content-Type: image/jpeg\r\n"
                    b"Content-Length: " + str(len(jpeg)).encode() + b"\r\n\r\n" + jpeg + b"\r\n"
                )
                time.sleep(0.15)

    return StreamingResponse(generate(), media_type="multipart/x-mixed-replace; boundary=frame")


@app.post("/api/detect")
async def detect(file: UploadFile = File(...)):
    import cv2
    import numpy as np

    raw = await file.read()
    image = cv2.imdecode(np.frombuffer(raw, dtype=np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise HTTPException(400, "Could not decode image")
    output = run_detection(image)
    output["filename"] = file.filename
    return output


def _prewarm_stream_cache() -> None:
    try:
        for coop_id in COOP_FRAME_RANGE:
            frames = seq_for_coop(coop_id)
            annotated = sum(1 for frame in frames if yolo_annotated_jpeg(frame) is not None)
            logger.info("Pre-warmed %d/%d live-stream frames for %s", annotated, len(frames), coop_id)
    except Exception as error:
        logger.warning("Stream cache pre-warm failed: %s", error)


@app.on_event("startup")
def prewarm_on_startup() -> None:
    threading.Thread(target=_prewarm_stream_cache, daemon=True).start()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8000)
