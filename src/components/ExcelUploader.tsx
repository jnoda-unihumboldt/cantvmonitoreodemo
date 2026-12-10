import { useState, useCallback } from "react";
import { Upload, FileSpreadsheet, CheckCircle2, AlertCircle, Loader2, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";

interface ProcessResult {
  sheet: string;
  rows: number;
  txtUrl?: string;
}

const currentYear = new Date().getFullYear();

const EXPECTED_FILES = [
  { key: "file_gpon", label: `GPON 2021-${currentYear}.xlsx`, accept: ".xlsx,.xls" },
  { key: "file_poa", label: `Plan POA ${currentYear}.xlsx`, accept: ".xlsx,.xls" },
  { key: "file_olt", label: "Avance OLT.xlsx", accept: ".xlsx,.xls" },
] as const;

const ExcelUploader = () => {
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [results, setResults] = useState<ProcessResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<Record<string, File | null>>({
    file_gpon: null,
    file_poa: null,
    file_olt: null,
  });
  const { toast } = useToast();

  const processFiles = async () => {
    toast({
      title: "Carga Deshabilitada",
      description: "Por favor, utiliza el script 'actualizar_db.py' en la terminal para cargar los Excel.",
      variant: "destructive"
    });
    setFiles({ file_gpon: null, file_poa: null, file_olt: null });
  };

  const handleFileChange = useCallback((key: string, file: File | null) => {
    if (file && !file.name.endsWith(".xlsx") && !file.name.endsWith(".xls")) {
      return;
    }
    setFiles((prev) => ({ ...prev, [key]: file }));
    setError(null);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const items = e.dataTransfer.files;
    for (let i = 0; i < items.length; i++) {
      const file = items[i];
      const name = (file.name ?? "").toLowerCase();
      if (name.includes("gpon") && name.includes("2021")) handleFileChange("file_gpon", file);
      else if (name.includes("plan poa") && name.includes(String(currentYear))) handleFileChange("file_poa", file);
      else if (name.includes("avance") && name.includes("olt")) handleFileChange("file_olt", file);
    }
  }, [handleFileChange]);

  const clearFile = (key: string) => handleFileChange(key, null);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            Cargar archivos Excel
          </CardTitle>
          <CardDescription>
            Sube uno, dos o los tres archivos: <strong>GPON 2021-{currentYear}.xlsx</strong>, <strong>Plan POA {currentYear}.xlsx</strong> y <strong>Avance OLT.xlsx</strong>. Cada archivo actualiza su tabla en la base de datos.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {EXPECTED_FILES.map(({ key, label, accept }) => (
            <div key={key} className="flex items-center gap-3 flex-wrap">
              <label className="text-sm font-medium min-w-[200px]">{label}</label>
              <div className="flex items-center gap-2">
                <input
                  type="file"
                  accept={accept}
                  className="text-sm file:mr-2 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
                  onChange={(e) => handleFileChange(key, e.target.files?.[0] ?? null)}
                  disabled={isProcessing}
                />
                {files[key] && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => clearFile(key)}
                    disabled={isProcessing}
                  >
                    Quitar
                  </Button>
                )}
              </div>
              {files[key] && (
                <span className="text-xs text-muted-foreground">
                  {files[key]!.name}
                </span>
              )}
            </div>
          ))}

          <div
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${isDragging
                ? "border-primary bg-primary/5"
                : "border-muted-foreground/25"
              }`}
          >
            <p className="text-sm text-muted-foreground">
              También puedes arrastrar aquí los archivos (se asignan por nombre).
            </p>
          </div>

          <Button
            onClick={processFiles}
            disabled={isProcessing || !Object.values(files).some(Boolean)}
          >
            {isProcessing ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Procesando…
              </>
            ) : (
              <>
                <Upload className="mr-2 h-4 w-4" />
                Procesar archivos
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {error && (
        <Card className="border-destructive/50">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <p>{error}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {results.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-primary">
              <CheckCircle2 className="h-5 w-5" />
              Resultados del procesamiento
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {results.map((r, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between p-3 rounded-lg bg-muted/50"
                >
                  <div>
                    <p className="font-medium">{r.sheet}</p>
                    <p className="text-sm text-muted-foreground">
                      {r.rows} filas procesadas
                    </p>
                  </div>
                  {r.txtUrl && (
                    <Button variant="outline" size="sm" asChild>
                      <a href={r.txtUrl} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="h-4 w-4 mr-1" />
                        Ver TXT
                      </a>
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default ExcelUploader;
