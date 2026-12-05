import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Pill, Mail, Lock, User, ArrowLeft, Eye, EyeOff } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { isValidEmail, isValidName, isValidPassword } from "@/lib/security";
import { signInWithPopup } from "firebase/auth";
import { firebaseAuth, firebaseGoogleProvider } from "@/lib/firebaseClient";
import { GoogleAuth } from "@codetrix-studio/capacitor-google-auth";
import { Capacitor } from "@capacitor/core";

// ─── Animation variants ────────────────────────────────────────────────────────
const pageVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const } },
};

const fieldVariants = {
  hidden: { opacity: 0, height: 0, marginBottom: 0 },
  visible: {
    opacity: 1,
    height: "auto",
    marginBottom: 12,
    transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const },
  },
  exit: {
    opacity: 0,
    height: 0,
    marginBottom: 0,
    transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] as const },
  },
};

const termsVariants = {
  hidden: { opacity: 0, height: 0, marginTop: 0 },
  visible: {
    opacity: 1,
    height: "auto",
    marginTop: 12,
    transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] as const },
  },
  exit: {
    opacity: 0,
    height: 0,
    marginTop: 0,
    transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] as const },
  },
};

// ─── Google SVG (inline, no extra dep) ────────────────────────────────────────
const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
    <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z" fill="#4285F4"/>
    <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z" fill="#34A853"/>
    <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z" fill="#FBBC05"/>
    <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z" fill="#EA4335"/>
  </svg>
);

// ─── Input Field ───────────────────────────────────────────────────────────────
interface InputFieldProps {
  icon: React.ReactNode;
  type: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  suffix?: React.ReactNode;
  autoComplete?: string;
}

const InputField = ({
  icon,
  type,
  placeholder,
  value,
  onChange,
  required,
  suffix,
  autoComplete,
}: InputFieldProps) => (
  <div className="relative group">
    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground transition-colors duration-150 group-focus-within:text-primary pointer-events-none">
      {icon}
    </span>
    <input
      type={type}
      placeholder={placeholder}
      value={value}
      autoComplete={autoComplete}
      onChange={(e) => onChange(e.target.value)}
      required={required}
      className={`
        w-full pl-11 ${suffix ? "pr-11" : "pr-4"} py-3.5
        rounded-xl border border-border/60 bg-card
        text-sm text-foreground placeholder:text-muted-foreground/60
        outline-none ring-0
        transition-all duration-150
        focus:border-primary/70 focus:ring-2 focus:ring-primary/15
        hover:border-border
      `}
    />
    {suffix && (
      <span className="absolute right-3.5 top-1/2 -translate-y-1/2">
        {suffix}
      </span>
    )}
  </div>
);

