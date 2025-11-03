import dotenv from 'dotenv';

dotenv.config();

import WebSocket, { WebSocketServer } from 'ws';
import { WorkflowOrchestrator, type WorkflowResult } from './workflow-orchestrator';
import type { ProjectConfig, VideoState, WorkflowProgressMessage } from './types';

const PORT = 8000;

console.log('Kureita AI Backend starting...');
console.log(`Listening for Studio connections on port ${PORT}`);

const wss = new WebSocketServer({ port: PORT });

// Store video states by composition ID for editing
const videoStateStore = new Map<string, VideoState>();

wss.on('connection', (ws) => {
  console.log('Studio connected to AI backend');

  ws.on('message', async (data) => {
    try {
      const message = JSON.parse(data.toString());
      console.log('Received from Studio:', message.type);

      // Handle composition management (Studio-managed, but backend tracks state)
      if (message.type === 'select-composition') {
        const compositionId = message.compositionId as string;
        // Just acknowledge - Studio has all composition info
        console.log(`Composition selected: ${compositionId}`);
        return;
      }

      if (message.type === 'get-compositions') {
        // Studio manages compositions, return empty list
        ws.send(JSON.stringify({
          type: 'compositions-list',
          compositions: [],
        }));
        return;
      }

      if (message.type === 'chat') {
        const compositionId = message.compositionId as string | undefined;
        const userInput = message.message as string;
        const projectConfig = message.projectConfig as ProjectConfig | undefined;
        
        // Studio manages compositions - require compositionId from Studio
        if (!compositionId) {
          ws.send(JSON.stringify({
            type: 'error',
            content: 'No composition selected. Please select a composition in Studio first.',
          }));
          return;
        }
        
        // Get existing state for the selected composition
        const existingState: VideoState | undefined = videoStateStore.has(compositionId)
          ? videoStateStore.get(compositionId)
          : message.existingCode
          ? {
              code: message.existingCode,
              metadata: {
                width: message.width,
                height: message.height,
                fps: message.fps,
                durationInFrames: message.durationInFrames,
              },
            }
          : undefined;

        console.log(`Starting workflow for composition: ${compositionId} - Mode: ${existingState ? 'EDIT' : 'CREATE'}`, {
          hasExistingState: !!existingState,
          hasExistingCode: !!message.existingCode,
        });

        // Create orchestrator with progress callback
        const orchestrator = new WorkflowOrchestrator((progressMessage: WorkflowProgressMessage) => {
          // Send progress updates to UI via WebSocket
          // progressMessage already has type: 'workflow-progress'
          ws.send(JSON.stringify(progressMessage));
        });
        
        // Execute workflow
        const result: WorkflowResult = await orchestrator.run(
          userInput,
          existingState,
          projectConfig
        );

        if (result.clarification) {
          // Send clarification request
          ws.send(JSON.stringify({
            ...result.clarification,
            compositionId,
          }));
        } else if (result.success && result.code) {
          // Store video state for this composition
          if (result.videoState) {
            videoStateStore.set(compositionId, result.videoState);
          }

          // Always send code-edit since Studio manages compositions
          console.log(`📤 Sending code-edit to Studio for composition: ${compositionId}`);
          ws.send(JSON.stringify({
            type: 'code-edit',
            code: result.code,
            prompt: userInput,
            compositionId: compositionId,
            explanation: 'Code generated successfully',
            width: result.metadata?.width,
            height: result.metadata?.height,
            fps: result.metadata?.fps,
            durationInFrames: result.metadata?.durationInFrames,
            retryAttempt: message.retryAttempt || 0,
          }));
        } else if (result.error) {
          // Send error
          ws.send(JSON.stringify({
            type: 'error',
            content: result.error || 'Failed to process your message. Please try again.',
            compositionId,
          }));
        } else {
          // Fallback response
          ws.send(JSON.stringify({
            type: 'response',
            content: 'I processed your request but could not generate code. Please try rephrasing.',
            compositionId,
          }));
        }
      }
    } catch (error) {
      console.error('Error processing message:', error);
      ws.send(JSON.stringify({
        type: 'error',
        content: error instanceof Error ? error.message : 'Failed to process your message. Please try again.',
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
