-- Logical collections of independent source downloads. No source or post rows rewritten.
CREATE TABLE working_sets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 160)
);
CREATE TABLE working_set_sources (
  set_id INTEGER NOT NULL REFERENCES working_sets(id) ON DELETE CASCADE,
  archive_id INTEGER NOT NULL REFERENCES archives(id) ON DELETE CASCADE,
  PRIMARY KEY(set_id, archive_id)
);
CREATE INDEX idx_working_set_sources_archive ON working_set_sources(archive_id);
INSERT INTO working_sets(id, name)
SELECT id, service || ' archive #' || id FROM archives;
INSERT INTO working_set_sources(set_id, archive_id) SELECT id,id FROM archives;
CREATE TRIGGER working_set_new_archive AFTER INSERT ON archives
BEGIN
  INSERT INTO working_sets(name) VALUES(NEW.service || ' archive #' || NEW.id);
  INSERT INTO working_set_sources(set_id, archive_id) VALUES(last_insert_rowid(),NEW.id);
END;
