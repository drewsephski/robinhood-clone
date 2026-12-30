-- A published quote is not proof that order processing completed.
CREATE TABLE paper_worker_status (
  id int PRIMARY KEY CHECK (id = 1),
  completed_at timestamptz NOT NULL,
  frame_time bigint NOT NULL,
  source text NOT NULL
);
