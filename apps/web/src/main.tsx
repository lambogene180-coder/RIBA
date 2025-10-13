import React from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import './styles.css'
import LoginPage from './pages/LoginPage'
import ChatPage from './pages/ChatPage'
import './register-sw'

const router = createBrowserRouter([
  { path: '/', element: <LoginPage /> },
  { path: '/chat', element: <ChatPage /> },
])

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>
)
