import { z } from 'zod';

export const CodeOutputSchema = z.object({
  code: z.string().describe('Complete Remotion component code'),
  projectName: z.string().optional().describe('Project name'),
  width: z.number().optional(),
  height: z.number().optional(),
  fps: z.number().optional(),
  durationInFrames: z.number().optional(),
});

export type CodeOutput = z.infer<typeof CodeOutputSchema>;

