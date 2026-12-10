-- Remove the temporary IP diagnostics (run right after the test).
drop function if exists public.ml_diag_ip(text, text);
drop function if exists public.ml_diag_mask(text);
