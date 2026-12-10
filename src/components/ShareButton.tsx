import { useState } from "react";
import { Share2, Check, Copy, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";

interface ShareButtonProps {
  viewName: string;
  filters: Record<string, any>;
  className?: string;
}

export function ShareButton({ viewName, filters, className }: ShareButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [copied, setCopied] = useState(false);

  const handleShareClick = async () => {
    setIsOpen(true);
    setIsGenerating(true);
    setShareUrl("");
    setCopied(false);

    try {
      const response = await fetch("/api/shares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          view_name: viewName,
          filters: filters,
        }),
      });

      if (!response.ok) {
        throw new Error("Error al generar el enlace");
      }

      const data = await response.json();
      const origin = window.location.origin;
      setShareUrl(`${origin}/share/${data.token}`);
    } catch (error) {
      console.error(error);
      toast.error("Ocurrió un error al generar el enlace de compartir.");
      setIsOpen(false);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success("Enlace copiado al portapapeles");
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error(err);
      toast.error("No se pudo copiar el enlace");
    }
  };

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={handleShareClick}
        className={className || "h-9 px-3 text-xs gap-1.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 border-none shadow-sm transition-colors"}
      >
        <Share2 className="h-3.5 w-3.5" />
        Compartir Vista
      </Button>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="sm:max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Share2 className="h-5 w-5 text-emerald-500" />
              Compartir Vista de Solo Lectura
            </DialogTitle>
            <DialogDescription>
              Cualquier persona con este enlace podrá ver esta gráfica exactamente como la configuraste.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center space-x-2 mt-4">
            <div className="flex-1 max-w-full">
              {isGenerating ? (
                <div className="flex items-center justify-center h-10 w-full bg-slate-100 dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700">
                  <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                  <span className="ml-2 text-sm text-slate-500">Generando enlace...</span>
                </div>
              ) : (
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="w-full text-sm bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-md px-3 py-2 outline-none focus:ring-2 focus:ring-emerald-500/50"
                  onFocus={(e) => e.target.select()}
                />
              )}
            </div>
            {!isGenerating && (
              <Button
                type="button"
                size="icon"
                onClick={handleCopy}
                className={`shrink-0 transition-colors ${copied ? "bg-emerald-500 hover:bg-emerald-600 text-white" : "bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200"}`}
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Nota: La vista compartida no mostrará los menús laterales ni opciones de configuración para mantener un perfil visual de solo lectura.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
