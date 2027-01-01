-- 审计日志只允许追加，禁止应用层或数据库层修改、删除已有记录。
CREATE OR REPLACE FUNCTION "prevent_audit_log_mutation"()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only and cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "AuditLog_prevent_update" ON "AuditLog";
CREATE TRIGGER "AuditLog_prevent_update"
BEFORE UPDATE ON "AuditLog"
FOR EACH ROW
EXECUTE FUNCTION "prevent_audit_log_mutation"();

DROP TRIGGER IF EXISTS "AuditLog_prevent_delete" ON "AuditLog";
CREATE TRIGGER "AuditLog_prevent_delete"
BEFORE DELETE ON "AuditLog"
FOR EACH ROW
EXECUTE FUNCTION "prevent_audit_log_mutation"();
