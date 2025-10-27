import dotenv from 'dotenv';

dotenv.config();

import WebSocket, { WebSocketServer } from 'ws';
import {SimpleLLMAgent} from './llm-agent';

const PORT = 8000;

console.log('🚀 Kureita AI Backend starting...');
console.log(`📡 Listening for Studio connections on port ${PORT}`);

const wss = new WebSocketServer({ port: PORT });
const agent = new SimpleLLMAgent();

wss.on('connection', (ws) => {
  console.log('✅ Studio connected to AI backend');

  ws.on('message', async (data) => {
    try {
      const message = JSON.parse(data.toString());
      console.log('📨 Received from Studio:', message);

      if (message.type === 'chat') {
        console.log('🤔 Processing with LLM...');
        const result = await agent.processMessage(message.message);
        console.log('💬 AI Result:', result);

        if (result.shouldGenerateCode && result.code) {
          // Send code generation message
          console.log('🎨 Generating code for:', result.projectName || 'untitled');
          ws.send(JSON.stringify({
            type: 'code-generation',
            code: result.code,
            prompt: message.message,
            projectName: result.projectName || 'video',
          }));

          // Also send the explanation as a follow-up chat message
          setTimeout(() => {
            ws.send(JSON.stringify({
              type: 'response',
              content: result.explanation,
            }));
          }, 100);
        } else {
          // Just a regular chat response
          ws.send(JSON.stringify({
            type: 'response',
            content: result.explanation,
          }));
        }
      }
    } catch (error) {
      console.error('❌ Error processing message:', error);
      ws.send(JSON.stringify({
        type: 'error',
        content: 'Failed to process your message. Please try again.',
      }));
    }
  });

  ws.on('error', (error) => {
    console.error('❌ WebSocket error:', error);
  });

  ws.on('close', () => {
    console.log('🔌 Studio disconnected');
  });
});

console.log('✨ Kureita AI Backend is running and listening for connections!');