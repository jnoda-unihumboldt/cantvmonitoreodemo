-- Table for upload history logs
CREATE TABLE public.upload_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  endpoint_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  uploaded_by TEXT,
  uploaded_email TEXT,
  records_count INTEGER,
  uploaded_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.upload_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read upload_logs" ON public.upload_logs FOR SELECT USING (true);
CREATE POLICY "Auth users can insert upload_logs" ON public.upload_logs FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
