import type { CodeGenerationResult } from '../types';

/**
 * Enhanced logging for the new multi-agent workflow
 * Provides detailed, step-by-step logs for debugging
 */

const AGENT_ICONS = ['🎬', '🎨', '📝', '💻'];

export const logAgentExecution = (
  agentNumber: number,
  agentName: string,
  stage: 'start' | 'input' | 'api_call' | 'api_response' | 'parsed' | 'parse_error' | 'validation_error' | 'clarification' | 'success' | 'error',
  data?: Record<string, any>
) => {
  const icon = AGENT_ICONS[agentNumber - 1] || '🤖';
  const timestamp = new Date().toISOString();
  
  const logPrefix = `[${timestamp}] ${icon} Agent ${agentNumber} (${agentName})`;
  
  switch (stage) {
    case 'start':
      console.log(`\n${'='.repeat(80)}`);
      console.log(`${logPrefix} - Starting execution`);
      if (data?.userInput) {
        console.log(`   Input: ${data.userInput.substring(0, 200)}${data.userInput.length > 200 ? '...' : ''}`);
      }
      console.log(`${'='.repeat(80)}`);
      break;
      
    case 'input':
      console.log(`${logPrefix} - Input Received`);
      if (data?.userInput) {
        console.log(`   User Input: ${data.userInput.substring(0, 200)}${data.userInput.length > 200 ? '...' : ''}`);
      }
      if (data?.promptLength) {
        console.log(`   System Prompt Length: ${data.promptLength} chars`);
      }
      if (data?.promptPreview) {
        console.log(`   System Prompt Preview:`);
        console.log(`   ${data.promptPreview.split('\n').map((l: string) => `   ${l}`).join('\n')}`);
      }
      if (data?.hasExistingState) {
        console.log(`   Has Existing State: Yes`);
      }
      if (data?.hasProjectConfig) {
        console.log(`   Has Project Config: Yes`);
      }
      break;
      
    case 'api_call':
      console.log(`${logPrefix} - API Call (Attempt ${data?.attempt || 1})`);
      if (data?.promptLength) {
        console.log(`   Prompt Length: ${data.promptLength} chars`);
      }
      break;
      
    case 'api_response':
      console.log(`${logPrefix} - API Response Received (Attempt ${data?.attempt || 1})`);
      if (data?.responseLength) {
        console.log(`   Response Length: ${data.responseLength} chars`);
      }
      if (data?.responsePreview) {
        console.log(`   Response Preview:`);
        console.log(`   ${data.responsePreview.split('\n').map((l: string) => `   ${l}`).join('\n')}`);
      }
      break;
      
    case 'parsed':
      console.log(`${logPrefix} - JSON Parsed Successfully (Attempt ${data?.attempt || 1})`);
      if (data?.responseKeys) {
        console.log(`   Response Keys: ${data.responseKeys.join(', ')}`);
      }
      if (data?.responseStructure) {
        console.log(`   Parsed Structure:`);
        console.log(`   ${data.responseStructure.split('\n').map((l: string) => `   ${l}`).join('\n')}`);
      }
      break;
      
    case 'parse_error':
      console.error(`${logPrefix} - ❌ JSON Parse Error (Attempt ${data?.attempt || 1})`);
      if (data?.error) {
        console.error(`   Error: ${data.error}`);
      }
      if (data?.rawResponse) {
        console.error(`   Raw Response Preview: ${data.rawResponse}`);
      }
      break;
      
    case 'validation_error':
      console.error(`${logPrefix} - ❌ Schema Validation Error (Attempt ${data?.attempt || 1})`);
      if (data?.errors) {
        console.error(`   Validation Errors:`);
        data.errors.forEach((err: string) => console.error(`     - ${err}`));
      }
      if (data?.received) {
        console.error(`   Received Data Preview: ${data.received}`);
      }
      break;
      
    case 'clarification':
      console.log(`${logPrefix} - ⚠️  Clarification Requested`);
      if (data?.questions) {
        console.log(`   Questions:`);
        data.questions.forEach((q: any, i: number) => {
          if (typeof q === 'string') {
            console.log(`     ${i + 1}. ${q}`);
          } else if (typeof q === 'object' && q !== null) {
            const questionText = q.question || q || 'Unknown question';
            const suggestions = Array.isArray(q.suggestions) ? q.suggestions : [];
            if (suggestions.length > 0) {
              console.log(`     ${i + 1}. ${questionText}`);
              console.log(`        Suggestions: ${suggestions.join(', ')}`);
            } else {
              console.log(`     ${i + 1}. ${questionText}`);
            }
          } else {
            console.log(`     ${i + 1}. ${String(q)}`);
          }
        });
      }
      break;
      
    case 'success':
      console.log(`${logPrefix} - ✅ Success (Attempt ${data?.attempt || 1})`);
      if (data?.dataKeys) {
        console.log(`   Output Keys: ${data.dataKeys.join(', ')}`);
      }
      break;
      
    case 'error':
      console.error(`${logPrefix} - ❌ Error (Attempt ${data?.attempt || 1}/${data?.maxRetries || 2})`);
      if (data?.error) {
        console.error(`   Error: ${data.error}`);
      }
      break;
  }
};

