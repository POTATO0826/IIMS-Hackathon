# Finch Point — Model Training (start here)

This folder trains a poultry detector (**chicken / feeder / drinker**) from your Auta
dataset and tests how accurate it is. If you follow the 5 steps below in order, you're done.

You need two things: **Python 3.10 or 3.11**, and the **dataset export** from Auta.

```
model_training/
├── README.md            <- you are here
├── requirements.txt     <- the libraries to install
├── train_detector.py    <- STEP 3: converts the data, trains, and tests
└── predict.py           <- STEP 5 (optional): try the model on an image/video
```

---

## Step 1 — Get the dataset export from Auta

1. In Auta, open the **Requests** tab.
2. Find the finished **Export Dataset · Job #74 · COCO 1.0** row.
3. Click its **⋮ menu → Download**. You'll get a file like `finchpoint_job74_coco.zip`.

*(The download link expires ~24h after export — if it's gone, re-export: open Job 74 →
Menu → Export job dataset → format COCO 1.0, turn ON "Save images" → OK.)*

## Step 2 — Unzip it

Unzip the file. Inside you should see a folder containing **`annotations/`** and **`images/`**.
Remember where it is — that path is what you pass in Step 3.

## Step 3 — Install and run the training

Open a terminal **in this `model_training` folder** and run:

```bash
pip install -r requirements.txt
python train_detector.py --export_dir "C:/path/to/finchpoint_job74_coco"
```

Replace the path with wherever you unzipped in Step 2. That single command does everything:

```
[1/4] read the labels
[2/4] build a YOLO dataset (auto splits train vs. held-out test)
[3/4] train the model
[4/4] test on the held-out frames and print the accuracy
```

**No graphics card?** It still works, just slower. Make it quick with:

```bash
python train_detector.py --export_dir "...\finchpoint_job74_coco" --epochs 20 --imgsz 512
```

## Step 4 — Read your results

When it finishes you'll see a block like:

```
=================  HELD-OUT RESULTS  =================
  mAP@0.5       : 0.xxx
  mAP@0.5:0.95  : 0.xxx
  precision     : 0.xxx
  recall        : 0.xxx
```

- **mAP@0.5** is the headline accuracy number (higher = better).
- These are measured on frames the model **never trained on**, so they're honest.
- Copy those four numbers into `STATS.md` — that's your judge-facing result.

The trained model is saved at **`runs_finchpoint/train/weights/best.pt`**.

## Step 5 — (Optional) Try the model on an image or video

```bash
python predict.py --source "C:/path/to/some_frame.jpg"
python predict.py --source "C:/path/to/shed_video.mp4"
```

It saves annotated images/video to `runs_finchpoint/predict/` and prints how many
chickens / feeders / drinkers it found — handy for the demo.

---

## Good to know

- **Boxes vs. masks.** By default it trains a **detection** model (boxes) — simplest and enough
  for counting birds and their positions. You drew segmentation masks, so if you want a mask model
  add `--task segment` to the Step 3 command (a bit slower to train).
- **The test split** is the last ~15% of frames, kept as one contiguous block on purpose:
  video frames next to each other look almost identical, so a random/interleaved split would make
  the score look better than it really is.
- **This model is the enhancement layer**, not the whole project. Per the build plan, the core
  early-warning signal is optical flow and needs no model — the detector adds bird counts,
  clustering, and the isolated-bird flag on top.

## If something breaks

- `No COCO .json found` → you pointed `--export_dir` at the wrong folder. Point it at the folder
  that directly contains `annotations/` and `images/`.
- `image not found on disk` warnings → you exported **without** "Save images". Re-export with that
  toggle ON (Step 1).
- `ModuleNotFoundError: ultralytics` → run `pip install -r requirements.txt` first.
