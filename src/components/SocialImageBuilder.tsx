"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { IconDownload } from "@/components/Icons";
import type { ContentImageConfig, ImageAspect, ImageTheme } from "@/models/ContentItem";

interface SocialImageBuilderProps {
  value: ContentImageConfig;
  onChange: (next: ContentImageConfig) => void;
  fileNameBase?: string;
}

const THEME_PALETTES: Record<
  ImageTheme,
  {
    label: string;
    bgStart: string;
    bgEnd: string;
    accent: string;
    text: string;
    subtext: string;
    badgeBg: string;
    badgeText: string;
    ring: string;
  }
> = {
  dark_bold: {
    label: "Dark Bold",
    bgStart: "#09090b",
    bgEnd: "#18181b",
    accent: "#10b981",
    text: "#ffffff",
    subtext: "#d4d4d8",
    badgeBg: "#10b981",
    badgeText: "#052e16",
    ring: "#27272a",
  },
  clean_light: {
    label: "Clean Light",
    bgStart: "#ffffff",
    bgEnd: "#f4f4f5",
    accent: "#18181b",
    text: "#09090b",
    subtext: "#52525b",
    badgeBg: "#09090b",
    badgeText: "#ffffff",
    ring: "#e4e4e7",
  },
  emerald_growth: {
    label: "Emerald",
    bgStart: "#022c22",
    bgEnd: "#065f46",
    accent: "#34d399",
    text: "#ffffff",
    subtext: "#d1fae5",
    badgeBg: "#34d399",
    badgeText: "#022c22",
    ring: "#047857",
  },
  sunset_promo: {
    label: "Sunset",
    bgStart: "#431407",
    bgEnd: "#c2410c",
    accent: "#fbbf24",
    text: "#ffffff",
    subtext: "#ffedd5",
    badgeBg: "#fbbf24",
    badgeText: "#431407",
    ring: "#ea580c",
  },
  royal_navy: {
    label: "Royal Navy",
    bgStart: "#0f172a",
    bgEnd: "#1e3a8a",
    accent: "#38bdf8",
    text: "#ffffff",
    subtext: "#dbeafe",
    badgeBg: "#38bdf8",
    badgeText: "#0f172a",
    ring: "#1d4ed8",
  },
};

