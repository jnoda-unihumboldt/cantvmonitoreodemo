-- Tabla Avance OLT (desde Avance OLT.xlsx)
CREATE TABLE public.avance_olt (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  region TEXT,
  estado TEXT,
  cc_central TEXT,
  nombre_central TEXT,
  cantidad_olt INTEGER,
  proveedor TEXT,
  modelo TEXT,
  modelo_contratacion TEXT,
  tarjetas INTEGER,
  puertos INTEGER,
  tarjetas_insertadas INTEGER,
  fecha_ultima_inserccion DATE,
  fecha_instalacion_real_estimada DATE,
  fecha_aceptacion_migracion DATE,
  estatus_olt TEXT,
  avance TEXT,
  olt_plan_100_huawei TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.avance_olt ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read avance_olt" ON public.avance_olt FOR SELECT USING (true);
CREATE POLICY "Auth users can insert avance_olt" ON public.avance_olt FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Auth users can update avance_olt" ON public.avance_olt FOR UPDATE USING (auth.uid() IS NOT NULL);
CREATE POLICY "Auth users can delete avance_olt" ON public.avance_olt FOR DELETE USING (auth.uid() IS NOT NULL);
