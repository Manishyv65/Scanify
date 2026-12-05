import { useNavigate, useLocation } from "react-router-dom"; 
import { useEffect } from "react"; 
import { AlertTriangle, ArrowLeft, Home } from "lucide-react"; 
import { motion } from "framer-motion"; 

const NotFound = () => { 
  const location = useLocation(); 
  const navigate = useNavigate(); 

  useEffect(() => { 
    void 0; 
  }, [location.pathname]); 

  return ( 
    <div className="min-h-screen bg-background text-foreground flex flex-col"> 
      <div className="safe-top" /> 

      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center"> 
        <motion.div 
          initial={{ opacity: 0, scale: 0.8 }} 
          animate={{ opacity: 1, scale: 1 }} 
          className="w-20 h-20 rounded-2xl bg-destructive/10 flex items-center justify-center mb-6" 
        > 
          <AlertTriangle className="w-10 h-10 text-destructive" /> 
        </motion.div> 

        <motion.h1 
          initial={{ opacity: 0, y: 20 }} 
          animate={{ opacity: 1, y: 0 }} 
          transition={{ delay: 0.1 }} 
          className="font-display text-6xl font-bold text-foreground mb-2" 
        > 
          404 
        </motion.h1> 

        <motion.p 
          initial={{ opacity: 0, y: 20 }} 
          animate={{ opacity: 1, y: 0 }} 
          transition={{ delay: 0.2 }} 
          className="text-muted-foreground text-base mb-8" 
        > 
          This page doesn't exist 
        </motion.p> 

        <motion.div 
          initial={{ opacity: 0, y: 20 }} 
          animate={{ opacity: 1, y: 0 }} 
          transition={{ delay: 0.3 }} 
          className="flex flex-col gap-3 w-full max-w-xs" 
        > 
          <button 
            onClick={() => navigate(-1)} 
            className="w-full py-3.5 bg-card border border-border rounded-xl font-semibold text-foreground flex items-center justify-center gap-2 active:scale-[0.97] transition-transform touch-target" 
          > 
            <ArrowLeft className="w-5 h-5" /> 
            Go Back 
          </button> 

          <button 
            onClick={() => navigate("/")} 
            className="w-full py-3.5 gradient-primary rounded-xl font-bold text-primary-foreground flex items-center justify-center gap-2 active:scale-[0.97] transition-transform glow-primary touch-target" 
          > 
            <Home className="w-5 h-5" /> 
            Go Home 
          </button> 
        </motion.div> 
      </div> 

      <div className="safe-bottom" /> 
    </div> 
  ); 
}; 

export default NotFound;