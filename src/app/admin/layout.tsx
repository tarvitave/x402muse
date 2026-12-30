// The admin pages keep their original dark styling; the player-facing site uses the KeelSpec look.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="flex-1 bg-gray-900 text-white">{children}</div>;
}
