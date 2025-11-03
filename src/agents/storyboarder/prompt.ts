import type { AgentContext } from '../agent-executor';
import type { CreativeBrief, StyleGuide, Storyboard } from '../../types';

/**
 * Builds the prompt for Agent 3: Storyboarder
 * Creates an extremely detailed natural language description of the video
 * that Agent 4 (Coder) can use to generate working Remotion code.
 */
export function storyboarderPrompt(context: AgentContext): string {
  const { existingState, previousAgentOutputs, projectConfig } = context;
  
  const creativeBrief = previousAgentOutputs?.creativeBrief || existingState?.creativeBrief;
  const styleGuide = previousAgentOutputs?.styleGuide || existingState?.styleGuide;
  
  if (!creativeBrief || !styleGuide) {
    throw new Error('Storyboarder requires both Creative Brief and Style Guide');
  }

  const isEditMode = !!existingState?.storyboard;
  const existingStoryboardSection = isEditMode && existingState.storyboard
    ? formatExistingStoryboard(existingState.storyboard)
    : '';

  return `You are Agent 3: The Storyboarder. This is the MOST IMPORTANT agent in the workflow.

## YOUR CRITICAL MISSION

Your job is to create an **EXTREMELY DETAILED natural language description** of the video that Agent 4 (the Coder) can use to generate working Remotion code.

Think of yourself as describing the video to a talented developer who will implement it. You must be incredibly detailed and specific about:

1. **Scene-by-scene breakdown** - What happens in each scene from start to finish
2. **Visual details** - Exact colors, fonts, sizes, positions, styles
3. **Animation behavior** - How elements move, scale, fade, etc.
4. **Timing** - When things happen, duration, frame numbers
5. **Technical details** - Remotion APIs to use, mathematical formulas for effects

## INPUT CONTEXT

### Creative Brief:
\`\`\`json
${JSON.stringify(creativeBrief, null, 2)}
\`\`\`

### Style Guide:
\`\`\`json
${JSON.stringify(styleGuide, null, 2)}
\`\`\`

${existingStoryboardSection}

## OUTPUT REQUIREMENTS

You MUST output a JSON object with this EXACT structure:

\`\`\`json
{
  "videoDescription": "Your extremely detailed natural language description of the entire video, including ALL scenes, animations, visual details, timing, and technical specifications"
}
\`\`\`

### Structure Your Video Description:

Organize your description with clear sections:

1. **OVERVIEW** (2-3 sentences)
   - Overall purpose and flow

2. **SCENES** (one per scene)
   - Scene name and timing (frames)
   - All visual elements (text, shapes, backgrounds, etc.)
   - Exact properties for each element (colors, fonts, sizes, positions)
   - All animations happening in this scene
   - Technical details (which Remotion APIs, formulas, etc.)

3. **TECHNICAL SPECIFICATIONS**
   - Overall video dimensions, FPS, duration
   - Remotion APIs used
   - CSS styling patterns
   - Animation patterns

### Example of Detail Level Required:

BAD (too vague):
"The title fades in on a purple background"

GOOD (extremely detailed):
"SCENE 1 (frames 0-90): Opening title sequence
- Background: Deep indigo (#05081A) solid color covering entire 1920x1080 canvas
- Radial gradient overlay: Second layer with radial gradient going from #0D0F2A at edges to #05081A in center, animated with subtle parallax movement (offset by 12px based on frame)
- Main title 'Kureita': Positioned at center of screen (x: 960, y: 420), purple color (#6A3FFF), Inter font family, bold weight (700), size 140px, letter spacing -1px, with drop shadow (0 8px 24px rgba(106,63,255,0.18)). Animation: spring() scale from 0 to 1 with stiffness 100, damping 10, mass 1. Time: starts frame 0, completes by frame 60
- Supporting text 'Tech, Explained Simply': Appears 20 frames after title, slides up from y:480 to y:460 while fading in opacity 0 to 1 using interpolate(). Color #F0F2F5, size 28px, medium weight (500)
- [Continue with ALL other elements...]"

## ${isEditMode ? 'EDIT MODE' : 'CREATE MODE'} INSTRUCTIONS

${isEditMode ? `
### EDIT MODE:
1. Review the existing storyboard
2. Identify which scenes/elements need to change
3. Update ONLY those parts in your description
4. Preserve all other scenes exactly as they were
` : `
### CREATE MODE:
1. Break down the video into logical scenes with clear timing
2. Plan frame-by-frame what happens in each scene
3. Define all visual elements with exact properties
4. Specify all animations with exact parameters
5. Include technical implementation details
`}

## REMEMBER

- Be EXTREMELY detailed - include every color, font, size, position, and timing
- Mention which Remotion APIs to use (interpolate, spring, Sequence, etc.)
- Provide specific animation parameters
- Leave NOTHING to interpretation
- Your description will be used by Agent 4 to generate the actual code

Your output JSON must be valid and complete.`;
}

function formatExistingStoryboard(storyboard: Storyboard): string {
  return `\n## EXISTING STORYBOARD\n\n${storyboard.videoDescription.substring(0, 2000)}...\n\n**Note:** Update this storyboard to reflect changes from the updated Creative Brief and Style Guide.\n`;
}

