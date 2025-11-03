import type { 
  ProjectConfig, 
  VideoState, 
  AgentResult, 
  CreativeBrief, 
  StyleGuide, 
  Storyboard, 
  CodeOutput,
  WorkflowProgressMessage,
  ClarificationMessage,
} from './types';
import { executeAgent } from './agents/agent-executor';
import { CreativeDirectorAgentConfig } from './agents/creative-director';
import { ArtDirectorAgentConfig } from './agents/art-director';
import { StoryboarderAgentConfig } from './agents/storyboarder';
import { CoderAgentConfig } from './agents/coder';
import { logWorkflowProgress } from './utils/logging';
import { DEFAULT_VIDEO_CONFIG } from './constants';

export interface WorkflowResult {
  success: boolean;
  code?: string;
  videoState?: VideoState;
  clarification?: ClarificationMessage;
  error?: string;
  metadata?: {
    projectName?: string;
    width?: number;
    height?: number;
    fps?: number;
    durationInFrames?: number;
  };
}

export type ProgressCallback = (message: WorkflowProgressMessage) => void;

/**
 * WorkflowOrchestrator - The central coordinator for the multi-agent workflow
 * 
 * Manages the unified create/edit workflow with:
 * - Sequential agent execution
 * - Clarification loop handling
 * - State accumulation
 * - Progress reporting via callbacks
 */
export class WorkflowOrchestrator {
  private progressCallback?: ProgressCallback;

  constructor(progressCallback?: ProgressCallback) {
    this.progressCallback = progressCallback;
  }

