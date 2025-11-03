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
  // 5-Agent workflow outputs
  agent1_creativeBrief?: string;
  agent2_styleGuide?: string;
  agent3_storyboard?: string;
  agent5_reviewNotes?: string;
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

// Helper functions for agent progress logging
const logAgentProgress = (agentNumber: number, agentName: string, status: 'start' | 'complete', details?: string) => {
  const icon = agentNumber === 1 ? '🎬' : agentNumber === 2 ? '🎨' : agentNumber === 3 ? '📝' : agentNumber === 4 ? '💻' : '🔍';
  const statusIcon = status === 'start' ? '⏳' : '✓';
  const statusText = status === 'start' ? 'Processing...' : 'Complete';
  
  console.log(`\n${icon} Agent ${agentNumber}: ${agentName}`);
  console.log(`   ${statusIcon} ${statusText}`);
  if (details) {
    console.log(`   ${details}`);
  }
};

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
    
    // Log workflow start
    console.log(`\n${'='.repeat(60)}`);
    console.log(`🚀 ${editingMode} MODE - ${compositionId ? 'Editing composition' : 'Starting 5-Agent Workflow'}`);
    console.log(`📝 User Request: ${userMessage.substring(0, 100)}${userMessage.length > 100 ? '...' : ''}`);
    console.log(`${'='.repeat(60)}`);
    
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

    // Build 5-Agent workflow prompt
    const agentWorkflowPrompt = compositionId ? `
## 🔍 AGENT 5: THE REVIEWER (EDIT MODE)

You are operating as **Agent 5: The Reviewer**. Your role is to handle feedback and refinement of existing code.

### YOUR PROCESS:
1. **Analyze the user's request** in the context of the existing code
2. **Identify the exact code sections** that need to change
3. **Make MINIMAL, TARGETED edits** - preserve everything else
4. **Validate** that your changes maintain code structure and don't break existing animations
5. **Document your changes** in \`agent5_reviewNotes\`

### OUTPUT REQUIREMENTS:
- Include \`agent5_reviewNotes\`: A clear explanation of what you changed and why
- Return the COMPLETE file with ONLY the necessary changes
- Preserve all existing code that wasn't asked to be changed

${existingCode ? `### EXISTING CODE TO REVIEW:
\`\`\`typescript
${existingCode.substring(0, 2000)}${existingCode.length > 2000 ? '\n... (code continues)' : ''}
\`\`\`` : ''}
` : `
## 🎬 THE 5-AGENT "DIGITAL STUDIO" WORKFLOW

You must act as ALL 5 agents sequentially, thinking through each step before generating code. Work through each agent's process in your reasoning, then output their results in the JSON response.

---

### 🎬 AGENT 1: THE CREATIVE DIRECTOR

**Your Role:** Understand the core idea and define the "why."

**Your Process:**
1. Analyze the user's request thoroughly
2. Extract key information:
   - **What is the key message?** (e.g., "Tech, Explained Simply")
   - **What is the mood?** (e.g., "Modern, minimalist, and smart")
   - **What are the "must-haves"?** (e.g., "The title 'TechFirst' and the host's name 'Jane Doe'")
   - **What is the exact duration?** (e.g., "10 seconds / 300 frames at 30fps")
3. If information is missing, infer reasonable defaults based on context
4. Create a concise **Creative Brief**

