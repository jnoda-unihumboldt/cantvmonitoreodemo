import { useState, useEffect, useCallback } from "react";
import { User, LogOut, Shield, UserCircle, Sun, Moon, Timer, RefreshCw, AlertCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import cantvLogo from "@/assets/cantv-logo-blanco.avif";
import { SidebarTrigger } from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

const DashboardHeader = () => {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  
  const userName = localStorage.getItem("userName") || "Usuario";
  const userRole = localStorage.getItem("userRole") || "viewer";
  const userEmail = localStorage.getItem("userEmail") || "usuario@demo.local";
  
  const isAdmin = userRole === "administrador" || userRole === "admin";
  const isGestor = userRole === "gestor de datos";

  const getRoleDisplay = () => {
    if (isAdmin) return "Administrador";
    if (isGestor) return "Gestor de Datos";
    if (userRole === "viewer") return "Analista (Solo Lectura)";
    return "Empleado";
  };

  const handleLogout = useCallback(() => {
    localStorage.removeItem("authenticated");
    localStorage.removeItem("userRole");
    localStorage.removeItem("userName");
    localStorage.removeItem("userEmail");
    localStorage.removeItem("sessionExpiry");
    navigate("/");
  }, [navigate]);

  // SESSION TIMER LOGIC
  const SESSION_DURATION = 15 * 60; // 15 minutos
  const MODAL_DURATION = 15; // 15 segundos
  const [timeLeft, setTimeLeft] = useState<number>(SESSION_DURATION);
  const [showExpiryModal, setShowExpiryModal] = useState(false);
  const [modalTimeLeft, setModalTimeLeft] = useState(MODAL_DURATION);

  const resetSession = useCallback(() => {
    const newExpiry = Date.now() + SESSION_DURATION * 1000;
    localStorage.setItem("sessionExpiry", newExpiry.toString());
    setTimeLeft(SESSION_DURATION);
    setShowExpiryModal(false);
  }, [SESSION_DURATION]);

  useEffect(() => {
    const checkSession = () => {
      const savedExpiry = localStorage.getItem("sessionExpiry");
      const expiryTime = savedExpiry ? parseInt(savedExpiry, 10) : 0;
      
      if (!expiryTime) {
        handleLogout();
        return;
      }

      const now = Date.now();
      const hardExpiryTime = expiryTime + MODAL_DURATION * 1000;

      // 1. Si ya se superó el tiempo límite total (sesión + gracia), cerrar sesión de inmediato
      if (now >= hardExpiryTime) {
        handleLogout();
        return;
      }

      // 2. Si ya expiró el tiempo de sesión principal pero estamos dentro del tiempo de gracia
      if (now >= expiryTime) {
        const remainingGrace = Math.max(0, Math.floor((hardExpiryTime - now) / 1000));
        setTimeLeft(0);
        setModalTimeLeft(remainingGrace);
        setShowExpiryModal((prev) => {
          if (!prev) return true;
          return prev;
        });
        if (remainingGrace <= 0) {
          handleLogout();
        }
        return;
      }

      // 3. Sesión activa: actualizar el tiempo restante y asegurarse de que el modal esté cerrado
      const remaining = Math.max(0, Math.floor((expiryTime - now) / 1000));
      setTimeLeft(remaining);
      setShowExpiryModal((prev) => {
        if (prev) return false;
        return prev;
      });
    };

    // Ejecutar al montar y cada segundo
    checkSession();
    const interval = setInterval(checkSession, 1000);

    // Responder de inmediato cuando el usuario vuelve a enfocar la pestaña
    window.addEventListener("focus", checkSession);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", checkSession);
    };
  }, [handleLogout]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <header className="h-14 w-full min-w-full max-w-full border-b border-white/10 bg-gradient-to-r from-[#a21caf] via-[#581c87] via-[45%] to-[#3b82f6] flex items-center justify-between px-4 shrink-0 shadow-md">
      <div className="flex items-center gap-3">
        <SidebarTrigger className="text-white hover:bg-white/10 hover:text-white dark:text-white dark:hover:bg-white/10" />
        <img src={cantvLogo} alt="CANTV Logo" className="h-16 sm:h-[4.5rem] md:h-[5rem]" />
      </div>

      <div className="flex items-center gap-3">
        {/* Temporizador de Sesión */}
        <div className="hidden md:flex items-center gap-2 bg-white/10 px-3 py-1.5 rounded-full border border-white/20">
          <Timer className="w-4 h-4 text-white/80" />
          <span className={`text-xs font-mono font-medium ${timeLeft < 60 ? 'text-red-300 animate-pulse' : 'text-white'}`}>
            {formatTime(timeLeft)}
          </span>
          <button 
            onClick={resetSession}
            title="Extender sesión"
            className="ml-1 p-0.5 hover:bg-white/10 rounded-full transition-colors group"
          >
            <RefreshCw className="w-3.5 h-3.5 text-white/60 group-hover:text-white group-hover:rotate-180 transition-all duration-500" />
          </button>
        </div>

        <div id="header-actions-portal" className="flex items-center gap-2 empty:hidden mr-1"></div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2 rounded-full p-1 focus:outline-none focus:ring-2 focus:ring-white/50 focus:ring-offset-2 focus:ring-offset-indigo-800 hover:opacity-90"
              aria-label="Ver perfil"
            >
              <span className="text-sm text-white hidden sm:block font-medium">
                {userName}
              </span>
              <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center ring-2 ring-white/20">
                <User className="w-5 h-5 text-white" />
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <UserCircle className="h-9 w-9 rounded-full bg-muted p-1.5 text-muted-foreground" />
                  <div>
                    <p className="font-medium text-foreground">{userName}</p>
                    <p className="text-xs text-muted-foreground">{userEmail}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {isAdmin ? (
                    <>
                      <Shield className="h-4 w-4 text-primary" />
                      <span className="text-xs font-medium text-primary">Administrador</span>
                    </>
                  ) : isGestor ? (
                    <>
                      <UserCircle className="h-4 w-4 text-primary" />
                      <span className="text-xs font-medium text-primary">Gestor de Datos</span>
                    </>
                  ) : (
                    <span className="text-xs text-muted-foreground font-medium">Empleado</span>
                  )}
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="cursor-pointer"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="mr-2 h-4 w-4 text-amber-500" />
                  <span>Modo claro</span>
                </>
              ) : (
                <>
                  <Moon className="mr-2 h-4 w-4 text-slate-500" />
                  <span>Modo oscuro</span>
                </>
              )}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={handleLogout}
              className="cursor-pointer text-destructive focus:text-destructive focus:bg-destructive/15 dark:text-red-400 dark:focus:bg-red-950/50 dark:focus:text-red-300"
            >
              <LogOut className="mr-2 h-4 w-4" />
              Cerrar sesión
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog open={showExpiryModal} onOpenChange={(open) => {
        if (!open) handleLogout();
      }}>
        <DialogContent className="sm:max-w-[320px] bg-slate-900/95 border-white/10 backdrop-blur-xl shadow-2xl p-0 overflow-hidden rounded-2xl">
          <div className="p-5">
            <DialogHeader className="mb-2">
              <div className="mx-auto w-10 h-10 bg-yellow-500/10 rounded-full flex items-center justify-center mb-3">
                <AlertCircle className="w-5 h-5 text-yellow-500" />
              </div>
              <DialogTitle className="text-center text-lg font-bold text-white">
                ¿Sigues ahí?
              </DialogTitle>
              <DialogDescription className="text-center text-slate-400 pt-1 text-xs leading-relaxed">
                Tu sesión está a punto de expirar por seguridad.
              </DialogDescription>
            </DialogHeader>
            
            <div className="flex flex-col items-center justify-center py-2">
              <div className="text-5xl font-mono font-black text-white mb-4 tracking-tighter">
                {modalTimeLeft}s
              </div>
              
              {/* Barra de progreso visual */}
              <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                <div 
                  className="bg-primary h-full transition-all duration-1000 ease-linear shadow-[0_0_10px_rgba(59,130,246,0.5)]" 
                  style={{ width: `${(modalTimeLeft / MODAL_DURATION) * 100}%` }}
                />
              </div>
            </div>
          </div>

          <div className="bg-white/5 p-4 flex flex-col sm:flex-row gap-3">
            <Button 
              variant="ghost" 
              onClick={handleLogout}
              className="flex-1 text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              Cerrar Sesión
            </Button>
            <Button 
              onClick={resetSession}
              className="flex-1 bg-primary hover:bg-primary/90 text-white font-semibold shadow-lg shadow-primary/20"
            >
              Extender Sesión
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </header>
  );
};

export default DashboardHeader;
