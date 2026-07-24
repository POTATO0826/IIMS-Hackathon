# Auta Auto-Annotation Prompt — Tier-2 Clinical (T2-clinical, 120 frames)

Paste the block below into Auta's auto-annotation / prompt field for the clinical job.
The label names and attribute values are exact — they convert straight through
`cvat_to_coco_clinical.py` with no renaming. First set up the job's labels/attributes as in
`CLINICAL_PROTOCOL.md` §2, then run this prompt to pre-annotate, then correct by hand.

---

## PROMPT (copy from here to the end)

You are annotating close-up ("Tier-2") images of broiler chickens taken at the feeder/drinker
line. Each frame shows one or more chicken heads at close range. For every clearly visible bird's
head, draw a TIGHT bounding box around each anatomical region listed below and set its clinical
attribute. Prioritise birds showing clinical signs — drowsy or shut eyes, open-beak breathing,
pale or blue combs — over healthy-looking birds.

Label these regions, using exactly these label names:

1. head — the whole chicken head, crown to base of beak, including comb and eyes. One box per bird.
   Draw tight to the head outline; exclude the neck. No attribute.

2. eye — the eye region (eyelid plus any visible pupil). Label BOTH the left and right eye when
   each is visible, each as its own box, both using the label "eye" (left vs right is recovered
   later from position — do not create separate left/right labels). Draw tight to the eye opening.
   Set attribute eye_state:
     - open   = pupil fully visible, eyelid retracted
     - half   = eyelid visibly covers part of the pupil while flockmates are active (drowsiness, the
                earliest sickness sign — do NOT merge this into "closed")
     - closed = no pupil visible, eye shut

3. beak — the beak / mouth, base to tip. Draw tight to the beak.
   Set attribute beak_state:
     - open   = any visible gap between upper and lower beak (open-beak breathing)
     - closed = beak shut
   Do not judge heat-panting versus respiratory disease here; that is decided later from the whole
   flock, not from one beak.

4. comb — the fleshy crest on top of the head. Draw tight to the comb outline.
   Set attribute comb_state:
     - normal   = healthy red
     - pale     = washed-out pink or white
     - cyanotic = blue or purple

5. wattle — (optional) the fleshy lobes under the beak. Draw tight to the visible wattles.
   No attribute in this pass.

Rules:
- Occlusion: skip any region more than about 60% hidden. A bird facing away contributes only its
  head, or nothing.
- Tight boxes only: follow the visible boundary of the region, never a loose square around it.
- Never guess a state: if a region's state is genuinely unreadable, skip that region rather than
  assign a default — a wrong state is worse than a missing one.
- Do not invent any region or state beyond the lists above.

Allowed values (use these exact strings):
- labels: head, eye, beak, comb, wattle
- eye_state: open | half | closed
- beak_state: open | closed
- comb_state: normal | pale | cyanotic

## PROMPT ends here

---

### After Auta finishes
1. Correct the pre-annotations by hand (fix boxes, fix any wrong/missing states).
2. Reserve ~15–20 held-out frame ids into `clinical_holdout.txt` (protocol §5) — make sure
   `closed`, `pale`, and `cyanotic` each appear in the held-out set.
3. Export as CVAT 1.1, unzip, then:
   ```
   python cvat_to_coco_clinical.py "PATH\TO\clinical_export"
   python train_clinical.py --export_dir "PATH\TO\clinical_export" --holdout_ids clinical_holdout.txt --epochs 60 --imgsz 640
   ```

> Masks instead of boxes: if you want the fine-grained-segmentation showcase, set the label type to
> polygon in Auta and ask for the converter to emit polygons — a one-line change on my side.