// ─── Main Component ────────────────────────────────────────────────────────────
const Auth = () => {
  const navigate = useNavigate();
  const { signInWithEmail, signUpWithEmail, signInWithGoogle, user, loading } = useAuth();

  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  // Initialise Google Auth once on native
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    try {
      GoogleAuth.initialize({
        clientId: import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID,
        scopes: ["profile", "email"],
        grantOfflineAccess: true,
      });
    } catch (e) {
      console.error("Google init error:", e);
    }
  }, []);

  // Redirect when auth resolves
  useEffect(() => {
    if (user) navigate("/home", { replace: true });
  }, [user, navigate]);

  // Reset form when toggling login ↔ signup
  const handleToggle = useCallback(
    (toLogin: boolean) => {
      if (toLogin === isLogin) return;
      setIsLogin(toLogin);
      setPassword("");
      setShowPassword(false);
    },
    [isLogin],
  );

  // ── Email submit ─────────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!accepted) {
      toast.error("Please accept the Terms & Conditions to continue");
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    if (!isValidEmail(cleanEmail)) {
      toast.error("Please enter a valid email address");
      return;
    }
    if (!isValidPassword(password)) {
      toast.error("Password must be 6–128 characters");
      return;
    }
    if (!isLogin && !isValidName(cleanName)) {
      toast.error("Please enter a valid name");
      return;
    }

    setSubmitting(true);
    try {
      if (isLogin) {
        await signInWithEmail(cleanEmail, password);
      } else {
        await signUpWithEmail(cleanEmail, password, cleanName);
      }
      toast.success(isLogin ? "Welcome back!" : "Account created! 🎉");
      // Navigation handled by the useEffect above
    } catch (error: unknown) {
      console.error("Email auth error:", error);
      toast.error(error instanceof Error ? error.message : "Authentication failed");
      setSubmitting(false); // only reset on error; success → redirect handles cleanup
    }
  };

  // ── Google submit ────────────────────────────────────────────────────────────
  const handleGoogleLogin = async () => {
    if (!accepted) {
      toast.error("Please accept the Terms & Conditions to continue");
      return;
    }

    setGoogleSubmitting(true);
    try {
      if (Capacitor.isNativePlatform()) {
        const googleUser = await GoogleAuth.signIn();
        if (!googleUser) throw new Error("Google sign-in cancelled");

        const idToken =
          googleUser?.authentication?.idToken ??
          (googleUser as { idToken?: string })?.idToken ??
          (googleUser as { serverAuthCode?: string })?.serverAuthCode;
        if (!idToken) throw new Error("No ID token received from Google");

        await signInWithGoogle(idToken);
        toast.success(`Welcome, ${googleUser.name}!`);
      } else {
        if (!firebaseAuth) {
          throw new Error(
            "Google login is not configured. Add VITE_FIREBASE_* values to your environment.",
          );
        }
        const credential = await signInWithPopup(firebaseAuth, firebaseGoogleProvider);
        const idToken = await credential.user.getIdToken(true);
        await signInWithGoogle(idToken);
        toast.success(`Welcome, ${credential.user.displayName ?? "back"}!`);
      }
    } catch (error: unknown) {
      console.error("Google login error:", error);
      const message = error instanceof Error ? error.message : "Google login failed";
      // Suppress the "popup closed" noise
      if (!message.toLowerCase().includes("popup-closed") && !message.toLowerCase().includes("cancelled")) {
        toast.error(message);
      }
      setGoogleSubmitting(false);
      // Fix: only clear the native Google session on a FAILED/cancelled attempt,
      // so the next attempt starts fresh. Previously this call lived in a
      // `finally` block and ran even after a successful sign-in, which signed
      // the user back out of their native Google session immediately after
      // logging in — causing an auto-logout / forced re-login loop.
      if (Capacitor.isNativePlatform()) {
        void GoogleAuth.signOut().catch(() => undefined);
      }
    }
  };

  const anySubmitting = submitting || googleSubmitting || loading;

  // ── UI ────────────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="safe-top" />

      {/* Back button */}
      <div className="px-4 py-3 flex items-center safe-x">
        <button
          onClick={() => navigate("/")}
          disabled={anySubmitting}
          aria-label="Go back"
          className="w-10 h-10 rounded-full flex items-center justify-center transition-opacity duration-150 active:opacity-60"
        >
          <ArrowLeft className="w-5 h-5 text-foreground" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col justify-center px-6 pb-10 safe-x">
        <motion.div variants={pageVariants} initial="hidden" animate="visible" className="w-full max-w-sm mx-auto">

          {/* Logo */}
          <motion.div
            className="flex justify-center mb-6"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="w-14 h-14 gradient-primary rounded-[18px] flex items-center justify-center shadow-lg shadow-primary/20">
              <Pill className="w-7 h-7 text-primary-foreground" />
            </div>
          </motion.div>

          {/* Title — animates when switching modes */}
          <AnimatePresence mode="wait">
            <motion.div
              key={isLogin ? "login-title" : "signup-title"}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="text-center mb-6"
            >
              <h1 className="text-2xl font-bold text-foreground">
                {isLogin ? "Welcome Back" : "Create Account"}
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                {isLogin ? "Sign in to continue" : "Start your journey today"}
              </p>
            </motion.div>
          </AnimatePresence>

          {/* Toggle */}
          <div className="flex mb-5 bg-muted rounded-xl p-1 relative">
            {/* sliding pill */}
            <motion.div
              layout
              transition={{ type: "spring", stiffness: 400, damping: 35 }}
              className={`absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-[10px] bg-card shadow-sm ${isLogin ? "left-1" : "left-[calc(50%+2px)]"}`}
              style={{ zIndex: 0 }}
            />
            <button
              onClick={() => handleToggle(true)}
              className={`relative z-10 flex-1 py-2 rounded-[10px] text-sm font-semibold transition-colors duration-150 ${
                isLogin ? "text-foreground" : "text-muted-foreground"
              }`}
            >
              Login
            </button>
            <button
              onClick={() => handleToggle(false)}
              className={`relative z-10 flex-1 py-2 rounded-[10px] text-sm font-semibold transition-colors duration-150 ${
                !isLogin ? "text-foreground" : "text-muted-foreground"
              }`}
            >
              Sign Up
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-3" noValidate>

            {/* Name field — animated in/out */}
            <AnimatePresence mode="wait">
              {!isLogin && (
                <motion.div
                  key="name-field"
                  variants={fieldVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  style={{ overflow: "hidden" }}
                >
                  <InputField
                    icon={<User className="w-5 h-5" />}
                    type="text"
                    placeholder="Full Name"
                    value={name}
                    onChange={setName}
                    autoComplete="name"
                    required
                  />
                </motion.div>
              )}
            </AnimatePresence>

            <InputField
              icon={<Mail className="w-5 h-5" />}
              type="email"
              placeholder="Email"
              value={email}
              onChange={setEmail}
              autoComplete="email"
              required
              suffix={null}
            />

            <InputField
              icon={<Lock className="w-5 h-5" />}
              type={showPassword ? "text" : "password"}
              placeholder="Password"
              value={password}
              onChange={setPassword}
              autoComplete={isLogin ? "current-password" : "new-password"}
              required
              suffix={
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="text-muted-foreground transition-colors duration-150 hover:text-foreground active:scale-90"
                  tabIndex={-1}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              }
            />

            {/* T&C */}
            <div className="pt-1">
              <label className="flex items-start gap-2.5 cursor-pointer select-none group">
                <div className="relative mt-0.5 shrink-0">
                  <input
                    type="checkbox"
                    checked={accepted}
                    onChange={(e) => {
                      setAccepted(e.target.checked);
                      if (e.target.checked) setShowTerms(false);
                    }}
                    className="peer sr-only"
                  />
                  {/* Custom checkbox */}
                  <div className="w-4.5 h-4.5 w-[18px] h-[18px] rounded-[5px] border border-border/70 bg-card transition-all duration-150 peer-checked:bg-primary peer-checked:border-primary flex items-center justify-center">
                    <motion.svg
                      width="10" height="8" viewBox="0 0 10 8" fill="none"
                      initial={false}
                      animate={accepted ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.5 }}
                      transition={{ duration: 0.15 }}
                    >
                      <path d="M1 4L3.5 6.5L9 1" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                    </motion.svg>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground leading-snug">
                  I agree to the{" "}
                  <span
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === "Enter" && setShowTerms((v) => !v)}
                    onClick={(e) => {
                      e.preventDefault();
                      setShowTerms((v) => !v);
                    }}
                    className="text-primary underline underline-offset-2 cursor-pointer font-medium hover:text-primary/80 transition-colors"
                  >
                    Terms & Conditions
                  </span>
                </p>
              </label>

              {/* Terms panel */}
              <AnimatePresence>
                {showTerms && (
                  <motion.div
                    key="terms"
                    variants={termsVariants}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    style={{ overflow: "hidden" }}
                  >
                    <div className="p-4 rounded-xl border border-border/50 bg-muted/30 text-xs text-muted-foreground max-h-56 overflow-y-auto space-y-2.5 leading-relaxed">
                      <p className="font-bold text-foreground text-sm">Terms and Conditions</p>
                      <p>These Terms govern your access to and use of Scanify. By creating an account, you agree to be legally bound by these Terms.</p>

                      {[
                        ["1. Acceptance", "By using the App you confirm you have read and agreed to these Terms and any future updates."],
                        ["2. Eligibility", "You must be at least 8 years of age to use this App."],
                        ["3. Services", "The App provides food and product analysis for informational purposes only — not medical or nutritional advice."],
                        ["4. Medical Disclaimer", "Consult a qualified healthcare professional before making any dietary or health-related decisions."],
                        ["5. Accuracy", "We do not guarantee information is complete or error-free. Use is at your own risk."],
                        ["6. Acceptable Use", "You agree not to misuse, reverse-engineer, or use the App for any unlawful purpose."],
                        ["7. Intellectual Property", "All content and functionality are the intellectual property of the Company."],
                        ["8. Privacy", "We only store the minimum data necessary for functionality (Email)."],
                        ["9. Third-Party Services", "The App may rely on third-party services. We are not responsible for their practices."],
                        ["10. Warranties", 'The App is provided "as is" without warranties of any kind.'],
                        ["11. Liability", "The Company is not liable for any damages arising from use of the App, to the fullest extent permitted by law."],
                        ["12. Indemnification", "You agree to hold harmless the Company from claims arising from your use of the App."],
                        ["13. Termination", "We may suspend or terminate access at any time for violations of these Terms."],
                        ["14. Governing Law", "These Terms are governed by the laws of India."],
                        ["15. Changes", "Continued use after changes to these Terms constitutes acceptance."],
                        ["16. Contact", "Questions? Email us at ifysolutions45@gmail.com"],
                      ].map(([title, body]) => (
                        <div key={title}>
                          <p className="font-semibold text-foreground">{title}</p>
                          <p>{body}</p>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Submit */}
            <motion.button
              type="submit"
              disabled={anySubmitting || !accepted}
              whileTap={!anySubmitting && accepted ? { scale: 0.97 } : {}}
              transition={{ type: "spring", stiffness: 400, damping: 25 }}
              className={`
                relative w-full py-3.5 rounded-xl font-semibold text-sm
                bg-primary text-primary-foreground
                transition-all duration-200
                disabled:opacity-50 disabled:cursor-not-allowed
                overflow-hidden
              `}
            >
              <AnimatePresence mode="wait">
                {submitting ? (
                  <motion.span
                    key="loading"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="flex items-center justify-center gap-2"
                  >
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    {isLogin ? "Signing in…" : "Creating account…"}
                  </motion.span>
                ) : (
                  <motion.span
                    key="idle"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                  >
                    {isLogin ? "Sign In" : "Create Account"}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3 my-4">
            <div className="flex-1 h-px bg-border/50" />
            <span className="text-xs text-muted-foreground">or</span>
            <div className="flex-1 h-px bg-border/50" />
          </div>

          {/* Google */}
          <motion.button
            onClick={handleGoogleLogin}
            disabled={anySubmitting || !accepted}
            whileTap={!anySubmitting && accepted ? { scale: 0.97 } : {}}
            transition={{ type: "spring", stiffness: 400, damping: 25 }}
            className={`
              w-full py-3.5 border border-border/60 rounded-xl
              flex items-center justify-center gap-2.5
              text-sm font-medium text-foreground
              bg-card hover:bg-muted/50
              transition-all duration-150
              disabled:opacity-50 disabled:cursor-not-allowed
            `}
          >
            <AnimatePresence mode="wait">
              {googleSubmitting ? (
                <motion.span
                  key="g-loading"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center gap-2"
                >
                  <div className="w-4 h-4 border-2 border-foreground/20 border-t-foreground/70 rounded-full animate-spin" />
                  Connecting…
                </motion.span>
              ) : (
                <motion.span
                  key="g-idle"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center gap-2.5"
                >
                  <GoogleIcon />
                  Continue with Google
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>

        </motion.div>
      </div>
    </div>
  );
};

export default Auth;