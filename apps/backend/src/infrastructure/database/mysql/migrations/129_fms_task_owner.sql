-- A task owner handles unassigned merchant steps without changing the original creator.
ALTER TABLE fms_instances
  ADD COLUMN task_owner_id CHAR(36) NULL DEFAULT NULL AFTER creator_id,
  ADD CONSTRAINT fk_fms_instances_task_owner
    FOREIGN KEY (task_owner_id) REFERENCES employees(id) ON DELETE RESTRICT;
