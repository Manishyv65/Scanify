const NoInternet = () => {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center text-center px-6 bg-background">
      <h1 className="text-2xl font-bold mb-2">📡 No Internet</h1>
      <p className="text-muted-foreground mb-4">
        You are offline. Please connect to the internet to scan new products.
      </p>

      <p className="text-sm text-muted-foreground">
        You can still view previously scanned items.
      </p>
    </div>
  );
};

export default NoInternet;