//! Named, non-destructive collections of separately indexed archive sources.
use crate::db::Db;
use rusqlite::{params, Connection};
use serde::Serialize;
use tauri::State;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkingSet {
    id: i64,
    name: String,
    archive_ids: Vec<i64>,
}
fn list(conn: &Connection) -> rusqlite::Result<Vec<WorkingSet>> {
    let mut stmt = conn.prepare("SELECT id,name FROM working_sets ORDER BY name COLLATE NOCASE,id")?;
    let mut sets = stmt.query_map([], |r| Ok(WorkingSet { id:r.get(0)?, name:r.get(1)?, archive_ids:vec![] }))?.collect::<rusqlite::Result<Vec<_>>>()?;
    let mut members = conn.prepare("SELECT archive_id FROM working_set_sources WHERE set_id=?1 ORDER BY archive_id")?;
    for set in &mut sets {
        set.archive_ids = members.query_map([set.id], |r| r.get(0))?.collect::<rusqlite::Result<Vec<_>>>()?;
    }
    Ok(sets)
}
fn name_value(name: &str) -> Result<&str,String> {
    let name = name.trim();
    if name.is_empty() || name.chars().count()>160 || name.chars().any(char::is_control) {
        return Err("Enter a working set name of 1–160 characters.".into());
    }
    Ok(name)
}
fn err(e: impl std::fmt::Display) -> String { e.to_string() }

