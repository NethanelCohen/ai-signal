-- End-to-end task plans (content-as-code, synced from content/tasks.json). Readable publicly like the rest of ais.tasks.
alter table ais.tasks add column plan jsonb;
