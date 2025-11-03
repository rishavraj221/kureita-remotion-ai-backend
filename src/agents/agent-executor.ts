import { z } from 'zod';
import { callOpenAI } from '../utils/openai-api';
import { logAgentExecution } from '../utils/logging';
import type { AgentResult } from '../types';

/**
 * Configuration for an agent
 * This is the "what" - the unique knowledge and behavior of each agent
 */
export interface AgentConfig<T> {
  name: string;
  agentNumber: number;
  promptTemplate: (context: AgentContext) => string;
  outputSchema: z.ZodSchema<T>;
  maxRetries?: number;
}

/**
 * Context passed to each agent for building prompts
 */
export interface AgentContext {
  userInput: string;
  existingState?: any; // VideoState or parts of it
  projectConfig?: any; // ProjectConfig
  previousAgentOutputs?: Record<string, any>; // Outputs from previous agents
  [key: string]: any; // Allow extensibility for agent-specific context
}

/**
 * Generic agent executor - the DRY heart of the system
 * Handles ALL the common logic: API calls, parsing, validation, error handling
 */
export async function executeAgent<T>(
  config: AgentConfig<T>,
  context: AgentContext,
  onProgress?: (status: 'start' | 'complete' | 'error', details?: string) => void
): Promise<AgentResult<T>> {
  const { name, agentNumber, promptTemplate, outputSchema, maxRetries = 2 } = config;

  // Log start (orchestrator handles progress updates)
  logAgentExecution(agentNumber, name, 'start', context);

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      // Build the prompt using the agent's specific template
      const prompt = promptTemplate(context);
      
      // Build messages
      const messages = [
        {
          role: 'system' as const,
          content: prompt,
        },
        {
          role: 'user' as const,
          content: context.userInput || 'Please process this request.',
        },
      ];

      // Log input details
      logAgentExecution(agentNumber, name, 'input', {
        attempt,
        userInput: context.userInput,
        promptLength: prompt.length,
        promptPreview: prompt.substring(0, 500) + (prompt.length > 500 ? '...' : ''),
        hasExistingState: !!context.existingState,
        hasProjectConfig: !!context.projectConfig,
      });

      logAgentExecution(agentNumber, name, 'api_call', { attempt, promptLength: prompt.length });

      // Call OpenAI API
      const response = await callOpenAI(messages);

      const responseContent = response.choices[0]?.message?.content;
      if (!responseContent) {
        throw new Error('Empty response from OpenAI API');
      }

      // Log output details
      logAgentExecution(agentNumber, name, 'api_response', { 
        attempt, 
        responseLength: responseContent.length,
        responsePreview: responseContent.substring(0, 1000) + (responseContent.length > 1000 ? '...' : ''),
      });

      // Parse JSON response
      let parsedResponse: any;
      try {
        parsedResponse = JSON.parse(responseContent);
        
        // Log parsed output structure
        logAgentExecution(agentNumber, name, 'parsed', {
          attempt,
          responseKeys: Object.keys(parsedResponse),
          responseStructure: JSON.stringify(parsedResponse, null, 2).substring(0, 2000),
        });
      } catch (parseError) {
        logAgentExecution(agentNumber, name, 'parse_error', { 
          attempt, 
          error: parseError instanceof Error ? parseError.message : 'Unknown parse error',
          rawResponse: responseContent.substring(0, 500),
        });
        throw new Error(`Failed to parse JSON response: ${parseError instanceof Error ? parseError.message : 'Unknown error'}`);
      }

      // Check for clarification request (before schema validation)
      // This is a special case for Agent 1 (Creative Director) but we handle it generically
      // Only allow clarification for Agent 1 to prevent incorrect responses from other agents
      if ((parsedResponse.status === 'needs_clarification' || parsedResponse.clarificationNeeded) && agentNumber === 1) {
        // AUTO-SELECT FIRST SUGGESTION: If questions have suggestions, automatically use the first one
        const questions = Array.isArray(parsedResponse.questions) ? parsedResponse.questions : [];
        const hasSuggestions = questions.length > 0 && 
          questions.some((q: any) => {
            if (typeof q === 'object' && q !== null) {
              return Array.isArray(q.suggestions) && q.suggestions.length > 0;
            }
            return false;
          });

        // If suggestions exist, we should NOT ask clarification - but instead, 
        // we'll let the LLM know it should have inferred and generated a brief.
        // For now, we'll still return clarification but log that suggestions were provided.
        // The real fix is in the prompt - it should prefer inference.
        
        // However, if the user has explicitly asked to auto-select, we should handle it here.
        // Since we can't easily reconstruct a full CreativeBrief from just suggestions,
        // we'll return the clarification but note that suggestions exist.
        
        const clarificationResult: AgentResult<T> = {
          status: 'needs_clarification',
          questions: questions,
          explanation: parsedResponse.explanation || 'Clarification needed',
        };
        
        logAgentExecution(agentNumber, name, 'clarification', { 
          questions: clarificationResult.questions,
          explanation: clarificationResult.explanation,
          hasSuggestions,
          note: hasSuggestions ? 'Suggestions provided but clarification still requested. Consider improving inference in prompt.' : 'No suggestions provided.',
        });
        onProgress?.('complete', `Clarification needed from ${name}`);
        return clarificationResult;
      }
      
      // If a non-Agent-1 tries to return clarification, log warning and treat as validation error
      if (parsedResponse.status === 'needs_clarification' || parsedResponse.clarificationNeeded) {
        logAgentExecution(agentNumber, name, 'error', {
          attempt,
          error: `Agent ${name} (Agent ${agentNumber}) returned clarification request, but only Agent 1 can request clarification. This is likely a malformed response.`,
        });
        // Fall through to validation - this will fail and give a better error message
      }

      // Validate against schema
      // For Creative Director, the schema allows clarification, but we've already handled that above
      // So if we reach here, it should be a valid CreativeBrief
      const validatedData = outputSchema.parse(parsedResponse);

      // Success!
      logAgentExecution(agentNumber, name, 'success', { attempt, dataKeys: Object.keys(validatedData) });
      onProgress?.('complete', `${name} completed successfully`);
      
      return {
        status: 'success',
        data: validatedData,
      };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      
      // Check if it's a Zod validation error
      if (error instanceof z.ZodError) {
        try {
          // Safe access to errors array - ZodError should always have errors, but be defensive
          const zodError = error as z.ZodError;
          
          // Check if errors property exists and is accessible
          let zodErrors: any[];
          try {
            zodErrors = (zodError as any).errors || (zodError as any).issues || [];
          } catch (accessError) {
            console.error(`⚠️ Cannot access ZodError.errors property:`, accessError);
            zodErrors = [];
          }
          
          if (!zodErrors || !Array.isArray(zodErrors) || zodErrors.length === 0) {
            console.error(`⚠️ ZodError has no valid errors array!`, {
              hasErrors: !!zodErrors,
              isArray: Array.isArray(zodErrors),
              length: zodErrors?.length,
              errorObject: zodError,
            });
            logAgentExecution(agentNumber, name, 'validation_error', {
              attempt,
              errors: ['ZodError has no valid errors array - unexpected error structure'],
              received: 'Error occurred during validation',
            });
            throw new Error(`Schema validation failed for ${name}: Unexpected error structure`);
          }
          
          const errorMessages = zodErrors.map((e: any) => {
            try {
              const path = Array.isArray(e?.path) ? e.path : [];
              const message = e?.message || 'Unknown error';
              return `${path.join('.') || 'root'}: ${message}`;
            } catch (mapError) {
              return `Error processing validation issue: ${mapError}`;
            }
          });
          
          logAgentExecution(agentNumber, name, 'validation_error', {
            attempt,
            errors: errorMessages,
            received: (zodError as any).input ? JSON.stringify((zodError as any).input, null, 2).substring(0, 1000) : 'No input data',
            zodErrorIssues: zodErrors.length,
          });
          
          // Don't retry on validation errors - the LLM output format is wrong
          throw new Error(`Schema validation failed for ${name}: ${errorMessages.join('; ')}`);
        } catch (nestedError) {
          // If we get an error while processing the ZodError, log it and throw a generic error
          console.error(`⚠️ Error while processing ZodError:`, nestedError);
          console.error(`⚠️ Original ZodError:`, error);
          console.error(`⚠️ Error type:`, typeof error);
          console.error(`⚠️ Error keys:`, error ? Object.keys(error) : 'no error object');
          throw new Error(`Schema validation failed for ${name}: Error processing validation details`);
        }
      }

      // For other errors, log and retry if attempts remain
      logAgentExecution(agentNumber, name, 'error', {
        attempt,
        maxRetries,
        error: lastError.message,
      });

      if (attempt < maxRetries) {
        onProgress?.('error', `Retry ${attempt + 1}/${maxRetries} for ${name}...`);
        // Wait a bit before retry (exponential backoff)
        await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
        continue;
      }
    }
  }

  // All retries exhausted
  onProgress?.('error', `${name} failed after ${maxRetries} attempts`);
  throw lastError || new Error(`Agent ${name} failed after ${maxRetries} attempts`);
}

