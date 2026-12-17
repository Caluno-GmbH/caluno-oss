CREATE OR REPLACE TRIGGER memberships_change_feed AFTER INSERT OR UPDATE OR DELETE ON memberships
  FOR EACH ROW EXECUTE FUNCTION record_change_feed_entry('memberships', 'user_id');
