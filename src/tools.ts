import OpenAI from 'openai';

export const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'convert_text_to_svg',
      description: 'Converts text to SVG paths for advanced character animations. Use this when you need to animate individual characters with transformations like morphing, path animations, or complex character-level effects that require SVG paths.',
      parameters: {
        type: 'object',
        properties: {
          text: { type: 'string', description: 'The text to convert to SVG' },
          fontFamily: { type: 'string', description: 'The Google Font family name (e.g., "Roboto", "Open Sans")' },
          fontSize: { type: 'number', description: 'Font size in pixels (default: 100)', default: 100 },
          fontVariant: { type: 'string', description: 'Font variant like "regular", "bold", "italic" (default: "regular")', default: 'regular' },
          fill: { type: 'string', description: 'Fill color in hex format (default: "#000000")', default: '#000000' },
          separateLetters: { type: 'boolean', description: 'Whether to separate letters into individual layers (default: true)', default: true },
        },
        required: ['text', 'fontFamily'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Reads the contents of a file from the project directory. Use this to read existing composition files or other project files before editing them. File paths are relative to the project root (ai-projects directory). For compositions, files are typically named like "composition-{id}.tsx"',
      parameters: {
        type: 'object',
        properties: {
          filePath: { type: 'string', description: 'Relative path to the file from the project root (e.g., "composition-firstcomp.tsx", "utils/helper.ts")' },
        },
        required: ['filePath'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Writes or updates a file in the project directory. Use this to create new files or update existing ones. File paths are relative to the project root. WARNING: This will overwrite existing files.',
      parameters: {
        type: 'object',
        properties: {
          filePath: { type: 'string', description: 'Relative path to the file from the project root (e.g., "composition-firstcomp.tsx", "utils/helper.ts")' },
          content: { type: 'string', description: 'The complete file content to write' },
        },
        required: ['filePath', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_files',
      description: 'Lists files and directories in a given directory. Use this to explore the project structure or find existing files. Path is relative to project root, use "." for root directory.',
      parameters: {
        type: 'object',
        properties: {
          dirPath: { type: 'string', description: 'Relative path to the directory (default: "." for project root)', default: '.' },
        },
        required: [],
      },
    },
  },
];

