export interface VaultFile {
  id: string;
  path: string;
  name: string;
  content: string;
  frontmatter: Record<string, any>;
  connections: string[];
  tags: string[];
  lastModified: Date;
}

export interface DBConnection {
  id: string;
  name: string;
  type: 'postgresql' | 'mysql' | 'sqlite' | 'duckdb';
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  password?: string;
  ssl?: boolean;
  connection_string?: string;
  localModelOnly: boolean; // if true, only local AI can access data
}

export interface QueryResult {
  id: string;
  queryId: string;
  columns: string[];
  rows: any[][];
  rowCount: number;
  executionTime: number;
  limited?: boolean;
  maxRows?: number;
  cached: boolean;
  timestamp: Date;
}

export interface AIConfig {
  provider: 'local' | 'openai' | 'anthropic';
  localUrl: string;
  localModel: string;
  cloudApiKey?: string;
  cloudModel?: string;
  schemaOnly: boolean; // true for cloud, false for local
}

export interface QueryRef {
  id: string;
  sourceQueryId: string;
  targetQueryId: string;
  type: 'table' | 'cte' | 'subquery';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  model?: string;
  metadata?: {
    schemaOnly?: boolean;
    queryResults?: QueryResult;
  };
}
