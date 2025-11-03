import type { AgentConfig } from '../agent-executor';
import { storyboarderPrompt } from './prompt';
import { StoryboardSchema } from '../../types';

/**
 * Agent 3: Storyboarder Configuration
 * 
 * Creates an extremely detailed natural language description of the video
 * that Agent 4 (Coder) will use to generate working Remotion code.
 */
export const StoryboarderAgentConfig: AgentConfig<any> = {
  name: 'Storyboarder',
  agentNumber: 3,
  promptTemplate: storyboarderPrompt,
  outputSchema: StoryboardSchema,
  maxRetries: 2,
};

