import { motion } from "framer-motion";
import { Pill } from "lucide-react";
import { buildQuickInfo } from "@/lib/medicineFormatter";

interface Props {
  name: string;
  genericName?: string;
  drugClass?: string;
  uses: string[];
  delay?: number;
}

const fadeUp = {
  initial: { opacity: 0, y: 14, filter: "blur(4px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)" },
  transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
};

export default function MedicineHero({ name, genericName, drugClass, uses, delay = 0 }: Props) {
  const quickInfo = buildQuickInfo(uses, drugClass);

  return (
    <motion.div {...fadeUp} transition={{ ...fadeUp.transition, delay }}>
      <div className="rounded-2xl bg-card border border-border/50 overflow-hidden">
        {/* Name bar */}
        <div className="px-5 pt-5 pb-3">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-secondary/15 flex items-center justify-center shrink-0">
              <Pill className="w-6 h-6 text-secondary" />
            </div>
            <div className="flex-1 min-w-0">
              <h2
                className="font-display font-bold text-[1.35rem] text-foreground leading-tight"
                style={{ lineHeight: "1.15" }}
              >
                {name}
              </h2>
              {genericName && (
                <p className="text-sm text-muted-foreground mt-0.5 truncate">{genericName}</p>
              )}
              {drugClass && (
                <p className="text-xs text-muted-foreground/70 mt-0.5">{drugClass}</p>
              )}
            </div>
          </div>

          {/* Quick info one-liner */}
          <p className="text-sm text-secondary font-semibold mt-3">{quickInfo}</p>
        </div>

        {/* Used for */}
        <div className="px-5 pb-5">
          <div className="rounded-xl bg-muted/30 p-4">
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
              💊 Used for
            </p>
            {uses.length > 0 ? (
              <ul className="space-y-1.5">
                {uses.slice(0, 6).map((use, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-secondary mt-0.5 text-sm leading-none">•</span>
                    <span className="text-[0.9rem] font-medium text-foreground leading-snug">
                      {use.length > 50 ? use.slice(0, 48) + "…" : use}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">General-purpose medicine</p>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
