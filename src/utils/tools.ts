import { textToSvg } from '../tool-functions/text-to-svg';
import { readFile, writeFile, listFiles } from '../tool-functions/file-operations';

export const executeToolCall = async (toolName: string, args: any): Promise<any> => {
  const toolHandlers: Record<string, (args: any) => Promise<any>> = {
    convert_text_to_svg: async (args) => {
      console.log(`   🎨 Converting text to SVG: "${args.text}"`);
      const result = await textToSvg(args);
      console.log(`   ✓ SVG conversion complete`);
      return result;
    },
    read_file: async (args) => {
      console.log(`   📖 Reading file: ${args.filePath}`);
      const result = await readFile(args.filePath);
      const contentLength = result.content?.length || 0;
      console.log(`   ✓ File read complete (${contentLength} chars)`);
      return result;
    },
    write_file: async (args) => {
      console.log(`   ✏️  Writing file: ${args.filePath}`);
      const result = await writeFile(args.filePath, args.content);
      console.log(`   ✓ File write complete`);
      return result;
    },
    list_files: async (args) => {
      console.log(`   📁 Listing files in: ${args.dirPath || '.'}`);
      const result = await listFiles(args.dirPath || '.');
      console.log(`   ✓ Found ${Array.isArray(result) ? result.length : 'N/A'} items`);
      return result;
    },
  };

  const handler = toolHandlers[toolName];
  if (handler) {
    return await handler(args);
  }
  
  console.log(`   ⚠️  Unknown tool: ${toolName}`);
  return { error: `Unknown tool: ${toolName}` };
};

