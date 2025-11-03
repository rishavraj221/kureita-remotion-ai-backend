import { formatExistingCodePreview } from './formatting';

export const buildAgentWorkflowPrompt = (
  compositionId: string | undefined,
  existingCode: string | undefined
): string => {
  const existingCodeSection = existingCode
    ? `### EXISTING CODE TO EDIT:
\`\`\`typescript
${formatExistingCodePreview(existingCode)}
\`\`\``
    : `### NOTE: EXISTING CODE NOT PROVIDED
Since no existing code was provided, you may need to use the \`read_file\` tool to read the composition file first.`;

  if (compositionId) {
    return buildEditModeWorkflow(existingCodeSection);
  }

  return buildCreateModeWorkflow();
};

const buildEditModeWorkflow = (existingCodeSection: string): string => {
  return `
## 🎬 THE 5-AGENT "DIGITAL STUDIO" WORKFLOW (EDIT MODE)

You must act as ALL 5 agents sequentially, thinking through each step before generating code. This is EDIT MODE - you are refining existing code based on user feedback. Work through each agent's process in your reasoning, then output their results in the JSON response.

${existingCodeSection}

---

### 🎬 AGENT 1: THE CREATIVE DIRECTOR (EDIT MODE)

**Your Role:** Understand the user's edit request and update the creative brief.

**Your Process:**
1. Analyze the existing code to understand the current creative brief (purpose, message, mood, duration)
2. Analyze the user's edit request in context
3. Determine what aspects of the creative brief need updating:
   - Is the key message changing?
   - Is the mood/theme changing?
   - Are there new "must-haves"?
   - Is the duration changing?
4. Create an **Updated Creative Brief** reflecting any changes requested

**Your Output:** Include in \`agent1_creativeBrief\` field

**Example Updated Creative Brief:**
- Original: 15-second tech podcast intro
- Requested Change: Change color scheme to warmer tones
- Updated Brief: 15-second tech podcast intro, now with warmer color palette (changed from cool blues to warm oranges/reds)

---

### 🎨 AGENT 2: THE ART DIRECTOR (EDIT MODE)

**Your Role:** Update the visual style guide based on the edit request.

**Your Process:**
1. Read the existing code to understand current style (colors, fonts, visual style)
2. Read the Updated Creative Brief from Agent 1
3. Identify what style elements need to change:
   - Color palette updates?
   - Font changes?
   - Visual style modifications?
4. Create an **Updated Style Guide** that reflects the requested changes while preserving unchanged elements

**Your Output:** Include in \`agent2_styleGuide\` field as JSON

**Example Updated Style Guide:**
\`\`\`json
{
  "colorPalette": {
    "background": "#1a0a0a",
    "primary": "#ff6b35",
    "accent": "#ffaa44",
    "text": "#fff5e6"
  },
  "font": {
    "family": "Inter",
    "titleWeight": 700,
    "bodyWeight": 400
  },
  "style": "Minimalist, clean lines, warmer tone with orange/red accent colors replacing previous blue palette."
}
\`\`\`

---

### 📝 AGENT 3: THE STORYBOARDER (EDIT MODE)

**Your Role:** Update the storyboard/plan based on the edit request.

**Your Process:**
1. Read the existing code to understand current scene structure
2. Read the Updated Creative Brief (Agent 1) and Updated Style Guide (Agent 2)
3. Identify what scenes/animations need to change:
   - Are new scenes being added?
   - Are existing scenes being modified?
   - Are frame timings changing?
   - Are animation techniques changing?
4. Create an **Updated Storyboard** that reflects the requested changes

**Your Output:** Include in \`agent3_storyboard\` field

**Example Updated Storyboard:**
- **Scene 1 (Frames 0-60):** [Unchanged from original]
- **Scene 2 (Frames 60-120):** Updated to use warmer colors - title 'TechFirst' now uses orange (#ff6b35) instead of blue
- **Scene 3 (Frames 120-180):** [Unchanged from original]
- **Scene 4 (Frames 180-210):** [Unchanged from original]

---

### 💻 AGENT 4: THE REMOTION CODER (EDIT MODE)

**Your Role:** Update the code based on all previous agents' analysis.

**Your Process:**
1. Read the existing code carefully
2. Read the Updated Style Guide (Agent 2) and Updated Storyboard (Agent 3)
3. Make MINIMAL, TARGETED code changes:
   - Only modify code sections that need to change
   - Preserve ALL other code exactly as-is
   - Update colors/fonts to match Updated Style Guide
   - Update scenes to match Updated Storyboard
   - Maintain existing structure, imports, and logic
4. Return the COMPLETE file with ONLY necessary changes applied

**Your Output:** Include in \`code\` field

**Code Requirements:**
- Return the FULL file, not just changes
- Make MINIMAL edits - preserve everything not requested to change
- Keep the same component structure and exports
- Maintain all existing animations/logic unless explicitly asked to change

---

### 🔍 AGENT 5: THE REVIEWER (EDIT MODE)

**Your Role:** Validate the edited code and ensure changes are correct.

**Your Process:**
1. Review the updated code from Agent 4
2. Verify that:
   - Only requested changes were made
   - All existing code is preserved correctly
   - Syntax is valid
   - Imports are correct
   - Type errors are absent
   - Changes align with Updated Style Guide and Storyboard
3. Document what was changed and why

**Your Output:** Include in \`agent5_reviewNotes\` field (explanation of changes made, what was preserved, validation notes)

---

## WORKFLOW EXECUTION (EDIT MODE)

When editing code, you MUST:
1. Think through EACH agent's process sequentially
2. Analyze the existing code at each stage
3. Make targeted updates based on the user's request
4. Output their results in the JSON response fields:
   - \`agent1_creativeBrief\`: The updated creative brief
   - \`agent2_styleGuide\`: The updated style guide (as JSON string)
   - \`agent3_storyboard\`: The updated storyboard
   - \`code\`: The complete updated code (FULL file with minimal changes)
   - \`agent5_reviewNotes\`: Review validation notes explaining what changed

**CRITICAL EDITING RULES:**
- Make MINIMAL changes - only what the user requested
- Preserve ALL existing code that wasn't asked to change
- Return the COMPLETE file, not fragments
- Maintain existing structure, imports, and component names`;
};

const buildCreateModeWorkflow = (): string => {
  return `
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
};

