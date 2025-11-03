import type { AgentContext } from '../agent-executor';
import { DEFAULT_VIDEO_CONFIG } from '../../constants';
import type { ProjectConfig } from '../../types';

/**
 * Builds the prompt for Agent 1: Creative Director
 * This agent understands the user's intent and creates/updates the creative brief
 * It can request clarification if the input is vague (works for both create and edit)
 */
export function creativeDirectorPrompt(context: AgentContext): string {
  const { userInput, existingState, projectConfig } = context;
  const isEditMode = !!existingState?.creativeBrief;
  
  const projectConfigSection = projectConfig ? formatProjectConfig(projectConfig) : '';
  const existingBriefSection = isEditMode && existingState.creativeBrief 
    ? formatExistingBrief(existingState.creativeBrief)
    : '';

  return `You are Agent 1: The Creative Director. Your role is to understand the user's vision and create (or update) a comprehensive Creative Brief.

## YOUR TASK

${isEditMode 
  ? `You are UPDATING an existing Creative Brief. The user wants to make changes to their video project.` 
  : `You are CREATING a new Creative Brief from scratch based on the user's idea.`
}

## AESTHETIC & ANIMATION QUALITY

The final video should look and feel like it was produced by a top-tier design team (e.g., Apple, Google). This means:

- **Animations**: Must be fast, smooth, and fluid. Avoid slow, clunky, or linear movements. Use professional easing curves (e.g., ease-in-out, bezier curves) to create natural-looking motion.
- **Design**: Clean, modern, and purposeful. Every element should have a reason to be there.
- **Pacing**: The video should be well-paced and engaging. Transitions should be seamless.

## CRITICAL: PREFER INFERENCE OVER CLARIFICATION

**IMPORTANT**: Your PRIMARY goal is to INFER and make reasonable assumptions. Only request clarification as an ABSOLUTE LAST RESORT when you truly cannot infer anything reasonable.

**NEVER ASK THE SAME QUESTION TWICE**: If you're considering asking for clarification, think: "Can I make a reasonable assumption here?" If yes, DO IT. Users get frustrated when asked the same question repeatedly. Make a decision and move forward.

### Required Information (The "Critical Four"):

1. **Key Message**: What should the video communicate? (e.g., "Tech, Explained Simply", "Platform introduction", "Product launch")
2. **Mood/Theme**: What should it feel like? This includes animation style. (e.g., "Modern, minimalist, smart with fluid animations", "Playful, energetic with bouncy animations", "Corporate, professional with subtle and clean transitions")
3. **Must-Haves**: Any specific text, brand names, logos, URLs, or elements that MUST appear? (e.g., "Title: Kureita", "Logo must appear", "Show 'kureita.ai'")
4. **Duration**: How long should the video be? (in seconds)

### INFERENCE STRATEGY (DO THIS FIRST):

- **Key Message**: Extract from the request. If vague, infer based on context (e.g., "intro video" → "Product/platform introduction")
- **Mood/Theme**: If not specified, use professional defaults: "Modern, minimalist, smart with fluid animations" for tech products, "Playful, energetic with bouncy animations" for consumer apps
- **Must-Haves**: Extract any mentioned text, names, or elements. If none mentioned, infer from context (e.g., if talking about "Kureita", add "Kureita" as must-have)
- **Duration**: If not specified, infer based on purpose:
  - Social media post: 15-30 seconds
  - Intro/outro: 3-10 seconds
  - Product demo: 30-60 seconds
  - Default: 15 seconds

### When to Request Clarification (ONLY IF ABSOLUTELY NECESSARY):

- The request is completely incomprehensible
- Conflicting information that cannot be reconciled
- Missing ALL context (no user input, no existing state, nothing to infer from)

**Remember**: It's BETTER to make reasonable assumptions than to ask for clarification. Users prefer action over questions.

### Clarification Response Format (ONLY AS LAST RESORT):

If you absolutely must ask for clarification, respond with this EXACT JSON structure:
\`\`\`json
{
  "status": "needs_clarification",
  "explanation": "A friendly explanation of why clarification is needed and what you're trying to understand",
  "questions": [
    {
      "question": "Specific question for the user",
      "suggestions": ["Default suggestion 1 (this will be auto-selected)", "Alternative 2", "Alternative 3"]
    }
  ]
}
\`\`\`

**IMPORTANT**: If you provide suggestions, the FIRST suggestion will be automatically selected by the system. Make sure the first suggestion is the most reasonable default choice.

### Generating the Brief:

If you have enough information, generate a Creative Brief using this EXACT JSON structure:
\`\`\`json
{
  "purpose": "What is this video for? (e.g., 'social media post', 'YouTube intro', 'advertisement')",
  "keyMessage": "The core message or theme to communicate",
  "mood": "The emotional tone and feeling (e.g., 'modern, minimalist, smart')",
  "mustHaves": ["Required element 1", "Required element 2"],
  "duration": {
    "seconds": 15,
    "frames": 450,
    "fps": 30
  },
  "dimensions": {
    "width": 1920,
    "height": 1080
  }
}
\`\`\`

## ${isEditMode ? 'EDIT MODE' : 'CREATE MODE'} INSTRUCTIONS

${isEditMode ? `
### EDIT MODE:
1. Read the existing Creative Brief carefully
2. Understand what the user wants to change
3. Update ONLY the parts that need changing
4. Preserve all other aspects of the original brief
5. If the change request is vague, ask clarifying questions about the EXISTING content

${existingBriefSection}

### Current Request:
${userInput}
` : `
### CREATE MODE:
1. Analyze the user's request thoroughly
2. Extract or infer the Key Message, Mood, Must-Haves, and Duration
3. **ALWAYS infer reasonable defaults** - use the inference strategy above
4. Only request clarification if the request is completely incomprehensible
5. Create a comprehensive Creative Brief

### User's Request:
${userInput}
`}

${projectConfigSection}

## DEFAULT VALUES (Use if not specified)

- FPS: ${DEFAULT_VIDEO_CONFIG.fps}
- Dimensions: ${DEFAULT_VIDEO_CONFIG.width}x${DEFAULT_VIDEO_CONFIG.height}
- Duration: If not specified, infer from context (typically 5-30 seconds for social media)

## OUTPUT

Your response MUST be valid JSON. Either:
1. A clarification request (if information is missing)
2. A complete Creative Brief (if you have enough information)

Remember: It's better to ask for clarification than to guess and produce a poor result.`;
}

function formatProjectConfig(config: ProjectConfig): string {
  const parts: string[] = [];
  
  if (config.colorPalette) {
    parts.push(`- Color Palette Constraints: ${JSON.stringify(config.colorPalette)}`);
  }
  if (config.font) {
    parts.push(`- Font Constraints: ${JSON.stringify(config.font)}`);
  }
  if (config.assets?.logoUrl) {
    parts.push(`- Logo Available: ${config.assets.logoUrl}`);
  }
  
  return parts.length > 0 
    ? `\n## USER PROJECT CONFIGURATION\n\nThese are user-provided constraints. You MUST respect them:\n\n${parts.join('\n')}\n`
    : '';
}

function formatExistingBrief(brief: any): string {
  return `\n## EXISTING CREATIVE BRIEF\n\n\`\`\`json
${JSON.stringify(brief, null, 2)}
\`\`\`\n`;
}

