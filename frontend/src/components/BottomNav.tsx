import { useNavigate, useLocation } from "react-router-dom";
import { Zap, Camera, Crown, History, User } from "lucide-react";
import { motion } from "framer-motion";

const tabs = [
  { icon: Zap, label: "Home", path: "/home" },
  { icon: Camera, label: "Scan", path: "/scan" },
  { icon: Crown, label: "Pro", path: "/pro" },
  { icon: History, label: "History", path: "/history" },
  { icon: User, label: "Profile", path: "/profile" },
];

type BottomNavProps = {
  onBeforeNavigate?: (path: string) => boolean | Promise<boolean>;
};

const BottomNav = ({ onBeforeNavigate }: BottomNavProps) => {
  const navigate = useNavigate();
  const location = useLocation();
    const handleNavigate = async (path: string) => {
    if (location.pathname === path) return;
    if (onBeforeNavigate) {
      const canNavigate = await onBeforeNavigate(path);
      if (!canNavigate) return;
    }
    navigate(path, { replace: true });
  };

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-card/95 backdrop-blur-xl border-t border-border/50 safe-bottom safe-x">
      <div className="flex items-center justify-around py-1.5">
        {tabs.map((tab) => {
          const active = location.pathname === tab.path || location.pathname.startsWith(tab.path + "/");
          const Icon = tab.icon;
          return (
            <motion.button
              key={tab.label}
              whileTap={{ scale: 0.85 }}
              onClick={() => { void handleNavigate(tab.path); }}
              className={`flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-xl transition-colors touch-target ${
                active ? "text-primary" : "text-muted-foreground"
              }`}
            >
              {active ? (
                <div
                  className="w-14 h-8 rounded-full gradient-primary flex items-center justify-center text-primary-foreground shadow-lg"
                  style={{ boxShadow: "0 4px 15px hsl(var(--primary) / 0.3)" }}
                >
                  <Icon className="w-5 h-5" />
                </div>
              ) : (
                <div className="h-8 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
              )}
              <span className={`text-[10px] font-semibold ${active ? "text-primary" : ""}`}>{tab.label}</span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
};

export default BottomNav;
