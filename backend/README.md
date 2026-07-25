# FinchPoint demo API

This API serves the farm state, the 186-frame annotated incident reel, scripted Finch chat actions, coop coordinates, live camera inference, and the optional Open-Meteo integration.

## Run from the repository root

The live coop cameras (Inside + Feeder) draw YOLO detection boxes, so install the
**vision** requirements — not the base `requirements.txt` — or the Inside camera
falls back to sparse CVAT boxes and will not match the demo:

```powershell
python -m pip install -r backend/requirements-vision.txt
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

The trained detector weights are bundled at
`model_training/runs/detect/runs_finchpoint/train/weights/best.pt`, and the coop
frames live in `Data2/`, so live inference works out of the box after `pip install`
— no extra downloads. The incident reel (New coop frames 0–185) additionally uses
the CVAT annotations in `Data2/annotations.xml`.

In a second terminal:

```powershell
npm install
npm run dev -- --host 127.0.0.1
```

Open `http://127.0.0.1:5173/?demo=1`. The inline Chitwan alert appears after about
two seconds. Tap it, type `Show me the flagged part`, and Finch loads annotated
frames 0–185 into New coop.

## Optional external data

Outbound weather is off by default. After the farm owner approves sharing the configured demo location with Open-Meteo, enable it before starting the API:

```powershell
$env:FINCHPOINT_ENABLE_LIVE_WEATHER='1'
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

The interactive coop markers always come from `backend/farm_data.json`; the current build uses a privacy-safe local coordinate surface and does not send marker data to a tile provider.

## Core endpoints

- `GET /api/state`
- `GET /api/incidents/edge-perch-001`
- `GET /api/incidents/edge-perch-001/frames/{index}`
- `POST /api/chat`
- `GET /api/farms/chitwan/environment`
- `PATCH /api/coops/{coopId}/location`
- `GET /api/coops/{coopId}/snapshot`
- `GET /api/coops/{coopId}/stream`

Data2 is read-only at runtime. The API selects image IDs 0 through 185 and draws
the CVAT boxes in memory; it never modifies the source images or CVAT archive.
