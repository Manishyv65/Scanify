import { useNavigate } from "react-router-dom";
import { Camera, CheckCircle } from "lucide-react";
import { motion } from "framer-motion";

const gridItems = [
  { icon: "🎯", title: "Instant Scan", desc: "Barcode & image" },
  { icon: "📊", title: "Deep Analysis", desc: "Full nutrition data" },
  { icon: "⚠️", title: "Allergen Alert", desc: "Real-time warnings" },
  { icon: "🥗", title: "Health Score", desc: "AI-powered ratings" },
  { icon: "🔬", title: "Ingredients", desc: "Plain language" },
  { icon: "💚", title: "Alternatives", desc: "Healthier choices" },
];

const checkItems = [
  "Lightning-fast barcode and image recognition",
  "Detailed macronutrients, vitamins, and minerals",
  "Instant allergen detection with severity indicators",
  "AI-powered health scoring and recommendations",
];

const FoodSection = () => {
  const navigate = useNavigate();

  return (
    <section id="food" className="relative z-10 py-16 px-5">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
      >
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20 mb-3">
          <Camera className="w-3.5 h-3.5 text-primary" />
          <span className="text-xs font-semibold text-primary">Food Intelligence</span>
        </div>

        <h2 className="font-display text-2xl font-bold text-foreground mb-2">Food Scanner</h2>
        <p className="text-sm text-muted-foreground mb-5 leading-relaxed">
          Make informed dietary choices with AI-powered nutritional analysis.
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
            <CheckCircle className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
            <span className="text-xs text-muted-foreground">{item}</span>
          </div>
        ))}
      </div>

      <button
        onClick={() => navigate("/auth")}
        className="w-full py-3.5 gradient-primary rounded-2xl font-bold flex items-center justify-center gap-2 active:scale-[0.97] transition-transform glow-primary text-primary-foreground touch-target text-sm"
      >
        <Camera className="w-5 h-5" />
        Start Food Scanning
      </button>
    </section>
  );
};

export default FoodSection;
