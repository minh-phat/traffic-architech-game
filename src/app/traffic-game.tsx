"use client";

import { useTrafficGame } from '../hooks/use-traffic-game';
import { GameHeader } from '../components/game/header';
import { Sidebar } from '../components/game/sidebar';
import { GameViewport } from '../components/game/viewport';
import { StatsBar } from '../components/game/stats-bar';
import { HelpDialog } from '../components/game/help-dialog';

export default function TrafficGame() {
  const game = useTrafficGame();
  return <div id="app">
    <GameHeader {...game} />
    <main className="workspace">
      <Sidebar {...game} />
      <GameViewport {...game} />
      <StatsBar {...game} />
    </main>
    <HelpDialog {...game} />
  </div>;
}
