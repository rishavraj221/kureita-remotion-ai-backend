import type { AgentConfig } from '../agent-executor';
import { z } from 'zod';
import { creativeDirectorPrompt } from './prompt';
import { CreativeBriefSchema } from '../../types';

/**
 * Agent 1: Creative Director Configuration
 * 
 * This agent understands the user's vision and creates/updates the Creative Brief.
 * It can request clarification if the input is vague (works for both create and edit).
 * 
 * Note: We use a union schema that allows either a CreativeBrief OR a clarification request.
 * The executor will check for clarification before validation.
 */
const CreativeDirectorOutputSchema = CreativeBriefSchema.or(z.object({
  status: z.literal('needs_clarification'),
  explanation: z.string(),
  questions: z.array(z.union([
    z.string(),
    z.object({
      question: z.string(),
      suggestions: z.array(z.string()).optional(),
    }),
  ])),
}));

export const CreativeDirectorAgentConfig: AgentConfig<any> = {
  name: 'Creative Director',
  agentNumber: 1,
  promptTemplate: creativeDirectorPrompt,
  outputSchema: CreativeDirectorOutputSchema,
  maxRetries: 2,
};

