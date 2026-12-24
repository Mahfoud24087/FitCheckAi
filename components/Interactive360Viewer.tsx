"use client";

import { useEffect, useRef, useState } from "react";
import { Play, Pause, Rotate3d, RotateCcw, MoveHorizontal } from "lucide-react";
import type { TryOnSlotResult } from "@/lib/types";

interface Interactive360ViewerProps {
  result: TryOnSlotResult;
}

export function Interactive360Viewer({ result }: Interactive360ViewerProps) {
  const angles = result.angleResults && result.angleResults.length >= 2 ? result.angleResults : [];
  const isMultiAngle = angles.length >= 2;

  // Multi-angle continuous degree (0..360)
  const [rotationDeg, setRotationDeg] = useState(0);
  // Single-photo 3D tilt (rx, ry in degrees)
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [autoSpin, setAutoSpin] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; deg: number; rx: number; ry: number } | null>(
    null
  );

  // Smooth auto-rotate / auto-orbit animation
  useEffect(() => {
    if (!autoSpin) return;
    let rafId = 0;
    let last = performance.now();
    let phase = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (isMultiAngle) {
        setRotationDeg((prev) => (prev + dt * 55) % 360);
      } else {
        phase += dt * 1.8;
        setTilt({
          ry: Math.sin(phase) * 18,
          rx: Math.cos(phase * 0.7) * 7,
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [autoSpin, isMultiAngle]);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    setAutoSpin(false);
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      deg: rotationDeg,
      rx: tilt.rx,
      ry: tilt.ry,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;

    if (isMultiAngle) {
      const next = (dragStartRef.current.deg + dx * 0.75) % 360;
      setRotationDeg(next < 0 ? next + 360 : next);
    } else {
      const ry = Math.max(-24, Math.min(24, dragStartRef.current.ry + dx * 0.16));
      const rx = Math.max(-14, Math.min(14, dragStartRef.current.rx - dy * 0.12));
      setTilt({ rx, ry });
    }
  }

  function handlePointerUp() {
    setIsDragging(false);
    dragStartRef.current = null;
  }

  // Compute active angle index & smooth crossfade weights for Multi-Angle 360°
  const count = angles.length;
  const normalized = ((rotationDeg % 360) + 360) % 360;
  const stepDeg = count > 0 ? 360 / count : 360;
  const exactPos = count > 0 ? normalized / stepDeg : 0;
  const idxA = count > 0 ? Math.floor(exactPos) % count : 0;
  const idxB = count > 0 ? (idxA + 1) % count : 0;
  const blend = exactPos - Math.floor(exactPos);
  // Subtle 3D wobble between frames so the turntable feels dimensional
  const subtleYaw = isMultiAngle ? Math.sin(blend * Math.PI) * 9 * (blend < 0.5 ? 1 : -1) : tilt.ry;
  const subtlePitch = isMultiAngle ? 0 : tilt.rx;

  const activeAngleLabel = isMultiAngle
    ? angles[blend > 0.5 ? idxB : idxA]?.label ?? "Front 0°"
    : `3D Tilt (${Math.round(tilt.ry)}°)`;

  const lightX = 50 + (subtleYaw / 24) * 35;
  const lightY = 35 - (subtlePitch / 14) * 25;

  return (
    <div className="mx-auto w-full max-w-md space-y-3">
      {/* Interactive 3D Stage */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative select-none touch-none rounded-2xl border border-violet-200 bg-gradient-to-b from-violet-50/60 via-white to-gray-100 p-4 cursor-grab active:cursor-grabbing"
        style={{ perspective: "1100px" }}
      >
        <div
          className="relative mx-auto aspect-[3/4] w-full overflow-hidden rounded-2xl border border-gray-200 bg-gray-100 shadow-lg transition-transform duration-75"
          style={{
            transform: `rotateY(${subtleYaw.toFixed(2)}deg) rotateX(${subtlePitch.toFixed(2)}deg)`,
            transformStyle: "preserve-3d",
          }}
        >
          {isMultiAngle ? (
            <>
              <img
                src={angles[idxA].resultUrl}
                alt={angles[idxA].label}
                draggable={false}
                className="absolute inset-0 h-full w-full object-cover object-top"
              />
              <img
                src={angles[idxB].resultUrl}
                alt={angles[idxB].label}
                draggable={false}
                className="absolute inset-0 h-full w-full object-cover object-top"
                style={{ opacity: blend }}
              />
            </>
          ) : (
            <img
              src={result.resultUrl}
              alt={`3D view of Outfit ${result.slotId}`}
              draggable={false}
              className="h-full w-full object-cover object-top"
            />
          )}

          {/* Subtle Studio Specular Light Overlay */}
          <div
            className="pointer-events-none absolute inset-0 transition-opacity duration-150"
            style={{
              background: `radial-gradient(circle at ${lightX}% ${lightY}%, rgba(255,255,255,0.22), transparent 60%)`,
            }}
          />

          {/* Top Badges */}
          <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
              <Rotate3d className="h-3.5 w-3.5 text-violet-300" />
              {activeAngleLabel}
            </span>
          </div>

          <div className="pointer-events-none absolute right-3 top-3">
            <span className="rounded-full bg-[#6D28D9]/90 px-2.5 py-1 text-[10px] font-bold text-white">
              {isMultiAngle ? `${Math.round(normalized)}°` : "3D Mode"}
            </span>
          </div>

          {/* Drag Hint Pill */}
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
              <MoveHorizontal className="h-3.5 w-3.5" />
              {isMultiAngle ? "Drag left or right to rotate 360°" : "Drag to tilt in 3D space"}
            </span>
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-3 space-y-2.5">
        {isMultiAngle && (
          <>
            <input
              type="range"
              min={0}
              max={360}
              value={Math.round(normalized)}
              onChange={(e) => {
                setAutoSpin(false);
                setRotationDeg(Number(e.target.value));
              }}
              aria-label="360 degree rotation slider"
              className="w-full accent-[#6D28D9]"
            />
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {angles.map((ang, i) => {
                const targetDeg = Math.round(i * stepDeg);
                const isCurrent = (blend > 0.5 ? idxB : idxA) === i;
                return (
                  <button
                    key={ang.angle}
                    type="button"
                    onClick={() => {
                      setAutoSpin(false);
                      setRotationDeg(targetDeg);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      isCurrent
                        ? "bg-[#6D28D9] text-white"
                        : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
                    }`}
                  >
                    {ang.label}
                  </button>
                );
              })}
            </div>
          </>
        )}

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setAutoSpin((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-700"
          >
            {autoSpin ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>
              {autoSpin
                ? "Pause"
                : isMultiAngle
                ? "Auto-Rotate 360°"
                : "Auto-Orbit 3D"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAutoSpin(false);
              setRotationDeg(0);
              setTilt({ rx: 0, ry: 0 });
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>

        {!isMultiAngle && (
          <p className="text-center text-[11px] text-gray-500">
            Want full Front / Right / Left rotation? Switch Step 1 to{" "}
            <strong className="text-[#6D28D9]">360° Multi-Angle</strong> and upload 2–3 angles.
          </p>
        )}
      </div>
    </div>
  );
}
