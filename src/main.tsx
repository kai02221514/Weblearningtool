
  import { createRoot } from "react-dom/client";
  import { EXPERIMENT_CURRICULUM } from './domain/experimentCurriculum';
  import App from "./App.tsx";
  import "./index.css";

  createRoot(document.getElementById("root")!).render(
    <App
      curriculum={import.meta.env.VITE_LEARNING_CURRICULUM === EXPERIMENT_CURRICULUM ? EXPERIMENT_CURRICULUM : undefined}
      experimentMode={import.meta.env.VITE_ENABLE_EXPERIMENT_PROGRESS === '1'}
      experimentSurveyEnabled={import.meta.env.VITE_ENABLE_EXPERIMENT_SURVEY === '1'}
      experimentSignupEnabled={import.meta.env.VITE_ENABLE_EXPERIMENT_SIGNUP === '1'}
    />,
  );
