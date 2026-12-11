export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card text-center py-10">
      <p className="font-medium">{title}</p>
      <div className="mt-3 flex justify-center">{children}</div>
    </div>
  );
}
