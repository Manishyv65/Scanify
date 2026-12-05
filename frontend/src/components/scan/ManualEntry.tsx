import { useState } from "react";
import { motion } from "framer-motion";
import { Search, X, ArrowRight } from "lucide-react";
import { sanitize } from "@/lib/security";

interface ManualEntryProps {
  onSubmit: (barcode: string) => void;
  onClose: () => void;
}

const ManualEntry = ({ onSubmit, onClose }: ManualEntryProps) => {
  const [barcode, setBarcode] = useState("");

  return (
    <motion.div
      initial={{ opacity: 0, y: 100 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 100 }}
      className="fixed inset-x-0 bottom-0 z-50 bg-card border-t border-border/50 rounded-t-3xl p-6 safe-bottom"
    >
      <div className="flex items-center justify-between mb-5">
        <h3 className="font-display font-bold text-foreground">Enter Barcode</h3>
        <button onClick={onClose} className="w-9 h-9 rounded-full bg-muted/30 flex items-center justify-center">
          <X className="w-4 h-4 text-muted-foreground" />
        </button>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
        <input
          type="text"
          value={barcode}
          onChange={(e) => setBarcode(e.target.value)}
          placeholder="Enter barcode or medicine name..."
          className="w-full h-14 pl-12 pr-4 rounded-2xl bg-muted/30 border border-border/50 text-foreground font-semibold text-base placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-all"
          autoFocus
        />
      </div>

      <motion.button
        whileTap={{ scale: 0.96 }}
        onClick={() => barcode.length >= 2 && onSubmit(sanitize(barcode).slice(0, 50))}
        disabled={barcode.length < 2}
        className="w-full py-4 rounded-2xl gradient-primary font-display font-bold text-primary-foreground text-sm flex items-center justify-center gap-2 disabled:opacity-40 transition-opacity"
      >
        Look Up Product
        <ArrowRight className="w-4 h-4" />
      </motion.button>

      <p className="text-xs text-muted-foreground text-center mt-3">
        Enter a barcode number or medicine name
      </p>
    </motion.div>
  );
};

export default ManualEntry;
