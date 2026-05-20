import { VaultFile } from '../../types';
import matter from 'gray-matter';
import { v4 as uuidv4 } from 'uuid';

export class VaultFileSystem {
  private _vaultPath: string;

  constructor(vaultPath: string) {
    this._vaultPath = vaultPath;
  }

  async readFile(filePath: string): Promise<VaultFile> {
    // TODO: Use Tauri FS API
    const content = ''; // placeholder
    const parsed = matter(content);
    
    return {
      id: uuidv4(),
      path: filePath,
      name: filePath.split('/').pop() || filePath,
      content: parsed.content,
      frontmatter: parsed.data,
      connections: parsed.data.connections || [],
      tags: parsed.data.tags || [],
      lastModified: new Date(),
    };
  }

  async writeFile(file: VaultFile): Promise<void> {
    const _frontmatter = matter.stringify(file.content, {
      ...file.frontmatter,
      connections: file.connections,
      tags: file.tags,
      modified: new Date().toISOString(),
    });
    // TODO: Use Tauri FS API to write
    console.log('Writing to', this._vaultPath, _frontmatter);
  }

  async listFiles(): Promise<VaultFile[]> {
    // TODO: Recursively list .sql files from vaultPath
    return [];
  }

  extractQueryRefs(content: string): string[] {
    // Match {{#ref "query-name"}} or {{ref "query-name"}}
    const refRegex = /\{\{#?ref\s+"([^"]+)"\}\}/g;
    const refs: string[] = [];
    let match;
    while ((match = refRegex.exec(content)) !== null) {
      refs.push(match[1]);
    }
    return refs;
  }

  async resolveQueryRef(refName: string): Promise<string | null> {
    // Find file by name in vault, return its content
    const files = await this.listFiles();
    const file = files.find(f => f.name === refName || f.path === refName);
    return file?.content || null;
  }
}