const ASPECT_SIZES: Record<ImageAspect, { w: number; h: number; label: string }> = {
  square: { w: 1080, h: 1080, label: "1:1 Square (1080×1080)" },
  portrait: { w: 1080, h: 1350, label: "4:5 Feed (1080×1350)" },
  story: { w: 1080, h: 1920, label: "9:16 Cover/Story (1080×1920)" },
};

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const remainder = [current, ...words.slice(i + 1)].join(" ");
        lines.push(remainder);
        return lines;
      }
    }
  }

  lines.push(current);
  return lines.slice(0, maxLines);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function SocialImageBuilder({
  value,
  onChange,
  fileNameBase = "social-post",
}: SocialImageBuilderProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [bgImage, setBgImage] = useState<HTMLImageElement | null>(null);

  const aspect = ASPECT_SIZES[value.aspect] ?? ASPECT_SIZES.portrait;
  const palette = THEME_PALETTES[value.theme] ?? THEME_PALETTES.dark_bold;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { w, h } = aspect;
    canvas.width = w;
    canvas.height = h;

    // Background gradient
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, palette.bgStart);
    gradient.addColorStop(1, palette.bgEnd);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    // Optional uploaded photo cover + readability scrim
    if (bgImage) {
      const scale = Math.max(w / bgImage.width, h / bgImage.height);
      const drawW = bgImage.width * scale;
      const drawH = bgImage.height * scale;
      const dx = (w - drawW) / 2;
      const dy = (h - drawH) / 2;
      ctx.drawImage(bgImage, dx, dy, drawW, drawH);

      const overlay = ctx.createLinearGradient(0, 0, 0, h);
      overlay.addColorStop(0, "rgba(0,0,0,0.55)");
      overlay.addColorStop(0.5, "rgba(0,0,0,0.68)");
      overlay.addColorStop(1, "rgba(0,0,0,0.82)");
      ctx.fillStyle = overlay;
      ctx.fillRect(0, 0, w, h);
    }

    // Decorative glow circle
    ctx.save();
    ctx.globalAlpha = bgImage ? 0.12 : 0.18;
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.arc(w * 0.85, h * 0.16, w * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Subtle inset border
    const pad = 64;
    ctx.strokeStyle = bgImage ? "rgba(255,255,255,0.2)" : palette.ring;
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, pad / 2, pad / 2, w - pad, h - pad, 36);
    ctx.stroke();

    const textColor = bgImage ? "#ffffff" : palette.text;
    const subtextColor = bgImage ? "#e4e4e7" : palette.subtext;
    const contentX = 96;
    const maxTextW = w - contentX * 2;

    // Top handle label
    if (value.handle.trim()) {
      ctx.fillStyle = palette.accent;
      ctx.font = "700 34px system-ui, -apple-system, sans-serif";
      ctx.textBaseline = "top";
      ctx.fillText(value.handle.trim(), contentX, 108);
    }

    // Accent bar
    ctx.fillStyle = palette.accent;
    drawRoundedRect(ctx, contentX, h * 0.28, 120, 12, 6);
    ctx.fill();

    // Headline
    const headlineSize = value.aspect === "story" ? 88 : 80;
    ctx.fillStyle = textColor;
    ctx.font = `800 ${headlineSize}px system-ui, -apple-system, sans-serif`;
    const headlineLines = wrapText(
      ctx,
      value.headline || "Your Bold Post Headline",
      maxTextW,
      4
    );

    let cursorY = h * 0.32;
    const lineHeight = headlineSize * 1.16;
    for (const line of headlineLines) {
      ctx.fillText(line, contentX, cursorY);
      cursorY += lineHeight;
    }

    // Subheadline
    if (value.subheadline.trim()) {
      cursorY += 28;
      ctx.fillStyle = subtextColor;
      ctx.font = "500 40px system-ui, -apple-system, sans-serif";
      const subLines = wrapText(ctx, value.subheadline, maxTextW, 3);
      for (const line of subLines) {
        ctx.fillText(line, contentX, cursorY);
        cursorY += 56;
      }
    }

    // Bottom CTA pill
    if (value.ctaLabel.trim()) {
      const ctaText = value.ctaLabel.trim().toUpperCase();
      ctx.font = "800 34px system-ui, -apple-system, sans-serif";
      const pillW = Math.min(maxTextW, ctx.measureText(ctaText).width + 88);
      const pillH = 88;
      const pillY = h - 190;

      ctx.fillStyle = palette.badgeBg;
      drawRoundedRect(ctx, contentX, pillY, pillW, pillH, 44);
      ctx.fill();

      ctx.fillStyle = palette.badgeText;
      ctx.textBaseline = "middle";
      ctx.fillText(ctaText, contentX + 44, pillY + pillH / 2 + 2);
    }
  }, [aspect, bgImage, palette, value]);

  function handleBgUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => setBgImage(img);
      if (typeof reader.result === "string") {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  }

  function handleDownload() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    const safeName = fileNameBase
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "social-post";
    link.download = `${safeName}-${value.aspect}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* Live Canvas Preview */}
      <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-200 bg-zinc-100 p-4 dark:border-zinc-800 dark:bg-zinc-950">
        <canvas
          ref={canvasRef}
          className="max-h-[460px] w-auto rounded-lg shadow-lg"
        />
        <button
          type="button"
          onClick={handleDownload}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
        >
          <IconDownload />
          <span>Download High-Res PNG ({aspect.w}×{aspect.h})</span>
        </button>
      </div>

      {/* Controls */}
      <div className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Format / Ratio
          </label>
          <select
            value={value.aspect}
            onChange={(e) => onChange({ ...value, aspect: e.target.value as ImageAspect })}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          >
            {Object.entries(ASPECT_SIZES).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Theme
          </label>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(THEME_PALETTES).map(([key, meta]) => {
              const active = value.theme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onChange({ ...value, theme: key as ImageTheme })}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Headline
          </label>
          <input
            type="text"
            value={value.headline}
            onChange={(e) => onChange({ ...value, headline: e.target.value })}
            placeholder="Bold scroll-stopping headline"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Subheadline
          </label>
          <textarea
            rows={2}
            value={value.subheadline}
            onChange={(e) => onChange({ ...value, subheadline: e.target.value })}
            placeholder="Short supporting promise or offer"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              CTA Badge
            </label>
            <input
              type="text"
              value={value.ctaLabel}
              onChange={(e) => onChange({ ...value, ctaLabel: e.target.value })}
              placeholder='Comment "PRICE"'
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Brand Handle
            </label>
            <input
              type="text"
              value={value.handle}
              onChange={(e) => onChange({ ...value, handle: e.target.value })}
              placeholder="@yourbrand"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Background Photo (optional — adds dark overlay)
          </label>
          <div className="flex items-center gap-2">
            <input
              type="file"
              accept="image/*"
              onChange={handleBgUpload}
              className="block w-full text-xs text-zinc-500 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-zinc-800 dark:file:bg-zinc-100 dark:file:text-zinc-900"
            />
            {bgImage && (
              <button
                type="button"
                onClick={() => setBgImage(null)}
                className="shrink-0 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
