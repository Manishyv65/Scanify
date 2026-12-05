import { useState, useEffect, useRef, useCallback } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Pill, Upload, Type, Sparkles, ArrowLeft, Zap, ZapOff, SwitchCamera } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { lookupMedicine } from "@/lib/medicineApi";
import { recognizeText } from "@/lib/ocrUtils";
import { toast } from "sonner";
import CameraPermission from "@/components/scan/CameraPermission";
import ScannerOverlay from "@/components/scan/ScannerOverlay";
import ManualEntry from "@/components/scan/ManualEntry";

type CameraStatus = "loading" | "prompt" | "granted" | "denied";

const hasBarcodeDetector = typeof window !== "undefined" && "BarcodeDetector" in window;

const OCR_CONFIDENCE_THRESHOLD = 55;
const BARCODE_INITIAL_TIMEOUT = 5000;
const BARCODE_MISS_THRESHOLD = 15;
const OCR_MAX_FAILURES = 5;
const OCR_SCAN_DELAY = 3000;

const ScanMedicine = () => {
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("loading");
  const [showManual, setShowManual] = useState(false);
  const [detected, setDetected] = useState(false);
  const [flashOn, setFlashOn] = useState(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [hasFlash, setHasFlash] = useState(false);
  const [barcodeStatus, setBarcodeStatus] = useState<string>("");
  const [ocrStatus, setOcrStatus] = useState<string>("");
  const [scanPhase, setScanPhase] = useState<"barcode" | "ocr">("barcode");
  const [cameraError, setCameraError] = useState<string>("");

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanningRef = useRef(false);
  const detectedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const animFrameRef = useRef<number>(0);
  const ocrTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const barcodeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const barcodeMissCountRef = useRef(0);
  const ocrFailCountRef = useRef(0);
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

  const clearOcrTimeout = useCallback(() => {
    if (ocrTimeoutRef.current) {
      clearTimeout(ocrTimeoutRef.current);
      ocrTimeoutRef.current = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    cameraRequestRef.current += 1;
    scanningRef.current = false;
    clearOcrTimeout();
    if (barcodeTimeoutRef.current) {
      clearTimeout(barcodeTimeoutRef.current);
      barcodeTimeoutRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, [clearOcrTimeout]);

  // Keep a ref to the latest stopCamera so cleanup closures always call the newest version
  const stopCameraRef = useRef(stopCamera);
  stopCameraRef.current = stopCamera;

  /** Handle barcode: look up actual medicine name via API, fallback to barcode string */
  const handleBarcodeDetected = useCallback(async (barcode: string) => {
    setDetected(true);
    stopCamera();
    setBarcodeStatus("Looking up medicine...");

    try {
      const result = await lookupMedicine(barcode);

      if (result.found && result.name && result.name !== "Unknown Product") {
        setBarcodeStatus(`Found: ${result.name}`);
        navigate("/analysis/medicine", {
          state: { barcode, medicineName: result.name },
        });
        return;
      }
    } catch (err) {
      void err;
    }

    setBarcodeStatus("Using barcode for lookup...");
    navigate("/analysis/medicine", { state: { barcode, medicineName: barcode } });
  }, [navigate, stopCamera]);

  /** Controlled recursive OCR loop */
  const startMedicineOCRLoop = useCallback(() => {
    setOcrStatus("Scanning label text...");

    const runOCR = async () => {
      if (!scanningRef.current || detectedRef.current || !videoRef.current) return;
      if (videoRef.current.readyState < 2) {
        ocrTimeoutRef.current = setTimeout(runOCR, 500);
        return;
      }

      setOcrStatus("Reading medicine label...");

      try {
        const { quickScanFrame } = await import("@/lib/ocrUtils");
        const result = await quickScanFrame(videoRef.current);

        if (detectedRef.current) return;

        if (
          result &&
          result.medicineName &&
          result.confidence >= OCR_CONFIDENCE_THRESHOLD &&
          result.medicineName.length >= 3
        ) {
          detectedRef.current = true;
          setDetected(true);
          stopCamera();
          setOcrStatus(`Found: ${result.medicineName}`);

          navigate("/analysis/medicine", {
            state: {
              medicineName: result.medicineName,
              ocrCandidates: result.allCandidates,
              ocrRawText: result.rawText,
            },
          });
          return;
        }

        if (result?.allCandidates?.length) {
          ocrFailCountRef.current = 0;
          setOcrStatus(`Detecting: ${result.allCandidates[0]}...`);
        } else {
          ocrFailCountRef.current++;
          if (ocrFailCountRef.current >= OCR_MAX_FAILURES) {
            setOcrStatus("Unable to detect medicine. Try manual entry or upload.");
            return;
          }
          setOcrStatus("Scanning label text...");
        }
      } catch (err) {
        void err;
        ocrFailCountRef.current++;
        if (ocrFailCountRef.current >= OCR_MAX_FAILURES) {
          setOcrStatus("Detection failed. Try manual entry or upload.");
          return;
        }
        setOcrStatus("Retrying scan...");
      }

      if (scanningRef.current && !detectedRef.current) {
        ocrTimeoutRef.current = setTimeout(runOCR, OCR_SCAN_DELAY);
      }
    };

    ocrTimeoutRef.current = setTimeout(runOCR, 1000);
  }, [navigate, stopCamera]);

  /** Switch from barcode phase to OCR phase */
  const switchToOCR = useCallback(() => {
    if (detectedRef.current || !scanningRef.current) return;
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = 0;
    }
    if (barcodeTimeoutRef.current) {
      clearTimeout(barcodeTimeoutRef.current);
      barcodeTimeoutRef.current = null;
    }
    setScanPhase("ocr");
    setBarcodeStatus("");
    ocrFailCountRef.current = 0;
    startMedicineOCRLoop();
  }, [startMedicineOCRLoop]);

  const startBarcodeDetection = useCallback(async () => {
    if (!hasBarcodeDetector) {
      switchToOCR();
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
          barcodeMissCountRef.current = 0;
          if (barcodeTimeoutRef.current) {
            clearTimeout(barcodeTimeoutRef.current);
            barcodeTimeoutRef.current = null;
          }
          handleBarcodeDetected(barcodes[0].rawValue);
          return;
        }
        barcodeMissCountRef.current++;
        if (barcodeMissCountRef.current >= BARCODE_MISS_THRESHOLD) {
          switchToOCR();
          return;
        }
      } catch { /* ignore detection errors */ }
      animFrameRef.current = requestAnimationFrame(detect);
    };
    animFrameRef.current = requestAnimationFrame(detect);
  }, [switchToOCR, handleBarcodeDetected]);

  const startBarcodeWithFallback = useCallback(() => {
    startBarcodeDetection();
    barcodeTimeoutRef.current = setTimeout(() => {
      if (!detectedRef.current && scanningRef.current) {
        switchToOCR();
      }
    }, BARCODE_INITIAL_TIMEOUT);
  }, [startBarcodeDetection, switchToOCR]);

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
      barcodeMissCountRef.current = 0;
      ocrFailCountRef.current = 0;

      setScanPhase("barcode");
      setBarcodeStatus("Scanning barcode...");
      setOcrStatus("");
      startBarcodeWithFallback();
    } catch (err) {
      console.error("Camera error:", err);
      setCameraError("Could not access camera. Please check permissions and try again.");
      toast.error("Camera access denied. Please enable camera permissions.");
    }
  }, [stopCamera, startBarcodeWithFallback]);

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

    await handleMedicineImageOCR(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleMedicineImageOCR = async (file: File) => {
    setOcrStatus("Analyzing uploaded image...");
    setDetected(false);

    try {
      const bitmap = await createImageBitmap(file);
      const result = await recognizeText(bitmap, (p) => {
        setOcrStatus(`Reading text: ${Math.round(p * 100)}%`);
      });

      if (result.medicineName && result.confidence >= OCR_CONFIDENCE_THRESHOLD) {
        setDetected(true);
        setOcrStatus(`Found: ${result.medicineName}`);
        navigate("/analysis/medicine", {
          state: {
            medicineName: result.medicineName,
            ocrCandidates: result.allCandidates,
            ocrRawText: result.rawText,
          },
        });
      } else {
        setOcrStatus("Could not detect medicine name. Try manual entry.");
        setShowManual(true);
      }
    } catch (err) {
      console.error("OCR failed:", err);
      setOcrStatus("OCR failed. Try manual entry.");
      setShowManual(true);
    }
  };

  const handleManualSubmit = (input: string) => {
    setShowManual(false);
    setDetected(true);
    navigate("/analysis/medicine", { state: { medicineName: input, barcode: input } });
  };

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  const showPermissionScreen = cameraStatus !== "granted";
  const displayStatus = scanPhase === "barcode" ? barcodeStatus : ocrStatus;

  return (
    <div className="fixed inset-0 bg-background text-foreground flex flex-col">
      {showPermissionScreen ? (
        <>
          <div className="safe-top" />
          <header className="px-4 py-3 flex items-center gap-3 z-50">
            <button onClick={() => navigate("/home", { replace: true })} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-muted/50 active:scale-95">
              <ArrowLeft className="w-5 h-5 text-foreground" />
            </button>
            <h1 className="font-display font-bold text-lg text-foreground">Medicine Scanner</h1>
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
            <h1 className="font-display font-bold text-lg text-foreground">Medicine Scanner</h1>
          </header>
          <div className="flex-1 flex flex-col items-center justify-center p-6 gap-4">
            <p className="text-sm text-muted-foreground text-center">{cameraError}</p>
            <button
              onClick={() => startCamera(facingMode)}
              className="px-5 py-3 rounded-full bg-primary text-primary-foreground text-sm font-semibold active:scale-95 transition-transform"
            >
              Retry Camera
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-5 py-3 rounded-full bg-card border border-border text-sm font-semibold active:scale-95 transition-transform"
            >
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
                  <Pill className="w-3.5 h-3.5" />
                  Medicine Scanner
                  {scanPhase === "ocr" && (
                    <span className="ml-1 text-[10px] opacity-70">(OCR)</span>
                  )}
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
                {detected
                  ? (displayStatus || "Medicine detected! Analyzing...")
                  : (displayStatus || "Point camera at medicine label...")
                }
              </p>
            </div>

            <div className="flex gap-3 justify-center">
              <motion.button whileTap={{ scale: 0.95 }} onClick={() => fileInputRef.current?.click()} className="flex items-center gap-2 px-5 py-3 rounded-full bg-card/80 backdrop-blur-md border border-border/50 text-sm font-semibold text-foreground active:scale-95 transition-transform">
                <Upload className="w-4 h-4" />
                Upload Label
              </motion.button>
              <motion.button whileTap={{ scale: 0.95 }} onClick={() => setShowManual(true)} className="flex items-center gap-2 px-5 py-3 rounded-full bg-card/80 backdrop-blur-md border border-border/50 text-sm font-semibold text-foreground active:scale-95 transition-transform">
                <Type className="w-4 h-4" />
                Type Name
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

export default ScanMedicine;
