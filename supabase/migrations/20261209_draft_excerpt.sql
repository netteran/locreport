-- A draft can carry its own summary (the deck under the headline and the meta
-- description). approveDraft uses it when the reviewer leaves the Summary field
-- as is; empty or null falls back to the opening sentences, as before.
alter table public.drafts add column if not exists excerpt text;
