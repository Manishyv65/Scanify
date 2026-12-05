import { TrendingUp, Globe, Clock, Users, Lock, Award, Shield } from "lucide-react";
import { motion } from "framer-motion";

const stats = [
  { icon: <TrendingUp className="w-5 h-5" />, value: "99.9%", label: "Accuracy" },
  { icon: <Globe className="w-5 h-5" />, value: "2M+", label: "Products" },
  { icon: <Clock className="w-5 h-5" />, value: "<1s", label: "Scan Time" },
  { icon: <Users className="w-5 h-5" />, value: "100K+", label: "Users" },
];

const trustItems = [
  { title: "Privacy First", desc: "All processing happens locally. Zero personal data storage.", icon: <Lock className="w-5 h-5 text-primary" /> },
  { title: "Medical Grade", desc: "Verified info from official sources including FSSAI and CDSCO.", icon: <Award className="w-5 h-5 text-primary" /> },
  { title: "Always Free", desc: "Core features free forever. No hidden costs or subscriptions.", icon: <Shield className="w-5 h-5 text-primary" /> },
];

const StatsSection = () => (
  <section id="stats" className="relative z-10 py-16 px-5">
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className="text-center mb-6"
    >
      <h2 className="font-display text-2xl font-bold text-foreground mb-2">Why Choose Scanify?</h2>
      <p className="text-sm text-muted-foreground">Trusted by thousands for accurate health scanning</p>
    </motion.div>

    <div className="grid grid-cols-2 gap-3 mb-6">
      {stats.map((stat, i) => (
        <motion.div
          key={stat.label}
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.05 }}
          className="text-center p-4 rounded-2xl bg-card/50 border border-border/50"
        >
          <div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center text-primary-foreground mx-auto mb-2">
            {stat.icon}
          </div>
          <div className="text-2xl font-display font-bold text-gradient-primary mb-0.5">{stat.value}</div>
          <p className="text-xs text-muted-foreground">{stat.label}</p>
        </motion.div>
      ))}
    </div>

    <div className="space-y-3">
      {trustItems.map((item, i) => (
        <motion.div
          key={item.title}
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.05 }}
          className="p-4 rounded-2xl bg-card/50 border border-border/50 flex items-start gap-3"
        >
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">{item.icon}</div>
          <div>
            <h3 className="font-display text-sm font-bold text-foreground mb-0.5">{item.title}</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
          </div>
        </motion.div>
      ))}
    </div>
  </section>
);

export default StatsSection;
