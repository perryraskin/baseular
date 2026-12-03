use mysql_async::prelude::Queryable;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::time::Instant;
use walkdir::WalkDir;

const MAX_QUERY_ROWS: usize = 1_000;

// ─── Types ──────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DBConnection {
    #[serde(rename = "type")]
    pub db_type: String, // "postgresql" | "mysql" | "sqlite" | "duckdb"
    pub host: Option<String>,
    pub port: Option<u16>,
    pub database: Option<String>,
    pub username: Option<String>,
    pub password: Option<String>,
    pub connection_string: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct SqlFileEntry {
    pub path: String,
    pub frontmatter: Option<HashMap<String, serde_yaml::Value>>,
    pub content_preview: String,
}

#[derive(Debug, Serialize)]
pub struct SqlFileReadResult {
    pub path: String,
    pub content: String,
    pub frontmatter: Option<HashMap<String, serde_yaml::Value>>,
}

#[derive(Debug, Serialize)]
pub struct QueryResult {
    pub columns: Vec<String>,
    pub rows: Vec<Vec<serde_json::Value>>,
    pub row_count: usize,
    pub execution_time_ms: u64,
    pub limited: bool,
    pub max_rows: usize,
}

#[derive(Debug, Serialize)]
pub struct SchemaResult {
    pub tables: Vec<TableInfo>,
}

#[derive(Debug, Serialize)]
pub struct TableInfo {
    pub name: String,
    pub columns: Vec<ColumnInfo>,
}

