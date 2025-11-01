import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Project root - where AI compositions are stored
 * This should match the path in studio-server
 */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../../../remotion/packages/example/src/ai-projects');

export interface ReadFileResult {
  success: boolean;
  content?: string;
  error?: string;
}

export interface WriteFileResult {
  success: boolean;
  error?: string;
}

export interface ListFilesResult {
  success: boolean;
  files?: string[];
  directories?: string[];
  error?: string;
}

/**
 * Read a file from the project
 */
export async function readFile(filePath: string): Promise<ReadFileResult> {
  try {
    // Resolve to absolute path, ensuring it's within project root
    const absolutePath = path.resolve(PROJECT_ROOT, filePath);
    const relativePath = path.relative(PROJECT_ROOT, absolutePath);
    
    // Security: prevent directory traversal
    if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
      return {
        success: false,
        error: 'Invalid file path - cannot access files outside project directory',
      };
    }

    if (!fs.existsSync(absolutePath)) {
      return {
        success: false,
        error: `File not found: ${filePath}`,
      };
    }

    const stats = fs.statSync(absolutePath);
    if (!stats.isFile()) {
      return {
        success: false,
        error: `Path is not a file: ${filePath}`,
      };
    }

    const content = fs.readFileSync(absolutePath, 'utf-8');
    return {
      success: true,
      content,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Write a file to the project (creates or updates)
 */
export async function writeFile(filePath: string, content: string): Promise<WriteFileResult> {
  try {
    // Resolve to absolute path, ensuring it's within project root
    const absolutePath = path.resolve(PROJECT_ROOT, filePath);
    const relativePath = path.relative(PROJECT_ROOT, absolutePath);
    
    // Security: prevent directory traversal
    if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
      return {
        success: false,
        error: 'Invalid file path - cannot write files outside project directory',
      };
    }

    // Create directory if it doesn't exist
    const dir = path.dirname(absolutePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    fs.writeFileSync(absolutePath, content, 'utf-8');
    return {
      success: true,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * List files in a directory
 */
export async function listFiles(dirPath: string = '.'): Promise<ListFilesResult> {
  try {
    // Resolve to absolute path, ensuring it's within project root
    const absolutePath = path.resolve(PROJECT_ROOT, dirPath);
    const relativePath = path.relative(PROJECT_ROOT, absolutePath);
    
    // Security: prevent directory traversal
    if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
      return {
        success: false,
        error: 'Invalid directory path - cannot access directories outside project directory',
      };
    }

    if (!fs.existsSync(absolutePath)) {
      return {
        success: false,
        error: `Directory not found: ${dirPath}`,
      };
    }

    const stats = fs.statSync(absolutePath);
    if (!stats.isDirectory()) {
      return {
        success: false,
        error: `Path is not a directory: ${dirPath}`,
      };
    }

    const entries = fs.readdirSync(absolutePath, { withFileTypes: true });
    const files: string[] = [];
    const directories: string[] = [];

    for (const entry of entries) {
      // Skip hidden files and directories (like .git, node_modules, etc.)
      if (entry.name.startsWith('.')) {
        continue;
      }
      
      if (entry.isDirectory()) {
        directories.push(entry.name);
      } else {
        files.push(entry.name);
      }
    }

    return {
      success: true,
      files: files.sort(),
      directories: directories.sort(),
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

