import type { AgentContext } from '../agent-executor';
import type { CreativeBrief, ProjectConfig, StyleGuide } from '../../types';

/**
 * Builds the prompt for Agent 2: Art Director
 * This agent translates the Creative Brief into a concrete visual Style Guide
 * It MUST respect user-provided ProjectConfig values
 */
export function artDirectorPrompt(context: AgentContext): string {
  const { existingState, projectConfig, previousAgentOutputs } = context;
  const creativeBrief = previousAgentOutputs?.creativeBrief || existingState?.creativeBrief;
  
  if (!creativeBrief) {
    throw new Error('Art Director requires Creative Brief from Creative Director');
  }

  const isEditMode = !!existingState?.styleGuide;
  const projectConfigSection = formatProjectConfig(projectConfig);
  const existingStyleGuideSection = isEditMode && existingState.styleGuide
    ? formatExistingStyleGuide(existingState.styleGuide)
    : '';

  return `You are Agent 2: The Art Director. Your role is to translate the Creative Brief into a concrete, actionable Style Guide that defines the visual identity of the video.

## YOUR TASK

${isEditMode
  ? `You are UPDATING an existing Style Guide. Only modify what needs to change based on the updated Creative Brief.`
  : `You are CREATING a new Style Guide from scratch based on the Creative Brief.`
}

## CRITICAL: RESPECT USER CONSTRAINTS

${projectConfigSection ? `\n**YOU MUST USE THESE USER-PROVIDED VALUES:**\n${projectConfigSection}\n` : ''}

For any value NOT provided in the ProjectConfig, you have creative freedom to generate it based on the Creative Brief's mood and message.

## CREATIVE BRIEF

\`\`\`json
${JSON.stringify(creativeBrief, null, 2)}
\`\`\`

${existingStyleGuideSection}

## STYLE GUIDE REQUIREMENTS

Create a complete Style Guide that includes:

1. **Color Palette**: 
   - Background color
   - Primary color (main brand/emphasis)
   - Accent color (highlights, CTAs)
   - Text colors (light and dark variants for contrast)
   - Colors MUST match the mood from the Creative Brief

2. **Typography**:
   - Font family (use web-safe or common Google Fonts like 'Inter', 'Roboto', 'Poppins')
   - Title weight (typically 700-900 for bold headings)
   - Body weight (typically 400-500 for readable text)

3. **Visual Style**:
   - Describe the overall aesthetic (e.g., "Minimalist, clean lines, generative grid patterns")
   - Describe animation philosophy (e.g., "Fast and fluid, driven by spring() for natural motion")

## OUTPUT FORMAT

Respond with this EXACT JSON structure:

\`\`\`json
{
  "colorPalette": {
    "background": "#05081A",
    "primary": "#6A3FFF",
    "accent": "#00F5D4",
    "text": "#F0F2F5",
    "textLight": "#F0F2F5",
    "textDark": "#A1A5B0"
  },
  "font": {
    "family": "'Inter', sans-serif",
    "titleWeight": 700,
    "bodyWeight": 400
  },
  "style": "Minimalist, clean lines, dark mode aesthetic with glowing elements",
  "animationStyle": "Fast and fluid, driven by spring() for responsive, physical feel"
}
\`\`\`

${isEditMode ? `
## EDIT MODE INSTRUCTIONS

1. Preserve as much of the existing style as possible
2. Only update colors/fonts/style if the Creative Brief changed significantly
3. Maintain consistency with the original visual identity unless explicitly asked to change
` : `
## CREATE MODE INSTRUCTIONS

1. Create a cohesive visual identity that matches the Creative Brief's mood
2. Choose colors that evoke the desired emotion
3. Select fonts that match the tone (e.g., modern sans-serif for tech, elegant serif for luxury)
4. Define a clear animation style that supports the message
`}

## COLOR THEORY GUIDANCE

- **Tech/Modern**: Blues, purples, cyans (e.g., #6A3FFF, #00F5D4)
- **Warm/Friendly**: Oranges, yellows, warm reds (e.g., #FF6B35, #FFAA44)
- **Corporate/Professional**: Grays, navy, muted tones (e.g., #1a1a1a, #3b82f6)
- **Energetic/Bold**: High contrast, vibrant colors (e.g., #FF006E, #00F5D4)
- **Calm/Organic**: Greens, earth tones, soft pastels (e.g., #2D5016, #8B9A46)

## TYPOGRAPHY GUIDANCE

- **Modern/Tech**: Inter, Roboto, Poppins (sans-serif)
- **Elegant/Luxury**: Playfair Display, Cormorant (serif)
- **Playful/Creative**: Comic Sans alternatives, rounded sans-serifs
- **Corporate**: Helvetica, Arial, system fonts

Generate a Style Guide that will guide the Storyboarder and Coder agents. Be specific and actionable.`;
}

function formatProjectConfig(config?: ProjectConfig): string {
  if (!config) return '';
  
  const parts: string[] = [];
  
  if (config.colorPalette) {
    parts.push('**COLOR PALETTE (MUST USE THESE):**');
    Object.entries(config.colorPalette).forEach(([key, value]) => {
      if (value) {
        parts.push(`  - ${key}: ${value}`);
      }
    });
  }
  
  if (config.font) {
    parts.push('\n**FONT (MUST USE THESE):**');
    Object.entries(config.font).forEach(([key, value]) => {
      if (value !== undefined) {
        parts.push(`  - ${key}: ${value}`);
      }
    });
  }
  
  if (config.assets?.logoUrl) {
    parts.push(`\n**LOGO AVAILABLE:** ${config.assets.logoUrl}`);
  }
  
  return parts.length > 0 ? parts.join('\n') : '';
}

function formatExistingStyleGuide(styleGuide: StyleGuide): string {
  return `\n## EXISTING STYLE GUIDE\n\n\`\`\`json
${JSON.stringify(styleGuide, null, 2)}
\`\`\`\n\n**Note:** Update this style guide only if the Creative Brief changed significantly. Otherwise, preserve the existing visual identity.\n`;
}

