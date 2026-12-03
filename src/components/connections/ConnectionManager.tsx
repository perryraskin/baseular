import { useState, useCallback, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { DBConnection } from '../../types';
import { Database, Plus, Trash2, Check, X, Loader2 } from 'lucide-react';

interface Props {
  onConnectionSelect: (conn: DBConnection | null) => void;
  selectedConnection: DBConnection | null;
}

const CONNECTIONS_STORAGE_KEY = 'baseular:connections';

function loadConnections(): DBConnection[] {
  try {
    const raw = localStorage.getItem(CONNECTIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function ConnectionManager({ onConnectionSelect, selectedConnection }: Props) {
  const [connections, setConnections] = useState<DBConnection[]>(loadConnections);
  const [showAdd, setShowAdd] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ id: string; success: boolean; msg: string } | null>(null);

  const [form, setForm] = useState<Partial<DBConnection>>({
    type: 'sqlite',
    host: 'localhost',
    port: 5432,
    database: '',
    localModelOnly: false,
  });

  useEffect(() => {
    localStorage.setItem(CONNECTIONS_STORAGE_KEY, JSON.stringify(connections));
  }, [connections]);

  useEffect(() => {
    if (!selectedConnection && connections.length > 0) {
      onConnectionSelect(connections[0]);
    }
  }, [connections, selectedConnection, onConnectionSelect]);

  const addConnection = useCallback(() => {
    const connectionString = form.connection_string?.trim();
    const database = form.database?.trim();
    if (!form.name || (!database && !connectionString)) return;

    const conn: DBConnection = {
      id: crypto.randomUUID(),
      name: form.name,
      type: form.type as DBConnection['type'],
      host: form.host || 'localhost',
      port: form.port || 5432,
      database,
      username: form.username,
      password: form.password,
      ssl: form.ssl,
      connection_string: connectionString || undefined,
      localModelOnly: form.localModelOnly || false,
    };
    setConnections((prev) => [...prev, conn]);
    setShowAdd(false);
    setForm({ type: 'sqlite', host: 'localhost', port: 5432, database: '', connection_string: '', localModelOnly: false });
  }, [form]);

  const removeConnection = useCallback((id: string) => {
    setConnections((prev) => prev.filter((c) => c.id !== id));
    if (selectedConnection?.id === id) {
      onConnectionSelect(null);
    }
  }, [selectedConnection, onConnectionSelect]);

  const testConnection = useCallback(async (conn: DBConnection) => {
    setTesting(conn.id);
    setTestResult(null);
    try {
      const result: any = await invoke('test_connection', {
        config: { ...conn, db_type: conn.type },
      });
      setTestResult({ id: conn.id, success: result.success, msg: result.message });
    } catch (err) {
      setTestResult({ id: conn.id, success: false, msg: err instanceof Error ? err.message : String(err) });
    } finally {
      setTesting(null);
    }
  }, []);

  return (
    <div className="p-3 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
          <Database size={12} />
          Connections
        </h3>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="text-xs text-slate-500 hover:text-slate-300 transition-colors"
        >
          {showAdd ? <X size={14} /> : <Plus size={14} />}
        </button>
      </div>

      {showAdd && (
        <div className="space-y-2 border border-slate-800 rounded p-2">
          <select
            value={form.type}
            onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as DBConnection['type'] }))}
            className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200"
          >
            <option value="sqlite">SQLite</option>
            <option value="postgresql">PostgreSQL</option>
            <option value="mysql">MySQL</option>
          </select>
          <input
            placeholder="Name"
            value={form.name || ''}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 placeholder-slate-600"
          />
          <input
            placeholder={form.type === 'sqlite' ? 'File path (e.g. /path/to/db.sqlite)' : 'Database name'}
            value={form.database || ''}
            onChange={(e) => setForm((f) => ({ ...f, database: e.target.value }))}
            className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 placeholder-slate-600"
          />
          {form.type !== 'sqlite' && (
            <>
              <textarea
                placeholder={form.type === 'postgresql' ? 'Connection string (postgres://...)' : 'Connection string (mysql://...)'}
                value={form.connection_string || ''}
                onChange={(e) => setForm((f) => ({ ...f, connection_string: e.target.value }))}
                rows={2}
                className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 placeholder-slate-600 resize-none"
              />
              <input
                placeholder="Host"
                value={form.host || ''}
                onChange={(e) => setForm((f) => ({ ...f, host: e.target.value }))}
                className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 placeholder-slate-600"
              />
              <input
                placeholder="Port"
                type="number"
                value={form.port || ''}
                onChange={(e) => setForm((f) => ({ ...f, port: parseInt(e.target.value) || 0 }))}
                className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 placeholder-slate-600"
              />
              <input
                placeholder="Username"
                value={form.username || ''}
                onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 placeholder-slate-600"
              />
              <input
                placeholder="Password"
                type="password"
                value={form.password || ''}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 placeholder-slate-600"
              />
            </>
          )}
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <input
              type="checkbox"
              checked={form.localModelOnly || false}
              onChange={(e) => setForm((f) => ({ ...f, localModelOnly: e.target.checked }))}
              className="rounded border-slate-700"
            />
            Local model only (no cloud AI access)
          </label>
          <button
            onClick={addConnection}
            disabled={!form.name || (!form.database && !form.connection_string)}
            className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 text-white py-1 rounded text-xs font-medium transition-colors"
          >
            Add Connection
          </button>
        </div>
      )}

      <div className="space-y-1">
        {connections.map((conn) => (
          <div
            key={conn.id}
            className={`flex items-center gap-2 px-2 py-1.5 rounded text-xs cursor-pointer transition-colors ${
              selectedConnection?.id === conn.id
                ? 'bg-slate-800 text-slate-200'
                : 'text-slate-500 hover:bg-slate-800/50 hover:text-slate-300'
            }`}
            onClick={() => onConnectionSelect(conn)}
          >
            <Database size={12} className={conn.type === 'sqlite' ? 'text-amber-500' : 'text-blue-500'} />
            <span className="flex-1 truncate">{conn.name}</span>
            {conn.localModelOnly && <span className="text-[10px] text-emerald-500">local</span>}
            <button
              onClick={(e) => {
                e.stopPropagation();
                testConnection(conn);
              }}
              disabled={testing === conn.id}
              className="text-slate-600 hover:text-slate-300"
              title="Test connection"
            >
              {testing === conn.id ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                removeConnection(conn.id);
              }}
              className="text-slate-600 hover:text-red-400"
            >
              <Trash2 size={12} />
            </button>
          </div>
        ))}
        {connections.length === 0 && !showAdd && (
          <p className="text-xs text-slate-600 text-center py-2">No connections</p>
        )}
      </div>

      {testResult && (
        <div className={`text-xs px-2 py-1 rounded ${testResult.success ? 'bg-emerald-950/50 text-emerald-400' : 'bg-red-950/50 text-red-400'}`}>
          {testResult.msg}
        </div>
      )}
    </div>
  );
}
