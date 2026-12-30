CREATE TABLE order_event (
 sequence bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 account bigint NOT NULL,
 order_id text NOT NULL,
 ticket jsonb NOT NULL,
 FOREIGN KEY (account, order_id) REFERENCES paper_order(account,id)
);
CREATE INDEX order_events ON order_event(account, order_id, sequence);
CREATE INDEX fill_history ON journal(account,order_id,id DESC) WHERE order_id IS NOT NULL;
INSERT INTO order_event(account,order_id,ticket) SELECT account,id,ticket FROM paper_order;
CREATE TRIGGER immutable_order_event BEFORE UPDATE OR DELETE ON order_event
 FOR EACH ROW EXECUTE FUNCTION immutable_entry();

CREATE FUNCTION record_order() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND (OLD.ticket->>'status' NOT IN ('Pending','Partial')
    OR NEW.ticket->>'status' NOT IN ('Partial','Filled','Canceled','Expired','Rejected')
    OR (NEW.ticket->>'filled')::bigint < (OLD.ticket->>'filled')::bigint) THEN
    RAISE EXCEPTION 'Invalid order transition';
 END IF;
 INSERT INTO order_event(account,order_id,ticket) VALUES(NEW.account,NEW.id,NEW.ticket);
 RETURN NEW;
END $$;
CREATE TRIGGER append_order AFTER INSERT OR UPDATE ON paper_order
 FOR EACH ROW EXECUTE FUNCTION record_order();
