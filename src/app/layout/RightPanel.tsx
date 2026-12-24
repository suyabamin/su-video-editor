import { AudioMixer } from '../../features/effects/AudioMixer.tsx';
import { ColorPanel } from '../../features/effects/ColorPanel.tsx';
import { CaptionPanel } from '../../features/text/CaptionPanel.tsx';
import { PropertiesPanel } from '../../features/properties/PropertiesPanel.tsx';
import { useEditorStore } from '../../store/editorStore.ts';
import { ResizeHandle } from './ResizeHandle.tsx';

export function RightPanel() {
  const rightTab = useEditorStore((s) => s.rightTab);
  const setRightTab = useEditorStore((s) => s.setRightTab);

  return (
    <aside className="cf-panel cf-right">
      <ResizeHandle kind="right" />
      <div className="cf-panel-tabs">
        <div className="cf-tab-group" role="tablist" aria-label="Inspector tabs">
          <button
            type="button"
            role="tab"
            aria-selected={rightTab === 'properties'}
            className={`cf-tab${rightTab === 'properties' ? ' cf-tab-active' : ''}`}
            onClick={() => setRightTab('properties')}
          >
            Properties
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={rightTab === 'effects'}
            className={`cf-tab${rightTab === 'effects' ? ' cf-tab-active' : ''}`}
            onClick={() => setRightTab('effects')}
          >
            Effect Controls
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={rightTab === 'color'}
            className={`cf-tab${rightTab === 'color' ? ' cf-tab-active' : ''}`}
            onClick={() => setRightTab('color')}
          >
            Color
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={rightTab === 'audio'}
            className={`cf-tab${rightTab === 'audio' ? ' cf-tab-active' : ''}`}
            onClick={() => setRightTab('audio')}
          >
            Audio
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={rightTab === 'captions'}
            className={`cf-tab${rightTab === 'captions' ? ' cf-tab-active' : ''}`}
            onClick={() => setRightTab('captions')}
          >
            Captions
          </button>
        </div>
      </div>
      <div className="cf-panel-body">
        {rightTab === 'color' ? <ColorPanel /> : rightTab === 'audio' ? <AudioMixer /> : rightTab === 'captions' ? <CaptionPanel /> : <PropertiesPanel />}
      </div>
    </aside>
  );
}
