import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Check, ChevronRight, ChevronLeft, Shield } from "lucide-react";
import { toast } from "sonner";
import { backendApi } from "@/lib/backendApi";
import { useUserRole } from "@/contexts/UserRoleContext";

type OnboardingStep = "metrics" | "conditions" | "allergies";

const OnboardingPage = () => {
  const navigate = useNavigate();
  const { refreshRole } = useUserRole();
  const [step, setStep] = useState<OnboardingStep>("metrics");
  const [isSaving, setIsSaving] = useState(false);
  const hydratedRef = useRef(false);

  const [metrics, setMetrics] = useState({
    weight: "",
    height: "",
    age: "",
    gender: "Not Specified",
  });

  const [conditions, setConditions] = useState<string[]>([]);
  const [allergies, setAllergies] = useState<string[]>([]);

  // Pre-fill with any previously saved health profile so re-visiting this
  // page (e.g. via a deep link) can't silently overwrite existing
  // conditions/allergies/metrics with blanks on save.
  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;

    void (async () => {
      try {
        const settings = await backendApi.safeRequest(() => backendApi.getUserSettings());
        if (settings.physicalMetrics) setMetrics(settings.physicalMetrics);
        if (Array.isArray(settings.healthConditions)) setConditions(settings.healthConditions);
        if (Array.isArray(settings.allergies)) setAllergies(settings.allergies);
      } catch {
        // Non-blocking; user can still fill manually.
      }
    })();
  }, []);

  const conditionOptions = [
    "Vegetarian", "Vegan", "Diabetic", "Heart Problem", "Fatty Liver", "Hypertension", "Thyroid", "Other"
  ];

  const allergyOptions = [
    "Milk", "Nuts", "Soybeans", "Gluten", "Sesame Seeds", "Sulphites", "Shellfish", "Eggs"
  ];

  const handleNext = () => {
    if (step === "metrics") setStep("conditions");
    else if (step === "conditions") setStep("allergies");
  };

  const handleBack = () => {
    if (step === "conditions") setStep("metrics");
    else if (step === "allergies") setStep("conditions");
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const castedMetrics = {
        weight: metrics.weight ? String(Number(metrics.weight)) : "",
        height: metrics.height ? String(Number(metrics.height)) : "",
        age: metrics.age ? String(Number(metrics.age)) : "",
        gender: metrics.gender,
      };

      await backendApi.safeRequest(() =>
        backendApi.updateUserSettings({
          hasCompletedOnboarding: true,
          physicalMetrics: castedMetrics,
          healthConditions: conditions,
          allergies: allergies,
        })
      );
      toast.success("Health profile saved successfully!");
      await refreshRole();
      navigate("/profile", { replace: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save health profile.";
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  };

  const toggleItem = (list: string[], setList: (l: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <div className="safe-top" />
      <main className="flex-1 p-6 flex flex-col items-center justify-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-lg bg-card rounded-3xl border border-border/50 p-6 shadow-xl"
        >
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg gradient-primary flex items-center justify-center text-primary-foreground">
                <Shield className="w-5 h-5" />
              </div>
              <h2 className="font-display font-bold text-xl text-foreground">Health Profile</h2>
            </div>
            <div className="flex gap-1">
              {(["metrics", "conditions", "allergies"] as const).map((s) => (
                <div key={s} className={`w-2 h-1 rounded-full transition-colors ${step === s ? "bg-primary" : "bg-muted"}`} />
              ))}
            </div>
          </div>

          <div className="min-h-[300px]">
            {step === "metrics" && (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground mb-4">Help us personalize your scan alerts with your physical metrics.</p>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase text-muted-foreground px-1">Weight (kg)</label>
                    <input
                      type="number"
                      value={metrics.weight}
                      onChange={(e) => setMetrics({...metrics, weight: e.target.value})}
                      className="w-full bg-muted/50 border border-border rounded-xl px-3 py-2 text-sm outline-none focus:border-primary"
                      placeholder="70"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase text-muted-foreground px-1">Height (cm)</label>
                    <input
                      type="number"
                      value={metrics.height}
                      onChange={(e) => setMetrics({...metrics, height: e.target.value})}
                      className="w-full bg-muted/50 border border-border rounded-xl px-3 py-2 text-sm outline-none focus:border-primary"
                      placeholder="175"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase text-muted-foreground px-1">Age</label>
                    <input
                      type="number"
                      value={metrics.age}
                      onChange={(e) => setMetrics({...metrics, age: e.target.value})}
                      className="w-full bg-muted/50 border border-border rounded-xl px-3 py-2 text-sm outline-none focus:border-primary"
                      placeholder="25"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase text-muted-foreground px-1">Gender</label>
                    <select
                      value={metrics.gender}
                      onChange={(e) => setMetrics({...metrics, gender: e.target.value})}
                      className="w-full bg-muted/50 border border-border rounded-xl px-3 py-2 text-sm outline-none focus:border-primary"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                      <option value="Not Specified">Not Specified</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {step === "conditions" && (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground mb-4">Select any health conditions you have for more accurate warnings.</p>
                <div className="grid grid-cols-2 gap-2">
                  {conditionOptions.map((opt) => (
                    <button
                      key={opt}
                      onClick={() => toggleItem(conditions, setConditions, opt)}
                      className={`p-3 rounded-xl text-sm font-medium transition-all border ${conditions.includes(opt) ? "bg-primary/10 border-primary text-primary" : "bg-muted/30 border-border text-muted-foreground"}`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step === "allergies" && (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground mb-4">Which of these common allergens should we watch out for?</p>
                <div className="grid grid-cols-2 gap-2">
                  {allergyOptions.map((opt) => (
                    <button
                      key={opt}
                      onClick={() => toggleItem(allergies, setAllergies, opt)}
                      className={`p-3 rounded-xl text-sm font-medium transition-all border ${allergies.includes(opt) ? "bg-primary/10 border-primary text-primary" : "bg-muted/30 border-border text-muted-foreground"}`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-8 flex items-center justify-between gap-4">
            <button
              onClick={handleBack}
              disabled={step === "metrics"}
              className="px-4 py-2 text-sm font-semibold text-muted-foreground disabled:opacity-0 flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" /> Back
            </button>

            {step !== "allergies" ? (
              <button
                onClick={handleNext}
                className="px-6 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center gap-1 active:scale-95 transition-transform"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handleSave}
                disabled={isSaving}
                className="px-6 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center gap-1 active:scale-95 transition-transform disabled:opacity-70"
              >
                {isSaving ? "Saving..." : "Finish Setup"} <Check className="w-4 h-4" />
              </button>
            )}
          </div>
        </motion.div>
      </main>
    </div>
  );
};

export default OnboardingPage;
