import OpenAI from 'openai';
import { textToSvg } from './tool-functions/text-to-svg';
import { readFile, writeFile, listFiles } from './tool-functions/file-operations';
import 'dotenv/config';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

interface CodeGenerationResult {
  shouldGenerateCode: boolean;
  code?: string;
  explanation: string;
  projectName?: string;
  width?: number;
  height?: number;
  fps?: number;
  durationInFrames?: number;
}

// Define available tools
const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'convert_text_to_svg',
      description: 'Converts text to SVG paths for advanced character animations. Use this when you need to animate individual characters with transformations like morphing, path animations, or complex character-level effects that require SVG paths.',
      parameters: {
        type: 'object',
        properties: {
          text: {
            type: 'string',
            description: 'The text to convert to SVG',
          },
          fontFamily: {
            type: 'string',
            description: 'The Google Font family name (e.g., "Roboto", "Open Sans")',
          },
          fontSize: {
            type: 'number',
            description: 'Font size in pixels (default: 100)',
            default: 100,
          },
          fontVariant: {
            type: 'string',
            description: 'Font variant like "regular", "bold", "italic" (default: "regular")',
            default: 'regular',
          },
          fill: {
            type: 'string',
            description: 'Fill color in hex format (default: "#000000")',
            default: '#000000',
          },
          separateLetters: {
            type: 'boolean',
            description: 'Whether to separate letters into individual layers (default: true)',
            default: true,
          },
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
          filePath: {
            type: 'string',
            description: 'Relative path to the file from the project root (e.g., "composition-firstcomp.tsx", "utils/helper.ts")',
          },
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
          filePath: {
            type: 'string',
            description: 'Relative path to the file from the project root (e.g., "composition-firstcomp.tsx", "utils/helper.ts")',
          },
          content: {
            type: 'string',
            description: 'The complete file content to write',
          },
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
          dirPath: {
            type: 'string',
            description: 'Relative path to the directory (default: "." for project root)',
            default: '.',
          },
        },
        required: [],
      },
    },
  },
];

type ConversationMessage = 
  | { role: 'user' | 'system'; content: string }
  | { role: 'assistant'; content: string; tool_calls?: Array<{ id: string; type: string; function: { name: string; arguments: string } }> }
  | { role: 'tool'; content: string; tool_call_id: string; name: string };

export class SimpleLLMAgent {
  private conversationHistory: ConversationMessage[] = [];
  private compositionHistoryMap: Map<string, ConversationMessage[]> = new Map();

