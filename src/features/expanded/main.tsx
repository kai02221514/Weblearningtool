import { createRoot } from 'react-dom/client'
import '../../index.css'
import { Course } from './Course'
import './course.css'

if (import.meta.env.DEV) createRoot(document.getElementById('root')!).render(<div className="expanded-course"><Course /></div>)
