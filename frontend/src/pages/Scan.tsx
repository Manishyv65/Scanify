import { useState, useEffect, useRef, useCallback } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Camera, Pill, Upload, Keyboard, Sparkles, ArrowLeft, Zap, ZapOff, SwitchCamera, Type } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { scanStorage, type ScanRecord } from "@/lib/scanStorage";
import type { ScanQuotaSnapshot } from "@/lib/backendApi";
import CameraPermission from "@/components/scan/CameraPermission";
import ScannerOverlay from "@/components/scan/ScannerOverlay";
import ManualEntry from "@/components/scan/ManualEntry";


type CameraStatus = "loading" | "prompt" | "granted" | "denied";

const hasBarcodeDetector = typeof window !== "undefined" && "BarcodeDetector" in window;

const Scan = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, loading } = useAuth();

  const modeParam = searchParams.get("mode");
  const [mode, setMode] = useState<"food" | "medicine">(modeParam === "medicine" ? "medicine" : "food");
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("loading");
  const [showManual, setShowManual] = useState(false);
  const [detected, setDetected] = useState(false);
  const [flashOn, setFlashOn] = useState(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [hasFlash, setHasFlash] = useState(false);
  const [ocrStatus, setOcrStatus] = useState<string>("");
  const [cameraError, setCameraError] = useState<string>("");
  const [quota, setQuota] = useState<ScanQuotaSnapshot | null>(null);
  const [quotaLoading, setQuotaLoading] = useState(true);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanningRef = useRef(false);
  const detectedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const animFrameRef = useRef<number>(0);
  const fallbackTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ocrIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const permissionStatusRef = useRef<PermissionStatus | null>(null);
  const permissionCheckActiveRef = useRef(true);
  const cameraRequestRef = useRef(0);
  const handleBarcodeDetectedRef = useRef<(barcode: string) => void>(() => undefined);
  const startDetectionLoopRef = useRef<(() => void) | null>(null);
  const startMedicineOCRLoopRef = useRef<(() => void) | null>(null);
  // Tracks whether we've already surfaced a detection-loop error to the
  // console for the current camera session, so a persistent per-frame
  // failure doesn't go completely silent (previously an empty catch block)
  // while also not spamming the console ~60 times/sec.
  const detectErrorLoggedRef = useRef(false);

  useEffect(() => {
    if (modeParam === "medicine" || modeParam === "food") setMode(modeParam);
  }, [modeParam]);

  useEffect(() => {
    if (!loading && !user) navigate("/auth");
  }, [user, loading, navigate]);

  useEffect(() => {
    if (!user) return;
    let mounted = true;
    void (async () => {
      try {
        const snapshot = await scanStorage.getScanQuota();
        if (mounted) setQuota(snapshot);
      } finally {
        if (mounted) setQuotaLoading(false);
      }
    })();
    const stop = scanStorage.subscribeScanQuota((snapshot) => {
      setQuota(snapshot);
      setQuotaLoading(false);
    });
    return () => {
      mounted = false;
      stop();
    };
  }, [user]);

  const limitReached =
    !quotaLoading &&
    quota != null &&
    quota.subscriptionStatus !== "pro" &&
    (quota.remainingScans ?? 0) <= 0;

  useEffect(() => {
    permissionCheckActiveRef.current = true;
    checkCameraPermission();
    return () => {
      permissionCheckActiveRef.current = false;
      if (permissionStatusRef.current) permissionStatusRef.current.onchange = null;
      permissionStatusRef.current = null;
      stopCamera();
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
    if (limitReached) return;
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
    if (ocrIntervalRef.current) {
      clearInterval(ocrIntervalRef.current);
      ocrIntervalRef.current = null;
    }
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

  const startCamera = useCallback(async (facing: "environment" | "user") => {
    stopCamera();
    const requestId = ++cameraRequestRef.current;
    setCameraError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });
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
      detectErrorLoggedRef.current = false;

      if (mode === "medicine") {
        startMedicineOCRLoopRef.current?.();
      } else {
        startDetectionLoopRef.current?.();
      }
    } catch (err) {
      void err; // camera error handled by UI
      setCameraError("Could not access camera. Please check permissions and try again.");
    }
  }, [mode]);

  // Barcode detection loop for food mode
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
          handleBarcodeDetectedRef.current(barcodes[0].rawValue);
          return;
        }
      } catch (err) {
        // Keep retrying per-frame (a single glitch is normal at this
        // frame rate), but surface the first failure so a persistent
        // problem isn't completely invisible.
        if (!detectErrorLoggedRef.current) {
          detectErrorLoggedRef.current = true;
          console.error("[Scan] Barcode detection error:", err);
        }
      }
      animFrameRef.current = requestAnimationFrame(detect);
    };
    animFrameRef.current = requestAnimationFrame(detect);
  }, []);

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
                  handleBarcodeDetectedRef.current(result);
                  return;
                }
              } finally {
                scanner.clear();
              }
            } catch (err) {
              if (!detectErrorLoggedRef.current) {
                detectErrorLoggedRef.current = true;
                console.error("[Scan] Fallback barcode detection error:", err);
              }
            }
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
  }, []);

  // OCR loop for medicine mode - scans every 3 seconds
  const startMedicineOCRLoop = useCallback(() => {
    setOcrStatus("Scanning label text...");
    let isProcessing = false;

    const runOCR = async () => {
      if (!scanningRef.current || detectedRef.current || isProcessing || !videoRef.current) return;
      if (videoRef.current.readyState < 2) return;

      isProcessing = true;
      setOcrStatus("Reading medicine label...");

      try {
        const { quickScanFrame } = await import("@/lib/ocrUtils");
        const result = await quickScanFrame(videoRef.current);

        if (result && result.medicineName && !detectedRef.current) {
          detectedRef.current = true;
          setDetected(true);
          stopCamera();
          setOcrStatus(`Found: ${result.medicineName}`);

          requestAnimationFrame(() => {
            navigate("/analysis/medicine", {
              state: {
                medicineName: result.medicineName,
                ocrCandidates: result.allCandidates,
                ocrRawText: result.rawText,
              },
            });
          });
          return;
        }

        if (result?.allCandidates?.length) {
          setOcrStatus(`Detecting: ${result.allCandidates[0]}...`);
        } else {
          setOcrStatus("Scanning label text...");
        }
      } catch (err) {
        void err;
        setOcrStatus("Scanning label text...");
      }

      isProcessing = false;
    };

    // Run OCR immediately, then keep a steady interval for responsive detection.
    void runOCR();
    ocrIntervalRef.current = setInterval(runOCR, 1800);
  }, [navigate, stopCamera]);

  // Start camera when permission granted
  useEffect(() => {
    if (cameraStatus === "granted" && !limitReached) {
      void startCamera(facingMode);
      return () => { stopCamera(); };
    }
    return () => { stopCamera(); };
  }, [cameraStatus, facingMode, mode, limitReached]);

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

  const handleBarcodeDetected = async (barcode: string) => {
    if (limitReached) {
      navigate("/pro");
      return;
    }
    setDetected(true);
    stopCamera();

    if (mode === "food") {
      requestAnimationFrame(() => {
        navigate("/analysis/food", { state: { barcode } });
      });
    } else {
      requestAnimationFrame(() => {
        navigate("/analysis/medicine", { state: { barcode, medicineName: barcode } });
      });
    }
  };

  handleBarcodeDetectedRef.current = handleBarcodeDetected;
  startDetectionLoopRef.current = startDetectionLoop;
  startMedicineOCRLoopRef.current = startMedicineOCRLoop;

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (limitReached) {
      navigate("/pro");
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    if (mode === "medicine") {
      // For medicine: use OCR on the uploaded image
      await handleMedicineImageOCR(file);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    // Food mode: try barcode detection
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
      } catch (err) {
        // Native detector failed on this upload; fall through to the
        // Html5Qrcode fallback below instead of failing the whole upload.
        console.error("[Scan] Uploaded-image barcode detection error:", err);
      }
    }

    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode("scanify-upload-temp");
      const result = await scanner.scanFile(file, true);
      scanner.clear();
      handleBarcodeDetected(result);
    } catch {
      setShowManual(true);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleMedicineImageOCR = async (file: File) => {
    setOcrStatus("Analyzing uploaded image...");
    setDetected(false);

    try {
      const bitmap = await createImageBitmap(file);
      const { recognizeText } = await import("@/lib/ocrUtils");
      const result = await recognizeText(bitmap, (p) => {
        setOcrStatus(`Reading text: ${Math.round(p * 100)}%`);
      });

      if (result.medicineName) {
        setDetected(true);
        setOcrStatus(`Found: ${result.medicineName}`);
        requestAnimationFrame(() => {
          navigate("/analysis/medicine", {
            state: {
              medicineName: result.medicineName,
              ocrCandidates: result.allCandidates,
              ocrRawText: result.rawText,
            },
          });
        });
      } else {
        setOcrStatus("Could not detect medicine name. Try manual entry.");
        setShowManual(true);
      }
    } catch (err) {
      void err;
      setOcrStatus("OCR failed. Try manual entry.");
      setShowManual(true);
    }
  };

  const handleManualSubmit = (input: string) => {
    if (limitReached) {
      setShowManual(false);
      navigate("/pro");
      return;
    }
    setShowManual(false);
    if (mode === "medicine") {
      // For medicine manual entry: treat as medicine name, not barcode
      setDetected(true);
      navigate("/analysis/medicine", { state: { medicineName: input, barcode: input } });
    } else {
      handleBarcodeDetected(input);
    }
  };

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  const showPermissionScreen = cameraStatus !== "granted";
  const isMedicineMode = mode === "medicine";

  return (
    <div className="fixed inset-0 bg-background text-foreground flex flex-col">
      {showPermissionScreen ? (
        <>
          <div className="safe-top" />
          <header className="px-4 py-3 flex items-center gap-3 z-50">
            <button onClick={() => navigate("/home")} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-muted/50 active:scale-95">
              <ArrowLeft className="w-5 h-5 text-foreground" />
            </button>
            <h1 className="font-display font-bold text-lg text-foreground">Scanner</h1>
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
            <button onClick={() => navigate("/home")} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-muted/50 active:scale-95">
              <ArrowLeft className="w-5 h-5 text-foreground" />
            </button>
            <h1 className="font-display font-bold text-lg text-foreground">Scanner</h1>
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
          {/* Full-screen camera video */}
          <div className="absolute inset-0 bg-black">
            <video
              ref={videoRef}
              className="w-full h-full object-cover"
              playsInline
              muted
              autoPlay
            />
          </div>

          {/* Overlay */}
          <ScannerOverlay detected={detected} />

          {/* Top Bar */}
          <div className="relative z-30 safe-top">
            <div className="px-4 py-3 flex items-center justify-between">
              <button onClick={() => navigate("/home", { replace: true })} className="w-10 h-10 rounded-full bg-background/30 backdrop-blur-md flex items-center justify-center active:scale-95">
                <ArrowLeft className="w-5 h-5 text-foreground" />
              </button>

              {/* Mode Toggle */}
              <div className="flex bg-background/30 backdrop-blur-md rounded-full p-1 gap-0.5">
                {(["food", "medicine"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => {
                      setMode(m);
                      setDetected(false);
                      detectedRef.current = false;
                      setOcrStatus("");
                      navigate(`/scan?mode=${m}`, { replace: true });
                    }}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-full font-display font-bold text-xs transition-all active:scale-95 ${
                      mode === m ? "gradient-primary text-primary-foreground" : "text-foreground/70"
                    }`}
                  >
                    {m === "food" ? <Camera className="w-3.5 h-3.5" /> : <Pill className="w-3.5 h-3.5" />}
                    {m === "food" ? "Food" : "Medicine"}
                  </button>
                ))}
              </div>

              {/* Flash & Flip buttons */}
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
                <button
                  onClick={flipCamera}
                  className="w-10 h-10 rounded-full bg-background/30 backdrop-blur-md flex items-center justify-center active:scale-95"
                >
                  <SwitchCamera className="w-5 h-5 text-foreground" />
                </button>
              </div>
            </div>
            <div className="px-4 pb-2">
              {quotaLoading ? (
                <p className="text-[11px] text-foreground/70">Checking scan quota...</p>
              ) : quota?.subscriptionStatus === "pro" ? (
                <p className="text-[11px] text-green-300">Pro active: unlimited scans this month.</p>
              ) : (
                <p className={`text-[11px] ${limitReached ? "text-red-300" : "text-amber-200"}`}>
                  {limitReached
                    ? "Monthly free scan limit reached. Upgrade to Pro to continue."
                    : `${quota?.remainingScans ?? 0} scans left this month.`}
                </p>
              )}
            </div>
          </div>

          {/* Bottom Controls */}
          <div className="absolute bottom-0 left-0 right-0 z-30 p-5 pb-8 bg-gradient-to-t from-background/90 via-background/50 to-transparent">
            <div className="flex items-center justify-center gap-3 mb-4">
              <motion.div
                animate={detected ? { scale: [1, 1.3, 1] } : { rotate: 360 }}
                transition={detected ? { duration: 0.5 } : { duration: 2, repeat: Infinity, ease: "linear" }}
              >
                <Sparkles className={`w-5 h-5 ${detected ? "text-accent" : "text-primary"}`} />
              </motion.div>
              <p className="text-sm font-semibold text-foreground">
                {detected
                  ? (isMedicineMode ? ocrStatus || "Medicine detected! Analyzing..." : "Barcode detected! Analyzing...")
                  : isMedicineMode
                    ? (ocrStatus || "Point camera at medicine label...")
                    : "Scanning for food barcodes..."
                }
              </p>
            </div>

            <div className="flex gap-3 justify-center">
              {[
                { icon: <Upload className="w-4 h-4" />, label: isMedicineMode ? "Upload Label" : "Upload", action: () => (limitReached ? navigate("/pro") : fileInputRef.current?.click()) },
                { icon: isMedicineMode ? <Type className="w-4 h-4" /> : <Keyboard className="w-4 h-4" />, label: isMedicineMode ? "Type Name" : "Manual", action: () => (limitReached ? navigate("/pro") : setShowManual(true)) },
              ].map((chip) => (
                <motion.button
                  key={chip.label}
                  whileTap={{ scale: 0.95 }}
                  onClick={chip.action}
                  disabled={limitReached}
                  className="flex items-center gap-2 px-5 py-3 rounded-full bg-card/80 backdrop-blur-md border border-border/50 text-sm font-semibold text-foreground active:scale-95 transition-transform"
                >
                  {chip.icon}
                  {chip.label}
                </motion.button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Hidden inputs */}
      <input ref={fileInputRef} type="file" accept="image/*" capture="environment" onChange={handleImageUpload} className="hidden" />
      <div id="scanify-upload-temp" className="hidden" />

      {/* Manual Entry */}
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

export default Scan;