#[tauri::command]
pub fn list_working_sets(state: State<Db>) -> Result<Vec<WorkingSet>,String> {
    let conn=state.0.lock().map_err(err)?;
    list(&conn).map_err(err)
}
#[tauri::command]
pub fn create_working_set(state: State<Db>, name:String, copy_from:Option<i64>) -> Result<i64,String> {
    let mut conn=state.0.lock().map_err(err)?;
    let tx=conn.transaction().map_err(err)?;
    if let Some(id)=copy_from {
        let exists:bool=tx.query_row("SELECT EXISTS(SELECT 1 FROM working_sets WHERE id=?1)",[id],|r|r.get(0)).map_err(err)?;
        if !exists { return Err("Working set not found".into()); }
    }
    tx.execute("INSERT INTO working_sets(name) VALUES(?1)",[name_value(&name)?]).map_err(err)?;
    let id=tx.last_insert_rowid();
    if let Some(source)=copy_from {
        tx.execute("INSERT INTO working_set_sources(set_id,archive_id) SELECT ?1,archive_id FROM working_set_sources WHERE set_id=?2",params![id,source]).map_err(err)?;
    }
    tx.commit().map_err(err)?;
    Ok(id)
}
#[tauri::command]
pub fn rename_working_set(state:State<Db>, set_id:i64,name:String)->Result<(),String>{
    let conn=state.0.lock().map_err(err)?;
    let n=conn.execute("UPDATE working_sets SET name=?1 WHERE id=?2",params![name_value(&name)?,set_id]).map_err(err)?;
    if n!=1 {return Err("Working set not found".into());}
    Ok(())
}
#[tauri::command]
pub fn set_working_set_source(state:State<Db>,set_id:i64,archive_id:i64,include:bool)->Result<(),String>{
    let mut conn=state.0.lock().map_err(err)?;
    let tx=conn.transaction().map_err(err)?;
    if include {
        tx.execute("INSERT INTO working_set_sources(set_id,archive_id) VALUES(?1,?2) ON CONFLICT(set_id,archive_id) DO NOTHING",params![set_id,archive_id]).map_err(err)?;
    }else{
        tx.execute("DELETE FROM working_set_post_merges WHERE set_id=?1 AND (kept_post_id IN(SELECT id FROM posts WHERE archive_id=?2) OR duplicate_post_id IN(SELECT id FROM posts WHERE archive_id=?2))",params![set_id,archive_id]).map_err(err)?;
        tx.execute("DELETE FROM working_set_sources WHERE set_id=?1 AND archive_id=?2",params![set_id,archive_id]).map_err(err)?;
    }
    tx.commit().map_err(err)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlapPreview {
    total_posts: i64,
    shared_time_pairs: i64,
    text_only_candidates: i64,
}

/// Read-only candidate report. Restrict to verified platform account identity
/// (matching nonempty Facebook ID or explicit same-account confirmation if IDs
/// are unavailable); identical timestamps are NOT evidence of identity.
/// Never declare media matches using path strings. No records are suppressed.
#[tauri::command]
pub fn preview_working_set_overlap(state:State<Db>,set_id:i64,confirmed_same_account:bool)->Result<OverlapPreview,String>{
    let conn=state.0.lock().map_err(err)?;
    let total_posts=conn.query_row(
        "SELECT COUNT(*) FROM posts p JOIN working_set_sources s ON s.archive_id=p.archive_id WHERE s.set_id=?1",
        [set_id],|r|r.get(0)).map_err(err)?;
    let (shared_time_pairs,text_only_candidates)=conn.query_row(
        "SELECT COUNT(*),COALESCE(SUM(CASE WHEN p.text=q.text AND p.title=q.title
          AND p.links=q.links AND p.media='[]' AND q.media='[]' AND (p.text<>'' OR p.title<>'' OR p.links<>'[]') THEN 1 ELSE 0 END),0)
         FROM working_set_sources s JOIN working_set_sources t ON t.set_id=s.set_id AND t.archive_id>s.archive_id
         JOIN archives a ON a.id=s.archive_id AND a.service='facebook'
         JOIN archives b ON b.id=t.archive_id AND b.service=a.service
         LEFT JOIN profile x ON x.archive_id=a.id
         LEFT JOIN profile y ON y.archive_id=b.id
         JOIN posts p ON p.archive_id=a.id JOIN posts q ON q.archive_id=b.id AND q.created_at=p.created_at
         WHERE s.set_id=?1 AND p.created_at>0 AND (
           (NULLIF(trim(x.fbid),'') IS NOT NULL AND x.fbid=y.fbid) OR
           (?2=1 AND (NULLIF(trim(x.fbid),'') IS NULL OR NULLIF(trim(y.fbid),'') IS NULL)))",
        params![set_id,confirmed_same_account],|r|Ok((r.get(0)?,r.get(1)?))).map_err(err)?;
    Ok(OverlapPreview{total_posts,shared_time_pairs,text_only_candidates})
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reviewed_pair_is_reversible_and_keeps_source_identity() {
        let conn=crate::db::open(":memory:").unwrap();
        conn.execute("INSERT INTO archives(source_path,service,ingested_at) VALUES('a','facebook',1),('b','facebook',2),('c','facebook',3)",[]).unwrap();
        conn.execute("INSERT INTO working_sets(name) VALUES('Synthetic combined')",[]).unwrap();
        let set=conn.last_insert_rowid();
        conn.execute("INSERT INTO working_set_sources VALUES(?1,1),(?1,2)",[set]).unwrap();
        conn.execute("INSERT INTO posts(archive_id,created_at,text,media) VALUES(1,100,'same','[]'),(2,100,'same','[]'),(1,200,'revision','[]'),(2,200,'changed','[]'),(1,300,'picture','[1]'),(2,300,'picture','[1]'),(3,400,'outside','[]')",[]).unwrap();
        assert_eq!(set_posts(&conn,set).unwrap().len(),6);
        assert_eq!(candidates(&conn,set,false).unwrap().len(),0);
        let c=candidates(&conn,set,true).unwrap();
        assert_eq!(c.len(),1);
        merge_pair(&conn,set,c[0].kept_post_id,c[0].duplicate_post_id,true).unwrap();
        let rows=set_posts(&conn,set).unwrap();
        assert_eq!(rows.len(),5);
        let merged=rows.iter().find(|p|p.merged_post_id.is_some()).unwrap();
        assert_eq!(merged.archive_id,1);assert_eq!(merged.merged_archive_id,Some(2));
        assert_eq!(conn.query_row("SELECT COUNT(*) FROM posts",[],|r|r.get::<_,i64>(0)).unwrap(),7);
        assert!(merge_pair(&conn,set,1,2,true).is_err());
        conn.execute("DELETE FROM working_set_post_merges WHERE set_id=?1",[set]).unwrap();
        assert_eq!(set_posts(&conn,set).unwrap().len(),6);
        // Three identical observations are ambiguous, so no pair is offered.
        conn.execute("INSERT INTO posts(archive_id,created_at,text) VALUES(2,100,'same')",[]).unwrap();
        assert!(candidates(&conn,set,true).unwrap().is_empty());
    }
    #[test]
    fn new_sources_get_independent_membership_and_detach_preserves_other_sets() {
        let conn=crate::db::open(":memory:").unwrap();
        conn.execute("INSERT INTO archives(source_path,service,ingested_at) VALUES('synthetic-a','facebook',1),('synthetic-b','instagram',2)",[]).unwrap();
        let sets=list(&conn).unwrap();
        assert_eq!(sets.len(),2);
        assert!(sets.iter().all(|s|s.archive_ids.len()==1));
        conn.execute("INSERT INTO working_sets(name) VALUES('Shared')",[]).unwrap();
        let set_id=conn.last_insert_rowid();
        conn.execute("INSERT INTO working_set_sources VALUES(?1,1)",[set_id]).unwrap();
        conn.execute("DELETE FROM working_set_sources WHERE set_id=?1 AND archive_id=1",[set_id]).unwrap();
        let surviving:i64=conn.query_row("SELECT COUNT(*) FROM working_set_sources WHERE archive_id=1",[],|r|r.get(0)).unwrap();
        assert_eq!(surviving,1);
        let sources:i64=conn.query_row("SELECT COUNT(*) FROM archives",[],|r|r.get(0)).unwrap();
        assert_eq!(sources,2);
        assert!(name_value("  ").is_err());
        assert_eq!(name_value("  Test  ").unwrap(),"Test");
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MergeCandidate {
    kept_post_id: i64,
    duplicate_post_id: i64,
    kept_archive_id: i64,
    duplicate_archive_id: i64,
    created_at: i64,
    title: String,
    text: String,
    links: String,
}

// Keep candidates disjoint from existing merges. Restrict to exact nonempty
// text-only observations. Same-account confirmation cannot override conflicting IDs.
const CANDIDATES: &str = "
SELECT p.id,q.id,p.archive_id,q.archive_id,p.created_at,p.title,p.text,p.links
FROM posts p JOIN posts q ON p.id<q.id AND p.archive_id<>q.archive_id
 AND p.created_at=q.created_at AND p.created_at>0
 AND p.text=q.text AND p.title=q.title AND p.links=q.links
 AND p.media='[]' AND q.media='[]' AND (p.text<>'' OR p.title<>'' OR p.links<>'[]')
JOIN working_set_sources s ON s.archive_id=p.archive_id AND s.set_id=?1
JOIN working_set_sources t ON t.archive_id=q.archive_id AND t.set_id=s.set_id
JOIN archives a ON a.id=p.archive_id AND a.service='facebook'
JOIN archives b ON b.id=q.archive_id AND b.service=a.service
LEFT JOIN profile x ON x.archive_id=a.id LEFT JOIN profile y ON y.archive_id=b.id
WHERE ((NULLIF(trim(x.fbid),'') IS NOT NULL AND x.fbid=y.fbid)
 OR (?2=1 AND (NULLIF(trim(x.fbid),'') IS NULL OR NULLIF(trim(y.fbid),'') IS NULL)))
AND (SELECT COUNT(*) FROM posts z JOIN working_set_sources zs ON zs.archive_id=z.archive_id AND zs.set_id=s.set_id
 WHERE z.created_at=p.created_at AND z.title=p.title AND z.text=p.text AND z.links=p.links AND z.media='[]')=2
AND NOT EXISTS (SELECT 1 FROM working_set_post_merges m WHERE m.set_id=s.set_id
 AND (m.kept_post_id IN(p.id,q.id) OR m.duplicate_post_id IN(p.id,q.id)))";

fn candidates(conn:&Connection,set_id:i64,confirmed:bool)->rusqlite::Result<Vec<MergeCandidate>> {
    let mut stmt=conn.prepare(&format!("{CANDIDATES} ORDER BY p.created_at DESC,p.id,q.id LIMIT 200"))?;
    let rows=stmt.query_map(params![set_id,confirmed],|r|Ok(MergeCandidate{
        kept_post_id:r.get(0)?,duplicate_post_id:r.get(1)?,kept_archive_id:r.get(2)?,
        duplicate_archive_id:r.get(3)?,created_at:r.get(4)?,title:r.get(5)?,text:r.get(6)?,links:r.get(7)?
    }))?.collect();
    rows
}
#[tauri::command]
pub fn working_set_merge_candidates(state:State<Db>,set_id:i64,confirmed_same_account:bool)->Result<Vec<MergeCandidate>,String>{
    let conn=state.0.lock().map_err(err)?;
    candidates(&conn,set_id,confirmed_same_account).map_err(err)
}

fn merge_pair(conn:&Connection,set_id:i64,kept:i64,duplicate:i64,confirmed:bool)->Result<(),String>{
    let valid:bool=conn.query_row(&format!("SELECT EXISTS({CANDIDATES} AND p.id=?3 AND q.id=?4)"),
      params![set_id,confirmed,kept,duplicate],|r|r.get(0)).map_err(err)?;
    if !valid{return Err("Candidate is stale, not eligible, or already merged. Compare again.".into());}
    conn.execute("INSERT INTO working_set_post_merges VALUES(?1,?2,?3)",params![set_id,kept,duplicate]).map_err(err)?;
    Ok(())
}
#[tauri::command]
pub fn merge_working_set_pair(state:State<Db>,set_id:i64,kept_post_id:i64,duplicate_post_id:i64,confirmed_same_account:bool)->Result<(),String>{
    let mut conn=state.0.lock().map_err(err)?;
    let tx=conn.transaction().map_err(err)?;
    merge_pair(&tx,set_id,kept_post_id,duplicate_post_id,confirmed_same_account)?;
    tx.commit().map_err(err)
}
#[tauri::command]
pub fn undo_working_set_merges(state:State<Db>,set_id:i64)->Result<(),String>{
    let conn=state.0.lock().map_err(err)?;
    conn.execute("DELETE FROM working_set_post_merges WHERE set_id=?1",[set_id]).map_err(err)?;
    Ok(())
}

#[derive(Serialize)]
pub struct SetPost {
    id:i64, archive_id:i64, created_at:i64, title:String, text:String, media:String, links:String,
    merged_post_id:Option<i64>, merged_archive_id:Option<i64>,
}
fn set_posts(conn:&Connection,set_id:i64)->rusqlite::Result<Vec<SetPost>>{
    let mut stmt=conn.prepare("
SELECT p.id,p.archive_id,p.created_at,p.title,p.text,p.media,p.links,m.duplicate_post_id,q.archive_id
FROM posts p JOIN working_set_sources s ON s.archive_id=p.archive_id AND s.set_id=?1
JOIN archives a ON a.id=p.archive_id AND a.service='facebook'
LEFT JOIN working_set_post_merges m ON m.set_id=s.set_id AND m.kept_post_id=p.id
LEFT JOIN posts q ON q.id=m.duplicate_post_id
WHERE NOT EXISTS(SELECT 1 FROM working_set_post_merges h WHERE h.set_id=s.set_id AND h.duplicate_post_id=p.id)
ORDER BY p.created_at DESC,p.id DESC")?;
    let rows=stmt.query_map([set_id],|r|Ok(SetPost{id:r.get(0)?,archive_id:r.get(1)?,created_at:r.get(2)?,title:r.get(3)?,text:r.get(4)?,media:r.get(5)?,links:r.get(6)?,merged_post_id:r.get(7)?,merged_archive_id:r.get(8)?}))?.collect();
    rows
}
#[tauri::command]
pub fn query_working_set_posts(state:State<Db>,set_id:i64)->Result<Vec<SetPost>,String>{
    let conn=state.0.lock().map_err(err)?;
    set_posts(&conn,set_id).map_err(err)
}