#[derive(Debug, Serialize)]
pub struct ColumnInfo {
    pub name: String,
    pub col_type: String,
    pub nullable: bool,
    pub default: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ConnectionTestResult {
    pub success: bool,
    pub message: String,
}

// ─── Frontmatter helpers ──────────────────────────────────────────────

fn parse_frontmatter(content: &str) -> (Option<HashMap<String, serde_yaml::Value>>, String) {
    let trimmed = content.trim_start();
    if !trimmed.starts_with("---") {
        return (None, content.to_string());
    }
    let after_first = &trimmed[3..];
    let Some(end_idx) = after_first.find("---") else {
        return (None, content.to_string());
    };
    let yaml_str = &after_first[..end_idx].trim();
    let rest = after_first[end_idx + 3..].trim_start().to_string();
    match serde_yaml::from_str::<HashMap<String, serde_yaml::Value>>(yaml_str) {
        Ok(fm) => (Some(fm), rest),
        Err(_) => (None, content.to_string()),
    }
}

fn build_with_frontmatter(
    content: &str,
    frontmatter: &Option<HashMap<String, serde_yaml::Value>>,
) -> String {
    match frontmatter {
        Some(fm) => {
            let yaml = serde_yaml::to_string(fm).unwrap_or_default();
            format!("---\n{}---\n\n{}", yaml, content)
        }
        None => content.to_string(),
    }
}

// ─── File system commands ───────────────────────────────────────────

#[tauri::command]
fn list_vault(path: String) -> Result<Vec<SqlFileEntry>, String> {
    let root = Path::new(&path);
    if !root.exists() {
        return Err(format!("Path does not exist: {}", path));
    }

    let mut entries = Vec::new();
    for result in WalkDir::new(root).into_iter().filter_map(|e| e.ok()) {
        let p = result.path();
        if p.extension().and_then(|e| e.to_str()) == Some("sql") {
            let content = fs::read_to_string(p).map_err(|e| e.to_string())?;
            let (frontmatter, rest) = parse_frontmatter(&content);
            let preview: String = rest.chars().take(200).collect();
            entries.push(SqlFileEntry {
                path: p.to_string_lossy().to_string(),
                frontmatter,
                content_preview: preview,
            });
        }
    }
    Ok(entries)
}

#[tauri::command]
fn read_sql_file(path: String) -> Result<SqlFileReadResult, String> {
    let content = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let (frontmatter, body) = parse_frontmatter(&content);
    Ok(SqlFileReadResult {
        path,
        content: body,
        frontmatter,
    })
}

#[tauri::command]
fn write_sql_file(
    path: String,
    content: String,
    frontmatter: Option<HashMap<String, serde_yaml::Value>>,
) -> Result<(), String> {
    let full = build_with_frontmatter(&content, &frontmatter);
    fs::write(&path, full).map_err(|e| e.to_string())
}

#[tauri::command]
fn create_directory(path: String) -> Result<(), String> {
    fs::create_dir_all(&path).map_err(|e| e.to_string())
}

// ─── Database commands ──────────────────────────────────────────────

fn build_conn_string(config: &DBConnection) -> String {
    if let Some(cs) = &config.connection_string {
        if !cs.trim().is_empty() {
            return cs.clone();
        }
    }
    match config.db_type.as_str() {
        "postgresql" => format!(
            "host={} port={} dbname={} user={} password={}",
            config.host.as_deref().unwrap_or("localhost"),
            config.port.unwrap_or(5432),
            config.database.as_deref().unwrap_or("postgres"),
            config.username.as_deref().unwrap_or("postgres"),
            config.password.as_deref().unwrap_or("")
        ),
        "mysql" => format!(
            "mysql://{}:{}@{}:{}/{}",
            config.username.as_deref().unwrap_or("root"),
            config.password.as_deref().unwrap_or(""),
            config.host.as_deref().unwrap_or("localhost"),
            config.port.unwrap_or(3306),
            config.database.as_deref().unwrap_or("")
        ),
        "sqlite" | "duckdb" => config
            .connection_string
            .clone()
            .unwrap_or_else(|| config.database.clone().unwrap_or_default()),
        _ => config.connection_string.clone().unwrap_or_default(),
    }
}

#[tauri::command]
async fn test_connection(config: DBConnection) -> Result<ConnectionTestResult, String> {
    let db_type = config.db_type.as_str();
    let conn_str = build_conn_string(&config);

    match db_type {
        "postgresql" => {
            let (client, connection) = tokio_postgres::connect(&conn_str, tokio_postgres::NoTls)
                .await
                .map_err(|e| e.to_string())?;
            tokio::spawn(async move {
                let _ = connection.await;
            });
            client
                .query_one("SELECT 1", &[])
                .await
                .map_err(|e| e.to_string())?;
            Ok(ConnectionTestResult {
                success: true,
                message: "PostgreSQL connection successful".into(),
            })
        }
        "mysql" => {
            let opts = mysql_async::Opts::from_url(&conn_str).map_err(|e| e.to_string())?;
            let pool = mysql_async::Pool::new(opts);
            let mut conn = pool.get_conn().await.map_err(|e| e.to_string())?;
            let _: Option<i32> = conn
                .query_first("SELECT 1")
                .await
                .map_err(|e| e.to_string())?;
            drop(conn);
            pool.disconnect().await.map_err(|e| e.to_string())?;
            Ok(ConnectionTestResult {
                success: true,
                message: "MySQL connection successful".into(),
            })
        }
        "sqlite" => {
            let conn = rusqlite::Connection::open(&conn_str).map_err(|e| e.to_string())?;
            conn.query_row("SELECT 1", [], |_| Ok(()))
                .map_err(|e| e.to_string())?;
            Ok(ConnectionTestResult {
                success: true,
                message: "SQLite connection successful".into(),
            })
        }
        _ => Ok(ConnectionTestResult {
            success: false,
            message: format!("Unsupported database type: {}", db_type),
        }),
    }
}

#[tauri::command]
async fn execute_query(sql: String, config: DBConnection) -> Result<QueryResult, String> {
    let db_type = config.db_type.as_str();
    let conn_str = build_conn_string(&config);
    let start = Instant::now();

    match db_type {
        "postgresql" => {
            let (client, connection) = tokio_postgres::connect(&conn_str, tokio_postgres::NoTls)
                .await
                .map_err(|e| e.to_string())?;
            tokio::spawn(async move {
                let _ = connection.await;
            });
            let rows = client.query(&sql, &[]).await.map_err(|e| e.to_string())?;
            let columns: Vec<String> = if let Some(row) = rows.first() {
                row.columns().iter().map(|c| c.name().to_string()).collect()
            } else {
                Vec::new()
            };
            let mut result_rows = Vec::new();
            for row in rows.iter().take(MAX_QUERY_ROWS) {
                let mut vals = Vec::new();
                for (i, _) in columns.iter().enumerate() {
                    let val: String = row
                        .try_get::<_, String>(i)
                        .or_else(|_| row.try_get::<_, i32>(i).map(|v| v.to_string()))
                        .or_else(|_| row.try_get::<_, i64>(i).map(|v| v.to_string()))
                        .or_else(|_| row.try_get::<_, f64>(i).map(|v| v.to_string()))
                        .or_else(|_| row.try_get::<_, bool>(i).map(|v| v.to_string()))
                        .or_else(|_| row.try_get::<_, &str>(i).map(|v| v.to_string()))
                        .unwrap_or_else(|_| "null".to_string());
                    vals.push(serde_json::Value::String(val));
                }
                result_rows.push(vals);
            }
            let row_count = rows.len();
            Ok(QueryResult {
                columns,
                rows: result_rows,
                row_count,
                execution_time_ms: start.elapsed().as_millis() as u64,
                limited: row_count > MAX_QUERY_ROWS,
                max_rows: MAX_QUERY_ROWS,
            })
        }
        "mysql" => {
            let opts = mysql_async::Opts::from_url(&conn_str).map_err(|e| e.to_string())?;
            let pool = mysql_async::Pool::new(opts);
            let mut conn = pool.get_conn().await.map_err(|e| e.to_string())?;
            let result: Vec<mysql_async::Row> =
                conn.query(&sql).await.map_err(|e| e.to_string())?;
            let columns = if let Some(first) = result.first() {
                first
                    .columns()
                    .iter()
                    .map(|c| c.name_str().to_string())
                    .collect()
            } else {
                Vec::new()
            };
            let mut rows = Vec::new();
            let row_count = result.len();
            for row in result.into_iter().take(MAX_QUERY_ROWS) {
                let mut vals = Vec::new();
                for i in 0..columns.len() {
                    let val: String = row.get(i).unwrap_or_default();
                    vals.push(serde_json::Value::String(val));
                }
                rows.push(vals);
            }
            drop(conn);
            pool.disconnect().await.map_err(|e| e.to_string())?;
            Ok(QueryResult {
                columns,
                rows,
                row_count,
                execution_time_ms: start.elapsed().as_millis() as u64,
                limited: row_count > MAX_QUERY_ROWS,
                max_rows: MAX_QUERY_ROWS,
            })
        }
        "sqlite" => {
            let conn = rusqlite::Connection::open(&conn_str).map_err(|e| e.to_string())?;
            let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
            let columns: Vec<String> = stmt.column_names().iter().map(|&s| s.to_string()).collect();
            let mut rows = Vec::new();
            let mut rows_iter = stmt.query([]).map_err(|e| e.to_string())?;
            let mut limited = false;
            while let Some(row) = rows_iter.next().map_err(|e| e.to_string())? {
                if rows.len() >= MAX_QUERY_ROWS {
                    limited = true;
                    break;
                }
                let mut vals = Vec::new();
                for i in 0..columns.len() {
                    let val: String = row
                        .get::<_, String>(i)
                        .or_else(|_| row.get::<_, i32>(i).map(|v| v.to_string()))
                        .or_else(|_| row.get::<_, i64>(i).map(|v| v.to_string()))
                        .or_else(|_| row.get::<_, f64>(i).map(|v| v.to_string()))
                        .or_else(|_| row.get::<_, bool>(i).map(|v| v.to_string()))
                        .unwrap_or_else(|_| "null".to_string());
                    vals.push(serde_json::Value::String(val));
                }
                rows.push(vals);
            }
            let row_count = rows.len();
            Ok(QueryResult {
                columns,
                rows,
                row_count,
                execution_time_ms: start.elapsed().as_millis() as u64,
                limited,
                max_rows: MAX_QUERY_ROWS,
            })
        }
        _ => Err(format!("Unsupported database type: {}", db_type)),
    }
}

#[tauri::command]
async fn get_schema(config: DBConnection) -> Result<SchemaResult, String> {
    let db_type = config.db_type.as_str();
    let conn_str = build_conn_string(&config);

    match db_type {
        "postgresql" => {
            let (client, connection) = tokio_postgres::connect(&conn_str, tokio_postgres::NoTls)
                .await
                .map_err(|e| e.to_string())?;
            tokio::spawn(async move {
                let _ = connection.await;
            });
            let rows = client
                .query(
                    "SELECT table_name, column_name, data_type, is_nullable, column_default
                     FROM information_schema.columns
                     WHERE table_schema = 'public'
                     ORDER BY table_name, ordinal_position",
                    &[],
                )
                .await
                .map_err(|e| e.to_string())?;

            let mut tables: HashMap<String, Vec<ColumnInfo>> = HashMap::new();
            for row in rows {
                let table: String = row.get(0);
                let col = ColumnInfo {
                    name: row.get(1),
                    col_type: row.get(2),
                    nullable: row.get::<_, String>(3) == "YES",
                    default: row.get(4),
                };
                tables.entry(table).or_default().push(col);
            }
            let tables_vec: Vec<TableInfo> = tables
                .into_iter()
                .map(|(name, columns)| TableInfo { name, columns })
                .collect();
            Ok(SchemaResult { tables: tables_vec })
        }
        "mysql" => {
            let opts = mysql_async::Opts::from_url(&conn_str).map_err(|e| e.to_string())?;
            let pool = mysql_async::Pool::new(opts);
            let mut conn = pool.get_conn().await.map_err(|e| e.to_string())?;
            let result: Vec<(String, String, String, String, Option<String>)> = conn
                .query(
                    "SELECT table_name, column_name, data_type, is_nullable, column_default
                     FROM information_schema.columns
                     WHERE table_schema = DATABASE()
                     ORDER BY table_name, ordinal_position",
                )
                .await
                .map_err(|e| e.to_string())?;
            drop(conn);
            pool.disconnect().await.map_err(|e| e.to_string())?;

            let mut tables: HashMap<String, Vec<ColumnInfo>> = HashMap::new();
            for (table, col_name, col_type, nullable, default) in result {
                let col = ColumnInfo {
                    name: col_name,
                    col_type,
                    nullable: nullable == "YES",
                    default,
                };
                tables.entry(table).or_default().push(col);
            }
            let tables_vec: Vec<TableInfo> = tables
                .into_iter()
                .map(|(name, columns)| TableInfo { name, columns })
                .collect();
            Ok(SchemaResult { tables: tables_vec })
        }
        "sqlite" => {
            let conn = rusqlite::Connection::open(&conn_str).map_err(|e| e.to_string())?;
            let mut stmt = conn
                .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
                .map_err(|e| e.to_string())?;
            let table_names: Vec<String> = stmt
                .query_map([], |row| row.get(0))
                .map_err(|e| e.to_string())?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| e.to_string())?;
            drop(stmt);

            let mut tables = Vec::new();
            for name in table_names {
                let mut stmt = conn
                    .prepare(&format!("PRAGMA table_info({})", name))
                    .map_err(|e| e.to_string())?;
                let cols: Vec<ColumnInfo> = stmt
                    .query_map([], |row| {
                        Ok(ColumnInfo {
                            name: row.get(1)?,
                            col_type: row.get(2)?,
                            nullable: row.get::<_, i32>(3)? == 0,
                            default: row.get(4).ok(),
                        })
                    })
                    .map_err(|e| e.to_string())?
                    .collect::<Result<Vec<_>, _>>()
                    .map_err(|e| e.to_string())?;
                drop(stmt);
                tables.push(TableInfo {
                    name,
                    columns: cols,
                });
            }
            Ok(SchemaResult { tables })
        }
        _ => Err(format!("Unsupported database type: {}", db_type)),
    }
}

// ─── App entry point ────────────────────────────────────────────────

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            list_vault,
            read_sql_file,
            write_sql_file,
            create_directory,
            test_connection,
            execute_query,
            get_schema
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
