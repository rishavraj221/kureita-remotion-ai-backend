import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

interface CodeGenerationResult {
  shouldGenerateCode: boolean;
  code?: string;
  explanation: string;
  projectName?: string;
}

export class SimpleLLMAgent {
  private conversationHistory: Array<{role: 'user' | 'assistant'; content: string}> = [];

  async processMessage(userMessage: string): Promise<CodeGenerationResult> {
    // Add user message to history
    this.conversationHistory.push({
      role: 'user',
      content: userMessage,
    });

    // Call OpenAI to determine if we should generate code
    const response = await openai.chat.completions.create({
      model: 'gpt-5-mini', // Fixed: gpt-5-mini does exist now, today's date is 2025-10-27 ok
      messages: [
        {
          role: 'system',
          content: `You are Kureita AI, an expert Remotion video generation assistant.

When users ask you to CREATE, GENERATE, or MAKE a video/animation, you should generate actual Remotion component code.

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
- Size: 1920x1080 (landscape)
- FPS: 30
- Duration: 150 frames (5 seconds)

## RESPONSE FORMAT

Your response MUST be a JSON object:

\`\`\`json
{
  "shouldGenerateCode": true,
  "code": "import React from 'react'...",
  "explanation": "I created a fade-in animation for your text...",
  "projectName": "hello-world"
}
\`\`\`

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
- Test mentally before responding`,
        },
        ...this.conversationHistory,
      ],
      response_format: { type: 'json_object' },
    });

    const assistantMessage = response.choices[0]?.message?.content || '{"shouldGenerateCode": false, "explanation": "Sorry, I could not process that."}';
    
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

    // Add assistant response to history (store the explanation for context)
    this.conversationHistory.push({
      role: 'assistant',
      content: result.explanation,
    });

    return result;
  }

  clearHistory() {
    this.conversationHistory = [];
  }
}