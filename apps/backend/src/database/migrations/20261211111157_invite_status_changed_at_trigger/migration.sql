UPDATE shift_instance_invites SET status_changed_at = updated_at;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION set_shift_instance_invite_status_changed_at() RETURNS trigger AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.status_changed_at := now();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE OR REPLACE TRIGGER shift_instance_invites_status_changed_at BEFORE UPDATE ON shift_instance_invites
  FOR EACH ROW EXECUTE FUNCTION set_shift_instance_invite_status_changed_at();