export const logWorkflowProgress = (
  stage: 'start' | 'agent_start' | 'agent_complete' | 'clarification' | 'complete' | 'error',
  data?: Record<string, any>
) => {
  const timestamp = new Date().toISOString();
  const logPrefix = `[${timestamp}] 🔄 Workflow`;
  
  switch (stage) {
    case 'start':
      console.log(`\n${'#'.repeat(80)}`);
      console.log(`${logPrefix} - Starting workflow`);
      console.log(`   Mode: ${data?.isEdit ? 'EDIT' : 'CREATE'}`);
      if (data?.userInput) {
        console.log(`   User Input: ${data.userInput.substring(0, 200)}${data.userInput.length > 200 ? '...' : ''}`);
      }
      console.log(`${'#'.repeat(80)}\n`);
      break;
      
    case 'agent_start':
      console.log(`\n${logPrefix} - Agent ${data?.agentNumber} (${data?.agentName}) starting...`);
      break;
      
    case 'agent_complete':
      console.log(`${logPrefix} - Agent ${data?.agentNumber} (${data?.agentName}) completed`);
      if (data?.summary) {
        console.log(`   Summary: ${data.summary}`);
      }
      console.log('');
      break;
      
    case 'clarification':
      console.log(`\n${logPrefix} - ⚠️  Workflow PAUSED - Clarification needed`);
      break;
      
    case 'complete':
      console.log(`\n${'#'.repeat(80)}`);
      console.log(`${logPrefix} - ✅ Workflow COMPLETE`);
      if (data?.totalAgents) {
        console.log(`   Total Agents: ${data.totalAgents}`);
      }
      if (data?.duration) {
        console.log(`   Duration: ${data.duration}ms`);
      }
      console.log(`${'#'.repeat(80)}\n`);
      break;
      
    case 'error':
      console.error(`\n${logPrefix} - ❌ Workflow ERROR`);
      if (data?.error) {
        console.error(`   Error: ${data.error}`);
      }
      if (data?.agentNumber) {
        console.error(`   Failed at Agent ${data.agentNumber} (${data.agentName})`);
      }
      break;
  }
};

// Legacy logging functions (for backward compatibility)
export const logAgentProgress = (
  agentNumber: number,
  agentName: string,
  status: 'start' | 'complete',
  details?: string
) => {
  const icons = ['🎬', '🎨', '📝', '💻', '🔍'];
  const icon = icons[agentNumber - 1] || '🔍';
  const statusIcon = status === 'start' ? '⏳' : '✓';
  const statusText = status === 'start' ? 'Processing...' : 'Complete';
  
  console.log(`\n${icon} Agent ${agentNumber}: ${agentName}`);
  console.log(`   ${statusIcon} ${statusText}`);
  if (details) {
    console.log(`   ${details}`);
  }
};

export const logAgentOutput = (
  agentNumber: number,
  agentName: string,
  result: CodeGenerationResult,
  compositionId?: string
) => {
  logAgentProgress(agentNumber, agentName, 'start');
  
  switch (agentNumber) {
    case 1:
      if (result.agent1_creativeBrief) {
        const preview = result.agent1_creativeBrief.substring(0, 150);
        console.log(`   Brief: ${preview}${result.agent1_creativeBrief.length > 150 ? '...' : ''}`);
      }
      break;
    case 2:
      if (result.agent2_styleGuide) {
        try {
          const styleGuide = JSON.parse(result.agent2_styleGuide);
          if (styleGuide.colorPalette) {
            console.log(`   Colors: ${Object.values(styleGuide.colorPalette).join(', ')}`);
          }
          if (styleGuide.font) {
            console.log(`   Font: ${styleGuide.font.family || 'N/A'}`);
          }
        } catch (e) {
          console.log(`   Style Guide: ${result.agent2_styleGuide.substring(0, 100)}...`);
        }
      }
      break;
    case 3:
      if (result.agent3_storyboard) {
        const sceneCount = (result.agent3_storyboard.match(/Scene \d+/g) || []).length;
        console.log(`   Scenes: ${sceneCount > 0 ? sceneCount : 'Planned'}`);
        const preview = result.agent3_storyboard.substring(0, 150);
        console.log(`   ${preview}${result.agent3_storyboard.length > 150 ? '...' : ''}`);
      }
      break;
    case 4:
      if (result.code) {
        const lineCount = result.code.split('\n').length;
        console.log(`   Code ${compositionId ? 'Updated' : 'Generated'}: ${lineCount} lines`);
      }
      break;
    case 5:
      if (result.agent5_reviewNotes) {
        console.log(`   Review: ${result.agent5_reviewNotes.substring(0, 150)}${result.agent5_reviewNotes.length > 150 ? '...' : ''}`);
      } else {
        console.log(`   Review: Code validated`);
      }
      break;
  }
  
  logAgentProgress(agentNumber, agentName, 'complete');
};

