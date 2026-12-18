"use client";

import React, { useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Loader2,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useResolver } from "@/context/ResolverProvider";

interface VenueScannerModalProps {
  open: boolean;
  onClose: () => void;
  onAfterScan?: () => void;
}

const SAMPLE_IMAGES = [
  {
    id: "grand",
    title: "Grand Mandap Hall (8 Mixed Tables)",
    subtitle: "Top-down ballroom with Stage/Mandap, 5 round + 3 long banquet tables",
    src: "/samples/grand-mandap-hall.png",
    filename: "grand-mandap-hall.png",
  },
  {
    id: "courtyard",
    title: "Courtyard Sangeet Lawn (6 Tables)",
    subtitle: "Emerald garden lawn with 6 octagonal tables facing Sangeet stage",
    src: "/samples/courtyard-sangeet-hall.png",
    filename: "courtyard-sangeet-hall.png",
  },
];

export function VenueScannerModal({
  open,
  onClose,
  onAfterScan,
}: VenueScannerModalProps) {
  const { runMediaScan, lastScanPreview, isBusy } = useResolver();
  const [viewMode, setViewMode] = useState<"auto" | "overhead" | "perspective">("auto");
  const [autoApprove, setAutoApprove] = useState(true);
  const [conf, setConf] = useState(0.25);
  const [geminiKey, setGeminiKey] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleSampleScan = async (sample: (typeof SAMPLE_IMAGES)[number]) => {
    const resp = await fetch(sample.src);
    const blob = await resp.blob();
    const res = await runMediaScan(blob, {
      filename: sample.filename,
      previewUrl: sample.src,
      view: viewMode,
      conf,
      autoApprove,
      geminiApiKey: geminiKey || null,
    });
    if (res) {
      onAfterScan?.();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await runMediaScan(file, {
      filename: file.name,
      view: viewMode,
      conf,
      autoApprove,
      geminiApiKey: geminiKey || null,
    });
    if (res) {
      onAfterScan?.();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Scan Wedding Venue Photo or Video"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
    >
      <div className="w-full max-w-3xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-white shadow-2xl flex flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[#0d2824] px-5 py-3.5 text-[#f6f3ec]">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-[#e3b65b]" />
            <div>
              <h2 className="text-sm font-bold">
                AI Venue Scanner (Photo / Walkthrough Video → Metric Hall)
              </h2>
              <p className="text-[11px] text-[#a7c2bb]">
                Calls POST /v1/events/&#123;id&#125;/scan/analyze-media to extract tables, chairs &amp; metric floorplan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#a7c2bb] hover:bg-[#17403a] hover:text-white"
            aria-label="Close scanner"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Options Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[#fbf9f4] p-3 text-xs">
            <div>
              <label className="block font-semibold text-[#0d2824] mb-1">
                Camera View Mode
              </label>
              <select
                value={viewMode}
                onChange={(e) =>
                  setViewMode(e.target.value as "auto" | "overhead" | "perspective")
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="auto">Auto Detect (Recommended)</option>
                <option value="overhead">Overhead Drone / BEV</option>
                <option value="perspective">Perspective Walkthrough</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[#0d2824] mb-1">
                Detection Confidence ({conf.toFixed(2)})
              </label>
              <input
                type="range"
                min={0.1}
                max={0.75}
                step={0.05}
                value={conf}
                onChange={(e) => setConf(Number(e.target.value))}
                className="w-full accent-[#0d2824] mt-1.5"
              />
            </div>

            <div className="flex flex-col justify-between">
              <label className="inline-flex items-center gap-2 font-semibold text-[#0d2824] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoApprove}
                  onChange={(e) => setAutoApprove(e.target.checked)}
                  className="accent-[#047857]"
                />
                Auto-Run Spatial Pipeline B
              </label>
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="Optional X-Gemini-Api-Key"
                className="mt-1.5 w-full rounded-lg border border-[var(--border-subtle)] bg-white px-2 py-1 text-[11px]"
              />
            </div>
          </div>

          {/* 1-Click Bundled Hall Samples */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#0d2824]">
              Option 1: Scan a Sample Banquet Venue Immediately
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SAMPLE_IMAGES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleSampleScan(sample)}
                  className="tactile-btn group rounded-xl border border-[var(--border-subtle)] bg-[#fffdf9] p-2.5 text-left hover:border-[#c27d18] hover:bg-[#fef5e2]/50 disabled:opacity-50 flex items-center gap-3"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sample.src}
                    alt={sample.title}
                    className="h-16 w-20 rounded-lg object-cover border border-[var(--border-subtle)] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0d2824] group-hover:text-[#704004]">
                      {sample.title}
                    </div>
                    <p className="text-[11px] text-[var(--ink-secondary)] leading-snug mt-0.5">
                      {sample.subtitle}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Custom File Upload */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#0d2824]">
              Option 2: Upload Your Own Banquet Hall Photo or Walkthrough Video
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.bmp,.mp4,.mov,.avi,.mkv,.webm"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={isBusy}
              onClick={() => fileRef.current?.click()}
              className="tactile-btn w-full rounded-xl border-2 border-dashed border-[#c27d18]/45 bg-[#fef9ee] px-4 py-4 text-center hover:bg-[#fef5e2] disabled:opacity-50"
            >
              {isBusy ? (
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#704004]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Running perception &amp; metric BEV projection...
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#704004]">
                  <Upload className="h-4 w-4 text-[#c27d18]" />
                  Choose .JPG / .PNG / .WEBP / .MP4 venue file to scan
                </span>
              )}
            </button>
          </div>

          {/* Live Detection Overlay Result Preview */}
          {lastScanPreview && (
            <div className="rounded-xl border border-[#a7e2c8] bg-[#f4fbf7] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#047857]">
                  <CheckCircle2 className="h-4 w-4" />
                  Latest Scan: {lastScanPreview.tablesDetected} tables,{" "}
                  {lastScanPreview.chairsDetected} chairs detected
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#a7e2c8] px-2 py-0.5 text-[10.5px] font-semibold text-[#047857]">
                  <Sparkles className="h-3 w-3" />
                  {lastScanPreview.analysisMode === "YOLO11X_SAHI"
                    ? "YOLO11x + SAHI"
                    : "OpenCV Contour Vision"}
                </span>
              </div>

              <div className="relative rounded-lg overflow-hidden border border-[var(--border-subtle)] bg-[#1f1916] max-h-[240px] flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={lastScanPreview.imageUrl}
                  alt={lastScanPreview.fileName}
                  className="block max-h-[240px] w-auto object-contain"
                />
                <svg
                  viewBox="0 0 1000 1000"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  {lastScanPreview.detectionBoxes.map((b, i) => {
                    const [x1, y1, x2, y2] = b.norm_xyxy;
                    const stroke =
                      b.cls_name === "dining table"
                        ? "#38bdf8"
                        : b.cls_name === "couch"
                        ? "#f59e0b"
                        : "#34d399";
                    return (
                      <rect
                        key={i}
                        x={x1 * 1000}
                        y={y1 * 1000}
                        width={Math.max(4, (x2 - x1) * 1000)}
                        height={Math.max(4, (y2 - y1) * 1000)}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={b.cls_name === "chair" ? "1.6" : "2.6"}
                      />
                    );
                  })}
                </svg>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="tactile-btn rounded-lg bg-[#0d2824] px-4 py-1.5 text-xs font-semibold text-[#e3b65b]"
                >
                  View on Metric Floorplan →
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
