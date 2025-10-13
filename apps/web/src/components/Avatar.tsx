export default function Avatar({ name }: { name: string }) {
  const initials = name.split(' ').map(s => s[0]?.toUpperCase()).slice(0,2).join('') || 'U'
  return (
    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 grid place-items-center text-white text-sm font-bold">
      {initials}
    </div>
  )
}
