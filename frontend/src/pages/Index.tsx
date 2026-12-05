import { useEffect, useState } from "react";
import ParticleCanvas from "@/components/ParticleCanvas";
import LandingHeader from "@/components/LandingHeader";
import HeroSection from "@/components/HeroSection";
import FeaturesSection from "@/components/FeaturesSection";
import FoodSection from "@/components/FoodSection";
import MedicineSection from "@/components/MedicineSection";
import StatsSection from "@/components/StatsSection";
import CTASection from "@/components/CTASection";
import DeveloperSection from "@/components/DeveloperSection";
import LandingFooter from "@/components/LandingFooter";

const Index = () => {
  const [activeSection, setActiveSection] = useState("hero");

  useEffect(() => {
    console.log("[Debug] Index: Component mounted");
    const handleScroll = () => {
      const sections = ["hero", "features", "food", "medicine", "stats", "cta"];
      const current = sections.find((id) => {
        const el = document.getElementById(id);
        if (el) {
          const rect = el.getBoundingClientRect();
          return rect.top <= 100 && rect.bottom >= 100;
        }
        return false;
      });
      if (current) setActiveSection(current);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="relative min-h-screen bg-background text-foreground overflow-x-hidden">
      <div className="safe-top" />
      <ParticleCanvas />
      <div className="absolute inset-0 z-[1] pointer-events-none">
        <div className="absolute top-0 left-1/4 w-64 h-64 bg-primary/10 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-64 h-64 bg-secondary/10 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10">
        <LandingHeader activeSection={activeSection} scrollToSection={scrollToSection} />
        <HeroSection />
        <FeaturesSection />
        <FoodSection />
        <MedicineSection />
        <StatsSection />
        <CTASection />
        <DeveloperSection />
        <LandingFooter />
      </div>
    </div>
  );
};

export default Index;
