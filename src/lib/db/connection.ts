import { DBConnection, QueryResult } from '../../types';

export class ConnectionManager {
  private connections: Map<string, DBConnection> = new Map();
  private activeConnection: string | null = null;

  async addConnection(config: DBConnection): Promise<void> {
    this.connections.set(config.id, config);
    // TODO: Persist to encrypted storage via Tauri
  }

  async removeConnection(id: string): Promise<void> {
    this.connections.delete(id);
  }

  getConnection(id: string): DBConnection | undefined {
    return this.connections.get(id);
  }

  listConnections(): DBConnection[] {
    return Array.from(this.connections.values());
  }

  setActive(id: string): void {
    this.activeConnection = id;
  }

  getActive(): DBConnection | undefined {
    return this.activeConnection ? this.connections.get(this.activeConnection) : undefined;
  }

  async executeQuery(_sql: string, connectionId?: string): Promise<QueryResult> {
    const conn = connectionId ? this.connections.get(connectionId) : this.getActive();
    if (!conn) throw new Error('No active connection');

    const startTime = performance.now();
    
    // TODO: Execute via Tauri command to Rust backend
    // For now, return stub
    const result: QueryResult = {
      id: crypto.randomUUID(),
      queryId: '',
      columns: [],
      rows: [],
      rowCount: 0,
      executionTime: performance.now() - startTime,
      cached: false,
      timestamp: new Date(),
    };

    return result;
  }

  async getSchema(connectionId?: string): Promise<Record<string, any>> {
    const conn = connectionId ? this.connections.get(connectionId) : this.getActive();
    if (!conn) throw new Error('No active connection');

    // TODO: Query information_schema / pg_catalog
    // Return tables, columns, types, constraints
    return {};
  }
}
