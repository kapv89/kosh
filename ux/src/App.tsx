import React from 'react';
import { KoshProvider, useKosh } from './store/koshStore';
import { AppShell } from './components/AppShell';
import { Screen01OrgList } from './screens/Screen01OrgList';
import { Screen02OrgOverview } from './screens/Screen02OrgOverview';
import { Screen03OrgAcl } from './screens/Screen03OrgAcl';
import { Screen04Module } from './screens/Screen04Module';
import { Screen05FormDashboard } from './screens/Screen05FormDashboard';
import { Screen06StatusGraph } from './screens/Screen06StatusGraph';
import { Screen07EditForm } from './screens/Screen07EditForm';
import { Screen08FormHooks } from './screens/Screen08FormHooks';
import { Screen09FormHookEditor } from './screens/Screen09FormHookEditor';
import { Screen10Record } from './screens/Screen10Record';
import { Screen11StatusChangeModal } from './screens/Screen11StatusChangeModal';
import { Screen12OrgScripts } from './screens/Screen12OrgScripts';
import { Screen13OrgScriptStudio } from './screens/Screen13OrgScriptStudio';

const ActiveScreenRenderer: React.FC = () => {
  const { activeScreen } = useKosh();

  switch (activeScreen) {
    case 'org_list':
      return <Screen01OrgList />;
    case 'org_overview':
      return <Screen02OrgOverview />;
    case 'org_acl':
      return <Screen03OrgAcl />;
    case 'module':
      return <Screen04Module />;
    case 'form_dashboard':
      return <Screen05FormDashboard />;
    case 'status_graph':
      return <Screen06StatusGraph />;
    case 'edit_form':
      return <Screen07EditForm />;
    case 'form_hooks':
      return <Screen08FormHooks />;
    case 'form_hook_editor':
      return <Screen09FormHookEditor />;
    case 'record':
      return <Screen10Record />;
    case 'org_scripts':
      return <Screen12OrgScripts />;
    case 'org_script_editor':
      return <Screen13OrgScriptStudio />;
    default:
      return <Screen02OrgOverview />;
  }
};

export function App() {
  return (
    <KoshProvider>
      <AppShell>
        <ActiveScreenRenderer />
        <Screen11StatusChangeModal />
      </AppShell>
    </KoshProvider>
  );
}

export default App;
