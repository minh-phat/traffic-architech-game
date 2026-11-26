"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createGameStore, initialGameState, type GameAction } from '../game/game-state';
import type { GameController } from '../game/game-controller';

export function useTrafficGame() {
  const [store] = useState(createGameStore);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportRef = useRef<HTMLElement>(null);
  const controller = useRef<GameController | null>(null);

  useEffect(() => {
    store.patch(initialGameState());
    let cancelled = false;
    const events = new AbortController();
    import('../game/game-controller').then(({ createGameController }) => {
      if (cancelled || !canvasRef.current || !viewportRef.current) return;
      const game = createGameController(canvasRef.current, viewportRef.current, store);
      controller.current = game;
      document.addEventListener('keydown', game.onKeyDown, { signal: events.signal });
      window.addEventListener('beforeunload', game.onBeforeUnload, { signal: events.signal });
    }).catch((error: unknown) => {
      if (!cancelled) {
        console.error('Không khởi tạo được Phố Flow:', error);
        store.patch({ ready: false, error: 'Không khởi tạo được đồ họa 3D.' });
      }
    });
    return () => {
      cancelled = true;
      events.abort();
      controller.current?.dispose();
      controller.current = null;
    };
  }, [store]);

  const send = useCallback((action: GameAction) => {
    if (action.type === 'help') store.patch({ helpOpen: action.value });
    else controller.current?.send(action);
  }, [store]);

  return { state, send, canvasRef, viewportRef };
}
