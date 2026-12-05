import { motion } from "framer-motion";
import { Sparkles, ScanLine } from "lucide-react";

interface ScannerOverlayProps {
  detected: boolean;
}

const ScannerOverlay = ({ detected }: ScannerOverlayProps) => {
  return (
    <div className="absolute inset-0 pointer-events-none z-10">
      {/* Darkened edges with vignette */}
      <div className="absolute inset-0" style={{
        background: "radial-gradient(ellipse 70% 50% at center, transparent 30%, hsla(var(--background) / 0.7) 100%)"
      }} />

      {/* Scan frame centered */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="relative w-72 h-72">
          {/* Corner brackets with thicker lines */}
          {[
            "top-0 left-0 border-t-[3px] border-l-[3px] rounded-tl-3xl",
            "top-0 right-0 border-t-[3px] border-r-[3px] rounded-tr-3xl",
            "bottom-0 left-0 border-b-[3px] border-l-[3px] rounded-bl-3xl",
            "bottom-0 right-0 border-b-[3px] border-r-[3px] rounded-br-3xl",
          ].map((pos, i) => (
            <motion.div
              key={i}
              animate={detected
                ? { borderColor: ["hsl(var(--primary))", "hsl(var(--accent))", "hsl(var(--primary))"], scale: [1, 1.02, 1] }
                : { opacity: [0.6, 1, 0.6] }
              }
              transition={detected
                ? { duration: 0.8, repeat: Infinity }
                : { duration: 2, repeat: Infinity, delay: i * 0.2 }
              }
              className={`absolute w-12 h-12 ${pos} border-primary`}
            />
          ))}

          {/* Animated scanning laser line */}
          {!detected && (
            <motion.div
              className="absolute left-4 right-4 h-[2px] rounded-full"
              style={{
                background: "linear-gradient(90deg, transparent, hsl(var(--primary)), hsl(var(--accent)), hsl(var(--primary)), transparent)",
                boxShadow: "0 0 20px hsl(var(--primary) / 0.5), 0 0 60px hsl(var(--primary) / 0.2)"
              }}
              animate={{ top: ["8%", "88%", "8%"] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
            />
          )}

          {/* Subtle grid pattern */}
          {!detected && (
            <div className="absolute inset-6 opacity-[0.04]"
              style={{
                backgroundImage: "linear-gradient(hsl(var(--foreground)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--foreground)) 1px, transparent 1px)",
                backgroundSize: "20px 20px",
              }}
            />
          )}

          {/* Detection glow ring */}
          {detected && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: [0, 0.8, 0], scale: [0.85, 1.05, 0.85] }}
              transition={{ duration: 1.2, repeat: Infinity }}
              className="absolute inset-0 rounded-3xl border-2 border-primary"
              style={{ boxShadow: "0 0 40px hsl(var(--primary) / 0.4), inset 0 0 40px hsl(var(--primary) / 0.1)" }}
            />
          )}

          {/* Center guidance text */}
          {!detected && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
              <motion.div
                animate={{ opacity: [0.3, 0.7, 0.3] }}
                transition={{ duration: 2.5, repeat: Infinity }}
              >
                <ScanLine className="w-6 h-6 text-primary/50" />
              </motion.div>
              <motion.p
                animate={{ opacity: [0.4, 0.8, 0.4] }}
                transition={{ duration: 2, repeat: Infinity }}
                className="text-xs text-muted-foreground font-bold tracking-wide"
              >
                Align barcode here
              </motion.p>
            </div>
          )}

          {/* Detection success sparkle */}
          {detected && (
            <motion.div
              initial={{ opacity: 0, scale: 0, rotate: -30 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 15 }}
              className="absolute inset-0 flex items-center justify-center"
            >
              <div className="relative">
                <motion.div
                  animate={{ scale: [1, 1.2, 1], rotate: [0, 180, 360] }}
                  transition={{ duration: 2, repeat: Infinity }}
                >
                  <Sparkles className="w-10 h-10 text-primary" style={{ filter: "drop-shadow(0 0 12px hsl(var(--primary) / 0.6))" }} />
                </motion.div>
                <motion.p
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                  className="text-xs font-bold text-primary mt-2 text-center"
                >
                  Detected!
                </motion.p>
              </div>
            </motion.div>
          )}
        </div>
      </div>

      {/* Bottom guidance strip */}
      {!detected && (
        <div className="absolute bottom-32 left-0 right-0 flex justify-center">
          <motion.div
            animate={{ opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 3, repeat: Infinity }}
            className="px-4 py-2 rounded-full bg-background/40 backdrop-blur-md"
          >
            <p className="text-[11px] text-foreground/70 font-medium">
              Hold steady • Auto-detect enabled
            </p>
          </motion.div>
        </div>
      )}
    </div>
  );
};

export default ScannerOverlay;
