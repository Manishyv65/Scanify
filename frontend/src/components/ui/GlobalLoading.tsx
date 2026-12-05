import React from "react";
import { motion } from "framer-motion";

interface GlobalLoadingProps {
  isLoading: boolean;
}

export const GlobalLoading: React.FC<GlobalLoadingProps> = ({ isLoading }) => {
  if (!isLoading) return null;

  return (
    <div className="fixed inset-0 z-[9999] bg-background flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="w-12 h-12 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
        <p className="text-sm font-medium text-muted-foreground animate-pulse">Loading Scanify...</p>
      </div>
    </div>
  );
};
