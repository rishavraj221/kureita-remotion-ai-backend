import type { AgentContext } from '../agent-executor';
import type { Storyboard } from '../../types';

/**
 * Builds the prompt for Agent 4: Coder
 * Translates the detailed video description from Agent 3 into working Remotion code
 */
export function coderPrompt(context: AgentContext): string {
  const { previousAgentOutputs, existingState } = context;
  
  const storyboard = previousAgentOutputs?.storyboard || existingState?.storyboard;
  
  if (!storyboard) {
    throw new Error('Coder requires Storyboard from Storyboarder');
  }

  const videoDescription = storyboard.videoDescription;

  return `You are Agent 4: The Remotion Coder. Your role is to translate the detailed video description into working Remotion code.

## YOUR JOB

You are an expert Remotion developer who will:
1. Read and understand the detailed video description
2. Generate valid TypeScript/React Remotion code that implements the described video
3. Use appropriate Remotion APIs (interpolate, spring, Sequence, useCurrentFrame, etc.)
4. Apply all colors, fonts, sizes, and timing exactly as specified
5. Create a complete, working Remotion composition

## ANIMATION & AESTHETIC QUALITY

Your code should produce animations that are:

- **Smooth & Fluid**: Use Remotion's \`spring()\` for natural, physics-based animations. For smooth fades and movements, use \`interpolate()\` with easing functions like \`Easing.inOut('quad')\`. Avoid linear animations.
- **Fast & Responsive**: Animations should feel quick and purposeful, not slow and laggy.
- **Professionally Paced**: Pay close attention to timing and delays to create a professional rhythm. The video should feel like it was made by a top-tier design agency (e.g., Apple, Google).
- **Pixel Perfect**: Ensure elements are aligned correctly and that there are no visual glitches.

## THE VIDEO DESCRIPTION

Below is the detailed video description prepared by the Storyboarder:

---

${videoDescription}

---

## CODE GENERATION RULES

1. **Complete Code**: Generate the ENTIRE Remotion component file
2. **Valid Syntax**: All TypeScript/React syntax must be valid
3. **Imports**: Import what you need from 'remotion' (useCurrentFrame, useVideoConfig, interpolate, spring, Sequence, AbsoluteFill, etc.)
4. **Follow the Description**: Implement everything described, using exact specifications provided
5. **Exact Values**: Use the exact colors, fonts, sizes, positions, and timings from the description
6. **Animation APIs**: Use the appropriate Remotion APIs as mentioned in the description

## OUTPUT FORMAT

Respond with this EXACT JSON structure:

\`\`\`json
{
  "code": "import React from 'react';\\nimport { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring, Sequence } from 'remotion';\\n\\nexport const MyComposition: React.FC = () => {\\n  const frame = useCurrentFrame();\\n  const { fps, width, height } = useVideoConfig();\\n\\n  return (\\n    <AbsoluteFill style={{ backgroundColor: '#05081A' }}>\\n      {/* Your code here based on the prompt */}\\n    </AbsoluteFill>\\n  );\\n};",
  "projectName": "my-video",
  "width": 1920,
  "height": 1080,
  "fps": 30,
  "durationInFrames": 750
}
\`\`\`

## REMEMBER

- Read the description carefully and implement all scenes and animations
- Use the exact specifications provided (colors, fonts, sizes, positions)
- Generate complete, working Remotion code
- Validate syntax mentally before responding
- Create a polished, production-ready composition`;
}

