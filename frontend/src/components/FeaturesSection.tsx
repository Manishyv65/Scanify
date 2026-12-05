import { Camera, Zap, AlertTriangle, Pill, Shield, Lock } from "lucide-react";
import { motion } from "framer-motion";

const features = [
  { icon: <Camera className="w-5 h-5" />, title: "Smart Recognition", desc: "AI identifies food & medicine via barcode and visual recognition" },
  { icon: <Zap className="w-5 h-5" />, title: "Nutrition Analysis", desc: "Calories, macros, vitamins, minerals breakdown" },
  { icon: <AlertTriangle className="w-5 h-5" />, title: "Allergen Detection", desc: "Instant allergen warnings with alternatives" },
  { icon: <Pill className="w-5 h-5" />, title: "Drug Information", desc: "Dosage, interactions, and side effects" },
  { icon: <Shield className="w-5 h-5" />, title: "Safety Checks", desc: "Drug interaction & contraindication alerts" },
  { icon: <Lock className="w-5 h-5" />, title: "Privacy Protected", desc: "Local processing, zero data storage" },
];

const FeaturesSection = () => (
  <section id="features" className="relative z-10 py-16 px-5">
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className="text-center mb-8"
    >
      <h2 className="font-display text-2xl font-bold text-foreground mb-2">Powerful Features</h2>
      <p className="text-sm text-muted-foreground">Smart nutrition and medication management</p>
    </motion.div>

    <div className="grid grid-cols-2 gap-3">
      {features.map((feature, i) => (
        <motion.div
          key={feature.title}
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.05 }}
          className="p-4 rounded-2xl bg-card/50 border border-border/50 backdrop-blur-sm active:border-primary/30 transition-colors"
        >
          <div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center text-primary-foreground mb-3">
            {feature.icon}
          </div>
          <h3 className="font-display text-sm font-bold text-foreground mb-1">{feature.title}</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">{feature.desc}</p>
        </motion.div>
      ))}
    </div>
  </section>
);

export default FeaturesSection;
