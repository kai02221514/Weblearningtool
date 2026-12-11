
  import { createRoot } from "react-dom/client";
  import App from "./App.tsx";
  import "./index.css";

  createRoot(document.getElementById("root")!).render(
    <App
      experimentMode={import.meta.env.VITE_ENABLE_EXPERIMENT_PROGRESS === '1'}
      experimentSurveyEnabled={import.meta.env.VITE_ENABLE_EXPERIMENT_SURVEY === '1'}
      experimentSignupEnabled={import.meta.env.VITE_ENABLE_EXPERIMENT_SIGNUP === '1'}
    />,
  );
