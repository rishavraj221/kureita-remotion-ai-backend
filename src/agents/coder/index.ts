import type { AgentConfig } from '../agent-executor';
import { coderPrompt } from './prompt';
import { CodeOutputSchema } from './schema';

/**
 * Agent 4: Coder Configuration
 * 
 * Translates the detailed video description from Agent 3 (Storyboarder)
 * into working Remotion code.
 */
export const CoderAgentConfig: AgentConfig<any> = {
  name: 'Coder',
  agentNumber: 4,
  promptTemplate: coderPrompt,
  outputSchema: CodeOutputSchema,
  maxRetries: 3, // More retries for code generation as it's critical
};

