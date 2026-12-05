import { useState, useEffect, useRef, useCallback } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Camera, Upload, Keyboard, Sparkles, ArrowLeft, Zap, ZapOff, SwitchCamera } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import CameraPermission from "@/components/scan/CameraPermission";
import ScannerOverlay from "@/components/scan/ScannerOverlay";
import ManualEntry from "@/components/scan/ManualEntry";

type CameraStatus = "loading" | "prompt" | "granted" | "denied";

const hasBarcodeDetector = typeof window !== "undefined" && "BarcodeDetector" in window;

const ScanFood = () => {
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("loading");
  const [showManual, setShowManual] = useState(false);
  const [detected, setDetected] = useState(false);
  const [flashOn, setFlashOn] = useState(false);
  const [cameraError, setCameraError] = useState<string>("");
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [hasFlash, setHasFlash] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanningRef = useRef(false);
  const detectedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const animFrameRef = useRef<number>(0);
  const fallbackTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const permissionStatusRef = useRef<PermissionStatus | null>(null);
  const permissionCheckActiveRef = useRef(true);
  const cameraRequestRef = useRef(0);

  useEffect(() => {
    if (!loading && !user) navigate("/auth");
  }, [user, loading, navigate]);

  useEffect(() => {
    permissionCheckActiveRef.current = true;
    checkCameraPermission();
    return () => {
      permissionCheckActiveRef.current = false;
      if (permissionStatusRef.current) permissionStatusRef.current.onchange = null;
      permissionStatusRef.current = null;
      stopCameraRef.current();
    };
  }, []);

  const checkCameraPermission = async () => {
    try {
      const result = await navigator.permissions.query({ name: "camera" as PermissionName });
      if (!permissionCheckActiveRef.current) return;
      permissionStatusRef.current = result;
      setCameraStatus(result.state === "granted" ? "granted" : result.state === "denied" ? "denied" : "prompt");
      result.onchange = () => {
        setCameraStatus(result.state === "granted" ? "granted" : result.state === "denied" ? "denied" : "prompt");
      };
    } catch {
      setCameraStatus("prompt");
    }
  };

  const requestCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      stream.getTracks().forEach((t) => t.stop());
      setCameraStatus("granted");
    } catch {
      setCameraStatus("denied");
    }
  };

  const stopCamera = useCallback(() => {
    cameraRequestRef.current += 1;
    scanningRef.current = false;
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = 0;
    }
    if (fallbackTimeoutRef.current) {
      clearTimeout(fallbackTimeoutRef.current);
      fallbackTimeoutRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // Ref so cleanup closures always use latest version
  const stopCameraRef = useRef(stopCamera);
  stopCameraRef.current = stopCamera;

  const handleBarcodeDetected = useCallback(async (barcode: string) => {
    setDetected(true);
    stopCamera();
    navigate("/analysis/food", { state: { barcode } });
  }, [navigate, stopCamera]);

  const startFallbackLoop = useCallback(async () => {
    const { Html5Qrcode } = await import("html5-qrcode");
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");

    const detect = async () => {
      if (!scanningRef.current || detectedRef.current || !videoRef.current || !ctx) return;
      const video = videoRef.current;
      if (video.readyState >= 2) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0);
        try {
          canvas.toBlob(async (blob) => {
            if (!blob || detectedRef.current) return;
            try {
              const tempId = "scanify-fallback-temp";
              let el = document.getElementById(tempId);
              if (!el) {
                el = document.createElement("div");
                el.id = tempId;
                el.style.display = "none";
                document.body.appendChild(el);
              }
              const scanner = new Html5Qrcode(tempId);
              try {
                const file = new File([blob], "frame.png", { type: "image/png" });
                const result = await scanner.scanFile(file, false);
                if (result && !detectedRef.current) {
                  detectedRef.current = true;
                  handleBarcodeDetected(result);
                  return;
                }
              } finally {
                scanner.clear();
              }
            } catch { /* expected when no barcode found */ }
            if (scanningRef.current && !detectedRef.current) {
              animFrameRef.current = requestAnimationFrame(detect);
            }
          }, "image/png");
        } catch {
          animFrameRef.current = requestAnimationFrame(detect);
        }
      } else {
        animFrameRef.current = requestAnimationFrame(detect);
      }
    };

    const throttledDetect = () => {
      if (!scanningRef.current || detectedRef.current) return;
      detect();
      fallbackTimeoutRef.current = setTimeout(() => {
        fallbackTimeoutRef.current = null;
        if (scanningRef.current && !detectedRef.current) {
          animFrameRef.current = requestAnimationFrame(throttledDetect);
        }
      }, 200);
    };
    animFrameRef.current = requestAnimationFrame(throttledDetect);
  }, [handleBarcodeDetected]);

  const startDetectionLoop = useCallback(async () => {
    if (!hasBarcodeDetector) {
      startFallbackLoop();
      return;
    }

    const detector = new window.BarcodeDetector({
      formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "codabar", "itf", "qr_code", "data_matrix"],
    });

    const detect = async () => {
      if (!scanningRef.current || detectedRef.current || !videoRef.current) return;
      try {
        const barcodes = await detector.detect(videoRef.current);
        if (barcodes.length > 0 && !detectedRef.current) {
          detectedRef.current = true;
          handleBarcodeDetected(barcodes[0].rawValue);
          return;
        }
      } catch { /* expected */ }
      animFrameRef.current = requestAnimationFrame(detect);
    };
    animFrameRef.current = requestAnimationFrame(detect);
  }, [handleBarcodeDetected, startFallbackLoop]);

  const startCamera = useCallback(async (facing: "environment" | "user") => {
    stopCamera();
    const requestId = ++cameraRequestRef.current;
    setCameraError("");
    try {
      const constraints = {
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      if (cameraRequestRef.current !== requestId) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      if (cameraRequestRef.current !== requestId) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const track = stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities?.();
      setHasFlash(!!capabilities?.torch);
      setFlashOn(false);

      detectedRef.current = false;
      scanningRef.current = true;
      startDetectionLoop();
    } catch (err) {
      console.error("Camera error:", err);
      setCameraError("Could not access camera. Please check permissions and try again.");
      toast.error("Camera access denied. Please enable camera permissions.");
    }
  }, [stopCamera, startDetectionLoop]);

  useEffect(() => {
    if (cameraStatus === "granted") {
      void startCamera(facingMode);
      return () => { stopCameraRef.current(); };
    }
    return () => { stopCameraRef.current(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraStatus, facingMode]);

  const toggleFlash = async () => {
    if (!streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    const newFlash = !flashOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: newFlash }] });
      setFlashOn(newFlash);
    } catch (err) {
      void err;
    }
  };

  const flipCamera = () => {
    const newFacing = facingMode === "environment" ? "user" : "environment";
    setFacingMode(newFacing);
    setFlashOn(false);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check file type and size
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
      return;
    }

    if (file.size > 10 * 1024 * 1024) { // 10MB limit
      toast.error("Please select an image smaller than 10MB");
      return;
    }

    if (hasBarcodeDetector) {
      try {
        const bitmap = await createImageBitmap(file);
        const detector = new window.BarcodeDetector({
          formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "codabar", "itf", "qr_code", "data_matrix"],
        });
        const barcodes = await detector.detect(bitmap);
        if (barcodes.length > 0) {
          handleBarcodeDetected(barcodes[0].rawValue);
          if (fileInputRef.current) fileInputRef.current.value = "";
          return;
        }
      } catch (error) {
        console.error("Barcode detection failed:", error);
        // Continue to fallback
      }
    }

    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode("scanify-upload-temp");
      const result = await scanner.scanFile(file, true);
      scanner.clear();
      handleBarcodeDetected(result);
    } catch (error) {
      console.error("QR code scanning failed:", error);
      setShowManual(true);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleManualSubmit = (input: string) => {
    setShowManual(false);
    handleBarcodeDetected(input);
  };

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  const showPermissionScreen = cameraStatus !== "granted";

  return (
    <div className="fixed inset-0 bg-background text-foreground flex flex-col">
      {showPermissionScreen ? (
        <>
          <div className="safe-top" />
          <header className="px-4 py-3 flex items-center gap-3 z-50">
            <button onClick={() => navigate("/home", { replace: true })} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-muted/50 active:scale-95">
              <ArrowLeft className="w-5 h-5 text-foreground" />
            </button>
            <h1 className="font-display font-bold text-lg text-foreground">Food Scanner</h1>
          </header>
          <CameraPermission
            status={cameraStatus === "denied" ? "denied" : "prompt"}
            onRequest={requestCamera}
            onUpload={() => fileInputRef.current?.click()}
            onManual={() => setShowManual(true)}
          />
        </>
      ) : cameraError ? (
        <>
          <div className="safe-top" />
          <header className="px-4 py-3 flex items-center gap-3 z-50">
            <button onClick={() => navigate("/home", { replace: true })} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-muted/50 active:scale-95">
              <ArrowLeft className="w-5 h-5 text-foreground" />
            </button>
            <h1 className="font-display font-bold text-lg text-foreground">Food Scanner</h1>
          </header>
          <div className="flex-1 flex flex-col items-center justify-center p-6 gap-4">
            <p className="text-sm text-muted-foreground text-center">{cameraError}</p>
            <button onClick={() => startCamera(facingMode)} className="px-5 py-3 rounded-full bg-primary text-primary-foreground text-sm font-semibold active:scale-95 transition-transform">
              Retry Camera
            </button>
            <button onClick={() => fileInputRef.current?.click()} className="px-5 py-3 rounded-full bg-card border border-border text-sm font-semibold active:scale-95 transition-transform">
              Upload Image Instead
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="absolute inset-0 bg-black">
            <video ref={videoRef} className="w-full h-full object-cover" playsInline muted autoPlay />
          </div>

          <ScannerOverlay detected={detected} />

          <div className="relative z-30 safe-top">
            <div className="px-4 py-3 flex items-center justify-between">
              <button onClick={() => navigate("/home", { replace: true })} className="w-10 h-10 rounded-full bg-background/30 backdrop-blur-md flex items-center justify-center active:scale-95">
                <ArrowLeft className="w-5 h-5 text-foreground" />
              </button>

              <div className="flex bg-background/30 backdrop-blur-md rounded-full px-4 py-2">
                <div className="flex items-center gap-1.5 font-display font-bold text-xs text-foreground">
                  <Camera className="w-3.5 h-3.5" />
                  Food Scanner
                </div>
              </div>

              <div className="flex gap-2">
                {hasFlash && (
                  <button
                    onClick={toggleFlash}
                    className={`w-10 h-10 rounded-full backdrop-blur-md flex items-center justify-center active:scale-95 transition-colors ${
                      flashOn ? "bg-primary/80" : "bg-background/30"
                    }`}
                  >
                    {flashOn ? <Zap className="w-5 h-5 text-primary-foreground" /> : <ZapOff className="w-5 h-5 text-foreground" />}
                  </button>
                )}
                <button onClick={flipCamera} className="w-10 h-10 rounded-full bg-background/30 backdrop-blur-md flex items-center justify-center active:scale-95">
                  <SwitchCamera className="w-5 h-5 text-foreground" />
                </button>
              </div>
            </div>
          </div>

          <div className="absolute bottom-0 left-0 right-0 z-30 p-5 pb-8 bg-gradient-to-t from-background/90 via-background/50 to-transparent">
            <div className="flex items-center justify-center gap-3 mb-4">
              <motion.div
                animate={detected ? { scale: [1, 1.3, 1] } : { rotate: 360 }}
                transition={detected ? { duration: 0.5 } : { duration: 2, repeat: Infinity, ease: "linear" }}
              >
                <Sparkles className={`w-5 h-5 ${detected ? "text-accent" : "text-primary"}`} />
              </motion.div>
              <p className="text-sm font-semibold text-foreground">
                {detected ? "Barcode detected! Analyzing..." : "Scanning for food barcodes..."}
              </p>
            </div>

            <div className="flex gap-3 justify-center">
              <motion.button whileTap={{ scale: 0.95 }} onClick={() => fileInputRef.current?.click()} className="flex items-center gap-2 px-5 py-3 rounded-full bg-card/80 backdrop-blur-md border border-border/50 text-sm font-semibold text-foreground active:scale-95 transition-transform">
                <Upload className="w-4 h-4" />
                Upload
              </motion.button>
              <motion.button whileTap={{ scale: 0.95 }} onClick={() => setShowManual(true)} className="flex items-center gap-2 px-5 py-3 rounded-full bg-card/80 backdrop-blur-md border border-border/50 text-sm font-semibold text-foreground active:scale-95 transition-transform">
                <Keyboard className="w-4 h-4" />
                Manual
              </motion.button>
            </div>
          </div>
        </>
      )}

      <input ref={fileInputRef} type="file" accept="image/*" capture="environment" onChange={handleImageUpload} className="hidden" />
      <div id="scanify-upload-temp" className="hidden" />

      <AnimatePresence>
        {showManual && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowManual(false)} className="fixed inset-0 bg-background/60 backdrop-blur-sm z-40" />
            <ManualEntry onSubmit={handleManualSubmit} onClose={() => setShowManual(false)} />
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ScanFood;
