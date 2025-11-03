import type { PreviousError, AvailableAsset } from '../types';
import { MAX_CODE_PREVIEW_LENGTH } from '../constants';

export const formatErrorInstructions = (errors: PreviousError[]): string => {
  if (!errors || errors.length === 0) return '';
  
  return `
## ❌ PREVIOUS CODE HAD ERRORS - FIX THEM:
The code you generated previously had the following errors:
${errors.map((err, i) => 
  `${i + 1}. ${err.line !== undefined ? `Line ${err.line}${err.column !== undefined ? `, Column ${err.column}` : ''}: ` : ''}${err.message}`
).join('\n')}

**IMPORTANT:**
- You MUST fix ALL the errors listed above
- Pay special attention to syntax errors, missing imports, type errors, and undefined variables
- Test your code mentally before responding
- Ensure all imports are correct and available
- Make sure all variables are defined before use
- Check that all JSX/TSX syntax is valid`;
};

export const formatExistingCodePreview = (existingCode: string): string => {
  return existingCode.length > MAX_CODE_PREVIEW_LENGTH
    ? `${existingCode.substring(0, MAX_CODE_PREVIEW_LENGTH)}\n... (code continues)`
    : existingCode;
};

export const formatEditingInstructions = (
  compositionId: string | undefined,
  existingCode: string | undefined,
  errorInstructions: string
): string => {
  if (!compositionId) return errorInstructions;
  
  if (existingCode) {
    return `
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
${errorInstructions}`;
  }
  
  return `
## ⚠️ EDITING MODE - NO EXISTING CODE PROVIDED ⚠️
**YOU ARE EDITING AN EXISTING COMPOSITION - YOU MUST REQUEST TO READ THE FILE FIRST!**

Since no existing code was provided, you MUST use the read_file tool to read the composition file before making any changes.
Use the read_file tool with the file path for this composition.
`;
};

export const formatAssetInstructions = (availableAssets?: AvailableAsset[]): string => {
  if (!availableAssets || availableAssets.length === 0) return '';
  
  const imageAsset = availableAssets.find(a => a.mimeType.startsWith('image/'));
  const audioAsset = availableAssets.find(a => a.mimeType.startsWith('audio/'));
  const videoAsset = availableAssets.find(a => a.mimeType.startsWith('video/'));
  
  return `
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
- Images: Use \`<Img src={staticFile("${imageAsset?.filePath || 'path/to/image.png'}"} />\`
- Audio: Use \`<Audio src={staticFile("${audioAsset?.filePath || 'path/to/audio.mp3'}"} />\`
- Video: Use \`<Video src={staticFile("${videoAsset?.filePath || 'path/to/video.mp4'}"} />\`
- Make sure to import: \`import {Img, Audio, Video, staticFile} from 'remotion';\`
`;
};

