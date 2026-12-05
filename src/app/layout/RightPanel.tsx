import { PropertiesPanel } from '../../features/properties/PropertiesPanel.tsx';

export function RightPanel() {
  return (
    <aside className="cf-panel cf-right">
      <h2>Properties</h2>
      <PropertiesPanel />
    </aside>
  );
}
