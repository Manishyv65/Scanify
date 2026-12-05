import { useRef, useEffect } from "react";

const PARTICLE_COUNT = 35;
const CONNECTION_DISTANCE = 100;

const ParticleCanvas = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    console.log("[Debug] ParticleCanvas: useEffect started");
    const canvas = canvasRef.current;
    if (!canvas) {
      console.error("[Debug] ParticleCanvas: canvasRef.current is null");
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      console.error("[Debug] ParticleCanvas: could not get 2d context");
      return;
    }
    console.log("[Debug] ParticleCanvas: canvas and ctx initialized");

    let animId: number | null = null;
    let isVisible = true;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();

    class Particle {
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      color: string;

      constructor() {
        this.x = Math.random() * canvas!.width;
        this.y = Math.random() * canvas!.height;
        this.z = Math.random() * 1000;
        this.vx = (Math.random() - 0.5) * 0.3;
        this.vy = (Math.random() - 0.5) * 0.3;
        this.vz = Math.random() * 1 + 0.5;
        this.color = Math.random() > 0.5 ? "#f97316" : "#06b6d4";
      }

      update() {
        this.x += this.vx;
        this.y += this.vy;
        this.z -= this.vz;
        if (this.z <= 0) this.z = 1000;
        if (this.x < 0 || this.x > canvas!.width) this.vx *= -1;
        if (this.y < 0 || this.y > canvas!.height) this.vy *= -1;
      }

      draw() {
        const scale = 800 / (800 + this.z);
        const x = this.x * scale + (canvas!.width / 2) * (1 - scale);
        const y = this.y * scale + (canvas!.height / 2) * (1 - scale);
        const size = 2 * scale;
        const alpha = (1 - this.z / 1000) * 0.6;

        // Use rgba for maximum compatibility on Android/iOS webviews
        const colorRGB = this.color === "#f97316" ? "249, 115, 22" : "6, 182, 212";
        ctx!.fillStyle = `rgba(${colorRGB}, ${alpha})`;
        ctx!.beginPath();
        ctx!.arc(x, y, size, 0, Math.PI * 2);
        ctx!.fill();
      }
    }

    const particles = Array.from({ length: PARTICLE_COUNT }, () => new Particle());

    const animate = () => {
      if (!isVisible) {
        animId = null;
        return;
      }

      try {
        // Use a solid color first to avoid transparency buildup issues on some Android devices
        ctx.fillStyle = "rgb(2, 6, 23)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Semi-transparent overlay for the trail effect
        ctx.fillStyle = "rgba(2, 6, 23, 0.1)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        particles.forEach((p) => {
          p.update();
          p.draw();
        });
        for (let i = 0; i < particles.length; i++) {
          for (let j = i + 1; j < particles.length; j++) {
            const dx = particles[i].x - particles[j].x;
            const dy = particles[i].y - particles[j].y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < CONNECTION_DISTANCE) {
              ctx.strokeStyle = `rgba(249, 115, 22, ${0.15 * (1 - dist / CONNECTION_DISTANCE)})`;
              ctx.lineWidth = 0.5;
              ctx.beginPath();
              ctx.moveTo(particles[i].x, particles[i].y);
              ctx.lineTo(particles[j].x, particles[j].y);
              ctx.stroke();
            }
          }
        }
      } catch (e) {
        console.error("[Debug] ParticleCanvas: Error in animate loop", e);
      }
      animId = requestAnimationFrame(animate);
    };
    animate();

    // Pause animation when tab is not visible
    const handleVisibility = () => {
      isVisible = !document.hidden;
      if (isVisible && animId === null) {
        animate();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (animId !== null) cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-[-1] pointer-events-none"
      style={{
        background: "rgb(2, 6, 23)",
        touchAction: "none"
      }}
    />
  );
};

export default ParticleCanvas;