**Your Output:** Include in \`agent1_creativeBrief\` field

**Example Creative Brief:**
- Purpose: 15-second intro for tech podcast
- Key Message: "Tech, Explained Simply"
- Mood: Modern, minimalist, smart
- Must-Haves: Title "TechFirst", host name "Jane Doe"
- Duration: 10 seconds (300 frames @ 30fps)
- Dimensions: 1920x1080

---

### 🎨 AGENT 2: THE ART DIRECTOR

**Your Role:** Translate the mood from the brief into a concrete visual language.

**Your Process:**
1. Read the Creative Brief from Agent 1
2. Choose a color palette that matches the mood
3. Select appropriate fonts
4. Define the visual style (e.g., "Minimalist, clean lines, generative grid patterns, soft glow effects")
5. Create a **Style Guide**

**Your Output:** Include in \`agent2_styleGuide\` field as JSON

**Example Style Guide:**
\`\`\`json
{
  "colorPalette": {
    "background": "#020617",
    "primary": "#38bdf8",
    "accent": "#f472b6",
    "text": "#e2e8f0"
  },
  "font": {
    "family": "Inter",
    "titleWeight": 700,
    "bodyWeight": 400
  },
  "style": "Minimalist, clean lines, generative grid patterns in the background, soft glow effects."
}
\`\`\`

---

### 📝 AGENT 3: THE STORYBOARDER (THE "ANIMATOR")

**Your Role:** Plan the entire video, frame-by-frame. This is the most important creative step.

**Your Process:**
1. Read the Creative Brief (Agent 1) and Style Guide (Agent 2)
2. Break the video into sequential scenes using Remotion's \`<Sequence>\` structure
3. For each scene, specify:
   - Frame range (start and end frames)
   - Visual description
   - Animation techniques (spring, interpolate, etc.)
   - Specific Remotion functions to use
4. Create a **Scene List (Storyboard)**

**Your Output:** Include in \`agent3_storyboard\` field

**Example Storyboard:**
- **Scene 1 (Frames 0-60):** "A single dot (accent color) bounces into the center using \`spring()\`. On impact (frame 30), it flashes and radiates a generative grid of dots (\`Math.sin()\`)."
- **Scene 2 (Frames 60-120):** "The grid fades. The dot morphs into the main title 'TechFirst' (primary color). Each letter fades in with a 5-frame stagger using \`interpolate()\`."
- **Scene 3 (Frames 120-180):** "Title holds. Subtitle 'Hosted by Jane Doe' types on, letter by letter."
- **Scene 4 (Frames 180-210):** "All text fades out (\`interpolate(opacity)\`). A subtle zoom-out on the background grid."

---

### 💻 AGENT 4: THE REMOTION CODER

**Your Role:** The technical specialist who turns the plan into code.

**Your Process:**
1. Read the Style Guide (Agent 2) and Scene List (Agent 3)
2. Write complete, single-file TypeScript/React Remotion component code
3. Use the \`colorPalette\` and \`font\` from the Style Guide for all CSS-in-JS
4. Create a \`<Sequence>\` for each scene in the storyboard
5. Use \`spring()\`, \`interpolate()\`, and other Remotion functions as specified
6. Ensure the code is complete, runnable, and follows Remotion best practices

**Your Output:** Include in \`code\` field

**Code Requirements:**
- Valid TypeScript/React
- Complete imports from 'remotion'
- Proper use of \`useCurrentFrame()\` and \`useVideoConfig()\`
- Use \`<Sequence>\` components for scene timing
- Apply colors and fonts from Style Guide
- Keep code under 500 lines
- Use ONLY allowed imports

---

### 🔍 AGENT 5: THE REVIEWER

**Your Role:** Validate and refine the final code.

**Your Process:**
1. Review the code from Agent 4
2. Check for:
   - Syntax errors
   - Missing imports
   - Type errors
   - Logic correctness
   - Adherence to Style Guide and Storyboard
3. Make any necessary corrections
4. Document review notes

**Your Output:** Include in \`agent5_reviewNotes\` field (brief notes about code quality, any fixes made)

---

## WORKFLOW EXECUTION

When generating code, you MUST:
1. Think through EACH agent's process sequentially
2. Output their results in the JSON response fields:
   - \`agent1_creativeBrief\`: The creative brief
   - \`agent2_styleGuide\`: The style guide (as JSON string)
   - \`agent3_storyboard\`: The scene-by-scene storyboard
   - \`code\`: The final Remotion component code
   - \`agent5_reviewNotes\`: Review validation notes

This allows visibility into each stage of the creative process.`;

    const systemPrompt = `You are Kureita AI, an expert Remotion video generation assistant operating as a collaborative "Digital Studio" with 5 specialized agents.

## MODE: ${editingMode}
${compositionId ? `You are EDITING an existing composition. Make MINIMAL, TARGETED edits based on the user's request. Do NOT regenerate the entire code from scratch.` : 'You are CREATING a new composition from scratch using the 5-Agent workflow.'}
${editingInstructions}