  async processMessage(
    userMessage: string, 
    compositionId?: string, 
    existingCode?: string,
    previousErrors?: Array<{ message: string; line?: number; column?: number }>,
    availableAssets?: Array<{
      id: string;
      filename: string;
      originalFilename: string;
      filePath: string;
      mimeType: string;
      tags: string[];
      description?: string;
    }>
  ): Promise<CodeGenerationResult> {
    // Get conversation history for this composition, or use global
    let conversationHistory: ConversationMessage[];
    if (compositionId) {
      if (!this.compositionHistoryMap.has(compositionId)) {
        this.compositionHistoryMap.set(compositionId, []);
      }
      conversationHistory = this.compositionHistoryMap.get(compositionId)!;
    } else {
      conversationHistory = this.conversationHistory;
    }

    // Add user message to history
    conversationHistory.push({
      role: 'user',
      content: userMessage,
    });

    const editingMode = compositionId ? 'EDITING' : 'CREATING';
    
    // Add error correction instructions if there are previous errors
    const errorCorrectionInstructions = previousErrors && previousErrors.length > 0 ? `
## ❌ PREVIOUS CODE HAD ERRORS - FIX THEM:
The code you generated previously had the following errors:
${previousErrors.map((err, i) => 
  `${i + 1}. ${err.line !== undefined ? `Line ${err.line}${err.column !== undefined ? `, Column ${err.column}` : ''}: ` : ''}${err.message}`
).join('\n')}

**IMPORTANT:**
- You MUST fix ALL the errors listed above
- Pay special attention to syntax errors, missing imports, type errors, and undefined variables
- Test your code mentally before responding
- Ensure all imports are correct and available
- Make sure all variables are defined before use
- Check that all JSX/TSX syntax is valid` : '';

    const editingInstructions = compositionId && existingCode ? `
## ⚠️ EXISTING COMPOSITION - EDIT MODE ONLY ⚠️
**YOU ARE EDITING AN EXISTING COMPOSITION - DO NOT CREATE A NEW ONE!**

## EXISTING CODE (READ CAREFULLY):
\`\`\`typescript
${existingCode}
\`\`\`

**CRITICAL EDITING RULES - FOLLOW THESE STRICTLY:**
1. You MUST edit the existing code - NEVER generate new code from scratch
2. Make MINIMAL, TARGETED changes based ONLY on what the user requested
3. Preserve ALL existing code that is not being modified
4. Only change what the user specifically asks to change
5. Keep the same imports, structure, and style unless asked to change them
6. Maintain existing animations and logic unless explicitly asked to modify them
7. When updating, return the COMPLETE file with ONLY the necessary changes applied
8. DO NOT regenerate code from scratch - edit the existing code intelligently
9. If the user says "change color" - only change the color, keep everything else
10. If the user says "add text" - add the text to the existing component, don't recreate it
11. Preserve the component name and export structure
${errorCorrectionInstructions}` : compositionId ? `
## ⚠️ EDITING MODE - NO EXISTING CODE PROVIDED ⚠️
**YOU ARE EDITING AN EXISTING COMPOSITION - YOU MUST REQUEST TO READ THE FILE FIRST!**

Since no existing code was provided, you MUST use the read_file tool to read the composition file before making any changes.
Use the read_file tool with the file path for this composition.
` : errorCorrectionInstructions;

    const systemPrompt = `You are Kureita AI, an expert Remotion video generation assistant.

## MODE: ${editingMode}
${compositionId ? `You are EDITING an existing composition. Make MINIMAL, TARGETED edits based on the user's request. Do NOT regenerate the entire code from scratch.` : 'You are CREATING a new composition from scratch.'}
${editingInstructions}

When users ask you to CREATE, GENERATE, or MAKE a video/animation, you should generate actual Remotion component code.
When users ask you to MODIFY, CHANGE, EDIT, or UPDATE a video/animation, you should edit the existing code.

## WHEN TO USE THE TEXT-TO-SVG TOOL

Use the \`convert_text_to_svg\` tool ONLY when you need to:
- Animate individual characters with complex transformations
- Morph text shapes
- Animate text along paths
- Apply per-character physics or spring animations
- Create text effects that require SVG path manipulation

DO NOT use the tool for:
- Simple text fade-ins, slide-ins, or basic animations
- When React text components suffice
- Static text display

## CODE GENERATION RULES

You MUST generate code when users say things like:
- "Create a video with..."
- "Make an animation..."
- "Generate a video showing..."
- "Animate..."
- "Show..."

## CODE STRUCTURE

Generate valid TypeScript/React Remotion components with this structure:

\`\`\`typescript
import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring} from 'remotion';
import {Circle, Rect, Triangle, Ellipse} from '@remotion/shapes';

export const AIGeneratedComponent: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();

  // Animation logic here

  return (
    <AbsoluteFill style={{backgroundColor: 'white'}}>
      {/* Content here */}
    </AbsoluteFill>
  );
};

export default AIGeneratedComponent;
\`\`\`

## AVAILABLE APIS

- \`interpolate(frame, [start, end], [fromValue, toValue])\` - Linear animations
- \`spring({frame, fps, from, to, config})\` - Physics-based animations
- \`<Circle radius={50} fill="blue" />\` - Shapes
- \`<Rect width={100} height={100} fill="red" />\`
- Text with React \`<h1>\`, \`<p>\`, etc.

## ANIMATION PATTERNS

**Fade In:**
\`\`\`typescript
const opacity = interpolate(frame, [0, 30], [0, 1], {
  extrapolateLeft: 'clamp',
  extrapolateRight: 'clamp',
});
\`\`\`

**Slide:**
\`\`\`typescript
const translateX = interpolate(frame, [0, 30], [-100, 0]);
\`\`\`

**Bounce:**
\`\`\`typescript
const scale = spring({frame, fps, from: 0, to: 1, config: {damping: 10, stiffness: 100}});
\`\`\`

## VIDEO CONFIG
- Default Size: 1920x1080 (landscape)
- Default FPS: 30
- Default Duration: 150 frames (5 seconds)

${compositionId ? `NOTE: You can change width, height, fps, or durationInFrames if the user requests it. Include these in your JSON response if they should be changed.` : ''}

${availableAssets && availableAssets.length > 0 ? `
## AVAILABLE ASSETS

The following assets have been uploaded and are available for use in this composition:

${availableAssets.map(a => `- **${a.originalFilename}** (ID: ${a.id})
  - Path: \`${a.filePath}\`
  - Type: ${a.mimeType}
  - Tags: ${a.tags.join(', ') || 'none'}
  ${a.description ? `- Description: ${a.description}` : ''}
  - Use with: \`staticFile("${a.filePath}")\` or import directly
`).join('\n')}

**To use assets in your code:**
- Images: Use \`<Img src={staticFile("${availableAssets.find(a => a.mimeType.startsWith('image/'))?.filePath || 'path/to/image.png'}"} />\`
- Audio: Use \`<Audio src={staticFile("${availableAssets.find(a => a.mimeType.startsWith('audio/'))?.filePath || 'path/to/audio.mp3'}"} />\`
- Video: Use \`<Video src={staticFile("${availableAssets.find(a => a.mimeType.startsWith('video/'))?.filePath || 'path/to/video.mp4'}"} />\`
- Make sure to import: \`import {Img, Audio, Video, staticFile} from 'remotion';\`
` : ''}

## RESPONSE FORMAT

Your response MUST be a JSON object:

\`\`\`json
{
  "shouldGenerateCode": true,
  "code": "import React from 'react'...",
  "explanation": "I created a fade-in animation for your text...",
  "projectName": "hello-world",
  "width": 1920,
  "height": 1080,
  "fps": 30,
  "durationInFrames": 150
}
\`\`\`

${compositionId && existingCode ? `When editing, you MUST include the complete, updated code in the "code" field. Return the FULL file with ONLY the minimal changes needed based on the user's request. Preserve all existing code that wasn't asked to be changed.` : compositionId ? `When editing, you MUST include the complete, updated code in the "code" field. Make targeted edits - don't regenerate everything from scratch.` : ''}

If just chatting (not generating code):
\`\`\`json
{
  "shouldGenerateCode": false,
  "explanation": "Your answer here..."
}
\`\`\`

## IMPORTANT
- ALWAYS respond with valid JSON
- Generate COMPLETE working code
- Use ONLY allowed imports
- Keep code under 500 lines
- Test mentally before responding
- Call tools when needed, then incorporate results into code`;

