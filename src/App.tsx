import { useState } from 'react';
import { SQLEditor } from './components/editor/SQLEditor';
import { FileExplorer } from './components/vault/FileExplorer';
import { AIChat } from './components/ai/AIChat';
import { ConnectionManager } from './components/connections/ConnectionManager';
import { VaultFile, AIConfig, DBConnection } from './types';

function App() {
  const [activeFile, setActiveFile] = useState<VaultFile | null>(null);
  const [activeConnection, setActiveConnection] = useState<DBConnection | null>(null);
  const [aiConfig, setAiConfig] = useState<AIConfig>({
    provider: 'local',
    localUrl: 'http://192.168.4.49:11434',
    localModel: 'qwen-coder-next:32k',
    schemaOnly: false,
  });

  return (
    <div className="h-screen w-screen flex bg-slate-950 text-slate-100">
      {/* Sidebar - File Explorer + Connections */}
      <div className="w-64 border-r border-slate-800 flex flex-col">
        <div className="p-4 border-b border-slate-800">
          <h1 className="text-lg font-bold text-slate-100">Baseular</h1>
          <p className="text-xs text-slate-500">SQL Vault + AI</p>
        </div>
        <div className="flex-1 overflow-hidden flex flex-col">
          <div className="flex-1 overflow-auto">
            <FileExplorer onSelectFile={setActiveFile} activeFile={activeFile} />
          </div>
          <div className="border-t border-slate-800">
            <ConnectionManager
              onConnectionSelect={setActiveConnection}
              selectedConnection={activeConnection}
            />
          </div>
        </div>
      </div>

      {/* Main - Editor */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="border-b border-slate-800 px-4 py-2 flex items-center justify-between">
          <span className="text-sm text-slate-400 truncate">
            {activeFile?.path || 'No file selected'}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setAiConfig(prev => ({ ...prev, provider: 'local', schemaOnly: false }))}
              className={`px-3 py-1 text-xs rounded ${
                aiConfig.provider === 'local'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              Local (Full)
            </button>
            <button
              onClick={() => setAiConfig(prev => ({ ...prev, provider: 'openai', schemaOnly: true }))}
              className={`px-3 py-1 text-xs rounded ${
                aiConfig.provider === 'openai'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              Cloud (Schema)
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0">
          <SQLEditor file={activeFile} connection={activeConnection} />
        </div>
      </div>

      {/* Right Panel - AI Chat */}
      <div className="w-96 border-l border-slate-800 flex flex-col">
        <AIChat
          config={aiConfig}
          onConfigChange={setAiConfig}
        />
      </div>
    </div>
  );
}

export default App;
