import { useNavigate } from "react-router-dom";
import { Pill, CheckCircle } from "lucide-react";
import { motion } from "framer-motion";

const gridItems = [
  { icon: "💊", title: "Pill ID", desc: "Visual recognition" },
  { icon: "📦", title: "Package Scan", desc: "Barcode & QR" },
  { icon: "⚕️", title: "Safety Check", desc: "Interaction warnings" },
  { icon: "💉", title: "Dosage Info", desc: "Timing & amounts" },
  { icon: "🔔", title: "Expiry Alert", desc: "Auto monitoring" },
  { icon: "🛡️", title: "Precautions", desc: "Food interactions" },
];

const checkItems = [
  "Visual pill identification using shape and color",
  "Quick barcode and QR code scanning",
  "Real-time drug interaction alerts",
  "Automatic expiry date monitoring",
];

const MedicineSection = () => {
  const navigate = useNavigate();

  return (
    <section id="medicine" className="relative z-10 py-16 px-5">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
      >
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary/10 border border-secondary/20 mb-3">
          <Pill className="w-3.5 h-3.5 text-secondary" />
          <span className="text-xs font-semibold text-secondary">Medical Intelligence</span>
        </div>

        <h2 className="font-display text-2xl font-bold text-foreground mb-2">Medicine Scanner</h2>
        <p className="text-sm text-muted-foreground mb-5 leading-relaxed">
          Ensure medication safety with instant pill identification and interaction warnings.
        </p>
      </motion.div>

      <div className="grid grid-cols-3 gap-2 mb-6">
        {gridItems.map((item) => (
          <div key={item.title} className="p-3 rounded-xl bg-card/50 border border-border/50 text-center">
            <p className="text-xl mb-1">{item.icon}</p>
            <p className="text-[11px] font-bold text-foreground">{item.title}</p>
            <p className="text-[10px] text-muted-foreground">{item.desc}</p>
          </div>
        ))}
      </div>

      <div className="space-y-2.5 mb-6">
        {checkItems.map((item) => (
          <div key={item} className="flex items-start gap-2.5">
            <CheckCircle className="w-4 h-4 text-secondary mt-0.5 flex-shrink-0" />
            <span className="text-xs text-muted-foreground">{item}</span>
          </div>
        ))}
      </div>

      <button
        onClick={() => navigate("/auth")}
        className="w-full py-3.5 gradient-secondary rounded-2xl font-bold flex items-center justify-center gap-2 active:scale-[0.97] transition-transform glow-secondary text-secondary-foreground touch-target text-sm"
      >
        <Pill className="w-5 h-5" />
        Start Medicine Scanning
      </button>
    </section>
  );
};

export default MedicineSection;
