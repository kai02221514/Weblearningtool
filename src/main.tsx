
  import { createRoot } from "react-dom/client";
  import { EXPERIMENT_CURRICULUM } from './domain/experimentCurriculum';
  import App from "./App.tsx";
  import "./index.css";

  // Auth may fall back to the configured Site URL for the invitation.
  const auth = new URLSearchParams(window.location.hash.slice(1));
  if (auth.get('type') === 'invite' && auth.has('access_token')) {
    window.location.replace('/research/' + window.location.hash);
  } else if (auth.has('access_token') || auth.has('error')) {
    window.history.replaceState(null, '', window.location.pathname);
  }

  createRoot(document.getElementById("root")!).render(
    <App
      curriculum={import.meta.env.VITE_LEARNING_CURRICULUM === EXPERIMENT_CURRICULUM ? EXPERIMENT_CURRICULUM : undefined}
      experimentMode={import.meta.env.VITE_ENABLE_EXPERIMENT_PROGRESS === '1'}
      experimentSurveyEnabled={import.meta.env.VITE_ENABLE_EXPERIMENT_SURVEY === '1'}
      experimentSignupEnabled={import.meta.env.VITE_ENABLE_EXPERIMENT_SIGNUP === '1'}
    />,
  );
