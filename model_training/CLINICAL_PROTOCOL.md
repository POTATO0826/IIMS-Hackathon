# Tier-2 Clinical Annotation Protocol (T2-clinical, 120 frames)

**Companion to** `PRD_FinchPoint_Flock_Intelligence.md` §7.3, §10.5 (label schema lines 496–497, J5)
and `BUILD_WORKFLOW_FinchPoint_V0.md` Phase 9c (J5) / Phase 11.
**Purpose:** pin down every class and state **before** labelling, so the export converts cleanly
into trainable classes. Written first on purpose — the PRD counts the protocol itself as a judged
artifact.

---

## 1. What this set is for

The Tier-2 close-up read: *what do the birds actually look like* at the feeder/drinker line.
A single YOLO detector predicts, in one shot, **both the anatomical region and its clinical state**
(e.g. it does not just find an eye — it finds a `eye_closed`). That is why states are folded into
the class name (§4).

Source frames: the `feeder_closeup` clips (heads visible, close range). Target **120 frames**,
daylight, weighted toward clinically interesting birds (drowsy, panting, pale comb) — not 120
healthy lookalikes.

---

## 2. Auta / CVAT job setup (do this exactly)

Create the clinical job with **these label names** and **these attributes**. The converter
(`cvat_to_coco_clinical.py`) is keyed to them — if you rename a label or attribute, update the
`STATE_ATTRS` / `CLINICAL_CLASSES` tables in that file to match.

| Label (rectangle) | Attribute name | Attribute type | Values |
|---|---|---|---|
| `head`  | *(none)* | — | — |
| `eye`   | `eye_state`  | select | `open`, `half`, `closed` |
| `beak`  | `beak_state` | select | `open`, `closed` |
| `comb`  | `comb_state` | select | `normal`, `pale`, `cyanotic` |
| `wattle` *(optional)* | *(none in V0)* | — | detection only — add `wattle_state` in V1 |

> **Laterality (eye L/R):** the detector cannot tell a left eye from a right eye in isolation, so
> both left and right eyes use the **same `eye` label**. Left/right is recovered afterwards from
> x-position relative to the `head` box — it is not a training class. Draw both eyes.

---

## 3. Drawing rules (the edge cases, decided up front)

- **Occlusion:** skip a region if **>60 %** hidden (same threshold as the flock set). A bird facing
  away contributes only `head`.
- **Box tightness:** draw the box to the visible boundary of the region, not a loose square around
  it. Comb boxes follow the comb outline's bounding rectangle.
- **Eye state:** `half` = eyelid visibly covering part of the pupil while flockmates are active
  (this is the earliest sickness sign — do not lump it into `closed`). `closed` = no pupil visible.
- **Beak state:** `open` = any visible gap / open-beak breathing. Do **not** encode heat-panting vs
  respiratory-gasping here — that discrimination (CLIN-5) is made downstream from *whole-flock vs
  scattered* + time-of-day + wing position, never from a single beak box.
- **Comb state:** `pale` = washed-out pink/white (anaemia); `cyanotic` = blue/purple (a
  notifiable-class sign — never named to the farmer, but labelled here for the dataset).
- **Ambiguous / can't tell:** do not guess a state. If genuinely unreadable, skip the region rather
  than assign a default — a wrong state is worse than a missing one for a 120-frame set.

---

## 4. How states become training classes

The converter folds `label + state` into one class. Full class list the pipeline expects
(`CLINICAL_CLASSES`):

```
head
eye_open   eye_half   eye_closed
beak_open  beak_closed
comb_normal  comb_pale  comb_cyanotic
wattle           # only if the optional wattle label is used
```

A box with `label=eye` and `eye_state=closed` → class `eye_closed`. A `head` box (no state) →
class `head`. Any label/state combination **not** in this list is skipped with a warning at
convert time, so typos in the Auta setup surface immediately.

---

## 5. Held-out reservation (do before training — DATA-5)

Reserve the evaluation frames **by frame-id, before any training**, never carve them off at runtime.
- Pick ~15–20 frames spanning the clinical states (make sure `closed`, `pale`, `cyanotic` each
  appear in held-out, or those classes have no eval signal).
- List their frame ids in `clinical_holdout.txt` (one id per line). `train_clinical.py --holdout_ids
  clinical_holdout.txt` will honour it and never train on them. With no file, it falls back to a
  contiguous-tail split.

---

## 6. Honest caveats to carry into the pitch

- 120 frames across ~10 classes is small; rare states (`cyanotic`, `eye_closed`) may have too few
  instances to score meaningfully — report per-class counts and say so (§10.5 class-balance check).
- Daylight only; Tier-1 covers the dark hours (PRD R10).
- Source footage is not Nepal-specific — domain-mismatch caveat applies.
- The value shown is the *fine-grained anatomical annotation workflow* (structurally the medical-
  imaging Auta showcase), not a production-accuracy claim.
