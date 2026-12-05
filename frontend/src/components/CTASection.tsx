import { useNavigate } from "react-router-dom";
import { Camera } from "lucide-react";
import { motion } from "framer-motion";

const CTASection = () => {
  const navigate = useNavigate();

  return (
    <section id="cta" className="relative z-10 py-16 px-5">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="relative p-8 rounded-3xl bg-card/50 border border-border/50 backdrop-blur-sm overflow-hidden text-center"
      >
        <div className="absolute inset-0 gradient-primary opacity-5" />
        <div className="relative">
          <h2 className="font-display text-2xl font-bold text-foreground mb-3">
            Ready to Start Your Health Journey?
          </h2>
          <p className="text-sm text-muted-foreground mb-6 max-w-xs mx-auto">
            Join thousands making smarter food and medicine choices with AI scanning.
          </p>
          <button
            onClick={() => navigate("/auth")}
            className="w-full max-w-xs py-4 gradient-primary rounded-2xl font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.97] transition-transform glow-primary mx-auto text-primary-foreground touch-target"
          >
            <Camera className="w-5 h-5" />
            Launch Scanify Now
          </button>
          <p className="text-[11px] text-muted-foreground mt-4">
            Free forever • Privacy guaranteed
          </p>
        </div>
      </motion.div>
    </section>
  );
};

export default CTASection;
