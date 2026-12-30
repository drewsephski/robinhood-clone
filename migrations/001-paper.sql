CREATE TABLE instrument (
 symbol text PRIMARY KEY,
 name text NOT NULL,
 crypto boolean NOT NULL,
 initial_price bigint NOT NULL CHECK(initial_price>0)
);
CREATE TABLE paper_account (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 owner text NOT NULL,
 name text NOT NULL CHECK(name IN ('Investing','Roth IRA','Crypto')),
 state jsonb NOT NULL CHECK ((state->>'cash')::bigint>=0),
 imported boolean NOT NULL,
 active boolean NOT NULL DEFAULT false,
 sampled bigint NOT NULL DEFAULT 0,
 UNIQUE(owner,name)
);
CREATE INDEX active_accounts ON paper_account(id) WHERE active;
CREATE INDEX sample_due ON paper_account(sampled);
CREATE TABLE paper_order (
 account bigint NOT NULL REFERENCES paper_account,
 id text NOT NULL,
 symbol text NOT NULL REFERENCES instrument,
 created bigint NOT NULL,
 ticket jsonb NOT NULL,
 PRIMARY KEY(account,id)
);
CREATE INDEX order_history ON paper_order(account,created DESC,id DESC);
CREATE TABLE paper_command (
 account bigint NOT NULL REFERENCES paper_account,
 key text NOT NULL,
 payload jsonb NOT NULL,
 receipt jsonb,
 PRIMARY KEY(account,key)
);
-- Each row is one complete journal entry. Positive amounts are debits.
CREATE TABLE journal (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 account bigint NOT NULL REFERENCES paper_account,
 time bigint NOT NULL,
 kind text NOT NULL CHECK(kind IN ('Opening','Deposit','Withdrawal','Buy','Sell')),
 symbol text REFERENCES instrument,
 order_id text,
 price bigint,
 units bigint NOT NULL,
 cash bigint NOT NULL,
 inventory bigint NOT NULL,
 income bigint NOT NULL,
 capital bigint NOT NULL,
 lots jsonb,
 FOREIGN KEY(account,order_id) REFERENCES paper_order(account,id),
 CHECK(cash+inventory+income+capital=0),
 CHECK((kind='Opening')=(lots IS NOT NULL)),
 CHECK((kind IN ('Buy','Sell'))=(symbol IS NOT NULL AND order_id IS NOT NULL AND price>0 AND units<>0))
);
CREATE INDEX journal_history ON journal(account,id DESC);
CREATE UNIQUE INDEX journal_open ON journal(account) WHERE kind='Opening';
CREATE TABLE legacy_fill (
 account bigint NOT NULL REFERENCES paper_account,
 ordinal int NOT NULL,
 fill jsonb NOT NULL,
 PRIMARY KEY(account,ordinal)
);
CREATE FUNCTION immutable_entry() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Immutable financial history'; END $$;
CREATE TRIGGER immutable_journal BEFORE UPDATE OR DELETE ON journal FOR EACH ROW EXECUTE FUNCTION immutable_entry();
CREATE TRIGGER immutable_legacy BEFORE UPDATE OR DELETE ON legacy_fill FOR EACH ROW EXECUTE FUNCTION immutable_entry();
CREATE TRIGGER immutable_command BEFORE UPDATE OR DELETE ON paper_command FOR EACH ROW EXECUTE FUNCTION immutable_entry();
CREATE TABLE valuation (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 account bigint NOT NULL REFERENCES paper_account,
 time bigint NOT NULL,
 value bigint NOT NULL,
 flow bigint NOT NULL,
 benchmark bigint NOT NULL,
 performance double precision NOT NULL
);
CREATE INDEX account_timeline ON valuation(account,time DESC,id DESC);
CREATE TABLE market_frame (id int PRIMARY KEY CHECK(id=1), frame jsonb NOT NULL);
CREATE TABLE market_bar (
 source text NOT NULL, symbol text NOT NULL REFERENCES instrument,
 time bigint NOT NULL, open bigint NOT NULL, high bigint NOT NULL,
 low bigint NOT NULL, close bigint NOT NULL, volume bigint NOT NULL,
 PRIMARY KEY(source,symbol,time)
);
