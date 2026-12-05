import { useEffect } from 'react';
import { BottomTimeline } from './app/layout/BottomTimeline.tsx';
import { LeftPanel } from './app/layout/LeftPanel.tsx';
import { RightPanel } from './app/layout/RightPanel.tsx';
import { TopBar } from './app/layout/TopBar.tsx';
import { AudioTrackPlayer } from './features/preview/AudioTrackPlayer.tsx';
import { PreviewCanvas } from './features/preview/PreviewCanvas.tsx';
import { Transport } from './features/preview/Transport.tsx';
import { revokeAllBlobUrls } from './lib/blobUrls.ts';

export default function App() {
  useEffect(() => {
    return () => {
      revokeAllBlobUrls();
    };
  }, []);

  return (
    <div className="cf-shell">
      <TopBar />
      <LeftPanel />
      <main className="cf-panel cf-preview">
        <h2>Preview</h2>
        <PreviewCanvas />
        <AudioTrackPlayer />
        <Transport />
      </main>
      <RightPanel />
      <BottomTimeline />
    </div>
  );
}
