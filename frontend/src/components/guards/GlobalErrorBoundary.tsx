import React, { Component, ErrorInfo } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, RefreshCcw, Home } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface Props {
  children: React.ReactNode;
}

export class GlobalErrorBoundary extends Component<{ children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(_: Error) {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("CRITICAL_RUNTIME_ERROR:", error, errorInfo);
    // In production, this would send to Sentry/LogRocket
  }

  handleRecovery = () => {
    this.setState({ hasError: false });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-[10000] bg-background flex items-center justify-center p-6 text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-sm w-full bg-card border border-border rounded-3xl p-8 shadow-2xl"
          >
            <div className="w-16 h-16 bg-destructive/20 text-destructive rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <h2 className="font-display font-bold text-xl text-foreground mb-2">Something went wrong</h2>
            <p className="text-sm text-muted-foreground mb-6">
              The application encountered an unexpected error. We've been notified and are working on a fix.
            </p>
            <div className="flex flex-col gap-3">
              <button
                onClick={this.handleRecovery}
                className="w-full py-3 rounded-xl gradient-primary text-primary-foreground font-bold flex items-center justify-center gap-2"
              >
                <RefreshCcw className="w-4 h-4" /> Try Again
              </button>
              <button
                onClick={() => window.location.href = "/home"}
                className="w-full py-3 rounded-xl bg-muted text-foreground font-bold flex items-center justify-center gap-2"
              >
                <Home className="w-4 h-4" /> Go to Home
              </button>
            </div>
          </motion.div>
        </div>
      );
    }

    return this.props.children;
  }
}
