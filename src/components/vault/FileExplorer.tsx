import { useState, useCallback } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { VaultFile } from '../../types';
import { FileText, Folder, FolderOpen, ChevronRight, ChevronDown, Database } from 'lucide-react';

interface Props {
  onSelectFile: (file: VaultFile) => void;
  activeFile: VaultFile | null;
}

interface TreeNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children: TreeNode[];
  file?: VaultFile;
}

function buildTree(files: VaultFile[]): TreeNode[] {
  const root: TreeNode[] = [];
  const map = new Map<string, TreeNode>();

  for (const file of files) {
    const parts = file.path.split('/');
    let currentPath = '';
    let currentLevel = root;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      currentPath = currentPath ? `${currentPath}/${part}` : part;

      let node = map.get(currentPath);
      if (!node) {
        node = {
          name: part,
          path: currentPath,
          type: i === parts.length - 1 ? 'file' : 'folder',
          children: [],
        };
        if (i === parts.length - 1) {
          node.file = file;
        }
        map.set(currentPath, node);
        currentLevel.push(node);
        currentLevel.sort((a, b) => {
          if (a.type === b.type) return a.name.localeCompare(b.name);
          return a.type === 'folder' ? -1 : 1;
        });
      }
      currentLevel = node.children;
    }
  }

  return root;
}

export function FileExplorer({ onSelectFile, activeFile }: Props) {
  const [tree, setTree] = useState<TreeNode[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [vaultPath, setVaultPath] = useState('');

  const loadVault = useCallback(async (path: string) => {
    if (!path) return;
    setLoading(true);
    try {
      const entries: any[] = await invoke('list_vault', { path });
      const files: VaultFile[] = entries.map((e) => ({
        id: e.path,
        path: e.path,
        name: e.path.split('/').pop() || e.path,
        content: '', // loaded on demand
        frontmatter: e.frontmatter || {},
        connections: e.frontmatter?.connections || [],
        tags: e.frontmatter?.tags || [],
        lastModified: new Date(),
      }));
      setTree(buildTree(files));
    } catch (err) {
      console.error('Failed to load vault:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const toggleFolder = useCallback((path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const handleFileClick = useCallback(
    async (node: TreeNode) => {
      if (!node.file) return;
      try {
        const result: any = await invoke('read_sql_file', { path: node.file.path });
        const file: VaultFile = {
          ...node.file,
          content: result.content || '',
          frontmatter: result.frontmatter || {},
        };
        onSelectFile(file);
      } catch (err) {
        console.error('Failed to read file:', err);
        onSelectFile(node.file);
      }
    },
    [onSelectFile]
  );

  const renderNode = (node: TreeNode, depth: number): React.ReactElement => {
    const isExpanded = expanded.has(node.path);
    const isActive = activeFile?.path === node.path;
    const paddingLeft = depth * 12 + 8;

    if (node.type === 'folder') {
      return (
        <div key={node.path}>
          <button
            onClick={() => toggleFolder(node.path)}
            className="flex items-center gap-1 w-full text-left px-2 py-1 text-sm text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 rounded"
            style={{ paddingLeft }}
          >
            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            {isExpanded ? <FolderOpen size={14} className="text-amber-500" /> : <Folder size={14} className="text-amber-500" />}
            <span className="font-medium">{node.name}</span>
          </button>
          {isExpanded && (
            <div>{node.children.map((child) => renderNode(child, depth + 1))}</div>
          )}
        </div>
      );
    }

    return (
      <button
        key={node.path}
        onClick={() => handleFileClick(node)}
        className={`flex items-center gap-1 w-full text-left px-2 py-1 text-sm rounded ${
          isActive
            ? 'bg-slate-800 text-slate-100'
            : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/30'
        }`}
        style={{ paddingLeft }}
      >
        <span className="w-3.5" />
        <FileText size={14} className="text-blue-400" />
        <span className="truncate">{node.name}</span>
      </button>
    );
  };

  return (
    <div className="flex-1 overflow-auto p-2">
      {vaultPath === '' ? (
        <div className="p-4 space-y-3">
          <div className="text-xs text-slate-500 text-center">
            <Database size={24} className="mx-auto mb-2 text-slate-600" />
            <p>No vault loaded</p>
          </div>
          <input
            type="text"
            placeholder="Enter vault path..."
            className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-slate-500"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const val = (e.target as HTMLInputElement).value;
                setVaultPath(val);
                loadVault(val);
              }
            }}
          />
          <p className="text-[10px] text-slate-600 text-center">
            Press Enter to load
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between px-2 py-1 mb-1">
            <span className="text-[10px] text-slate-500 truncate flex-1" title={vaultPath}>
              {vaultPath}
            </span>
            <button
              onClick={() => loadVault(vaultPath)}
              className="text-[10px] text-slate-500 hover:text-slate-300"
            >
              ↻
            </button>
          </div>
          {loading ? (
            <div className="text-xs text-slate-500 text-center py-4">Loading...</div>
          ) : tree.length === 0 ? (
            <div className="text-xs text-slate-600 text-center py-4">No .sql files found</div>
          ) : (
            tree.map((node) => renderNode(node, 0))
          )}
        </>
      )}
    </div>
  );
}
