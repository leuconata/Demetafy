-- Reviewed, reversible per-set pairs. Source rows and archive bytes remain untouched.
CREATE TABLE working_set_post_merges (
  set_id INTEGER NOT NULL REFERENCES working_sets(id) ON DELETE CASCADE,
  kept_post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  duplicate_post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  CHECK(kept_post_id < duplicate_post_id),
  PRIMARY KEY(set_id, kept_post_id),
  UNIQUE(set_id, duplicate_post_id)
);
