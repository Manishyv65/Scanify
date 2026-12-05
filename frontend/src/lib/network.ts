// src/lib/network.ts

export async function isInternetAvailable(): Promise<boolean> {
  try {
    const res = await fetch("https://www.google.com/generate_204", {
      method: "GET",
      cache: "no-store",
    });

    return res.status === 204;
  } catch {
    return false;
  }
}