import type { CodeGenerationResult, ConversationMessage, AvailableAsset, PreviousError } from './types';
import { callOpenAI } from './utils/openai-api';
import { filterConversationHistory } from './utils/messages';
import { executeToolCall } from './utils/tools';
import { logAgentOutput } from './utils/logging';
import { formatErrorInstructions, formatEditingInstructions } from './prompts/formatting';
import { buildAgentWorkflowPrompt } from './prompts/agent-workflow';
import { buildSystemPrompt } from './prompts/system-prompt';

export class SimpleLLMAgent {
  private conversationHistory: ConversationMessage[] = [];
  private compositionHistoryMap: Map<string, ConversationMessage[]> = new Map();

  async processMessage(
    userMessage: string, 
    compositionId?: string, 
    existingCode?: string,
    previousErrors?: PreviousError[],
    availableAssets?: AvailableAsset[]
  ): Promise<CodeGenerationResult> {
    // Get conversation history for this composition, or use global
    const conversationHistory = this.getConversationHistory(compositionId);

    // Add user message to history
    conversationHistory.push({
      role: 'user',
      content: userMessage,
    });

    const editingMode = compositionId ? 'EDITING' : 'CREATING';
    
    // Log workflow start
    console.log(`\n${'='.repeat(60)}`);
    console.log(`🚀 ${editingMode} MODE - ${compositionId ? 'Editing composition' : 'Starting 5-Agent Workflow'}`);
    console.log(`📝 User Request: ${userMessage.substring(0, 100)}${userMessage.length > 100 ? '...' : ''}`);
    console.log(`${'='.repeat(60)}`);
    
    // Build prompts
    const errorInstructions = formatErrorInstructions(previousErrors || []);
    const editingInstructions = formatEditingInstructions(compositionId, existingCode, errorInstructions);
    const agentWorkflowPrompt = buildAgentWorkflowPrompt(compositionId, existingCode);
    const systemPrompt = buildSystemPrompt(editingMode, compositionId, existingCode, editingInstructions, agentWorkflowPrompt, availableAssets);

    // Prepare initial messages
    const openaiMessages: any[] = [
      { role: 'system', content: systemPrompt },
      ...filterConversationHistory(conversationHistory),
    ];

    // Call OpenAI API
    console.log(`\n🤖 Calling LLM API...`);
    let response = await callOpenAI(openaiMessages);
    console.log(`✓ LLM Response Received\n`);

    // Handle tool calls
    let toolCallRound = 0;
    while (response.choices[0]?.message?.tool_calls) {
      toolCallRound++;
      const toolCalls = response.choices[0].message.tool_calls;
      console.log(`\n🔧 Tool Calls Round ${toolCallRound}: ${toolCalls.length} tool(s) to execute`);

      const assistantMessage = response.choices[0].message;
      const tempAssistantMessage = {
        role: 'assistant' as const,
        content: assistantMessage.content || '',
        tool_calls: assistantMessage.tool_calls?.map(tc => {
          if (tc.type === 'function') {
            return {
              id: tc.id,
              type: 'function' as const,
              function: {
                name: tc.function.name,
                arguments: tc.function.arguments,
              },
            };
          }
          return {
            id: tc.id,
            type: tc.type,
            function: {
              name: 'unknown',
              arguments: '',
            },
          };
        }),
      };

      // Execute tools
      const toolResults: any[] = [];
      for (const toolCall of toolCalls) {
        if (toolCall.type === 'function') {
          const args = JSON.parse(toolCall.function.arguments);
          const toolResult = await executeToolCall(toolCall.function.name, args);
          
          toolResults.push({
            tool_call_id: toolCall.id,
            result: toolResult,
            name: toolCall.function.name,
          });
        }
      }

      // Build messages for next API call
      const updatedOpenaiMessages: any[] = [
        { role: 'system', content: systemPrompt },
        ...filterConversationHistory(conversationHistory),
        tempAssistantMessage,
        ...toolResults.map(result => ({
          role: 'tool' as const,
          content: JSON.stringify(result.result),
          tool_call_id: result.tool_call_id,
          name: result.name,
        })),
      ];

      console.log(`   ↻ Calling LLM API with tool results...`);
      response = await callOpenAI(updatedOpenaiMessages);
      console.log(`   ✓ LLM Response Received\n`);
    }

    // Parse response
    const assistantMessage = response.choices[0]?.message?.content ||
      '{"shouldGenerateCode": false, "explanation": "Sorry, I could not process that."}';

    let result: CodeGenerationResult;
    try {
      result = JSON.parse(assistantMessage);
      
      // Log agent progress
      if (result.shouldGenerateCode) {
        logAgentOutput(1, 'The Creative Director', result, compositionId);
        logAgentOutput(2, 'The Art Director', result, compositionId);
        logAgentOutput(3, 'The Storyboarder', result, compositionId);
        logAgentOutput(4, 'The Remotion Coder', result, compositionId);
        logAgentOutput(5, 'The Reviewer', result, compositionId);
      }
      
      if (result.shouldGenerateCode && result.code) {
        console.log(`\n✅ Final Code Ready (${result.code.split('\n').length} lines)`);
      }
      
    } catch (error) {
      console.error('Failed to parse LLM response:', error);
      result = {
        shouldGenerateCode: false,
        explanation: 'I had trouble processing that request. Could you rephrase it?',
      };
    }

    // Update conversation history
    conversationHistory.push({
      role: 'assistant',
      content: result.explanation,
    });

    if (compositionId) {
      this.compositionHistoryMap.set(compositionId, conversationHistory);
    }

    return result;
  }

  private getConversationHistory(compositionId?: string): ConversationMessage[] {
    if (compositionId) {
      if (!this.compositionHistoryMap.has(compositionId)) {
        this.compositionHistoryMap.set(compositionId, []);
      }
      return this.compositionHistoryMap.get(compositionId)!;
    }
    return this.conversationHistory;
  }

  clearHistory(compositionId?: string) {
    if (compositionId) {
      this.compositionHistoryMap.delete(compositionId);
    } else {
      this.conversationHistory = [];
    }
  }
}
