import OpenAI from 'openai';
import { openai } from '../openai-client';
import { tools } from '../tools';
import { DEFAULT_MODEL } from '../constants';

export const callOpenAI = async (messages: any[]): Promise<OpenAI.Chat.Completions.ChatCompletion> => {
  return await openai.chat.completions.create({
    model: DEFAULT_MODEL,
    messages: messages as any,
    tools,
    tool_choice: 'auto',
    response_format: { type: 'json_object' },
  });
};

