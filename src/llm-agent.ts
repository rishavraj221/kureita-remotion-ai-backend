import OpenAI from 'openai';
import { textToSvg } from './tool-functions/text-to-svg';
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
];

export class SimpleLLMAgent {
  private conversationHistory: Array<{ role: 'user' | 'assistant' | 'system'; content: string }> = [];
  private compositionHistoryMap: Map<string, Array<{ role: 'user' | 'assistant' | 'system'; content: string }>> = new Map();

  async processMessage(
    userMessage: string, 
    compositionId?: string, 
    existingCode?: string,
    previousErrors?: Array<{ message: string; line?: number; column?: number }>
  ): Promise<CodeGenerationResult> {
    // Get conversation history for this composition, or use global
    let conversationHistory: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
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
## EXISTING CODE (READ CAREFULLY):
\`\`\`typescript
${existingCode}
\`\`\`

**CRITICAL EDITING RULES:**
- Make MINIMAL, TARGETED changes based on the user's request
- Preserve ALL existing code that is not being modified
- Only change what the user specifically asks to change
- Keep the same imports, structure, and style unless asked to change them
- Maintain existing animations and logic unless explicitly asked to modify them
- When updating, return the COMPLETE file with ONLY the necessary changes applied
- DO NOT regenerate code from scratch - edit the existing code intelligently
${errorCorrectionInstructions}` : errorCorrectionInstructions;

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
    let response = await openai.chat.completions.create({
      model: 'gpt-5-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        ...conversationHistory,
      ],
      tools,
      tool_choice: 'auto',
      response_format: { type: 'json_object' },
    });

    // Handle tool calls
    let toolResults: any[] = [];
    while (response.choices[0]?.message?.tool_calls) {
      const toolCalls = response.choices[0].message.tool_calls;

      // Add assistant message with tool calls to history
      conversationHistory.push({
        role: 'assistant',
        content: response.choices[0].message.content || '',
      });

      // Execute each tool call
      for (const toolCall of toolCalls) {
        if (toolCall.type === 'function' && toolCall.function.name === 'convert_text_to_svg') {
          const args = JSON.parse(toolCall.function.arguments);
          console.log('Converting text to SVG:', args);

          const svgResult = await textToSvg(args);

          toolResults.push({
            tool_call_id: toolCall.id,
            result: svgResult,
          });

          conversationHistory.push({
            role: 'assistant',
            content: JSON.stringify({
              tool: 'convert_text_to_svg',
              result: svgResult,
            }),
          });
        }
      }

      // Continue conversation with tool results
      response = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          { role: 'system', content: systemPrompt },
          ...conversationHistory,
          {
            role: 'user',
            content: `Tool results: ${JSON.stringify(toolResults)}. Now generate the complete code using these SVG paths.`,
          },
        ],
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

    // Add assistant response to history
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