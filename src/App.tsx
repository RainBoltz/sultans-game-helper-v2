import { useRoute } from './app/router';
import { Dashboard } from './pages/Dashboard';
import { DeckPage } from './pages/DeckPage';
import { EndingDetail } from './pages/EndingDetail';
import { Endings } from './pages/Endings';
import { FruitPage } from './pages/FruitPage';
import { RouteDetail, RoutesPage } from './pages/Routes';
import { SavesPage } from './pages/SavesPage';
import { Setup } from './pages/Setup';
import { StatePage } from './pages/StatePage';
import { WikiPage } from './pages/WikiPage';
import { Layout } from './ui/Layout';

export function App() {
  const route = useRoute();
  let page;
  switch (route.name) {
    case 'setup':
      page = <Setup step={route.arg} />;
      break;
    case 'endings':
      page = <Endings />;
      break;
    case 'ending':
      page = <EndingDetail slug={route.arg} />;
      break;
    case 'routes':
      page = <RoutesPage />;
      break;
    case 'route':
      page = <RouteDetail slug={route.arg} />;
      break;
    case 'state':
      page = <StatePage />;
      break;
    case 'deck':
      page = <DeckPage />;
      break;
    case 'fruit':
      page = <FruitPage />;
      break;
    case 'wiki':
      page = <WikiPage slug={route.arg} />;
      break;
    case 'saves':
      page = <SavesPage />;
      break;
    default:
      page = <Dashboard />;
  }
  return <Layout route={route}>{page}</Layout>;
}
