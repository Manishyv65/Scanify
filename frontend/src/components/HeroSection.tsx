import { useNavigate } from "react-router-dom";
import { Camera, Zap } from "lucide-react";
import { motion } from "framer-motion";

const HeroSection = () => {
  const navigate = useNavigate();

  return (
    <section id="hero" className="relative min-h-screen flex items-center pt-14">
      <div className="w-full px-5 py-16">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="text-center"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20 mb-5">
            <Zap className="w-3.5 h-3.5 text-primary" />
            <span className="text-xs font-semibold text-primary">AI-Powered Health Intelligence</span>
          </div>

          <h1 className="font-display text-4xl md:text-5xl font-bold leading-tight mb-4">
            <span className="text-foreground">Smart Scanning for</span>
            <br />
            <span className="text-gradient-primary">Healthier Living</span>
          </h1>

          <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-8 leading-relaxed">
            AI-powered food and medicine analysis with instant insights and complete privacy protection.
          </p>

          <div className="flex flex-col gap-3 items-center mb-10">
            <button
              onClick={() => navigate("/auth")}
              className="group w-full max-w-xs px-6 py-4 gradient-primary rounded-2xl font-bold flex items-center justify-center gap-2 active:scale-[0.97] transition-transform glow-primary text-primary-foreground touch-target"
            >
              <Camera className="w-5 h-5" />
              Start Scanning
              <span className="group-hover:translate-x-1 transition-transform">→</span>
            </button>
            <button
              onClick={() => navigate("/auth")}
              className="w-full max-w-xs px-6 py-4 bg-muted/50 backdrop-blur border border-border rounded-2xl font-bold text-foreground active:bg-muted transition-colors touch-target text-sm"
            >
              Learn More
            </button>
          </div>

          <div className="flex justify-center gap-8">
            {[
              { value: "99.9%", label: "Accuracy" },
              { value: "2M+", label: "Database" },
              { value: "<1s", label: "Scan Time" },
            ].map((stat) => (
              <div key={stat.label} className="text-center">
                <div className="text-xl font-display font-bold text-gradient-primary">{stat.value}</div>
                <p className="text-[10px] text-muted-foreground mt-0.5">{stat.label}</p>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default HeroSection;
