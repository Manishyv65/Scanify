import { Pill } from "lucide-react";

const scrollToSection = (id: string) => {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
};

const LandingFooter = () => (
  <footer className="relative z-10 border-t border-border/50 py-8 px-5 safe-bottom">
    <div className="flex items-center gap-2 mb-4">
      <div className="w-7 h-7 gradient-primary rounded-lg flex items-center justify-center">
        <Pill className="w-3.5 h-3.5 text-primary-foreground" />
      </div>
      <span className="font-display font-bold text-sm text-foreground">SCANIFY</span>
    </div>
    <p className="text-xs text-muted-foreground mb-5">AI-powered health scanning for smarter living.</p>

    <div className="grid grid-cols-3 gap-4 mb-6">
      {[
        { title: "Product", links: [{ label: "Features", id: "features" }, { label: "Food", id: "food" }, { label: "Medicine", id: "medicine" }] },
        { title: "Company", links: [{ label: "About" }, { label: "Privacy" }, { label: "Terms" }] },
        { title: "Connect", links: [{ label: "Support" }, { label: "Contact" }, { label: "Feedback" }] },
      ].map((col) => (
        <div key={col.title}>
          <p className="font-semibold text-foreground text-xs mb-2">{col.title}</p>
          <ul className="space-y-1.5">
            {col.links.map((link) => (
              <li key={link.label}>
                <button
                  onClick={() => 'id' in link && link.id ? scrollToSection(link.id) : undefined}
                  className="text-[11px] text-muted-foreground active:text-foreground transition-colors touch-target"
                >
                  {link.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>

    <div className="border-t border-border/50 pt-4">
      <p className="text-[10px] text-muted-foreground text-center">
        © 2026 Scanify. Not a substitute for professional medical advice.
      </p>
    </div>
  </footer>
);

export default LandingFooter;
