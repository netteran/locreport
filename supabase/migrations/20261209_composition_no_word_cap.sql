-- Remove the 2,400-word upper limit on composition target length (owner's call, 2026-12-09).
-- Long, complex analyses are allowed; the 600-word floor stays.
alter table compositions drop constraint if exists compositions_target_words_check;
alter table compositions add constraint compositions_target_words_check check (target_words >= 600);
