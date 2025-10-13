import { useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import { io } from 'socket.io-client'

export default function ChatPage() {
  const [conversations, setConversations] = useState<any[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [messages, setMessages] = useState<any[]>([])
  const [text, setText] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const socketRef = useRef<ReturnType<typeof io> | null>(null)

  const token = localStorage.getItem('token')
  const authHeaders = useMemo(() => ({ headers: { Authorization: `Bearer ${token}` }}), [token])

  useEffect(() => {
    if (!token) return
    const socket = io('/', { auth: { token } })
    socketRef.current = socket

    socket.on('connect', () => console.log('socket connected'))
    socket.on('message:new', (m) => {
      setMessages((prev) => m.conversationId === selectedId ? [m, ...prev] : prev)
      if (Notification?.permission === 'granted') {
        try { new Notification('RIBA', { body: m.text || 'New message' }) } catch {}
      }
    })
    socket.on('typing', ({ userId: _uid, isTyping }) => {
      setIsTyping(isTyping)
    })
    socket.on('webrtc:offer', async ({ sdp }) => {
      if (!selectedId) return
      await ensurePeer()
      await pcRef.current!.setRemoteDescription(new RTCSessionDescription(sdp))
      const answer = await pcRef.current!.createAnswer()
      await pcRef.current!.setLocalDescription(answer)
      socket.emit('webrtc:answer', { conversationId: selectedId, sdp: answer })
    })
    socket.on('webrtc:answer', async ({ sdp }) => {
      if (!pcRef.current) return
      await pcRef.current.setRemoteDescription(new RTCSessionDescription(sdp))
    })
    socket.on('webrtc:candidate', async ({ candidate }) => {
      if (!pcRef.current) return
      try { await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate)) } catch {}
    })

    return () => {
      socket.close()
      socketRef.current = null
    }
  }, [token, selectedId])

  useEffect(() => {
    async function load() {
      const { data } = await axios.get('/api/chat/conversations', authHeaders)
      setConversations(data)
      if (!selectedId && data[0]) setSelectedId(data[0].id)
    }
    load()
  }, [])

  useEffect(() => {
    async function loadMessages() {
      if (!selectedId) return
      await axios.post('/api/chat/presence/join', { conversationId: selectedId }, authHeaders)
      const { data } = await axios.get(`/api/chat/messages/${selectedId}`, authHeaders)
      setMessages(data)
    }
    loadMessages()
  }, [selectedId])

  async function handleSend() {
    if (!text.trim() || !selectedId) return
    await axios.post('/api/chat/messages', { conversationId: selectedId, text }, authHeaders)
    setText('')
    socketRef.current?.emit('typing:stop', { conversationId: selectedId })
  }

  function handleTypingChange(value: string) {
    setText(value)
    if (!selectedId) return
    if (value.trim()) {
      socketRef.current?.emit('typing:start', { conversationId: selectedId })
    } else {
      socketRef.current?.emit('typing:stop', { conversationId: selectedId })
    }
  }

  async function handleAttach(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !selectedId) return
    const form = new FormData()
    form.append('file', file)
    const { data } = await axios.post('/api/upload', form, { headers: { Authorization: authHeaders.headers.Authorization, 'Content-Type': 'multipart/form-data' }})
    await axios.post('/api/chat/messages', { conversationId: selectedId, attachmentUrl: data.url }, authHeaders)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function ensurePeer() {
    if (pcRef.current) return
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] })
    pc.onicecandidate = (ev) => {
      if (ev.candidate && selectedId) socketRef.current?.emit('webrtc:candidate', { conversationId: selectedId, candidate: ev.candidate })
    }
    pc.ontrack = (ev) => {
      const remote = document.getElementById('remote') as HTMLAudioElement | null
      if (remote) remote.srcObject = ev.streams[0]
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      setLocalStream(stream)
      stream.getTracks().forEach(t => pc.addTrack(t, stream))
      const local = document.getElementById('local') as HTMLAudioElement | null
      if (local) local.srcObject = stream
    } catch {}
    pcRef.current = pc
  }

  async function startCall() {
    if (!selectedId) return
    await ensurePeer()
    const offer = await pcRef.current!.createOffer()
    await pcRef.current!.setLocalDescription(offer)
    socketRef.current?.emit('webrtc:offer', { conversationId: selectedId, sdp: offer })
  }

  return (
    <div className="h-full grid grid-cols-12">
      <aside className="col-span-3 border-r border-slate-700 overflow-y-auto">
        <div className="p-2 text-slate-400">Conversations</div>
        {conversations.map((c) => (
          <button key={c.id} onClick={() => setSelectedId(c.id)} className={`w-full text-left p-3 hover:bg-slate-800 ${selectedId===c.id?'bg-slate-800':''}`}>
            <div className="font-semibold">Conversation #{c.id}</div>
            <div className="text-xs text-slate-400">{c.messages?.[0]?.text || 'No messages yet'}</div>
          </button>
        ))}
      </aside>
      <main className="col-span-9 flex flex-col">
        <div className="flex-1 overflow-y-auto flex flex-col-reverse p-4 gap-3">
          {messages.map((m) => (
            <div key={m.id} className="bg-slate-800 rounded p-2 max-w-lg">
              <div className="text-xs text-slate-400">{new Date(m.createdAt).toLocaleString()}</div>
              <div>{m.text}</div>
            </div>
          ))}
        </div>
        <div className="p-3 border-t border-slate-700 flex gap-2">
          <input className="flex-1 p-2 rounded bg-slate-700" value={text} onChange={e=>handleTypingChange(e.target.value)} placeholder="Type a message" />
          <input ref={fileInputRef} type="file" className="hidden" onChange={handleAttach} />
          <button className="bg-slate-600 hover:bg-slate-500 rounded px-3" onClick={()=>fileInputRef.current?.click()}>Attach</button>
          <button className="bg-blue-600 hover:bg-blue-500 rounded px-4" onClick={handleSend}>Send</button>
          <button className="bg-emerald-600 hover:bg-emerald-500 rounded px-4" onClick={startCall}>Call</button>
        </div>
        {isTyping && <div className="px-4 pb-2 text-xs text-slate-400">Someone is typing…</div>}
        <audio id="local" autoPlay muted></audio>
        <audio id="remote" autoPlay></audio>
      </main>
    </div>
  )
}
