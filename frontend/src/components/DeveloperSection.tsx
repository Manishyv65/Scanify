import { Globe, Github, Linkedin, Instagram, Code2 } from "lucide-react";

const links = [
  { icon: Globe, label: "Profile", url: "https://gauravraaz.vercel.app" },
  { icon: Github, label: "GitHub", url: "https://github.com/Gauravraaz70" },
  { icon: Linkedin, label: "LinkedIn", url: "https://linkedin.com/in/gaurav-raj-153538298" },
  { icon: Instagram, label: "Instagram", url: "https://instagram.com/its_gauravraaz" },
];

const DeveloperSection = () => (
  <section className="relative z-10 px-5 py-10">
    <div className="max-w-md mx-auto">
      <div className="flex items-center justify-center gap-2 mb-5">
        <Code2 className="w-4 h-4 text-primary" />
        <p className="text-xs font-bold uppercase tracking-[0.15em] text-muted-foreground">
          Developer
        </p>
      </div>

      <div className="rounded-2xl border border-border/50 bg-card/60 backdrop-blur-sm p-5">
        <p className="font-display font-bold text-lg text-foreground text-center mb-4">
          Gaurav Raj
        </p>

        <div className="flex items-center justify-center gap-4">
          {links.map(({ icon: Icon, label, url }) => (
            <a
              key={label}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={label}
              className="w-10 h-10 rounded-xl bg-muted/40 flex items-center justify-center text-muted-foreground transition-colors duration-200 hover:text-primary hover:bg-primary/10 active:scale-95"
            >
              <Icon className="w-5 h-5" />
            </a>
          ))}
        </div>
      </div>
    </div>
  </section>
);

export default DeveloperSection;
