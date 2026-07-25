import { useEffect, useRef, useState } from "react";

// Detection overlay for the Tier 2 feeder close-up. The clip is out-of-domain
// for the live detector, so boxes are pre-computed offline by
// model_training/annotate_feeder.py and shipped as a static JSON next to the
// video. Boxes are drawn on a canvas synced to video playback time; the
// flagged (unwell) bird carries a persistent red box from a stitched track.

const BOXES_URL = "/media/feeder-pov-boxes.json";
const MIN_CONF = 0.4;
const MAX_LABELS = 12;
const CHICKEN_COLOR = "#38bdf8";
const FLAG_COLOR = "#ef4444";

type FrameBox = [number, string, number, number, number, number, number]; // id, label, conf, x, y, w, h

interface FeederBoxes {
  fps: number;
  video: { w: number; h: number; duration: number };
  flagged: number[];
  flaggedTrack: ([number, number, number, number] | null)[];
  frames: FrameBox[][];
}

interface FeederOverlayProps {
  src: string;
  autoPlay: boolean;
  ariaLabel: string;
  onError: () => void;
}

export function FeederOverlay({ src, autoPlay, ariaLabel, onError }: FeederOverlayProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [boxes, setBoxes] = useState<FeederBoxes | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(BOXES_URL)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!cancelled && data?.frames?.length) setBoxes(data as FeederBoxes);
      })
      .catch(() => {
        // no overlay data — the plain video still plays
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const wrap = wrapRef.current;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !video || !canvas || !boxes) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    const dpr = window.devicePixelRatio || 1;
    const resize = () => {
      canvas.width = Math.round(wrap.clientWidth * dpr);
      canvas.height = Math.round(wrap.clientHeight * dpr);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);

    const flagged = new Set(boxes.flagged);
    let raf = 0;

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const width = canvas.width / dpr;
      const height = canvas.height / dpr;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);

      const index = Math.min(Math.floor(video.currentTime * boxes.fps), boxes.frames.length - 1);
      if (index < 0) return;

      // object-fit: cover mapping from normalized video coords to the canvas
      const scale = Math.max(width / boxes.video.w, height / boxes.video.h);
      const drawWidth = boxes.video.w * scale;
      const drawHeight = boxes.video.h * scale;
      const offsetX = (width - drawWidth) / 2;
      const offsetY = (height - drawHeight) / 2;
      const rect = (x: number, y: number, w: number, h: number) =>
        [offsetX + x * drawWidth, offsetY + y * drawHeight, w * drawWidth, h * drawHeight] as const;

      context.font = "700 9px system-ui, sans-serif";
      context.textBaseline = "middle";

      const frame = boxes.frames[index] ?? [];
      const visible = frame.filter(([id, , conf]) => conf >= MIN_CONF && !flagged.has(id));
      const labelled = new Set(
        [...visible].sort((a, b) => b[2] - a[2]).slice(0, MAX_LABELS),
      );
      for (const box of visible) {
        const [, label, conf, x, y, w, h] = box;
        const [bx, by, bw, bh] = rect(x, y, w, h);
        context.strokeStyle = CHICKEN_COLOR;
        context.lineWidth = 1.5;
        context.strokeRect(bx, by, bw, bh);
        if (labelled.has(box)) {
          const text = `${label} ${conf.toFixed(2)}`;
          const textWidth = context.measureText(text).width + 6;
          context.fillStyle = CHICKEN_COLOR;
          context.fillRect(bx - 0.75, by - 12, textWidth, 12);
          context.fillStyle = "#0c1a24";
          context.fillText(text, bx + 2.25, by - 5.5);
        }
      }

      const flaggedBox = boxes.flaggedTrack?.[index];
      if (flaggedBox) {
        const [bx, by, bw, bh] = rect(flaggedBox[0], flaggedBox[1], flaggedBox[2], flaggedBox[3]);
        context.strokeStyle = FLAG_COLOR;
        context.lineWidth = 2.5;
        context.strokeRect(bx, by, bw, bh);
        const text = "⚠ abnormal";
        const textWidth = context.measureText(text).width + 8;
        context.fillStyle = FLAG_COLOR;
        context.fillRect(bx - 1.25, by - 14, textWidth, 14);
        context.fillStyle = "#ffffff";
        context.fillText(text, bx + 2.75, by - 6.5);
      }
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [boxes]);

  return (
    <div ref={wrapRef} className="fp-feeder-wrap fp-camera-media">
      <video
        ref={videoRef}
        className="fp-live-image"
        src={src}
        aria-label={ariaLabel}
        autoPlay={autoPlay}
        loop
        muted
        playsInline
        preload="metadata"
        onError={onError}
      />
      <canvas className="fp-feeder-canvas" aria-hidden="true" ref={canvasRef} />
    </div>
  );
}
