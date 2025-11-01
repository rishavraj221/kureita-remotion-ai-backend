import dotenv from 'dotenv';

dotenv.config();

import WebSocket, { WebSocketServer } from 'ws';
import {SimpleLLMAgent} from './llm-agent';

const PORT = 8000;

console.log('Kureita AI Backend starting...');
console.log(`Listening for Studio connections on port ${PORT}`);

const wss = new WebSocketServer({ port: PORT });
const agent = new SimpleLLMAgent();

wss.on('connection', (ws) => {
  console.log('Studio connected to AI backend');

  ws.on('message', async (data) => {
    try {
      const message = JSON.parse(data.toString());
      console.log('Received from Studio:', message);

      if (message.type === 'chat') {
        console.log('Processing with LLM...');
        const compositionId = message.compositionId;
        
        // If editing, we need to get existing code from the studio-server
        // For now, we'll pass a flag and the studio-server will send the code
        // But we can also read it here if we have access to the file system
        let existingCode: string | undefined;
        if (compositionId && message.existingCode) {
          existingCode = message.existingCode;
        }
        
        // If there are previous errors from code validation, include them
        const previousErrors = message.previousErrors || undefined;
        
        // Get available assets from message
        const availableAssets = message.availableAssets || undefined;
        
        const result = await agent.processMessage(
          message.message, 
          compositionId, 
          existingCode,
          previousErrors,
          availableAssets
        );
        console.log('AI Result:', result);

        if (result.shouldGenerateCode && result.code) {
          if (compositionId) {
            // Edit existing composition
            console.log('Editing composition:', compositionId);
            ws.send(JSON.stringify({
              type: 'code-edit',
              code: result.code,
              prompt: message.message,
              compositionId,
              explanation: result.explanation,
              width: result.width,
              height: result.height,
              fps: result.fps,
              durationInFrames: result.durationInFrames,
              retryAttempt: message.retryAttempt || 0,
            }));
          } else {
            // Create new composition (legacy behavior)
            console.log('Generating code for:', result.projectName || 'untitled');
            ws.send(JSON.stringify({
              type: 'code-generation',
              code: result.code,
              prompt: message.message,
              projectName: result.projectName || 'video',
              explanation: result.explanation,
            }));
          }
        } else {
          // Just a regular chat response
          ws.send(JSON.stringify({
            type: 'response',
            content: result.explanation,
            compositionId,
          }));
        }
      }
    } catch (error) {
      console.error('Error processing message:', error);
      ws.send(JSON.stringify({
        type: 'error',
        content: 'Failed to process your message. Please try again.',
      }));
    }
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });

  ws.on('close', () => {
    console.log('Studio disconnected');
  });
});

console.log('Kureita AI Backend is running and listening for connections!');