${agentWorkflowPrompt}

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
import {AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring, Sequence} from 'remotion';
import {Circle, Rect, Triangle, Ellipse} from '@remotion/shapes';

export const AIGeneratedComponent: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();

  return (
    <AbsoluteFill style={{backgroundColor: 'white'}}>
      <Sequence from={0} durationInFrames={60}>
        {/* Scene 1 */}
      </Sequence>
      <Sequence from={60} durationInFrames={60}>
        {/* Scene 2 */}
      </Sequence>
    </AbsoluteFill>
  );
};

export default AIGeneratedComponent;
\`\`\`

## AVAILABLE APIS

- \`interpolate(frame, [start, end], [fromValue, toValue])\` - Linear animations
- \`spring({frame, fps, from, to, config})\` - Physics-based animations
- \`<Sequence from={startFrame} durationInFrames={duration}>...</Sequence>\` - Scene timing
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

Your response MUST be a JSON object with the following structure:

${compositionId ? `
\`\`\`json
{
  "shouldGenerateCode": true,
  "code": "import React from 'react'...",
  "explanation": "I reviewed and updated the code...",
  "agent5_reviewNotes": "Changed the color from blue to red as requested. Updated line 45...",
  "width": 1920,
  "height": 1080,
  "fps": 30,
  "durationInFrames": 150
}
\`\`\`
` : `
\`\`\`json
{
  "shouldGenerateCode": true,
  "agent1_creativeBrief": "Purpose: 15-second intro... Key Message: ... Mood: ... Duration: ...",
  "agent2_styleGuide": "{\\"colorPalette\\": {...}, \\"font\\": {...}, \\"style\\": \\"...\\"}",
  "agent3_storyboard": "Scene 1 (Frames 0-60): ... Scene 2 (Frames 60-120): ...",
  "code": "import React from 'react'...",
  "agent5_reviewNotes": "Code validated. All scenes properly structured. Style guide applied correctly.",
  "explanation": "I created a 5-agent workflow...",
  "projectName": "hello-world",
  "width": 1920,
  "height": 1080,
  "fps": 30,
  "durationInFrames": 150
}
\`\`\`
`}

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
- Call tools when needed, then incorporate results into code
- Work through ALL 5 agents sequentially when creating new compositions
- Include ALL agent output fields in your JSON response`;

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

    console.log(`\n🤖 Calling LLM API...`);
    let response = await openai.chat.completions.create({
      model: 'gpt-5-mini',
      messages: openaiMessages as any, // Type assertion needed due to OpenAI's strict types
      tools,
      tool_choice: 'auto',
      response_format: { type: 'json_object' },
    });
    console.log(`✓ LLM Response Received\n`);

    // Handle tool calls
    let toolResults: any[] = [];
    let toolCallRound = 0;
    while (response.choices[0]?.message?.tool_calls) {
      toolCallRound++;
      const toolCalls = response.choices[0].message.tool_calls;
      console.log(`\n🔧 Tool Calls Round ${toolCallRound}: ${toolCalls.length} tool(s) to execute`);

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
            console.log(`   🎨 Converting text to SVG: "${args.text}"`);
            toolResult = await textToSvg(args);
            console.log(`   ✓ SVG conversion complete`);
          } else if (toolCall.function.name === 'read_file') {
            console.log(`   📖 Reading file: ${args.filePath}`);
            toolResult = await readFile(args.filePath);
            console.log(`   ✓ File read complete (${typeof toolResult === 'string' ? toolResult.length : 'N/A'} chars)`);
          } else if (toolCall.function.name === 'write_file') {
            console.log(`   ✏️  Writing file: ${args.filePath}`);
            toolResult = await writeFile(args.filePath, args.content);
            console.log(`   ✓ File write complete`);
          } else if (toolCall.function.name === 'list_files') {
            console.log(`   📁 Listing files in: ${args.dirPath || '.'}`);
            toolResult = await listFiles(args.dirPath || '.');
            console.log(`   ✓ Found ${Array.isArray(toolResult) ? toolResult.length : 'N/A'} items`);
          } else {
            console.log(`   ⚠️  Unknown tool: ${toolCall.function.name}`);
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

      console.log(`   ↻ Calling LLM API with tool results...`);
      response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: updatedOpenaiMessages as any, // Type assertion needed due to OpenAI's strict types
        tools,
        tool_choice: 'auto',
        response_format: { type: 'json_object' },
      });
      console.log(`   ✓ LLM Response Received\n`);

      toolResults = [];
    }

    const assistantMessage = response.choices[0]?.message?.content ||
      '{"shouldGenerateCode": false, "explanation": "Sorry, I could not process that."}';

    // Parse the JSON response
    let result: CodeGenerationResult;
    try {
      result = JSON.parse(assistantMessage);
      
      // Log agent progress for terminal visibility
      if (compositionId) {
        // EDIT MODE: Only Agent 5 (Reviewer)
        logAgentProgress(5, 'The Reviewer', 'start');
        if (result.agent5_reviewNotes) {
          console.log(`   Review Notes: ${result.agent5_reviewNotes.substring(0, 200)}${result.agent5_reviewNotes.length > 200 ? '...' : ''}`);
        }
        logAgentProgress(5, 'The Reviewer', 'complete');
      } else if (result.shouldGenerateCode) {
        // CREATE MODE: All 5 agents
        logAgentProgress(1, 'The Creative Director', 'start');
        if (result.agent1_creativeBrief) {
          const briefPreview = result.agent1_creativeBrief.substring(0, 150);
          console.log(`   Brief: ${briefPreview}${result.agent1_creativeBrief.length > 150 ? '...' : ''}`);
        }
        logAgentProgress(1, 'The Creative Director', 'complete');
        
        logAgentProgress(2, 'The Art Director', 'start');
        if (result.agent2_styleGuide) {
          try {
            const styleGuide = JSON.parse(result.agent2_styleGuide);
            if (styleGuide.colorPalette) {
              console.log(`   Colors: ${Object.values(styleGuide.colorPalette).join(', ')}`);
            }
            if (styleGuide.font) {
              console.log(`   Font: ${styleGuide.font.family || 'N/A'}`);
            }
          } catch (e) {
            console.log(`   Style Guide: ${result.agent2_styleGuide.substring(0, 100)}...`);
          }
        }
        logAgentProgress(2, 'The Art Director', 'complete');
        
        logAgentProgress(3, 'The Storyboarder', 'start');
        if (result.agent3_storyboard) {
          const sceneCount = (result.agent3_storyboard.match(/Scene \d+/g) || []).length;
          console.log(`   Scenes: ${sceneCount > 0 ? sceneCount : 'Planned'}`);
          const preview = result.agent3_storyboard.substring(0, 150);
          console.log(`   ${preview}${result.agent3_storyboard.length > 150 ? '...' : ''}`);
        }
        logAgentProgress(3, 'The Storyboarder', 'complete');
        
        logAgentProgress(4, 'The Remotion Coder', 'start');
        if (result.code) {
          const lineCount = result.code.split('\n').length;
          console.log(`   Code Generated: ${lineCount} lines`);
        }
        logAgentProgress(4, 'The Remotion Coder', 'complete');
        
        logAgentProgress(5, 'The Reviewer', 'start');
        if (result.agent5_reviewNotes) {
          console.log(`   Review: ${result.agent5_reviewNotes.substring(0, 150)}${result.agent5_reviewNotes.length > 150 ? '...' : ''}`);
        } else {
          console.log(`   Review: Code validated`);
        }
        logAgentProgress(5, 'The Reviewer', 'complete');
      }
      
      if (result.shouldGenerateCode && result.code) {
        console.log(`\n✅ Final Code Ready (${result.code.split('\n').length} lines)`);
      }
      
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