import { motion } from "framer-motion";
import { RotateCcw, Clock, Package, Hash, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { ScanRecord } from "@/lib/scanStorage";

interface ScanResultProps {
  record: ScanRecord;
  barcode?: string;
  onScanAgain: () => void;
}

const ScanResult = ({ record, barcode, onScanAgain }: ScanResultProps) => {
  const navigate = useNavigate();

  return (
    <motion.div
      initial={{ opacity: 0, y: 50, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", damping: 20 }}
      className="px-4 pb-6"
    >
      {/* Success pulse */}
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: [0, 1.2, 1] }}
        transition={{ duration: 0.5 }}
        className="w-16 h-16 rounded-full gradient-primary flex items-center justify-center mx-auto mb-4 shadow-[var(--shadow-glow-primary)]"
      >
        <span className="text-3xl">{record.icon}</span>
      </motion.div>

      <div className="rounded-3xl bg-card/80 border border-border/50 backdrop-blur-sm overflow-hidden">
        {/* Header */}
        <div className="p-5 gradient-primary">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-primary-foreground/20 flex items-center justify-center text-3xl">
              {record.icon}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-display font-bold text-lg text-primary-foreground truncate">{record.name}</p>
              <p className="text-sm text-primary-foreground/70 capitalize">{record.type} Item</p>
            </div>
            <div className="px-3 py-1.5 bg-primary-foreground/20 rounded-full shrink-0">
              <span className="font-bold text-sm text-primary-foreground">{record.score}</span>
            </div>
          </div>
        </div>

        {/* Info rows */}
        <div className="p-4 space-y-3">
          {barcode && (
            <div className="flex items-center gap-3 px-3 py-3 rounded-xl bg-muted/20">
              <Hash className="w-4 h-4 text-primary shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted-foreground">Barcode</p>
                <p className="text-sm font-semibold text-foreground font-mono">{barcode}</p>
              </div>
            </div>
          )}

          {record.type === "food" && record.details.calories && (
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: "Cal", value: record.details.calories },
                { label: "Protein", value: record.details.protein },
                { label: "Carbs", value: record.details.carbs },
                { label: "Fat", value: record.details.fat },
              ].map((n) => (
                <div key={n.label} className="bg-muted/20 rounded-xl p-2.5 text-center">
                  <p className="text-[10px] text-muted-foreground">{n.label}</p>
                  <p className="font-display font-bold text-sm text-foreground">{n.value}</p>
                </div>
              ))}
            </div>
          )}

          {record.details.healthScore && (
            <div className="px-3">
              <div className="flex justify-between items-center mb-1">
                <p className="text-xs font-semibold text-muted-foreground">Health Score</p>
                <p className="text-xs font-bold text-primary">{record.details.healthScore}/100</p>
              </div>
              <div className="w-full h-2 bg-muted/30 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${record.details.healthScore}%` }}
                  transition={{ duration: 1, ease: "easeOut" }}
                  className="h-full gradient-primary rounded-full"
                />
              </div>
            </div>
          )}

          {record.details.allergens && record.details.allergens.length > 0 && (
            <div className="px-3">
              <p className="text-xs font-semibold text-muted-foreground mb-2">⚠️ Allergens</p>
              <div className="flex flex-wrap gap-1.5">
                {record.details.allergens.map((a) => (
                  <span key={a} className="px-2.5 py-1 bg-destructive/15 text-destructive text-xs font-semibold rounded-full">{a}</span>
                ))}
              </div>
            </div>
          )}

          {record.type === "medicine" && record.details.dosage && (
            <div className="bg-muted/20 rounded-xl p-3">
              <p className="text-xs font-semibold text-muted-foreground mb-1">💊 Dosage</p>
              <p className="text-sm font-semibold text-foreground">{record.details.dosage}</p>
            </div>
          )}

          {record.details.sideEffects && record.details.sideEffects.length > 0 && (
            <div className="px-3">
              <p className="text-xs font-semibold text-muted-foreground mb-1.5">Side Effects</p>
              {record.details.sideEffects.map((s) => (
                <div key={s} className="flex items-center gap-2 text-sm text-foreground/80 mb-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
                  {s}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="px-4 pb-4 flex gap-3">
          <motion.button
            whileTap={{ scale: 0.96 }}
            onClick={onScanAgain}
            className="flex-1 py-3.5 rounded-xl bg-muted/30 font-display font-bold text-sm text-foreground flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Scan Again
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.96 }}
            onClick={() => navigate("/history")}
            className="flex-1 py-3.5 rounded-xl gradient-primary font-display font-bold text-sm text-primary-foreground flex items-center justify-center gap-2"
          >
            <Clock className="w-4 h-4" /> History
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
};

export default ScanResult;
