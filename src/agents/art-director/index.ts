import type { AgentConfig } from '../agent-executor';
import { artDirectorPrompt } from './prompt';
import { StyleGuideSchema } from '../../types';

/**
 * Agent 2: Art Director Configuration
 * 
 * This agent translates the Creative Brief into a concrete Style Guide.
 * It MUST respect user-provided ProjectConfig values.
 */
export const ArtDirectorAgentConfig: AgentConfig<any> = {
  name: 'Art Director',
  agentNumber: 2,
  promptTemplate: artDirectorPrompt,
  outputSchema: StyleGuideSchema,
  maxRetries: 2,
};