  /**
   * Main entry point - unified for both create and edit
   * 
   * @param userInput - The user's request (create or edit)
   * @param existingState - Optional existing state (if editing)
   * @param projectConfig - Optional user-provided configuration
   * @returns WorkflowResult with code or clarification request
   */
  async run(
    userInput: string,
    existingState?: VideoState,
    projectConfig?: ProjectConfig
  ): Promise<WorkflowResult> {
    const startTime = Date.now();
    const isEditMode = !!existingState;
    
    logWorkflowProgress('start', { 
      isEdit: isEditMode, 
      userInput: userInput.substring(0, 200) 
    });

    try {
      // Initialize state
      const state: VideoState = existingState || {
        metadata: {
          ...DEFAULT_VIDEO_CONFIG,
        },
      };

      // Agent execution order
      const agents = [
        CreativeDirectorAgentConfig,
        ArtDirectorAgentConfig,
        StoryboarderAgentConfig,
        CoderAgentConfig,
      ];

      // Track accumulated outputs from previous agents
      const previousAgentOutputs: Record<string, any> = {};

      // Execute agents sequentially
      for (let i = 0; i < agents.length; i++) {
        const agent = agents[i];
        if (!agent) continue;
        
        this.sendProgress({
          type: 'workflow-progress',
          agentNumber: agent.agentNumber,
          agentName: agent.name,
          status: 'start',
          progress: (i / agents.length) * 100,
          details: `Starting ${agent.name}...`,
        });

        logWorkflowProgress('agent_start', {
          agentNumber: agent.agentNumber,
          agentName: agent.name,
        });

        // Build context for this agent
        const context = {
          userInput,
          existingState: state,
          projectConfig,
          previousAgentOutputs,
        };

        // Execute agent
        const result = await executeAgent(
          agent,
          context,
          (status, details) => {
            // Only send progress updates for non-start statuses
            // (Start is already sent above by the orchestrator)
            if (status !== 'start') {
              this.sendProgress({
                type: 'workflow-progress',
                agentNumber: agent.agentNumber,
                agentName: agent.name,
                status: status === 'error' ? 'error' : 'complete',
                progress: ((i + (status === 'complete' ? 1 : 0)) / agents.length) * 100,
                details,
              });
            }
          }
        );

        // Handle clarification request (only Agent 1 can request this)
        if (result.status === 'needs_clarification') {
          // Safety check: Only Agent 1 (Creative Director) should request clarification
          if (agent.agentNumber !== 1) {
            console.error(`⚠️ Agent ${agent.agentNumber} (${agent.name}) returned clarification request, but only Agent 1 should do this. This is likely a validation error.`);
            // Treat as validation error and throw
            throw new Error(`Agent ${agent.name} returned invalid clarification request. Only Creative Director can request clarification.`);
          }
          
          // AUTO-SELECT FIRST SUGGESTION: Check if questions have suggestions
          const questionsArray = Array.isArray(result.questions) ? result.questions : [];
          let firstQuestionWithSuggestions: { question: string; suggestions: string[] } | undefined;
          
          for (const q of questionsArray) {
            if (typeof q === 'object' && q !== null && 'suggestions' in q) {
              const suggestions = (q as any).suggestions;
              if (Array.isArray(suggestions) && suggestions.length > 0) {
                firstQuestionWithSuggestions = {
                  question: ('question' in q && typeof q.question === 'string') ? q.question : '',
                  suggestions: suggestions,
                };
                break;
              }
            }
          }

          // If we have suggestions, automatically use the first one and inject it into the user input
          if (firstQuestionWithSuggestions && firstQuestionWithSuggestions.suggestions.length > 0) {
            const autoSelectedAnswer = firstQuestionWithSuggestions.suggestions[0];
            console.log(`🔄 Auto-selecting first suggestion: "${autoSelectedAnswer}" instead of asking for clarification`);
            
            // Modify user input to include the auto-selected answer
            const questionText = firstQuestionWithSuggestions.question || 'Missing information';
            const enhancedUserInput = `${userInput}\n\n[Note: ${questionText} - Using: "${autoSelectedAnswer}"]`;
            
            // Re-run the agent with the enhanced input
            const contextWithAnswer = {
              ...context,
              userInput: enhancedUserInput,
            };
            
            // Execute agent again with the auto-selected answer
            const retryResult = await executeAgent(
              agent,
              contextWithAnswer,
              (status, details) => {
                if (status !== 'start') {
                  this.sendProgress({
                    type: 'workflow-progress',
                    agentNumber: agent.agentNumber,
                    agentName: agent.name,
                    status: status === 'error' ? 'error' : 'complete',
                    progress: ((i + (status === 'complete' ? 1 : 0)) / agents.length) * 100,
                    details: details || `${agent.name} processing with auto-selected answer`,
                  });
                }
              }
            );
            
            // If retry succeeds, continue with the result
            if (retryResult.status === 'success') {
              // Store the result and continue workflow
              if (agent.agentNumber === 1) {
                state.creativeBrief = retryResult.data as CreativeBrief;
                previousAgentOutputs.creativeBrief = retryResult.data;
                if (retryResult.data.dimensions) {
                  state.metadata = {
                    ...state.metadata,
                    width: retryResult.data.dimensions.width,
                    height: retryResult.data.dimensions.height,
                  };
                }
                if (retryResult.data.duration) {
                  state.metadata = {
                    ...state.metadata,
                    fps: retryResult.data.duration.fps,
                    durationInFrames: retryResult.data.duration.frames,
                  };
                }
                
                logWorkflowProgress('agent_complete', {
                  agentNumber: agent.agentNumber,
                  agentName: agent.name,
                  summary: `Completed with auto-selected answer: "${autoSelectedAnswer}"`,
                });

                this.sendProgress({
                  type: 'workflow-progress',
                  agentNumber: agent.agentNumber,
                  agentName: agent.name,
                  status: 'complete',
                  progress: ((i + 1) / agents.length) * 100,
                  details: `${agent.name} completed with auto-selected answer`,
                  data: retryResult.data,
                });
                
                // Continue to next agent
                continue;
              }
            } else if (retryResult.status === 'needs_clarification') {
              // Even with auto-selected answer, still needs clarification - this shouldn't happen often
              console.warn(`⚠️ Agent still needs clarification even after auto-selecting answer. Returning clarification request.`);
            }
          }
          
          // No suggestions available, or auto-select failed - return clarification request
          logWorkflowProgress('clarification');
          
          this.sendProgress({
            type: 'workflow-progress',
            agentNumber: agent.agentNumber,
            agentName: agent.name,
            status: 'clarification',
            progress: (i / agents.length) * 100,
            details: 'Clarification needed',
          });
          
          return {
            success: false,
            clarification: {
              type: 'clarification-needed',
              explanation: result.explanation || 'Clarification needed',
              questions: questionsArray.map((q: any) => {
                if (typeof q === 'string') {
                  return { question: q };
                }
                if (typeof q === 'object' && q !== null) {
                  return {
                    question: q.question || '',
                    suggestions: Array.isArray(q.suggestions) ? q.suggestions : undefined,
                  };
                }
                return { question: '' };
              }),
            },
          };
        }

        // Store successful result
        if (result.status === 'success') {
          // Update state based on which agent completed
          switch (agent.agentNumber) {
            case 1: // Creative Director
              state.creativeBrief = result.data as CreativeBrief;
              previousAgentOutputs.creativeBrief = result.data;
              if (result.data.dimensions) {
                state.metadata = {
                  ...state.metadata,
                  width: result.data.dimensions.width,
                  height: result.data.dimensions.height,
                };
              }
              if (result.data.duration) {
                state.metadata = {
                  ...state.metadata,
                  fps: result.data.duration.fps,
                  durationInFrames: result.data.duration.frames,
                };
              }
              break;
              
            case 2: // Art Director
              state.styleGuide = result.data as StyleGuide;
              previousAgentOutputs.styleGuide = result.data;
              break;
              
            case 3: // Storyboarder
              state.storyboard = result.data as Storyboard;
              previousAgentOutputs.storyboard = result.data;
              break;
              
            case 4: // Coder
              const codeOutput = result.data as CodeOutput;
              state.code = codeOutput.code;
              state.metadata = {
                ...state.metadata,
                projectName: codeOutput.projectName,
                width: codeOutput.width || state.metadata?.width,
                height: codeOutput.height || state.metadata?.height,
                fps: codeOutput.fps || state.metadata?.fps,
                durationInFrames: codeOutput.durationInFrames || state.metadata?.durationInFrames,
              };
              break;
          }

          logWorkflowProgress('agent_complete', {
            agentNumber: agent.agentNumber,
            agentName: agent.name,
            summary: `Completed successfully`,
          });

          this.sendProgress({
            type: 'workflow-progress',
            agentNumber: agent.agentNumber,
            agentName: agent.name,
            status: 'complete',
            progress: ((i + 1) / agents.length) * 100,
            details: `${agent.name} completed`,
            data: result.data,
          });
        }
      }

      // Workflow complete
      const duration = Date.now() - startTime;
      logWorkflowProgress('complete', {
        totalAgents: agents.length,
        duration,
      });

      this.sendProgress({
        type: 'workflow-progress',
        agentNumber: 4,
        agentName: 'Coder',
        status: 'complete',
        progress: 100,
        details: 'Workflow complete',
      });

      if (!state.code) {
        throw new Error('Workflow completed but no code was generated');
      }

      return {
        success: true,
        code: state.code,
        videoState: state,
        metadata: state.metadata,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;
      
      logWorkflowProgress('error', { 
        error: errorMessage,
        stack: errorStack,
      });
      
      console.error('Workflow error details:', {
        error,
        errorMessage,
        errorStack,
      });
      
      return {
        success: false,
        error: errorMessage,
      };
    }
  }

  private sendProgress(message: WorkflowProgressMessage) {
    if (this.progressCallback) {
      this.progressCallback(message);
    }
  }
}

