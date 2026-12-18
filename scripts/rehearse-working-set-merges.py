"""Disposable SQL rehearsal; executes the actual migration and candidate/query SQL."""
import sqlite3
import tempfile
from pathlib import Path
root = Path(__file__).resolve().parents[1]
migrations = root / 'src-tauri/migrations'
source = (root / 'src-tauri/src/working_sets.rs').read_text()
candidates = source.split('const CANDIDATES: &str = "',1)[1].split('";',1)[0]
query = source.split('fn set_posts(',1)[1].split('conn.prepare("',1)[1].split('")?',1)[0]
with tempfile.TemporaryDirectory() as d:
    conn=sqlite3.connect(Path(d)/'index.sqlite',isolation_level=None)
    conn.execute('PRAGMA foreign_keys=ON')
    for migration in sorted(migrations.glob('000[1-9]_*.sql')):
        conn.executescript(migration.read_text())
    conn.execute('PRAGMA user_version=9')
    conn.execute("INSERT INTO archives(source_path,service,ingested_at) VALUES('a','facebook',1),('b','facebook',2),('c','facebook',3)")
    sid=conn.execute("INSERT INTO working_sets(name) VALUES('Synthetic')").lastrowid
    conn.execute('INSERT INTO working_set_sources VALUES(?,1),(?,2)',(sid,sid))
    conn.execute("INSERT INTO posts(archive_id,created_at,text,media) VALUES(1,100,'same','[]'),(2,100,'same','[]'),(1,200,'revision','[]'),(2,200,'changed','[]'),(1,300,'picture','[1]'),(2,300,'picture','[1]'),(3,400,'outside','[]')")
    backup=sqlite3.connect(Path(d)/'backup.sqlite');conn.backup(backup)
    assert backup.execute('PRAGMA integrity_check').fetchone()==('ok',)
    conn.executescript('BEGIN;'+(migrations/'0010_post_merges.sql').read_text()+'PRAGMA user_version=10; COMMIT;')
    assert len(conn.execute(query,(sid,)).fetchall())==6
    assert len(conn.execute(candidates,(sid,False)).fetchall())==0
    rows=conn.execute(candidates,(sid,True)).fetchall();assert len(rows)==1
    conn.execute('INSERT INTO working_set_post_merges VALUES(?,?,?)',(sid,rows[0][0],rows[0][1]))
    assert len(conn.execute(query,(sid,)).fetchall())==5
    assert conn.execute('SELECT COUNT(*) FROM posts').fetchone()==(7,)
    conn.execute('DELETE FROM working_set_post_merges WHERE set_id=?',(sid,))
    assert len(conn.execute(query,(sid,)).fetchall())==6
    conn.execute("INSERT INTO posts(archive_id,created_at,text) VALUES(2,100,'same')")
    assert conn.execute(candidates,(sid,True)).fetchall()==[]
    assert conn.execute('PRAGMA foreign_key_check').fetchall()==[]
    restored=sqlite3.connect(Path(d)/'restored.sqlite');backup.backup(restored)
    assert restored.execute('PRAGMA user_version').fetchone()==(9,)
    assert restored.execute('SELECT COUNT(*) FROM posts').fetchone()==(7,)
    assert restored.execute('PRAGMA integrity_check').fetchone()==('ok',)
    print('PASS schema 9→10 backup, membership isolation, review, reversible merge, original rows, ambiguity and restoration')
