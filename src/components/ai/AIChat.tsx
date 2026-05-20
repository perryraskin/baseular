import { useState, useRef, useEffect } from 'react';
import { AIConfig, ChatMessage } from '../../types';
import { AIAgent } from '../../lib/ai/agent';

interface Props {
  config: AIConfig;
  onConfigChange?: (config: AIConfig) => void;
}

export function AIChat({ config, onConfigChange }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [localApiKey, setLocalApiKey] = useState(config.cloudApiKey || '');
  const scrollRef = useRef<HTMLDivElement>(null);
  const agent = new AIAgent(config);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: input,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const response = await agent.chat([...messages, userMsg]);
      setMessages(prev => [...prev, response]);
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: `Error: ${err instanceof Error ? err.message : 'Unknown error'}`,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="border-b border-slate-800 px-4 py-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-200">AI Assistant</h2>
          <div className="flex items-center gap-2">
            <span className={`text-xs px-2 py-0.5 rounded ${
              config.provider === 'local'
                ? 'bg-emerald-900/50 text-emerald-400'
                : 'bg-blue-900/50 text-blue-400'
            }`}>
              {config.provider === 'local' ? 'Local' : 'Cloud'}
            </span>
            <button
              onClick={() => setShowSettings(!showSettings)}
              className="text-xs text-slate-500 hover:text-slate-300 transition-colors"
              title="AI Settings"
            >
              ⚙
            </button>
          </div>
        </div>
        <p className="text-xs text-slate-500 mt-1">
          {config.schemaOnly ? 'Schema-only access' : 'Full data access'}
        </p>

        {/* Settings Panel */}
        {showSettings && (
          <div className="mt-3 space-y-3 border-t border-slate-800 pt-3">
            {/* Provider Selector */}
            <div>
              <label className="text-xs text-slate-400 block mb-1">Provider</label>
              <select
                value={config.provider}
                onChange={(e) => {
                  const provider = e.target.value as AIConfig['provider'];
                  onConfigChange?.({
                    ...config,
                    provider,
                    schemaOnly: provider !== 'local',
                    cloudModel: provider === 'openai' ? 'gpt-4o-mini' : provider === 'anthropic' ? 'claude-3-sonnet-20240229' : config.cloudModel,
                  });
                }}
                className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-slate-500"
              >
                <option value="local">Local (Ollama)</option>
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic</option>
              </select>
            </div>

            {/* Cloud Settings */}
            {config.provider !== 'local' && (
              <>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    API Key
                    <span className="text-amber-500 ml-1">*</span>
                  </label>
                  <input
                    type="password"
                    value={localApiKey}
                    onChange={(e) => setLocalApiKey(e.target.value)}
                    onBlur={() => {
                      onConfigChange?.({ ...config, cloudApiKey: localApiKey });
                    }}
                    placeholder={`sk-... (${config.provider === 'openai' ? 'OpenAI' : 'Anthropic'})`}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-slate-500"
                  />
                  <p className="text-xs text-slate-600 mt-1">
                    Stored in memory only. Never persisted to disk.
                  </p>
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Model</label>
                  <input
                    type="text"
                    value={config.cloudModel || ''}
                    onChange={(e) => {
                      onConfigChange?.({ ...config, cloudModel: e.target.value });
                    }}
                    placeholder={config.provider === 'openai' ? 'gpt-4o-mini' : 'claude-3-sonnet-20240229'}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-slate-500"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs px-2 py-0.5 rounded bg-amber-900/50 text-amber-400">
                    🔒 Schema-only mode
                  </span>
                  <span className="text-xs text-slate-500">
                    Cloud models cannot access row data
                  </span>
                </div>
              </>
            )}

            {/* Local Settings */}
            {config.provider === 'local' && (
              <>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Ollama URL</label>
                  <input
                    type="text"
                    value={config.localUrl}
                    onChange={(e) => {
                      onConfigChange?.({ ...config, localUrl: e.target.value });
                    }}
                    placeholder="http://localhost:11434"
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-slate-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Model</label>
                  <input
                    type="text"
                    value={config.localModel}
                    onChange={(e) => {
                      onConfigChange?.({ ...config, localModel: e.target.value });
                    }}
                    placeholder="qwen-coder-next:32k"
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-slate-500"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs px-2 py-0.5 rounded bg-emerald-900/50 text-emerald-400">
                    ✓ Full access
                  </span>
                  <span className="text-xs text-slate-500">
                    Local models can query data
                  </span>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-auto p-4 space-y-4">
        {messages.length === 0 && (
          <div className="text-center text-slate-600 text-sm py-8">
            <p>Ask me about your queries</p>
            <p className="mt-2 text-xs">Generate, explain, or optimize SQL</p>
          </div>
        )}
        
        {messages.map(msg => (
          <div
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[90%] rounded-lg px-3 py-2 text-sm ${
                msg.role === 'user'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800 text-slate-200'
              }`}
            >
              <pre className="whitespace-pre-wrap font-sans">{msg.content}</pre>
              {msg.model && (
                <p className="text-xs mt-1 opacity-50">
                  {msg.model}
                </p>
              )}
            </div>
          </div>
        ))}
        
        {loading && (
          <div className="flex justify-start">
            <div className="bg-slate-800 rounded-lg px-3 py-2 text-sm text-slate-400">
              Thinking...
            </div>
          </div>
        )}
        <div ref={scrollRef} />
      </div>

      {/* Input */}
      <div className="border-t border-slate-800 p-3">
        <div className="flex gap-2">
          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about your query..."
            className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-600 resize-none focus:outline-none focus:border-slate-500"
            rows={2}
          />
          <button
            onClick={sendMessage}
            disabled={loading || !input.trim()}
            className="bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
