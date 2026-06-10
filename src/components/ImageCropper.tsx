import { useState, useRef, useEffect } from "react";

interface CropArea {
  x: number;
  y: number;
  w: number;
  h: number;
}

export default function ImageCropper({
  imageUrl,
  aspectRatio,
  onCrop,
  onCancel,
}: {
  imageUrl: string;
  aspectRatio?: number;
  onCrop: (croppedDataUrl: string) => void;
  onCancel: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [crop, setCrop] = useState<CropArea | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [imgLoaded, setImgLoaded] = useState(false);
  const [displaySize, setDisplaySize] = useState({ w: 0, h: 0 });
  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
      setImgLoaded(true);
    };
    img.src = imageUrl;
  }, [imageUrl]);

  useEffect(() => {
    if (!imgLoaded || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setDisplaySize({ w: rect.width, h: rect.height });
    setCrop({ x: 10, y: 10, w: rect.width - 20, h: (rect.width - 20) / (aspectRatio || 1) });
  }, [imgLoaded, aspectRatio]);

  const getContainerPos = (clientX: number, clientY: number) => {
    const rect = containerRef.current!.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const handleMouseDown = (e: any) => {
    const pos = getContainerPos(e.clientX, e.clientY);
    setIsDragging(true);
    setDragStart(pos);
    setCrop({ x: pos.x, y: pos.y, w: 0, h: 0 });
  };

  const handleMouseMove = (e: any) => {
    if (!isDragging || !crop) return;
    const pos = getContainerPos(e.clientX, e.clientY);
    let w = pos.x - dragStart.x;
    let h = pos.y - dragStart.y;
    if (aspectRatio) {
      h = w / aspectRatio;
      if (pos.y < dragStart.y) h = -Math.abs(w / aspectRatio);
    }
    setCrop({
      x: w >= 0 ? dragStart.x : pos.x,
      y: h >= 0 ? dragStart.y : pos.y,
      w: Math.abs(w),
      h: Math.abs(h),
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleCropConfirm = () => {
    if (!crop || crop.w < 5 || crop.h < 5 || !imgRef.current) return;
    const scaleX = naturalSize.w / displaySize.w;
    const scaleY = naturalSize.h / displaySize.h;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    canvas.width = crop.w * scaleX;
    canvas.height = crop.h * scaleY;
    ctx.drawImage(
      imgRef.current,
      crop.x * scaleX, crop.y * scaleY, canvas.width, canvas.height,
      0, 0, canvas.width, canvas.height
    );
    onCrop(canvas.toDataURL("image/jpeg", 0.9));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onCancel}>
      <div className="bg-white rounded-sm p-4 max-w-2xl w-full mx-4" onClick={(e) => e.stopPropagation()}>
        <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-500 mb-3">
          Crop Image{aspectRatio ? ` (${aspectRatio}:1 aspect ratio)` : ""}
        </div>
        {imgLoaded ? (
          <>
            <div
              ref={containerRef}
              className="relative overflow-hidden bg-black/5 border border-gray-200 rounded-sm"
              style={{ maxHeight: "60vh", cursor: isDragging ? "crosshair" : "crosshair" }}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
            >
              <img
                ref={imgRef}
                src={imageUrl}
                alt="Crop preview"
                className="w-full h-auto block select-none pointer-events-none"
                draggable={false}
              />
              {crop && crop.w > 0 && crop.h > 0 && (
                <div
                  className="absolute border-2 border-blue-500 bg-blue-200/20"
                  style={{ left: crop.x, top: crop.y, width: crop.w, height: crop.h, pointerEvents: "none" }}
                />
              )}
            </div>
            <div className="flex gap-2 justify-end mt-3">
              <button
                type="button"
                onClick={onCancel}
                className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded text-[10px] font-mono font-bold cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCropConfirm}
                disabled={!crop || crop.w < 5 || crop.h < 5}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-[10px] font-mono font-bold cursor-pointer transition-colors disabled:bg-gray-300"
              >
                Apply Crop
              </button>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-center h-48 text-gray-400 text-xs font-mono">Loading image...</div>
        )}
      </div>
    </div>
  );
}
