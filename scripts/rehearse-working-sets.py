"""Synthetic SQL-only migration and restore rehearsal; never opens an existing index."""
import hashlib
import sqlite3
import tempfile
from pathlib import Path

migrations = Path(__file__).resolve().parents[1] / "src-tauri" / "migrations"
with tempfile.TemporaryDirectory(prefix="demetafy-working-sets-") as root:
    root = Path(root)
    original = root / "synthetic-source.zip"
    original.write_bytes(b"synthetic source marker")
    original_hash = hashlib.sha256(original.read_bytes()).hexdigest()
    db = sqlite3.connect(root / "index.sqlite", isolation_level=None)
    db.execute("PRAGMA foreign_keys=ON")
    for f in sorted(migrations.glob("000[1-8]_*.sql")):
        db.executescript(f.read_text())
    db.execute("PRAGMA user_version=8")
    db.execute("INSERT INTO archives(source_path,service,ingested_at) VALUES('synthetic-a','facebook',1),('synthetic-b','instagram',2)")
    db.execute("INSERT INTO posts(archive_id,text) VALUES(1,'Synthetic post')")
    snapshot = sqlite3.connect(root / "backup.sqlite")
    db.backup(snapshot)
    assert snapshot.execute("PRAGMA integrity_check").fetchone() == ("ok",)
    assert snapshot.execute("PRAGMA user_version").fetchone() == (8,)
    assert snapshot.execute("SELECT COUNT(*) FROM posts").fetchone() == (1,)
    print("PASS verified schema-8 snapshot and indexed post")
    db.executescript("BEGIN IMMEDIATE;\n" + next(migrations.glob("0009_*.sql")).read_text() + "\nPRAGMA user_version=9; COMMIT;")
    assert db.execute("SELECT COUNT(*) FROM working_sets").fetchone() == (2,)
    assert db.execute("SELECT COUNT(*) FROM working_set_sources").fetchone() == (2,)
    assert db.execute("SELECT COUNT(*) FROM posts").fetchone() == (1,)
    print("PASS v8 to v9 migration preserves posts and backfills independent sets")
    db.execute("INSERT INTO archives(source_path,service,ingested_at) VALUES('synthetic-c','facebook',3)")
    assert db.execute("SELECT COUNT(*) FROM working_set_sources").fetchone() == (3,)
    shared = db.execute("INSERT INTO working_sets(name) VALUES('Shared')").lastrowid
    db.execute("INSERT INTO working_set_sources VALUES(?,1)", (shared,))
    db.execute("INSERT INTO working_set_sources VALUES(?,1) ON CONFLICT DO NOTHING", (shared,))
    assert db.execute("SELECT COUNT(*) FROM working_set_sources WHERE set_id=?", (shared,)).fetchone() == (1,)
    db.execute("DELETE FROM working_set_sources WHERE set_id=? AND archive_id=1", (shared,))
    assert db.execute("SELECT COUNT(*) FROM working_set_sources WHERE archive_id=1").fetchone() == (1,)
    assert db.execute("SELECT COUNT(*) FROM posts").fetchone() == (1,)
    assert db.execute("PRAGMA foreign_key_check").fetchall() == []
    assert db.execute("PRAGMA integrity_check").fetchone() == ("ok",)
    print("PASS new source, shared membership, idempotent attach and non-destructive detach")
    restored = sqlite3.connect(root / "restored.sqlite")
    snapshot.backup(restored)
    assert restored.execute("PRAGMA user_version").fetchone() == (8,)
    assert restored.execute("SELECT COUNT(*) FROM archives").fetchone() == (2,)
    assert restored.execute("PRAGMA integrity_check").fetchone() == ("ok",)
    assert hashlib.sha256(original.read_bytes()).hexdigest() == original_hash
    print("PASS isolated backup restoration and unchanged synthetic source marker")
    restored.close(); snapshot.close(); db.close()
