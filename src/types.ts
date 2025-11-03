import OpenAI from 'openai';
import { z } from 'zod';

// ============================================================================
// CORE WORKFLOW TYPES
// ============================================================================

/**
 * User-provided configuration for project-level customizations
 * These values are treated as constraints that agents MUST respect
 */
export interface ProjectConfig {
  colorPalette?: {
    background?: string;
    primary?: string;
    accent?: string;
    text?: string;
    textLight?: string;
    textDark?: string;
  };
  font?: {
    family?: string;
    titleWeight?: number;
    bodyWeight?: number;
  };
  assets?: {
    logoUrl?: string;
    images?: Array<{ id: string; url: string; description?: string }>;
    audio?: Array<{ id: string; url: string; description?: string }>;
    video?: Array<{ id: string; url: string; description?: string }>;
  };
  // Future extensibility for theme, transitions, etc.
}

/**
 * Complete state of a video generation project
 * Used for both create (empty state) and edit (populated state)
 */
export interface VideoState {
  creativeBrief?: CreativeBrief;
  styleGuide?: StyleGuide;
  storyboard?: Storyboard;
  code?: string;
  metadata?: {
    projectName?: string;
    width?: number;
    height?: number;
    fps?: number;
    durationInFrames?: number;
  };
}

/**
 * Result from an agent execution
 * Can be either successful data output or a clarification request
 */
export type AgentResult<T> =
  | { status: 'success'; data: T }
  | { status: 'needs_clarification'; questions: Array<string | { question: string; suggestions?: string[] }>; explanation: string };

// ============================================================================
// AGENT 1: CREATIVE DIRECTOR OUTPUTS
// ============================================================================

export const CreativeBriefSchema = z.object({
  purpose: z.string().describe('What is this video for? (e.g., "social media post", "YouTube intro")'),
  keyMessage: z.string().describe('The core message or theme'),
  mood: z.string().describe('The emotional tone and feeling (e.g., "modern, minimalist, smart")'),
  mustHaves: z.array(z.string()).describe('Required elements (text, logos, brand names, etc.)'),
  duration: z.object({
    seconds: z.number(),
    frames: z.number(),
    fps: z.number(),
  }),
  dimensions: z.object({
    width: z.number(),
    height: z.number(),
  }).optional(),
});

export type CreativeBrief = z.infer<typeof CreativeBriefSchema>;

/**
 * Creative Director can request clarification if the user prompt is vague
 */
export interface ClarificationRequest {
  explanation: string;
  questions: Array<{
    question: string;
    suggestions?: string[];
  }>;
}

// ============================================================================
// AGENT 2: ART DIRECTOR OUTPUTS
// ============================================================================

export const ColorPaletteSchema = z.object({
  background: z.string(),
  primary: z.string(),
  accent: z.string(),
  text: z.string().optional(),
  textLight: z.string().optional(),
  textDark: z.string().optional(),
});

export const FontSchema = z.object({
  family: z.string(),
  titleWeight: z.number(),
  bodyWeight: z.number(),
});

export const StyleGuideSchema = z.object({
  colorPalette: ColorPaletteSchema,
  font: FontSchema,
  style: z.string().describe('Visual style description (e.g., "Minimalist, clean lines, generative grid patterns")'),
  animationStyle: z.string().optional().describe('Animation philosophy (e.g., "Fast and fluid, driven by spring()")'),
});

export type StyleGuide = z.infer<typeof StyleGuideSchema>;

// ============================================================================
// AGENT 3: STORYBOARDER OUTPUTS
// ============================================================================

export const SceneSchema = z.object({
  id: z.string(),
  name: z.string(),
  fromFrame: z.number(),
  durationInFrames: z.number(),
  description: z.string().describe('Detailed visual description of what happens in this scene'),
  elements: z.array(z.object({
    type: z.enum(['text', 'shape', 'image', 'svg', 'generative', 'other']),
    description: z.string(),
    properties: z.record(z.string(), z.any()).optional(),
  })),
  animations: z.array(z.object({
    elementRef: z.string(),
    type: z.enum(['spring', 'interpolate', 'math', 'sequence']),
    description: z.string(),
    parameters: z.record(z.string(), z.any()).optional(),
  })),
});

export const StoryboardSchema = z.object({
  videoDescription: z.string().describe('Detailed natural language description of the video, including scenes, animations, timing, and visual details'),
});

export type Storyboard = z.infer<typeof StoryboardSchema>;
export type Scene = z.infer<typeof SceneSchema>;

// ============================================================================
// AGENT 4: CODER OUTPUTS
// ============================================================================

export interface CodeOutput {
  code: string;
  projectName?: string;
  width?: number;
  height?: number;
  fps?: number;
  durationInFrames?: number;
}

// ============================================================================
// LEGACY TYPES (for backward compatibility during transition)
// ============================================================================

export interface CodeGenerationResult {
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

export type ConversationMessage =
  | { role: 'user' | 'system'; content: string }
  | { role: 'assistant'; content: string; tool_calls?: Array<{ id: string; type: string; function: { name: string; arguments: string } }> }
  | { role: 'tool'; content: string; tool_call_id: string; name: string };

export interface AvailableAsset {
  id: string;
  filename: string;
  originalFilename: string;
  filePath: string;
  mimeType: string;
  tags: string[];
  description?: string;
}

export interface PreviousError {
  message: string;
  line?: number;
  column?: number;
}

// ============================================================================
// WEBSOCKET MESSAGE TYPES
// ============================================================================

export type WorkflowProgressMessage = {
  type: 'workflow-progress';
  agentNumber: number;
  agentName: string;
  status: 'start' | 'complete' | 'clarification' | 'error';
  progress?: number; // 0-100
  details?: string;
  data?: any; // Agent-specific output data
};

export type ClarificationMessage = {
  type: 'clarification-needed';
  explanation: string;
  questions: Array<string | {
    question: string;
    suggestions?: string[];
  }>;
};
