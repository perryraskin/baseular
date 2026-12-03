import { useEffect, useState } from 'react';
import Editor from '@monaco-editor/react';
import { invoke } from '@tauri-apps/api/core';
import { VaultFile, DBConnection, QueryResult } from '../../types';
import { Play, Loader2 } from 'lucide-react';
import { QueryResultsGrid } from './QueryResultsGrid';

interface Props {
  file: VaultFile | null;
  connection?: DBConnection | null;
}

export function SQLEditor({ file, connection: propConnection }: Props) {
  const [content, setContent] = useState('');
  const [results, setResults] = useState<QueryResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<DBConnection | null>(propConnection || null);

  useEffect(() => {
    setConnection(propConnection || null);
  }, [propConnection]);

  useEffect(() => {
    if (file) {
      setContent(file.content);
    } else {
      setContent('-- Select a SQL file from the vault\n');
    }
    setResults(null);
    setError(null);
  }, [file]);

  const handleChange = (value: string | undefined) => {
    if (value !== undefined) {
      setContent(value);
    }
  };

  const runQuery = async () => {
    if (!connection) {
      setError('No database connection configured. Add one in settings.');
      return;
    }
    if (!content.trim()) return;

    setLoading(true);
    setError(null);
    setResults(null);

    try {
      const result: any = await invoke('execute_query', {
        sql: content,
        config: {
          ...connection,
          db_type: connection.type,
        },
      });
      setResults({
        id: crypto.randomUUID(),
        queryId: file?.id || '',
        columns: result.columns || [],
        rows: result.rows || [],
        rowCount: result.row_count || 0,
        executionTime: result.execution_time_ms || 0,
        limited: result.limited || false,
        maxRows: result.max_rows,
        cached: false,
        timestamp: new Date(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full flex flex-col">
      {/* Toolbar */}
      <div className="border-b border-slate-800 px-4 py-2 flex items-center gap-3">
        <button
          onClick={runQuery}
          disabled={loading || !content.trim()}
          className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 text-white px-3 py-1.5 rounded text-xs font-medium transition-colors"
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
          Run Query
        </button>

        {connection ? (
          <span className="text-xs text-slate-500">
            {connection.name} ({connection.type})
          </span>
        ) : (
          <span className="text-xs text-amber-500">No connection</span>
        )}

        {results && !results.limited && (
          <span className="text-xs text-slate-500 ml-auto">
            {results.rowCount} rows • {results.executionTime}ms
          </span>
        )}
        {results?.limited && (
          <span className="text-xs text-amber-400 ml-auto">
            Showing first {results.rows.length} rows • {results.executionTime}ms
          </span>
        )}
      </div>

      {/* Editor */}
      <div className="flex-1 min-h-0">
        <Editor
          height="100%"
          defaultLanguage="sql"
          value={content}
          onChange={handleChange}
          theme="vs-dark"
          options={{
            minimap: { enabled: false },
            fontSize: 14,
            fontFamily: 'JetBrains Mono, monospace',
            wordWrap: 'on',
            automaticLayout: true,
            scrollBeyondLastLine: false,
            padding: { top: 16 },
          }}
        />
      </div>

      {/* Results */}
      {error && (
        <div className="border-t border-slate-800 p-3 bg-red-950/30">
          <p className="text-xs text-red-400">{error}</p>
        </div>
      )}

      {results && results.columns.length > 0 && <QueryResultsGrid results={results} />}
    </div>
  );
}
