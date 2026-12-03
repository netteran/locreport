-- One suggested article per subject. A same-subject pitch updates the existing suggestion
-- (sources merged, title may be reworded) instead of adding another variant of it.
-- Earlier duplicates are folded on the next "Refresh suggestions": they keep their row with
-- merged_into set (hidden from the list) rather than being deleted.
alter table story_groups add column if not exists embedding vector(1536);
alter table story_groups add column if not exists merged_into uuid references story_groups(id) on delete set null;
alter table story_groups add column if not exists subject_checked boolean not null default false;
alter table story_groups add column if not exists previous_titles text[] not null default '{}';
alter table story_groups add column if not exists updated_at timestamptz not null default now();
update story_groups set updated_at = created_at where updated_at > created_at;
create index if not exists story_groups_open_idx on story_groups (updated_at desc) where merged_into is null;
