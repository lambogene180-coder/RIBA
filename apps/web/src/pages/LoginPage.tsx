import { useState } from 'react'
import axios from 'axios'
import { useNavigate } from 'react-router-dom'

export default function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()

  async function handleRegister() {
    setError(null)
    try {
      await axios.post('/api/auth/register', { username, password })
      const { data } = await axios.post('/api/auth/login', { username, password })
      localStorage.setItem('token', data.token)
      navigate('/chat')
    } catch (e: any) {
      setError(e?.response?.data?.error || 'Registration failed')
    }
  }

  async function handleLogin() {
    setError(null)
    try {
      const { data } = await axios.post('/api/auth/login', { username, password })
      localStorage.setItem('token', data.token)
      navigate('/chat')
    } catch (e: any) {
      setError(e?.response?.data?.error || 'Login failed')
    }
  }

  return (
    <div className="h-full grid place-items-center">
      <div className="w-full max-w-sm bg-slate-800 p-6 rounded-xl space-y-4">
        <h1 className="text-2xl font-bold">RIBA</h1>
        <input className="w-full p-2 rounded bg-slate-700" placeholder="username" value={username} onChange={e=>setUsername(e.target.value)} />
        <input className="w-full p-2 rounded bg-slate-700" placeholder="password" type="password" value={password} onChange={e=>setPassword(e.target.value)} />
        {error && <div className="text-red-400 text-sm">{error}</div>}
        <div className="flex gap-2">
          <button className="flex-1 bg-blue-600 hover:bg-blue-500 rounded p-2" onClick={handleLogin}>Login</button>
          <button className="flex-1 bg-slate-600 hover:bg-slate-500 rounded p-2" onClick={handleRegister}>Register</button>
        </div>
      </div>
    </div>
  )
}
