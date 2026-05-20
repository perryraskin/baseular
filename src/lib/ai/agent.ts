import { AIConfig, ChatMessage, DBConnection } from '../../types';

export class AIAgent {
  private config: AIConfig;

  constructor(config: AIConfig) {
    this.config = config;
  }

  async chat(messages: ChatMessage[], connection?: DBConnection): Promise<ChatMessage> {
    const schemaOnly = this.config.schemaOnly || this.config.provider !== 'local';
    
    if (this.config.provider === 'local') {
      return this.chatLocal(messages, connection, schemaOnly);
    } else {
      return this.chatCloud(messages, connection, schemaOnly);
    }
  }

  private async chatLocal(
    messages: ChatMessage[],
    connection?: DBConnection,
    schemaOnly: boolean = false
  ): Promise<ChatMessage> {
    const systemPrompt = this.buildSystemPrompt(connection, schemaOnly);
    
    const response = await fetch(`${this.config.localUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.config.localModel,
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages.map(m => ({ role: m.role, content: m.content })),
        ],
        stream: false,
      }),
    });

    if (!response.ok) {
      throw new Error(`Local model error: ${response.statusText}`);
    }

    const data = await response.json();
    
    return {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: data.message?.content || data.response || '',
      timestamp: new Date(),
      model: this.config.localModel,
      metadata: { schemaOnly },
    };
  }

  private async chatCloud(
    messages: ChatMessage[],
    connection?: DBConnection,
    schemaOnly: boolean = true
  ): Promise<ChatMessage> {
    const systemPrompt = this.buildSystemPrompt(connection, schemaOnly);
    const apiKey = this.config.cloudApiKey;

    if (!apiKey) {
      throw new Error(`No API key configured for ${this.config.provider}. Add your key in the AI settings.`);
    }

    if (this.config.provider === 'openai') {
      return this.chatOpenAI(messages, systemPrompt, apiKey, schemaOnly);
    } else if (this.config.provider === 'anthropic') {
      return this.chatAnthropic(messages, systemPrompt, apiKey, schemaOnly);
    }

    throw new Error(`Unknown cloud provider: ${this.config.provider}`);
  }

  private async chatOpenAI(
    messages: ChatMessage[],
    systemPrompt: string,
    apiKey: string,
    schemaOnly: boolean,
  ): Promise<ChatMessage> {
    const model = this.config.cloudModel || 'gpt-4o-mini';

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages.map(m => ({ role: m.role, content: m.content })),
        ],
        temperature: 0.7,
        max_tokens: 4096,
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`OpenAI error (${response.status}): ${error.error?.message || response.statusText}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '';

    return {
      id: crypto.randomUUID(),
      role: 'assistant',
      content,
      timestamp: new Date(),
      model,
      metadata: { schemaOnly },
    };
  }

  private async chatAnthropic(
    messages: ChatMessage[],
    systemPrompt: string,
    apiKey: string,
    schemaOnly: boolean,
  ): Promise<ChatMessage> {
    const model = this.config.cloudModel || 'claude-3-sonnet-20240229';

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        system: systemPrompt,
        messages: messages.map(m => ({
          role: m.role === 'system' ? 'assistant' : m.role,
          content: m.content,
        })),
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`Anthropic error (${response.status}): ${error.error?.message || response.statusText}`);
    }

    const data = await response.json();
    const content = data.content?.[0]?.type === 'text'
      ? data.content[0].text
      : JSON.stringify(data.content);

    return {
      id: crypto.randomUUID(),
      role: 'assistant',
      content,
      timestamp: new Date(),
      model,
      metadata: { schemaOnly },
    };
  }

  private buildSystemPrompt(connection?: DBConnection, schemaOnly: boolean = true): string {
    let prompt = `You are Baseular, an AI assistant for database work.\n\n`;
    
    if (schemaOnly) {
      prompt += `MODE: SCHEMA-ONLY (Cloud Model)\n`;
      prompt += `You can see database schemas, table structures, and query plans.\n`;
      prompt += `You CANNOT see actual row data or query results.\n`;
      prompt += `Use this for: query optimization, migration planning, schema design, index suggestions.\n\n`;
    } else {
      prompt += `MODE: FULL ACCESS (Local Model)\n`;
      prompt += `You can see schemas AND execute queries to view actual data.\n`;
      prompt += `Use this for: data exploration, debugging, research, complex analysis.\n\n`;
    }

    if (connection) {
      prompt += `Active connection: ${connection.name} (${connection.type})\n`;
      prompt += `Database: ${connection.database}\n`;
      prompt += `Local model only: ${connection.localModelOnly ? 'YES' : 'NO'}\n\n`;
    }

    prompt += `When suggesting queries, use the database's specific SQL dialect.\n`;
    prompt += `For PostgreSQL: use ILIKE for case-insensitive search, :: for casting.\n`;
    prompt += `For MySQL: use backticks for identifiers.\n`;
    prompt += `For SQLite: limited ALTER TABLE support, use WAL mode for concurrency.\n`;

    return prompt;
  }

  async generateQuery(description: string, connection?: DBConnection): Promise<string> {
    const messages: ChatMessage[] = [
      {
        id: crypto.randomUUID(),
        role: 'user',
        content: `Generate a SQL query for: ${description}`,
        timestamp: new Date(),
      },
    ];

    const response = await this.chat(messages, connection);
    return response.content;
  }

  async explainQuery(sql: string, connection?: DBConnection): Promise<string> {
    const messages: ChatMessage[] = [
      {
        id: crypto.randomUUID(),
        role: 'user',
        content: `Explain this query and suggest optimizations:\n\n\`\`\`sql\n${sql}\n\`\`\``,
        timestamp: new Date(),
      },
    ];

    const response = await this.chat(messages, connection);
    return response.content;
  }
}
