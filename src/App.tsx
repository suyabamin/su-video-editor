import { BottomTimeline } from './app/layout/BottomTimeline.tsx';
import { LeftPanel } from './app/layout/LeftPanel.tsx';
import { RightPanel } from './app/layout/RightPanel.tsx';
import { TopBar } from './app/layout/TopBar.tsx';

export default function App() {
  return (
    <div className="cf-shell">
      <TopBar />
      <LeftPanel />
      <main className="cf-panel cf-preview">
        <h2>Preview</h2>
        <p className="cf-muted">Preview area</p>
      </main>
      <RightPanel />
      <BottomTimeline />
    </div>
  );
}
