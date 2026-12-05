import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

const fadeUp = {
  initial: { opacity: 0, y: 14, filter: "blur(4px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)" },
  transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
};

interface SectionProps {
  icon: LucideIcon;
  emoji: string;
  title: string;
  iconColor?: string;
  borderColor?: string;
  delay?: number;
  children: React.ReactNode;
}

export default function MedicineSection({
  icon: Icon,
  emoji,
  title,
  iconColor = "text-secondary",
  borderColor,
  delay = 0,
  children,
}: SectionProps) {
  return (
    <motion.div {...fadeUp} transition={{ ...fadeUp.transition, delay }}>
      <div
        className={`rounded-2xl bg-card border p-5 ${borderColor || "border-border/50"}`}
      >
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 rounded-xl bg-muted/40 flex items-center justify-center">
            <Icon className={`w-4 h-4 ${iconColor}`} />
          </div>
          <h3 className="font-display font-bold text-[0.95rem] text-foreground">
            {emoji} {title}
          </h3>
        </div>
        {children}
      </div>
    </motion.div>
  );
}

/** Simple bullet list used across sections */
export function BulletList({
  items,
  dotColor = "bg-secondary",
  emptyText = "No data available",
}: {
  items: string[];
  dotColor?: string;
  emptyText?: string;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  }
  return (
    <ul className="space-y-1.5">
      {items.map((item, i) => (
        <li key={i} className="flex items-start gap-2.5">
          <span className={`w-1.5 h-1.5 rounded-full ${dotColor} shrink-0 mt-[7px]`} />
          <span className="text-[0.875rem] text-foreground leading-snug">{item}</span>
        </li>
      ))}
    </ul>
  );
}
