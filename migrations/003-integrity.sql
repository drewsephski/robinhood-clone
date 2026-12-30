-- Apply only after reconciling existing rows. IS TRUE closes the SQL NULL loophole.
ALTER TABLE journal ADD CONSTRAINT posting_shape CHECK ((
  CASE
    WHEN kind='Buy' THEN units>0 AND cash<=0 AND inventory=-cash AND income=0 AND capital=0
    WHEN kind='Sell' THEN units<0 AND cash>=0 AND inventory<=0 AND capital=0
    WHEN kind='Opening' THEN units=0 AND cash>=0 AND inventory>=0 AND income=0 AND jsonb_typeof(lots)='object'
    ELSE units=0 AND inventory=0 AND income=0 AND
      ((kind='Withdrawal' AND cash<0) OR (kind='Deposit' AND cash>0))
  END AND CASE WHEN kind IN ('Buy','Sell') THEN
    price IS NOT NULL AND price>0 AND symbol IS NOT NULL AND order_id IS NOT NULL
  ELSE price IS NULL AND symbol IS NULL AND order_id IS NULL END
) IS TRUE);
ALTER TABLE paper_account ADD CONSTRAINT projection_shape CHECK ((
  (state->>'cash')::bigint>=0 AND (state->>'revision')::bigint>0 AND
  jsonb_typeof(state->'positions')='object' AND jsonb_array_length(state->'pending')<=100 AND
  jsonb_array_length(state->'rules')<=50 AND jsonb_typeof(state->'capital')='number' AND
  jsonb_typeof(state->'realized')='number'
) IS TRUE);
ALTER TABLE paper_order ADD CONSTRAINT ticket_shape CHECK ((
  ticket->>'id'=id AND ticket->>'symbol'=symbol AND (ticket->>'created')::bigint=created AND
  ticket->>'status' IN ('Pending','Partial','Filled','Canceled','Expired','Rejected') AND
  (ticket->>'filled')::bigint>=0 AND (ticket->>'amount')::bigint>=0 AND
  (ticket->>'remaining')::bigint>=0 AND (ticket->>'reserve')::bigint>=0 AND
  ((ticket->>'status' IN ('Pending','Partial') AND (ticket->>'remaining')::bigint>0)
    OR (ticket->>'status' NOT IN ('Pending','Partial') AND (ticket->>'reserve')::bigint=0))
) IS TRUE);

CREATE OR REPLACE FUNCTION record_order() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND (OLD.ticket->>'status' NOT IN ('Pending','Partial')
    OR NEW.ticket->>'status' = 'Pending'
    OR (NEW.ticket->>'status'='Rejected' AND OLD.ticket->>'status'='Partial')
    OR (NEW.ticket->>'filled')::bigint < (OLD.ticket->>'filled')::bigint
    OR (NEW.ticket->>'amount')::bigint < (OLD.ticket->>'amount')::bigint
    OR (NEW.ticket->>'updated')::bigint < (OLD.ticket->>'updated')::bigint
    OR (NEW.ticket - ARRAY['status','updated','filled','amount','reserve','remaining','budget','tick','residual','reason'])
       IS DISTINCT FROM
       (OLD.ticket - ARRAY['status','updated','filled','amount','reserve','remaining','budget','tick','residual','reason'])) THEN
    RAISE EXCEPTION 'Invalid order transition';
 END IF;
 INSERT INTO order_event(account,order_id,ticket) VALUES(NEW.account,NEW.id,NEW.ticket);
 RETURN NEW;
END $$;
CREATE TRIGGER immutable_valuation BEFORE UPDATE OR DELETE ON valuation
 FOR EACH ROW EXECUTE FUNCTION immutable_entry();
CREATE INDEX working_orders ON paper_order(account,id) WHERE ticket->>'status' IN ('Pending','Partial');
CREATE INDEX valuation_flows ON valuation(account,time,id) INCLUDE(flow) WHERE flow<>0;
