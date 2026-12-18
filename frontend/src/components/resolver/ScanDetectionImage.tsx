"use client";

import React from "react";
import type { DetectionBoxView } from "@/lib/resolverTypes";

interface ScanDetectionImageProps {
  imageUrl: string;
  alt: string;
  boxes: DetectionBoxView[];
  maxHeightClass?: string;
}

export function ScanDetectionImage({
  imageUrl,
  alt,
  boxes,
  maxHeightClass = "max-h-[260px]",
}: ScanDetectionImageProps) {
  return (
    <div className="flex items-center justify-center rounded-lg overflow-hidden border border-[var(--border-subtle)] bg-[#1f1916]">
      <div className="relative inline-block max-w-full leading-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt={alt}
          className={`block ${maxHeightClass} max-w-full w-auto h-auto`}
        />
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          {boxes.map((box, idx) => {
            const [x1, y1, x2, y2] = box.norm_xyxy;
            const col =
              box.cls_name === "dining table"
                ? "#38bdf8"
                : box.cls_name === "couch"
                ? "#f59e0b"
                : "#34d399";
            return (
              <rect
                key={idx}
                x={x1 * 1000}
                y={y1 * 1000}
                width={Math.max(4, (x2 - x1) * 1000)}
                height={Math.max(4, (y2 - y1) * 1000)}
                fill={col}
                fillOpacity="0.12"
                stroke={col}
                strokeWidth={box.cls_name === "chair" ? "1.6" : "2.8"}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}
