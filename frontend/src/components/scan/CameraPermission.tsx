import { Camera, ShieldCheck, Upload, Keyboard } from "lucide-react";
import { motion } from "framer-motion";

interface CameraPermissionProps {
  status: "prompt" | "denied";
  onRequest: () => void;
  onUpload: () => void;
  onManual: () => void;
}

const CameraPermission = ({ status, onRequest, onUpload, onManual }: CameraPermissionProps) => {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex-1 flex flex-col items-center justify-center px-6 py-10"
    >
      <motion.div
        animate={{ scale: [1, 1.08, 1] }}
        transition={{ duration: 2.5, repeat: Infinity }}
        className="w-24 h-24 rounded-full gradient-primary flex items-center justify-center mb-6 shadow-[var(--shadow-glow-primary)]"
      >
        <Camera className="w-11 h-11 text-primary-foreground" />
      </motion.div>

      <h2 className="font-display font-bold text-xl text-foreground mb-2 text-center">
        {status === "prompt" ? "Camera Access Needed" : "Camera Access Denied"}
      </h2>
      <p className="text-sm text-muted-foreground text-center max-w-xs mb-8 leading-relaxed">
        {status === "prompt"
          ? "Scanify needs camera access to scan barcodes on food packages and medicine labels in real-time."
          : "Camera permission was denied. You can allow it in your device settings or use the options below."}
      </p>

      {status === "prompt" && (
        <div className="flex items-center gap-3 mb-8 px-4">
          {[
            { icon: <ShieldCheck className="w-4 h-4" />, text: "Private & Secure" },
            { icon: <Camera className="w-4 h-4" />, text: "Real-time scanning" },
          ].map((item) => (
            <div key={item.text} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="text-primary">{item.icon}</span>
              {item.text}
            </div>
          ))}
        </div>
      )}

      <motion.button
        whileTap={{ scale: 0.95 }}
        onClick={onRequest}
        className="w-full max-w-xs py-4 rounded-2xl gradient-primary font-display font-bold text-primary-foreground text-sm shadow-[var(--shadow-glow-primary)] active:scale-95 transition-transform mb-4"
      >
        {status === "prompt" ? "Allow Camera Access" : "Try Again"}
      </motion.button>

      <div className="w-full max-w-xs space-y-3">
        <p className="text-xs text-muted-foreground text-center">Or use alternative methods</p>
        <div className="flex gap-3">
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={onUpload}
            className="flex-1 py-3.5 rounded-xl bg-card border border-border/50 font-display font-semibold text-xs text-foreground flex items-center justify-center gap-2 active:scale-95 transition-transform"
          >
            <Upload className="w-4 h-4 text-primary" />
            Upload Image
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={onManual}
            className="flex-1 py-3.5 rounded-xl bg-card border border-border/50 font-display font-semibold text-xs text-foreground flex items-center justify-center gap-2 active:scale-95 transition-transform"
          >
            <Keyboard className="w-4 h-4 text-secondary" />
            Enter Code
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
};

export default CameraPermission;
