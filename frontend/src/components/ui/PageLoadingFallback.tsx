interface PageLoadingFallbackProps {
  label?: string;
}

export const PageLoadingFallback = ({ label = "Loading..." }: PageLoadingFallbackProps) => {
  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center px-6">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 rounded-full border-2 border-primary/30 border-t-primary animate-spin" aria-hidden />
        <p className="text-sm text-muted-foreground font-medium">{label}</p>
      </div>
    </div>
  );
};
