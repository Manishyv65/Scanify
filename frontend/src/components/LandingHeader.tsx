import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Pill, Menu, X } from "lucide-react";

interface LandingHeaderProps {
  activeSection: string;
  scrollToSection: (id: string) => void;
}

const LandingHeader = ({ activeSection, scrollToSection }: LandingHeaderProps) => {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const navItems = [
    { id: "features", label: "Features" },
    { id: "food", label: "Food" },
    { id: "medicine", label: "Medicine" },
    { id: "stats", label: "Why Us" },
  ];

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-border/50 backdrop-blur-xl bg-background/60 safe-top safe-x">
      <div className="px-4">
        <div className="flex items-center justify-between h-14">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 gradient-primary rounded-lg flex items-center justify-center">
              <Pill className="w-4 h-4 text-primary-foreground" />
            </div>
            <span className="font-display font-bold text-base text-foreground tracking-tight">
              SCANIFY
            </span>
          </div>

          {/* Desktop nav - hidden on mobile */}
          <nav className="hidden md:flex items-center gap-6">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => scrollToSection(item.id)}
                className={`text-sm font-semibold transition-colors ${
                  activeSection === item.id
                    ? "text-accent"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate("/auth")}
              className="px-5 py-2 gradient-primary rounded-full font-bold text-xs text-primary-foreground active:scale-95 transition-transform touch-target"
            >
              Launch App
            </button>
            {/* Mobile hamburger */}
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="md:hidden w-10 h-10 flex items-center justify-center touch-target active:scale-95"
            >
              {menuOpen ? <X className="w-5 h-5 text-foreground" /> : <Menu className="w-5 h-5 text-foreground" />}
            </button>
          </div>
        </div>

        {/* Mobile dropdown menu */}
        {menuOpen && (
          <div className="md:hidden pb-4 pt-2 border-t border-border/50 mt-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => { scrollToSection(item.id); setMenuOpen(false); }}
                className={`block w-full text-left py-3 px-2 text-sm font-semibold transition-colors rounded-lg active:bg-muted/50 touch-target ${
                  activeSection === item.id ? "text-accent" : "text-muted-foreground"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </header>
  );
};

export default LandingHeader;
