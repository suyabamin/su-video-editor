import { useEffect, useRef, type CSSProperties } from 'react';
import { BottomTimeline } from './app/layout/BottomTimeline.tsx';
import { LeftPanel } from './app/layout/LeftPanel.tsx';
import { RightPanel } from './app/layout/RightPanel.tsx';
import { TopBar } from './app/layout/TopBar.tsx';
import { AudioTrackPlayer } from './features/preview/AudioTrackPlayer.tsx';
import { PreviewCanvas } from './features/preview/PreviewCanvas.tsx';
import { SourceMonitor } from './features/preview/SourceMonitor.tsx';
import { Transport } from './features/preview/Transport.tsx';
import { revokeAllBlobUrls } from './lib/blobUrls.ts';
import { handleBeforeUnload } from './lib/sessionWarning.ts';
import { useEditorStore } from './store/editorStore.ts';

export default function App() {
  const monitorMode = useEditorStore((s) => s.monitorMode);
  const setMonitorMode = useEditorStore((s) => s.setMonitorMode);
  const showLeftPanel = useEditorStore((s) => s.showLeftPanel);
  const showRightPanel = useEditorStore((s) => s.showRightPanel);
  const panelSizes = useEditorStore((s) => s.panelSizes);
  const programRef = useRef<HTMLElement>(null);

  useEffect(() => {
    return () => {
      revokeAllBlobUrls();
    };
  }, []);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      handleBeforeUnload(event, useEditorStore.getState());
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const handleFullscreen = () => {
    const el = programRef.current;
    if (!el || typeof el.requestFullscreen !== 'function') return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void el.requestFullscreen().catch(() => {});
    }
  };

  const shellClass = [
    'cf-shell',
    !showLeftPanel && !showRightPanel
      ? 'cf-shell-only-center'
      : !showLeftPanel
        ? 'cf-shell-no-left'
        : !showRightPanel
          ? 'cf-shell-no-right'
          : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={shellClass}
      style={
        {
          '--cf-left-col': `${panelSizes.leftWidth}px`,
          '--cf-right-col': `${panelSizes.rightWidth}px`,
          '--cf-timeline-row': `${panelSizes.timelineHeight}px`,
        } as CSSProperties
      }
    >
      <TopBar />
      <p className="cf-session-notice" role="note">
        Temporary session only — media and edits stay in this tab and are discarded on refresh or
        close. Nothing is uploaded or saved.
      </p>
      {showLeftPanel && <LeftPanel />}

      <main className="cf-preview">
        <div className={monitorMode === 'dual' ? 'cf-monitors-split' : 'cf-monitors-single'}>
          {(monitorMode === 'dual' || monitorMode === 'source') && <SourceMonitor />}

          {(monitorMode === 'dual' || monitorMode === 'program') && (
            <section ref={programRef} className="cf-monitor" aria-label="Program Monitor">
              <div className="cf-panel-tabs">
                <div className="cf-tab-group">
                  <button
                    type="button"
                    className="cf-tab cf-tab-active"
                    onClick={() => setMonitorMode('program')}
                  >
                    Program: Sequence 01
                  </button>
                  {monitorMode !== 'dual' && (
                    <button
                      type="button"
                      className="cf-tab"
                      onClick={() => setMonitorMode('source')}
                    >
                      Source
                    </button>
                  )}
                </div>
                <div className="cf-actions" style={{ paddingRight: '4px' }}>
                  <button
                    type="button"
                    className="cf-icon-btn"
                    title="Toggle Dual / Single Monitor"
                    onClick={() => setMonitorMode(monitorMode === 'dual' ? 'program' : 'dual')}
                  >
                    {monitorMode === 'dual' ? '◫' : '▣'}
                  </button>
                  <button
                    type="button"
                    className="cf-icon-btn"
                    aria-label="Toggle fullscreen preview"
                    title="Fullscreen preview"
                    onClick={handleFullscreen}
                  >
                    ⛶
                  </button>
                </div>
              </div>

              <div className="cf-monitor-viewport">
                <PreviewCanvas />
                <AudioTrackPlayer />
              </div>

              <Transport />
            </section>
          )}
        </div>
      </main>

      {showRightPanel && <RightPanel />}
      <BottomTimeline />
    </div>
  );
}
