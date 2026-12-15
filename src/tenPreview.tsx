import { createRoot } from 'react-dom/client'
import { TEN_CURRICULUM } from './domain/tenCurriculum'
import App from './App'
import './index.css'

if (import.meta.env.DEV) createRoot(document.getElementById('root')!).render(
  <>
    <aside className="bg-blue-50 p-3 text-center text-sm">全10章の試読用です。回答や進捗は送信されず、再読み込みで消えます。</aside>
    <App curriculum={TEN_CURRICULUM} />
  </>,
)
