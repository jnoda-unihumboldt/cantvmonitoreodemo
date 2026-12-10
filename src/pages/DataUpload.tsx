import { useState, useEffect, useCallback } from "react";
import { UploadCloud, FileSpreadsheet, CheckCircle2, AlertCircle, Clock, User, Database, History, FileText } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface UploadCardProps {
  title: string;
  description: string;
  expectedFileName: string;
  endpointType: string;
  cardColorClass: string;
  onUploadSuccess?: () => void;
}

interface UploadLog {
  endpoint_type: string;
  file_name: string;
  uploaded_by: string;
  uploaded_email: string;
  uploaded_at: string;
}



const UploadCard = ({ title, description, expectedFileName, endpointType, cardColorClass, onUploadSuccess }: UploadCardProps) => {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const validateAndSetFile = (droppedFile: File) => {
    const nameLower = droppedFile.name.toLowerCase();
    let isValid = false;
    let expectedKeywordsText = "";

    if (endpointType === "gpon") {
      isValid = nameLower.includes("carga gpon") || nameLower.includes("gpon");
      expectedKeywordsText = '"Carga GPON" o "GPON"';
    } else if (endpointType === "poa") {
      isValid = nameLower.includes("plan poa") || nameLower.includes("plan") || nameLower.includes("poa");
      expectedKeywordsText = '"Plan POA", "Plan" o "POA"';
    } else if (endpointType === "olt") {
      isValid = nameLower.includes("avance olt") || nameLower.includes("olt");
      expectedKeywordsText = '"Avance OLT" o "OLT"';
    } else {
      const keyword = expectedFileName.replace('.xlsx', '');
      isValid = nameLower.includes(keyword.toLowerCase());
      expectedKeywordsText = `"${keyword}"`;
    }

    if (!isValid) {
      toast.error(`Nombre de archivo incorrecto. Debe contener: ${expectedKeywordsText}`);
      return;
    }

    if (!nameLower.endsWith('.xlsx')) {
      toast.error('El archivo debe ser un Excel (.xlsx)');
      return;
    }
    setFile(droppedFile);
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const droppedFile = e.dataTransfer.files[0];
      validateAndSetFile(droppedFile);
    }
  }, [expectedFileName]);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!file) return;

    setIsUploading(true);
    const formData = new FormData();
    const userName = localStorage.getItem("userName") || "Desconocido";
    const userEmail = localStorage.getItem("userEmail") || "desconocido@local";

    formData.append("file", file);
    formData.append("uploadedBy", userName);
    formData.append("uploadedEmail", userEmail);

    try {
      const response = await fetch(`/api/upload/${endpointType}`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Error al subir el archivo");
      }

      toast.success(data.message || "Archivo cargado exitosamente");
      setFile(null); // Clear file after successful upload
      onUploadSuccess?.();
    } catch (error: any) {
      console.error(error);
      toast.error(error.message || "Ocurrió un error en la carga de datos");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Card className="flex flex-col h-full border-t-4 shadow-sm hover:shadow-md transition-shadow duration-200" style={{ borderTopColor: cardColorClass }}>
      <CardHeader>
        <CardTitle className="text-xl flex items-center gap-2">
          <FileSpreadsheet className="w-5 h-5" style={{ color: cardColorClass }} />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col justify-between">
        <div
          className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center transition-all duration-200 mb-6 ${
            isDragging 
              ? "border-primary bg-primary/5 scale-[1.02]" 
              : "border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/50"
          }`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <input
            type="file"
            id={`file-upload-${endpointType}`}
            className="hidden"
            accept=".xlsx"
            onChange={handleFileInput}
          />
          
          {!file ? (
            <label htmlFor={`file-upload-${endpointType}`} className="cursor-pointer w-full flex flex-col items-center">
              <UploadCloud className={`w-12 h-12 mb-4 ${isDragging ? "text-primary animate-bounce" : "text-muted-foreground"}`} />
              <h3 className="text-lg font-semibold mb-1">Arrastra tu archivo aquí</h3>
              <p className="text-sm text-muted-foreground mb-4">o haz clic para seleccionar</p>
              <div className="bg-secondary text-secondary-foreground text-xs font-mono px-3 py-1 rounded-md border">
                Que contenga: {expectedFileName.replace('.xlsx', '')}
              </div>
            </label>
          ) : (
            <div className="flex flex-col items-center w-full">
              <CheckCircle2 className="w-12 h-12 text-green-500 mb-4" />
              <h3 className="text-lg font-semibold mb-1 text-primary truncate max-w-[200px]" title={file.name}>
                {file.name}
              </h3>
              <p className="text-xs text-muted-foreground mb-4">
                {(file.size / 1024 / 1024).toFixed(2)} MB
              </p>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => setFile(null)}
                className="text-xs"
              >
                Cambiar archivo
              </Button>
            </div>
          )}
        </div>

        <Button 
          className="w-full" 
          size="lg"
          disabled={!file || isUploading}
          onClick={handleUpload}
          style={{ backgroundColor: file && !isUploading ? cardColorClass : undefined }}
        >
          {isUploading ? "Cargando y procesando..." : "Subir y Actualizar"}
        </Button>
      </CardContent>
    </Card>
  );
};

const DataUpload = () => {
  const [lastUpload, setLastUpload] = useState<UploadLog | null>(null);
  const [loadingLastUpload, setLoadingLastUpload] = useState(true);

  const loadLastUpload = useCallback(async () => {
    setLoadingLastUpload(true);
    try {
      const response = await fetch(`/api/upload/last`);
      if (!response.ok) {
        setLastUpload(null);
      } else {
        const data = await response.json();
        setLastUpload(data);
      }
    } catch (error) {
      setLastUpload(null);
    } finally {
      setLoadingLastUpload(false);
    }
  }, []);

  useEffect(() => {
    loadLastUpload();
  }, [loadLastUpload]);

  const currentYear = new Date().getFullYear();
  const userRole = localStorage.getItem("userRole");

  // Redirigir si es empleado o viewer (solo admin y gestor pueden cargar datos)
  if (userRole === "empleado" || userRole === "viewer") {
    window.location.href = "/dashboard";
    return null;
  }

  return (
    <div className="flex flex-col space-y-6 p-6 pb-24 lg:p-10 animate-in fade-in zoom-in-95 duration-500">
      <div>
        <h1 className="text-3xl font-bold tracking-tight mb-2">Carga de Datos</h1>
        <p className="text-muted-foreground">
          Arrastra y suelta los archivos de Excel para actualizar las bases de datos en tiempo real. 
          Los datos anteriores serán reemplazados por la nueva información.
        </p>
      </div>

      {/* Última carga registrada */}
      <div className="mt-2 animate-in fade-in slide-in-from-top-4 duration-500">
        <Card className={`overflow-hidden border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 backdrop-blur-md shadow-lg rounded-2xl border-l-4 ${
          !lastUpload ? "border-l-slate-300 dark:border-l-slate-700" :
          lastUpload.endpoint_type === "gpon" ? "border-l-fuchsia-500" :
          lastUpload.endpoint_type === "poa" ? "border-l-violet-500" :
          "border-l-blue-500"
        }`}>
          <CardContent className="p-6">
            {loadingLastUpload ? (
              <div className="flex items-center gap-2 py-4">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                <span className="text-sm text-muted-foreground">Cargando información del sistema...</span>
              </div>
            ) : lastUpload ? (
              <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
                {/* Tipo de Carga e Info principal */}
                <div className="flex items-center gap-4">
                  <div className={`p-3 rounded-xl border flex items-center justify-center shrink-0 ${
                    lastUpload.endpoint_type === "gpon"
                      ? "bg-fuchsia-500/10 border-fuchsia-500/20 text-fuchsia-600 dark:text-fuchsia-400"
                      : lastUpload.endpoint_type === "poa"
                      ? "bg-violet-500/10 border-violet-500/20 text-violet-600 dark:text-violet-400"
                      : "bg-blue-500/10 border-blue-500/20 text-blue-600 dark:text-blue-400"
                  }`}>
                    {lastUpload.endpoint_type === "poa" ? (
                      <FileSpreadsheet className="w-6 h-6" />
                    ) : (
                      <Database className="w-6 h-6" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block mb-1.5">
                      Última Carga Registrada
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                        lastUpload.endpoint_type === "gpon"
                          ? "bg-fuchsia-500/10 border-fuchsia-500/20 text-fuchsia-600 dark:text-fuchsia-400"
                          : lastUpload.endpoint_type === "poa"
                          ? "bg-violet-500/10 border-violet-500/20 text-violet-600 dark:text-violet-400"
                          : "bg-blue-500/10 border-blue-500/20 text-blue-600 dark:text-blue-400"
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          lastUpload.endpoint_type === "gpon"
                            ? "bg-fuchsia-500"
                            : lastUpload.endpoint_type === "poa"
                            ? "bg-violet-500"
                            : "bg-blue-500"
                        }`} />
                        {{
                          gpon: 'Histórico GPON',
                          poa: 'Plan POA',
                          olt: 'Avance OLT',
                        }[lastUpload.endpoint_type] || lastUpload.endpoint_type}
                      </span>
                      <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                        Última Carga Registrada
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 mt-2 flex items-center gap-1.5 truncate max-w-[280px] sm:max-w-[400px]" title={lastUpload.file_name}>
                      <FileText className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
                      <span className="truncate">{lastUpload.file_name}</span>
                    </h3>
                  </div>
                </div>

                {/* Detalles de Carga */}
                <div className="flex flex-wrap items-center gap-6 md:gap-10 w-full lg:w-auto pt-4 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800/80">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-slate-100 dark:bg-slate-800/60 rounded-lg text-slate-400 dark:text-slate-500 shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 dark:text-slate-500 block">Responsable</span>
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block truncate max-w-[150px]" title={lastUpload.uploaded_email}>
                        {lastUpload.uploaded_by || lastUpload.uploaded_email || 'Sistema'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-slate-100 dark:bg-slate-800/60 rounded-lg text-slate-400 dark:text-slate-500 shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 dark:text-slate-500 block">Fecha y Hora</span>
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                        {new Date(lastUpload.uploaded_at).toLocaleString('es-VE', { dateStyle: 'medium', timeStyle: 'short' })}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 py-2 text-amber-600 dark:text-amber-400">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span className="text-sm">Aún no se han registrado cargas en el sistema para esta base de datos.</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        <UploadCard
          title="Histórico GPON"
          description="Actualiza la tabla de gpon_historico"
          expectedFileName="Carga GPON.xlsx"
          endpointType="gpon"
          cardColorClass="#d946ef" // fuchsia-500
          onUploadSuccess={loadLastUpload}
        />
        <UploadCard
          title="Plan POA"
          description={`Actualiza la tabla de plan_poa_${currentYear}`}
          expectedFileName="Plan POA.xlsx"
          endpointType="poa"
          cardColorClass="#8b5cf6" // violet-500
          onUploadSuccess={loadLastUpload}
        />
        <UploadCard
          title="Avance OLT"
          description="Actualiza la tabla de avance_olt"
          expectedFileName="Avance OLT.xlsx"
          endpointType="olt"
          cardColorClass="#3b82f6" // blue-500
          onUploadSuccess={loadLastUpload}
        />
      </div>
      
      <div className="mt-8 bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 rounded-lg p-4 flex gap-3 text-blue-800 dark:text-blue-300">
        <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
        <div className="text-sm">
          <p className="font-semibold mb-1">Información Importante</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Asegúrate de que los nombres de los archivos contengan las palabras requeridas o relacionadas (ej. 'Carga GPON', 'GPON', 'Avance OLT', 'Plan', etc.).</li>
            <li>Al hacer clic en "Subir y Actualizar", se vaciará la tabla correspondiente y se llenará con los datos del Excel. Esta acción no se puede deshacer.</li>
            <li>El procesamiento puede tardar varios segundos dependiendo del tamaño del archivo.</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default DataUpload;