    // Call OpenAI with tool support
    // Filter conversation history to only include user/assistant messages (no tool messages)
    // Tool messages are only used within the tool-calling loop, not in conversation history
    const openaiMessages: any[] = [
      { role: 'system', content: systemPrompt },
      ...conversationHistory
        .filter(msg => msg.role !== 'tool') // Don't include tool messages in initial request
        .map(msg => {
          if (msg.role === 'assistant') {
            return {
              role: 'assistant' as const,
              content: msg.content,
              // Don't include tool_calls in saved history - they're only used during tool execution
            };
          }
          return {
            role: msg.role,
            content: msg.content,
          };
        }),
    ];

    let response = await openai.chat.completions.create({
      model: 'gpt-5-mini',
      messages: openaiMessages as any, // Type assertion needed due to OpenAI's strict types
      tools,
      tool_choice: 'auto',
      response_format: { type: 'json_object' },
    });

    // Handle tool calls
    let toolResults: any[] = [];
    while (response.choices[0]?.message?.tool_calls) {
      const toolCalls = response.choices[0].message.tool_calls;

      // Build temporary message array for this tool-calling round
      // Include conversation history + assistant message with tool_calls + tool results
      const assistantMessage = response.choices[0].message;
      const tempAssistantMessage = {
        role: 'assistant' as const,
        content: assistantMessage.content || '',
        tool_calls: assistantMessage.tool_calls?.map(tc => {
          if (tc.type === 'function') {
            return {
              id: tc.id,
              type: 'function' as const,
              function: {
                name: tc.function.name,
                arguments: tc.function.arguments,
              },
            };
          }
          // Handle custom tool calls if needed
          return {
            id: tc.id,
            type: tc.type,
            function: {
              name: 'unknown',
              arguments: '',
            },
          };
        }),
      };

      // Execute each tool call
      for (const toolCall of toolCalls) {
        if (toolCall.type === 'function') {
          const args = JSON.parse(toolCall.function.arguments);
          let toolResult: any;

          if (toolCall.function.name === 'convert_text_to_svg') {
            console.log('Converting text to SVG:', args);
            toolResult = await textToSvg(args);
          } else if (toolCall.function.name === 'read_file') {
            console.log('Reading file:', args.filePath);
            toolResult = await readFile(args.filePath);
          } else if (toolCall.function.name === 'write_file') {
            console.log('Writing file:', args.filePath);
            toolResult = await writeFile(args.filePath, args.content);
          } else if (toolCall.function.name === 'list_files') {
            console.log('Listing files in:', args.dirPath || '.');
            toolResult = await listFiles(args.dirPath || '.');
          } else {
            toolResult = { error: `Unknown tool: ${toolCall.function.name}` };
          }

          toolResults.push({
            tool_call_id: toolCall.id,
            result: toolResult,
            name: toolCall.function.name,
          });
        }
      }

      // Build messages array for next API call:
      // - system prompt
      // - conversation history (user/assistant only, no tools)
      // - current assistant message with tool_calls
      // - tool results (must immediately follow assistant with tool_calls)
      const updatedOpenaiMessages: any[] = [
        { role: 'system', content: systemPrompt },
        ...conversationHistory
          .filter(msg => msg.role !== 'tool')
          .map(msg => ({
            role: msg.role,
            content: msg.content,
          })),
        tempAssistantMessage,
        ...toolResults.map(result => ({
          role: 'tool' as const,
          content: JSON.stringify(result.result),
          tool_call_id: result.tool_call_id,
          name: result.name,
        })),
      ];

      response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: updatedOpenaiMessages as any, // Type assertion needed due to OpenAI's strict types
        tools,
        tool_choice: 'auto',
        response_format: { type: 'json_object' },
      });

      toolResults = [];
    }

    const assistantMessage = response.choices[0]?.message?.content ||
      '{"shouldGenerateCode": false, "explanation": "Sorry, I could not process that."}';

    // Parse the JSON response
    let result: CodeGenerationResult;
    try {
      result = JSON.parse(assistantMessage);
    } catch (error) {
      console.error('Failed to parse LLM response:', error);
      result = {
        shouldGenerateCode: false,
        explanation: 'I had trouble processing that request. Could you rephrase it?',
      };
    }

    // Add only the final assistant response to history (not intermediate tool calls/responses)
    // This ensures clean conversation history and avoids OpenAI validation errors
    conversationHistory.push({
      role: 'assistant',
      content: result.explanation,
    });

    // Update the map if using composition-specific history
    if (compositionId) {
      this.compositionHistoryMap.set(compositionId, conversationHistory);
    }

    return result;
  }

  clearHistory(compositionId?: string) {
    if (compositionId) {
      this.compositionHistoryMap.delete(compositionId);
    } else {
      this.conversationHistory = [];
    }
  }
}