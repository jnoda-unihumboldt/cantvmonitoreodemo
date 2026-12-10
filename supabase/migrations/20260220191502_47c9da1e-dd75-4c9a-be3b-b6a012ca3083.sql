
-- Table for GPON 2021-2025 historical data
CREATE TABLE public.gpon_historico (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  n INTEGER,
  region TEXT,
  estado TEXT,
  municipio TEXT,
  parroquia TEXT,
  codigo_central TEXT,
  central TEXT,
  localidad TEXT,
  tipo_nodo TEXT,
  modalidad TEXT,
  sub_modalidad TEXT,
  iniciativa TEXT,
  anio_entrega INTEGER,
  puertos_certificados INTEGER,
  proveedor TEXT,
  inicio_construccion TEXT,
  mes_numero INTEGER,
  mes TEXT,
  odn TEXT,
  sector TEXT,
  fecha_publicacion_ggpm DATE,
  estatus TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Table for Plan POA 2026
CREATE TABLE public.plan_poa_2026 (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  region TEXT,
  estado TEXT,
  municipio TEXT,
  mes TEXT,
  puertos_construir INTEGER,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.gpon_historico ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_poa_2026 ENABLE ROW LEVEL SECURITY;

-- Public read policies (monitoring data is shared)
CREATE POLICY "Allow public read gpon_historico" ON public.gpon_historico FOR SELECT USING (true);
CREATE POLICY "Allow public read plan_poa_2026" ON public.plan_poa_2026 FOR SELECT USING (true);

-- Only authenticated users can insert/update/delete
CREATE POLICY "Auth users can insert gpon_historico" ON public.gpon_historico FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Auth users can update gpon_historico" ON public.gpon_historico FOR UPDATE USING (auth.uid() IS NOT NULL);
CREATE POLICY "Auth users can delete gpon_historico" ON public.gpon_historico FOR DELETE USING (auth.uid() IS NOT NULL);

CREATE POLICY "Auth users can insert plan_poa_2026" ON public.plan_poa_2026 FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Auth users can update plan_poa_2026" ON public.plan_poa_2026 FOR UPDATE USING (auth.uid() IS NOT NULL);
CREATE POLICY "Auth users can delete plan_poa_2026" ON public.plan_poa_2026 FOR DELETE USING (auth.uid() IS NOT NULL);

-- Storage bucket for Excel uploads
INSERT INTO storage.buckets (id, name, public) VALUES ('excel-files', 'excel-files', false);

CREATE POLICY "Auth users can upload excel files" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'excel-files' AND auth.uid() IS NOT NULL);
CREATE POLICY "Auth users can read excel files" ON storage.objects FOR SELECT USING (bucket_id = 'excel-files' AND auth.uid() IS NOT NULL);
CREATE POLICY "Auth users can delete excel files" ON storage.objects FOR DELETE USING (bucket_id = 'excel-files' AND auth.uid() IS NOT NULL);

-- Storage bucket for generated TXT files
INSERT INTO storage.buckets (id, name, public) VALUES ('txt-previews', 'txt-previews', true);

CREATE POLICY "Anyone can read txt previews" ON storage.objects FOR SELECT USING (bucket_id = 'txt-previews');
CREATE POLICY "Auth users can upload txt previews" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'txt-previews' AND auth.uid() IS NOT NULL);
CREATE POLICY "Auth users can delete txt previews" ON storage.objects FOR DELETE USING (bucket_id = 'txt-previews' AND auth.uid() IS NOT NULL);
