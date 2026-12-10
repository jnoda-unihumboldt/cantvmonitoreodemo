import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import cantvLogo from "@/assets/cantv-logo-blanco.avif";
import loginBg from "@/assets/login-bg.png";

const Login = () => {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    // Leer del formulario por si el navegador autocompletó sin disparar onChange
    const form = e.currentTarget;
    const formUser = (form.querySelector('#email') as HTMLInputElement)?.value?.trim() ?? email.trim();
    const formPass = (form.querySelector('#password') as HTMLInputElement)?.value?.trim() ?? password.trim();

    try {
      const resp = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: formUser, password: formPass })
      });

      const data = await resp.json();

      if (!resp.ok) {
        setError(data.error || "Error al iniciar sesión");
      } else {
        localStorage.setItem("authenticated", "true");
        localStorage.setItem("userRole", data.user.rol);
        localStorage.setItem("userName", data.user.nombre);
        localStorage.setItem("userEmail", data.user.email);
        
        // Iniciar temporizador de sesión (15 minutos)
        const SESSION_DURATION = 15 * 60;
        const expiryTime = Date.now() + SESSION_DURATION * 1000;
        localStorage.setItem("sessionExpiry", expiryTime.toString());

        navigate("/dashboard");
      }
    } catch (err: any) {
      setError("No se pudo conectar al servidor. Verifica tu conexión.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      {/* Imagen de fondo */}
      <img
        src={loginBg}
        alt="Fondo CANTV"
        className="absolute inset-0 w-full h-full object-cover"
        aria-hidden="true"
      />
      {/* Capa de gradiente oscuro sobre el fondo para legibilidad */}
      <div className="absolute inset-0 bg-gradient-to-br from-slate-900/80 via-slate-900/60 to-black/80 backdrop-blur-[2px]" />

      {/* Cuadro login: tonalidad blanca tipo glass */}
      <div className="relative z-10 w-full max-w-[400px] flex flex-col items-center justify-center">
        <div className="w-full rounded-3xl login-glass-white p-6 sm:p-7 animate-in fade-in zoom-in-95 duration-500">
          {/* Logo y encabezado */}
          <div className="flex flex-col items-center text-center mb-5">
            <div className="rounded-2xl p-3 bg-white/15 ring-1 ring-white/25 mb-3">
              <img
                src={cantvLogo}
                alt="CANTV Logo"
                className="w-20 h-auto"
              />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              Iniciar sesión
            </h1>
            <p className="text-sm text-white/90 mt-0.5">
              Ingresa tus credenciales para continuar
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-white font-medium text-sm">
                Correo Electrónico
              </Label>
              <Input
                id="email"
                type="email"
                placeholder="admin@demo.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="h-10 rounded-xl bg-white/15 border-white/30 text-white placeholder:text-white/60 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:border-white/50 transition-all"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-white font-medium text-sm">
                Contraseña
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Contraseña"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="h-10 pr-12 rounded-xl bg-white/15 border-white/30 text-white placeholder:text-white/60 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:border-white/50 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/80 hover:text-white transition-colors rounded-lg p-1.5 hover:bg-white/20"
                  tabIndex={-1}
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>


            <Button
              type="submit"
              className="w-full h-10 rounded-xl text-base font-semibold bg-primary hover:bg-primary/90 text-primary-foreground transition-all flex items-center justify-center gap-2 group"
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                  Ingresando...
                </>
              ) : (
                <>
                  Ingresar
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </>
              )}
            </Button>

            {error && (
              <p className="text-sm text-red-200 text-center font-medium bg-red-500/20 py-2 rounded-xl">
                {error}
              </p>
            )}

            <div className="rounded-xl bg-white/10 border border-white/20 p-3 text-xs text-white/90 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-white">Versión Demo (datos ficticios)</span>
                <button
                  type="button"
                  onClick={() => {
                    setEmail("admin@demo.local");
                    setPassword("demo123");
                    setError("");
                  }}
                  className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-white/20 hover:bg-white/30 text-white transition-colors"
                >
                  Autocompletar
                </button>
              </div>
              <p className="text-white/80">
                Acceso rápido: <code className="bg-black/25 px-1.5 py-0.5 rounded">admin@demo.local</code> /{" "}
                <code className="bg-black/25 px-1.5 py-0.5 rounded">demo123</code>
              </p>
            </div>
          </form>
        </div>

        <p className="text-center text-xs text-white/70 mt-4">
          © {new Date().getFullYear()} CANTV — Todos los derechos reservados
        </p>
      </div>
    </div>
  );
};

export default Login;
