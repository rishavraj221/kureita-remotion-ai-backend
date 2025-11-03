import type { ConversationMessage } from '../types';

export const filterConversationHistory = (history: ConversationMessage[]): any[] => {
  return history
    .filter(msg => msg.role !== 'tool')
    .map(msg => {
      if (msg.role === 'assistant') {
        return {
          role: 'assistant' as const,
          content: msg.content,
        };
      }
      return {
        role: msg.role,
        content: msg.content,
      };
    });
};

